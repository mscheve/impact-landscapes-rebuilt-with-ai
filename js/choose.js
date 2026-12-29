// The bar where you choose what to look at.
import { SETS, IMPACTS, ALL, BASES, foods, totals, impactOf } from './data.js';
import { FAMILIES } from './tree.js';
import { el, $, narrow } from './page.js';
import { amount, brief } from './words.js';

export const MOST = 3;
const LETTERS = 'ABC';
export const POPULAR = ['25081', '25131'];
export const COMPARE = [
  ['Lasagna, with meat or vegetables', ['25081', '25131']], ['Beef, chicken or tofu', ['6254', '36017', '20904']], ['Milk, soy or oat drink', ['19041', '18900', '18905']],
  ['Rice, pasta or potatoes', ['9104', '9811', '4003']], ['Salmon, cod or shrimp', ['26036', '26043', '10021']], ['Butter or olive oil', ['16400', '17270']],
];
const SPAGHETTI = [['9810', 100], ['6254', 125], ['20260', 150], ['20034', 50], ['12120', 15], ['17270', 10]];
export const dinner = () => [
  { name: 'Spaghetti with beef', parts: SPAGHETTI.map((p) => [...p]) },
  { name: 'The same with lentils', parts: SPAGHETTI.map(([c, g]) => (c === '6254' ? ['20588', 125] : [c, g])) },
];
export const writeMeals = (meals) => meals.map((m) => [m.name.replace(/[~|]/g, ' '), ...m.parts.map(([c, g]) => `${c}-${g}`)].join('~')).join('|');
export const readMeals = (text) => text.split('|').slice(0, MOST).map((m) => {
  const [name, ...parts] = m.split('~');
  return { name: name.slice(0, 60) || 'A meal', parts: parts.map((p) => p.split('-')).filter(([c, g]) => /^\w+$/.test(c) && Number(g) > 0).slice(0, 30).map(([c, g]) => [c, Math.min(100000, Number(g))]) };
});

/** app: { state, lands, ownFiles, show, choose, setActive } */
export function bars(app) {
  const { state } = app, bar = $('choose');

  const impactSelect = () => el('label', { className: 'field' }, el('span', {}, 'Harm'),
    el('select', { id: 'impact', onchange: (e) => { state.impact = e.target.value; app.show({ keep: true }); } },
      el('option', { value: 'all' }, `${ALL.name}, side by side`), ...FAMILIES.map(([theme, name]) => el('optgroup', { label: name }, ...IMPACTS.filter((x) => x.theme === theme).map((x) => el('option', { value: x.id }, x.name))))));

  function tabs() {
    const kinds = [['classic', 'Examples'], ['foods', '2,451 foods'], ['meal', 'Your meal'], ['own', 'Your data']], now = SETS[state.set] ? 'classic' : state.set;
    if (!$('sets').children.length) $('sets').append(...kinds.map(([id, name]) => el('button', { type: 'button', data: { id }, onclick: () => app.choose(id === 'classic' ? 'chocolate' : id) }, name)));
    for (const b of $('sets').children) b.setAttribute('aria-pressed', String(b.dataset.id === now));
  }

  function classicBar() {
    const s = SETS[state.set], full = state.items.length >= MOST, had = document.activeElement?.dataset?.pick;
    bar.dataset.kind = 'classic';
    bar.replaceChildren(
      el('div', { className: 'either', role: 'group', 'aria-label': 'Example' }, ...Object.entries(SETS).map(([id, x]) => el('button', { type: 'button', data: { set: id }, 'aria-pressed': String(id === state.set), onclick: () => { app.choose(id); bar.querySelector(`[data-set=${id}]`)?.focus(); } }, x.title))),
      s.items.length < 2 ? null : el('div', { className: 'picks' }, ...s.items.map((x) => {
        const on = state.items.includes(x.id);
        return el('button', { type: 'button', className: 'pick', data: { pick: x.id }, 'aria-pressed': String(on), disabled: !on && full, onclick: () => app.toggle(x.id) }, x.name);
      })),
      el('span', { className: 'hint' }, s.items.length < 2 ? s.about : full ? 'Three at a time. Switch one off to add another.' : 'Compare up to three.'));
    if (had) bar.querySelector(`[data-pick="${had}"]`)?.focus();
  }

  async function foodBar() {
    if (bar.dataset.kind !== 'foods') {
      bar.dataset.kind = 'foods';
      const cut = el('div', { className: 'either', role: 'group', 'aria-label': 'Split by' }, ...[['ingredients', 'Ingredients'], ['journey', 'Farm to fork']].map(([id, name]) => el('button', { type: 'button', data: { cut: id }, onclick: () => { state.cut = id; app.show(); } }, name)));
      const per = el('label', { className: 'field' }, el('span', {}, 'Count'), el('select', { id: 'per', onchange: (e) => { state.per = e.target.value; app.show({ keep: true }); } }, ...Object.entries(BASES).map(([id, b]) => el('option', { value: id }, b.name))));
      bar.replaceChildren(searchBox('Search a food, like “lentils”', (code) => app.add(code)), impactSelect(), per, cut, el('span', { id: 'picked' }));
    }
    $('impact').value = state.impact;
    $('per').value = state.per;
    bar.querySelectorAll('[data-cut]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cut === state.cut)));
    const index = await foods();
    if (state.set !== 'foods') return;
    for (const o of $('per').options) o.disabled = state.items.some((c) => index.at.has(c) && BASES[o.value].gives(index.list[index.at.get(c)]) === null);
    $('picked').replaceChildren(...(narrow.matches ? state.items : []).map((c, i) => {
      const name = index.list[index.at.get(c)]?.name ?? c;
      return el('button', { type: 'button', className: 'pick', 'aria-label': `Remove ${name}`, onclick: () => app.toggle(c) }, `${LETTERS[i]} ${brief(name)}  ×`);
    }));
    $('seek').placeholder = state.items.length >= MOST ? 'Search to swap out the last one' : 'Search a food, like “lentils”';
  }

  /* ---------- your own meal ---------- */
  let mealShape = '', wait;
  async function mealBar() {
    const index = await foods();
    if (state.set !== 'meal') return;
    const m = state.meals[app.active], shape = JSON.stringify([app.active, state.meals.map((x) => [x.name, x.parts.map((p) => p[0])]), narrow.matches]);
    if (bar.dataset.kind === 'meal' && shape === mealShape) { $('impact').value = state.impact; weigh(); return; }
    bar.dataset.kind = 'meal';
    mealShape = shape;
    const redraw = () => app.show({ keep: true }), focusOn = (sel) => requestAnimationFrame(() => bar.querySelector(sel)?.focus());
    const nameBox = el('input', { type: 'text', className: 'name', value: m.name, 'aria-label': 'Name of this meal', maxLength: 60, onchange: (e) => { m.name = e.target.value.trim() || 'A meal'; redraw(); } });
    const meals = el('div', { className: 'meals', role: 'group', 'aria-label': 'Meals' }, ...state.meals.map((x, i) => (i === app.active
      ? el('span', { className: 'meal on' }, el('span', { className: 'tag' }, LETTERS[i]), nameBox, state.meals.length > 1 ? el('button', { type: 'button', className: 'off', 'aria-label': `Remove ${x.name}`, onclick: () => { state.meals.splice(i, 1); app.setActive(Math.max(0, i - 1)); redraw(); } }, '×') : null)
      : el('button', { type: 'button', className: 'meal', onclick: () => { app.setActive(i); redraw(); } }, el('span', { className: 'tag' }, LETTERS[i]), x.name))),
    state.meals.length < MOST ? el('button', { type: 'button', className: 'plain', onclick: () => { state.meals.push({ name: `${m.name.replace(/ \(changed\)$/, '')} (changed)`, parts: m.parts.map((p) => [...p]) }); app.setActive(state.meals.length - 1); redraw(); focusOn('.name'); } }, 'Copy it and change something') : null,
    m.parts.length || state.meals.length > 1 ? el('button', { type: 'button', className: 'plain', onclick: () => { state.meals = [{ name: 'My meal', parts: [] }]; app.setActive(0); redraw(); focusOn('#seek'); } }, 'Start empty') : null);
    const parts = m.parts.map((p, i) => {
      const f = index.list[index.at.get(p[0])], name = brief(f?.name ?? p[0], 30);
      return el('li', { className: 'part', title: f?.name ?? '' }, el('span', {}, name),
        el('label', {}, el('input', { type: 'number', min: '1', max: '100000', step: 'any', inputMode: 'decimal', value: p[1], 'aria-label': `Grams of ${name}`, oninput: (e) => { const g = Number(e.target.value); if (!(g > 0)) return; p[1] = Math.min(g, 100000); clearTimeout(wait); wait = setTimeout(redraw, 220); }, onblur: (e) => { if (!(Number(e.target.value) > 0)) e.target.value = p[1]; } }), 'g'),
        el('button', { type: 'button', className: 'off', 'aria-label': `Remove ${name}`, onclick: () => { m.parts.splice(i, 1); redraw(); focusOn('#seek'); } }, '×'));
    });
    const add = (code) => { const has = m.parts.find((p) => p[0] === code); if (!has) m.parts.push([code, 100]); redraw(); requestAnimationFrame(() => setTimeout(() => { const box = bar.querySelectorAll('.part input'); const at = m.parts.findIndex((p) => p[0] === code); box[at]?.focus(); box[at]?.select(); }, 60)); };
    bar.replaceChildren(meals, impactSelect(), el('ul', { className: 'parts', 'aria-label': `What is in ${m.name}` }, ...parts, el('li', { className: 'adder' }, searchBox('Add a food', add)), el('li', { className: 'hint', id: 'weigh' })));
    $('impact').value = state.impact;
    weigh();
  }
  const weigh = () => { const m = state.meals[app.active], g = m.parts.reduce((s, p) => s + p[1], 0); if ($('weigh')) $('weigh').textContent = m.parts.length ? `${Math.round(g).toLocaleString('en')} g in total` : 'Add what is on your plate, with the grams.'; };

  /* ---------- searching and browsing ---------- */
  const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').toLowerCase();
  // the table is written in a mix of British and American names
  const ALSO = { zucchini: 'courgette', courgette: 'zucchini', eggplant: 'aubergine', aubergine: 'eggplant', prawn: 'shrimp', prawns: 'shrimp', yogurt: 'yoghurt', yoghurt: 'yogurt', fries: 'chips', chips: 'crisps', corn: 'maize', maize: 'corn', soya: 'soy', beet: 'beetroot', cilantro: 'coriander', arugula: 'rocket', rucola: 'rocket', garbanzo: 'chickpea', chickpea: 'chick pea', chickpeas: 'chick pea', ground: 'minced', mince: 'minced', hamburger: 'burger', spaghetti: 'pasta', noodles: 'pasta', steak: 'beef', peanut: 'peanut', oats: 'oat', scone: 'cake', cookie: 'biscuit', cookies: 'biscuit', soda: 'soft drink', cola: 'cola', chili: 'chilli', porridge: 'oat', oatmeal: 'oat', veggie: 'vegetable', hummus: 'hummus', prosciutto: 'ham', parmigiano: 'parmesan', stew: 'bourguignon' };
  const near = (a, b) => { // one letter wrong, missing or too many
    if (Math.abs(a.length - b.length) > 1 || a[0] !== b[0]) return false;
    let i = 0; while (i < a.length && a[i] === b[i]) i++;
    let j = 0; while (j < a.length - i && j < b.length - i && a.at(-1 - j) === b.at(-1 - j)) j++;
    return Math.max(a.length, b.length) - i - j <= 1 || (a.length === b.length && a.length - i - j === 2 && a[i] === b[i + 1] && a[i + 1] === b[i]);
  };
  function searchIn(index, text) {
    index.plain ??= index.list.map((f) => plain(`${f.name} ${f.french}`));
    index.words ??= [...new Set(index.plain.flatMap((t) => t.split(/[^a-z]+/)).filter((w) => w.length > 3))];
    const typed = plain(text).split(/\s+/).filter(Boolean);
    const starts = (t, w) => new RegExp(`(^|[^a-z])${w.replace(/[^a-z0-9]/g, '.')}`).test(t);
    const forms = (w) => { const one = w.length > 3 ? w.replace(/(e?s)$/, '') : w; return [...new Set([w, w.length > 3 ? w.replace(/s$/, '') : w, one.length > 3 ? one : w, ALSO[w]].filter(Boolean))]; };
    const match = (sets) => index.plain.map((t, i) => (sets.every((s) => s.some((w) => starts(t, w) || (w.length > 4 && t.includes(w)))) ? i : -1)).filter((i) => i >= 0);
    let sets = typed.map(forms), hits = match(sets), guess = '';
    if (!hits.length) {
      sets = typed.map((w) => (w.length > 3 && !index.plain.some((t) => starts(t, w)) ? index.words.filter((x) => near(w, x)).slice(0, 4) : forms(w)));
      if (sets.every((s) => s.length)) { hits = match(sets); if (hits.length) guess = sets.map((s) => s[0]).join(' '); }
    }
    const score = (i) => { const name = plain(index.list[i].name); return (sets[0]?.some((w) => name.startsWith(w)) ? 0 : sets[0]?.some((w) => starts(name, w)) ? 1 : 2) * 1000 + name.length; };
    return { hits: hits.sort((a, b) => score(a) - score(b)), guess };
  }

  function searchBox(placeholder, pick) {
    const input = el('input', { type: 'text', id: 'seek', placeholder, role: 'combobox', autocomplete: 'off', autocapitalize: 'off', spellcheck: false, 'aria-expanded': 'false', 'aria-controls': 'found', 'aria-label': placeholder, 'aria-autocomplete': 'list' });
    const list = el('ul', { id: 'found', className: 'found', role: 'listbox', 'aria-label': 'Foods', hidden: true });
    let at = -1, rows = [];
    const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); at = -1; };
    const mark = (scroll = true) => rows.forEach((li, i) => { li.setAttribute('aria-selected', String(i === at)); if (i === at) { if (scroll) li.scrollIntoView({ block: 'nearest' }); input.setAttribute('aria-activedescendant', li.id); } });
    const fill = (entries, first = 0) => {
      rows = [];
      list.replaceChildren(...entries.map((x) => {
        if (x.head) return el('li', { className: 'head', role: 'presentation' }, x.head);
        const li = el('li', { role: 'option', id: `hit-${rows.length}`, 'aria-selected': 'false', className: x.go ? 'step' : '' }, el('span', {}, x.name), x.note ? el('small', {}, x.note) : null, x.bar !== undefined ? el('i', { style: `width:${Math.max(1.5, x.bar * 100)}%` }) : null);
        li.onpointerdown = (e) => e.preventDefault();
        li.onclick = () => x.run();
        rows.push(li);
        return li;
      }));
      at = rows.length ? first : -1;
      list.hidden = false;
      list.scrollTop = 0;
      input.setAttribute('aria-expanded', 'true');
      mark(false);
    };
    const choose = (code) => { input.value = ''; close(); pick(code); };
    const foodRows = (index, all, ids, sorted) => {
      const max = Math.max(...ids.map((i) => all[i] ?? 0)), unit = impactOf(state.impact).unit;
      return ids.map((i) => ({ name: index.list[i].name, note: all[i] === null ? '' : amount(all[i], state.impact === 'all' ? 'points' : unit.length > 12 ? '' : unit), bar: sorted && all[i] !== null ? all[i] / max : undefined, run: () => choose(index.list[i].code) }));
    };
    const start = async () => {
      const index = await foods();
      const compare = state.set === 'foods' ? [{ head: 'Popular comparisons' }, ...COMPARE.map(([name, codes]) => ({ name, go: true, run: () => { input.value = ''; close(); app.compare(codes); } }))] : [];
      fill([...compare, { head: 'Or browse, lightest first' }, ...index.groups.map((name, g) => ({ name, note: `${index.list.filter((f) => f.group === g).length}`, go: true, run: () => group(g) }))], -1);
    };
    const group = async (g) => {
      const index = await foods(), kinds = index.kinds.map(([name, of], k) => [name, of, k]).filter(([, of]) => of === g);
      input.focus();
      fill([{ name: '← Back', go: true, run: start }, { head: index.groups[g] }, ...kinds.map(([name, , k]) => ({ name, note: `${index.list.filter((f) => f.kind === k).length}`, go: true, run: () => kind(g, k) }))], 1);
    };
    const kind = async (g, k) => {
      const [index, all] = await Promise.all([foods(), totals(state.impact, state.set === 'foods' ? state.per : 'kilo')]);
      const ids = index.list.map((f, i) => i).filter((i) => index.list[i].kind === k && all[i] !== null).sort((a, b) => all[a] - all[b]);
      fill([{ name: '← Back', go: true, run: () => group(g) }, { head: `${index.kinds[k][0]}, lightest first` }, ...foodRows(index, all, ids, true)], 1);
    };
    input.oninput = async () => {
      const text = input.value.trim();
      if (!text) return start();
      const [index, all] = await Promise.all([foods(), totals(state.impact, state.set === 'foods' ? state.per : 'kilo')]);
      if (input.value.trim() !== text) return;
      const { hits, guess } = searchIn(index, text);
      if (!hits.length) { fill([{ head: `Nothing found for “${text}”. Try one word, in English or French.` }]); return; }
      fill([...(guess ? [{ head: `Did you mean “${guess}”?` }] : []), ...foodRows(index, all, hits.slice(0, 40)), ...(hits.length > 40 ? [{ head: `And ${hits.length - 40} more. Add a word to narrow it down.` }] : [])]);
    };
    input.onfocus = () => { if (list.hidden && !input.value) start(); };
    input.onclick = () => { if (list.hidden) input.oninput(); };
    input.onkeydown = (e) => {
      if (e.key === 'Escape' && !list.hidden) { e.preventDefault(); close(); }
      else if (e.key === 'Enter' && at >= 0 && !list.hidden) { e.preventDefault(); rows[at].click(); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (list.hidden) return input.oninput(); if (rows.length) { at = at < 0 ? (e.key === 'ArrowDown' ? 0 : rows.length - 1) : (at + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length; mark(); } }
    };
    input.onblur = close;
    return el('div', { className: 'seek' }, input, list);
  }

  /* ---------- your own data ---------- */
  function ownBar(wrong) {
    bar.dataset.kind = 'own';
    const files = app.ownFiles, input = el('input', { type: 'file', accept: '.csv,.tsv,.txt,text/csv', multiple: true, id: 'file' });
    const area = el('textarea', { id: 'paste', rows: 4, 'aria-label': 'Paste a table', placeholder: 'Department\tKind\tAmount (tonnes CO2)\nOffice\tHeating\t12\nOffice\tElectricity\t5\nVans\tDiesel\t31' });
    const box = el('div', { className: 'drop' },
      el('label', { htmlFor: 'file' }, 'Choose a CSV file'), input,
      el('button', { type: 'button', className: 'plain', 'aria-expanded': 'false', onclick: (e) => { const p = $('paster'); p.hidden = !p.hidden; e.target.setAttribute('aria-expanded', String(!p.hidden)); if (!p.hidden) area.focus(); } }, 'Paste from a spreadsheet'),
      el('p', {}, files.length ? `In view: ${files.map((f) => f.name).join(', ')}` : 'or drop a file here. One column for each level, amounts last. Emissions, costs, energy: anything that adds up.'),
      files.length ? el('button', { type: 'button', className: 'plain', onclick: () => app.setFiles([]) }, 'Clear') : el('span', { className: 'plain-links' }, 'Try ', el('button', { type: 'button', className: 'plain', onclick: () => app.example() }, 'an example'), ' or read ', el('button', { type: 'button', className: 'plain', onclick: () => $('about-box').showModal() }, 'which files work')),
      wrong ? el('p', { className: 'wrong', role: 'alert' }, wrong) : null,
      el('div', { id: 'paster', className: 'paster', hidden: true }, area, el('button', { type: 'button', className: 'go', onclick: () => { if (area.value.trim()) app.take([{ name: `Table ${files.length + 1}`, text: () => area.value }]); } }, 'Show it')));
    input.onchange = () => app.take([...input.files]);
    box.ondragover = (e) => { e.preventDefault(); box.classList.add('over'); };
    box.ondragleave = () => box.classList.remove('over');
    box.ondrop = (e) => { e.preventDefault(); app.take([...e.dataTransfer.files]); };
    bar.replaceChildren(box);
  }

  return (wrong) => {
    tabs();
    if (state.set === 'foods') foodBar(); else if (state.set === 'meal') mealBar(); else if (state.set === 'own') ownBar(wrong); else classicBar();
  };
}
