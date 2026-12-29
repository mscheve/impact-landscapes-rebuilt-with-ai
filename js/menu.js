// The menu with settings and help: four tabs in one panel that slides over the right-hand side, so the landscapes stay in view.
import { $, el } from './page.js';
import { IMPACTS, YEAR, food } from './data.js';

const TABS = ['settings', 'how', 'figures', 'credits'];
const whole = (n) => Math.round(n).toLocaleString('en');

/** Open the menu on a tab, and if you like at a heading in it. */
export function openMenu(tab = 'settings', at) {
  for (const t of TABS) {
    const b = $(`tab-${t}`), on = t === tab;
    b.setAttribute('aria-selected', String(on));
    b.tabIndex = on ? 0 : -1;
    $(t).hidden = !on;
  }
  if (!$('menu').open) $('menu').showModal();
  $(`tab-${tab}`).focus();
  $(tab).scrollTop = 0;
  if (tab === 'figures') points();
  if (at) $(at).scrollIntoView();
}
export const closeMenu = () => $('menu').close();

const hours = (p) => { const h = (p / YEAR) * 8760; return h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : h < 48 ? `${h < 10 ? Number(h.toFixed(1)) : Math.round(h)} hours` : `${Number((h / 24).toFixed(1))} days`; };

// The examples come from the same tables as the landscapes, so they can never tell a different story.
const LADDER = [['20009', 'Carrots'], ['7001', 'Baguette'], ['25131', 'Lasagna with vegetables'], ['25081', 'Lasagna with meat'], ['36017', 'Chicken breast'], ['12115', 'Emmental cheese'], ['6254', 'Minced beef']], LASAGNA = '25081';
let made;
async function points() {
  made ??= (async () => {
    const [tree, ...at] = await Promise.all([food(LASAGNA, 'climate', 'ingredients'), ...LADDER.map(async ([code, name]) => [name, (await food(code, 'all', 'ingredients')).value])]);
    const most = Math.max(...at.map(([, v]) => v));
    $('ladder').replaceChildren(...at.sort((a, b) => a[1] - b[1]).map(([name, v]) => el('li', {}, el('span', {}, name), el('b', {}, whole(v)), el('small', {}, hours(v)), el('i', { style: `width:${(v / most) * 100}%` }))));
    const c = IMPACTS[0], share = tree.value / c.norm, kg = tree.value.toFixed(2);
    $('sum').replaceChildren(
      el('li', {}, el('b', {}, 'Measure'), ` One kilo gives off ${kg} kg of CO₂e.`),
      el('li', {}, el('b', {}, 'Compare'), ` An average person causes ${whole(c.norm)} kg in a year. ${kg} is ${(share * 100).toFixed(3)}% of that.`),
      el('li', {}, el('b', {}, 'Weigh'), ` Climate counts for ${c.share}% of all harm, so of the million points in a year ${whole(c.share * 1e4)} are for climate. ${(share * 100).toFixed(3)}% of those is `, el('b', {}, `${whole(share * c.share * 1e4)} points`), '.'));
    $('weights').replaceChildren(el('tr', {}, el('th', {}, 'Kind of harm'), el('th', {}, 'Counts for')), ...[...IMPACTS].sort((a, b) => b.share - a.share).map((x) => el('tr', {}, el('td', {}, x.name), el('td', {}, `${x.share}%`))));
  })().catch((e) => { made = null; $('ladder').textContent = `The examples could not be loaded. ${e.message}`; });
  await made;
}
$('gear').onclick = () => openMenu();
for (const t of TABS) $(`tab-${t}`).onclick = () => openMenu(t);
document.querySelector('.menu-tabs').addEventListener('keydown', (e) => {
  const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (!step) return;
  const now = TABS.findIndex((t) => $(`tab-${t}`) === document.activeElement), next = TABS[(now + step + TABS.length) % TABS.length];
  openMenu(next);
});
$('menu').addEventListener('click', (e) => { if (e.target === $('menu') || e.target.closest('[data-close]')) closeMenu(); });
