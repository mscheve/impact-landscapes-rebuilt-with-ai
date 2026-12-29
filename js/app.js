import { find, path, toTable } from './tree.js';
import { plant, open } from './layout.js';
import { PAPER, drawLandscape, drawHover, project, unproject, swatch, ringMiddle } from './draw.js';
import { colour, weight, THEMES } from './colour.js';
import { sign, SIGNS, draw } from './terrain.js';
import { SETS, IMPACTS, BASES, classic, food, meal, foods, totals, own, explain, impactOf } from './data.js';
import { polygonContains } from '../vendor/voronoi.js';
import { $, el, calm, narrow, say, store } from './page.js';
import { amount, percent, lower, capital, brief, drive, living } from './words.js';
import { bars, MOST, POPULAR, dinner, readMeals, writeMeals } from './choose.js';
import { standing, lighter, spread } from './rank.js';

const LETTERS = 'ABC';
const state = { set: 'chocolate', items: [], meals: dinner(), at: '', detail: 1, impact: 'climate', cut: 'ingredients', per: 'kilo', relative: false, safe: false };
let lands = [];   // the landscapes in view: { id, root, focus, missing, cam, box, reveal, haze }
let active = 0, hover = null, flight = null, ownFiles = [], turn = 0;
const measured = () => state.set === 'foods' || state.set === 'meal'; // the sets that know more than climate
const impact = () => impactOf(measured() ? state.impact : 'climate');
const sideBySide = () => measured() && state.impact === 'all';
const heaviest = () => Math.max(...lands.map((l) => l.root.value));
const reference = () => (state.relative ? Math.max(...lands.map((l) => l.focus.value)) : heaviest());
const themeOf = (n) => { while (n && !n.theme) n = n.parent; return n?.theme; };
const shade = (n) => (themeOf(n) && !state.safe ? THEMES[themeOf(n)].solid : colour(themeOf(n) ? 0.6 : weight(n.value / reference()), themeOf(n) ?? impact().theme, state.safe));
const unitOf = (root) => root.unit;
// Side by side, everything is counted in points. Below a kind of harm there is also the amount in its own unit.
const figure = (n, root, largest) => (n.real ? amount(n.real[0], n.real[1], largest?.real?.[0]) : amount(n.value, unitOf(root), largest?.value));
const most = (nodes) => nodes.filter(Boolean).reduce((a, b) => (b.value > a.value ? b : a));
const per = () => (state.set === 'foods' ? ` ${BASES[state.per].words}` : '');
const labelOf = (n) => (measured() ? brief(n.short) : n.short);
const nameOf = (l) => (measured() ? brief(l.root.short, 44) : l.root.short);

/* ---------- choosing and loading ---------- */
async function show({ keep = false, push = true, wrong } = {}) {
  const mine = ++turn, slow = setTimeout(() => mine === turn && document.body.classList.add('busy'), 180);
  let made;
  try {
    if (state.set === 'foods') {
      const index = await foods();
      state.items = state.items.filter((c) => index.at.has(c));
      if (state.items.some((c) => BASES[state.per].gives(index.list[index.at.get(c)]) === null)) {
        const f = state.items.map((c) => index.list[index.at.get(c)]).find((x) => BASES[state.per].gives(x) === null);
        say(`${brief(f.name)}: too little ${state.per} to count by, or not known. Back to per kilo.`);
        state.per = 'kilo';
      }
      made = await Promise.all(state.items.map(async (c) => [c, await food(c, state.impact, state.cut, state.per)]));
    } else if (state.set === 'meal') {
      const index = await foods();
      for (const m of state.meals) m.parts = m.parts.filter(([c]) => index.at.has(c));
      made = (await Promise.all(state.meals.map(async (m, i) => [`meal ${i}`, m.parts.length ? await meal(m, state.impact) : null])));
    } else if (state.set === 'own') made = ownFiles.map((f) => [f.name, f.root]);
    else made = await Promise.all(state.items.map(async (i) => [i, await classic(SETS[state.set].items.find((x) => x.id === i))]));
  } catch (e) {
    if (mine === turn) { document.body.classList.remove('busy'); $('story').textContent = navigator.onLine === false ? 'You seem to be offline. Try again when you have a connection.' : `This landscape could not be loaded. ${e.message}`; }
    return;
  } finally { clearTimeout(slow); }
  if (mine !== turn) return;
  document.body.classList.remove('busy');
  const roots = made.map(([, r]) => r).filter((r) => r?.value > 0), max = Math.max(...roots.map((r) => r.value));
  const before = new Map(lands.map((l) => [l.id, l])), first = !lands.length;
  lands = made.map(([id, root], i) => (root?.value > 0 ? { id, i, root } : null)).filter(Boolean).map(({ id, i, root }) => {
    plant(root, Math.sqrt(root.value / max));
    const old = before.get(id), l = { id, i, root, focus: root, missing: false, reveal: new Map(), haze: [], cam: null, box: null };
    if (old?.cam && old.box && !old.focus.depth) { const k = (old.cam.k * old.root.box[2]) / root.box[2]; l.cam = { x: 0, y: (old.cam.y * old.cam.k) / k, k }; l.box = old.box; }
    else if (first || !before.size || !old) l.fresh = true;
    return l;
  });
  if (state.set !== 'meal') active = Math.max(0, Math.min(active, lands.length - 1));
  if (!keep) state.at = '';
  hover = null;
  document.body.classList.toggle('empty', !lands.length);
  controls(wrong);
  heads();
  ramp();
  size();
  goTo(state.at, { fly: !state.at, push, travel: false });
}
/** The landscape that is being read. While editing meals an empty one has no landscape. */
const current = () => (state.set === 'meal' ? lands.find((l) => l.i === active) ?? lands[0] : lands[active]);

/* ---------- flying ---------- */
const boxes = () => {
  const { clientWidth: w, clientHeight: h } = $('stage'), gap = 10;
  if (narrow.matches) return lands.map((l) => (l === current() ? { x: 0, y: 0, w, h } : null));
  const each = (w - gap * (lands.length - 1)) / Math.max(1, lands.length);
  return lands.map((_, i) => ({ x: i * (each + gap), y: 0, w: each, h }));
};
const fit = (node, box) => {
  const [x0, y0, x1, y1] = node.depth ? node.box : [-1, -1, 1, 1], pad = node.depth ? 0.84 : 0.9;
  return Math.min((box.w * pad) / (x1 - x0), (box.h * pad - (node.depth ? 0 : 14)) / (y1 - y0));
};
function targets(all = boxes()) {
  const some = all.find(Boolean);
  const together = Math.min(...lands.map((l, i) => (l.missing ? Infinity : fit(l.focus, all[i] ?? some))));
  return lands.map((l, i) => {
    const [x0, y0, x1, y1] = l.focus.box;
    return { x: (x0 + x1) / 2, y: l.focus.depth ? (y0 + y1) / 2 : ringMiddle(l.root), k: l.missing ? fit(l.focus, all[i] ?? some) : together };
  });
}
// The smooth path of Van Wijk and Nuij: out a little, across, and in again.
function route(a, b, view) {
  const w0 = view / a.k, w1 = view / b.k, dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy, rho = 1.3, r2 = rho * rho;
  if (d2 < 1e-14) {
    const S = Math.log(w1 / w0) / rho;
    return { length: Math.abs(S), at: (t) => ({ x: a.x + t * dx, y: a.y + t * dy, k: view / (w0 * Math.exp(rho * t * S)) }) };
  }
  const d1 = Math.sqrt(d2), b0 = (w1 * w1 - w0 * w0 + r2 * r2 * d2) / (2 * w0 * r2 * d1), b1 = (w1 * w1 - w0 * w0 - r2 * r2 * d2) / (2 * w1 * r2 * d1);
  const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0), r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1), S = (r1 - r0) / rho;
  return {
    length: Math.abs(S),
    at: (t) => {
      const s = t * S, c = Math.cosh(r0), u = (w0 / (r2 * d1)) * (c * Math.tanh(rho * s + r0) - Math.sinh(r0));
      return { x: a.x + u * dx, y: a.y + u * dy, k: (view * Math.cosh(rho * s + r0)) / (w0 * c) };
    },
  };
}
const within = (n, top) => { while (n && n.depth > top.depth) n = n.parent; return n === top; };
const isOpen = (n, focus) => within(focus, n) || (within(n, focus) && n.depth < focus.depth + state.detail);

/** fly: move there instead of being there. travel: the person went somewhere, so the back button should lead back. */
function goTo(key, { fly = true, push = true, travel = true } = {}) {
  if (!lands.length) { cancelAnimationFrame(flight); flight = null; state.at = ''; paint(); panel(); legend(); roadmap(); remember(push, travel); return; }
  const before = lands.map((l) => l.focus);
  if (!lands.some((l) => { const n = find(l.root, key); return n && (n.children.length || !n.depth); })) key = nearest(key);
  state.at = key;
  for (const l of lands) {
    let k = key, node = find(l.root, k);
    while (!node || (!node.children.length && node.depth)) { k = k.slice(0, k.lastIndexOf('/')); node = find(l.root, k); }
    l.missing = k !== key;
    l.focus = node;
    const openAll = (n) => { if (n.children.length && isOpen(n, node)) { open(n); n.children.forEach(openAll); } };
    path(node).forEach(open);
    openAll(node);
  }
  if (current().missing && state.set !== 'meal') active = lands.findIndex((l) => !l.missing);
  const goals = boxes(), to = targets(goals), jump = !fly || calm.matches;
  let start = null;
  lands.forEach((l, i) => {
    if (l.fresh) { l.cam = { ...to[i], k: to[i].k * 0.72 }; l.box = goals[i]; l.fresh = false; }
    l.cam ??= to[i];
    l.goal = goals[i];
    l.start = narrow.matches ? goals[i] : l.box ?? goals[i];
    l.way = route(l.cam, to[i], Math.min(goals.find(Boolean).w, goals.find(Boolean).h));
    const fades = new Map(), collect = (n) => {
      if (!n.open) return;
      const now = l.reveal.get(n) ?? (n.depth ? 0 : 1), goal = isOpen(n, l.focus) ? 1 : 0;
      if (now || goal) fades.set(n, [now, goal]);
      n.children.forEach(collect);
    };
    collect(l.root);
    l.fades = fades;
    l.hazes = [...new Set([before[i], l.focus])].filter((n) => n.depth).map((n) => [n, l.haze.find((h) => h[0] === n)?.[1] ?? 0, n === l.focus ? 1 : 0]);
    l.k0 = l.cam.k;
    l.gray0 = l.gray ?? 0;
  });
  const moves = lands.some((l) => l.start && l.goal && Math.abs(l.start.x - l.goal.x) + Math.abs(l.start.w - l.goal.w) > 2);
  const time = jump ? 0 : Math.min(1500, (moves ? 520 : 420) + 560 * Math.max(...lands.map((l) => l.way.length)));
  hover = null;
  tip();
  const step = (now) => {
    start ??= now;
    const t = time ? Math.min(1, (now - start) / time) : 1, e = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2, mix = (a, b) => a + (b - a) * e;
    lands.forEach((l, i) => {
      l.cam = t === 1 ? to[i] : l.way.at(e);
      l.box = l.goal && l.start ? { x: mix(l.start.x, l.goal.x), y: 0, w: mix(l.start.w, l.goal.w), h: l.goal.h } : l.goal;
      l.reveal = new Map([...l.fades].map(([n, [a, b]]) => [n, mix(a, b)]));
      l.haze = l.hazes.map(([n, a, b]) => [n, mix(a, b)]);
      l.gray = mix(l.gray0, l.missing ? 1 : 0);
      l.weave = t === 1 ? null : [[l.k0, 1 - e], [to[i].k, e]];
    });
    flight = t < 1 ? requestAnimationFrame(step) : null;
    frame(true);
    if (!flight) legend();
  };
  cancelAnimationFrame(flight);
  jump ? step(0) : (flight = requestAnimationFrame(step));
  remember(push, travel);
  heads(); panel(); roadmap();
}
const nearest = (key) => { while (key) { key = key.slice(0, key.lastIndexOf('/')); if (lands.some((l) => find(l.root, key)?.children.length)) return key; } return ''; };

/* ---------- painting ---------- */
const canvas = $('land'), g = canvas.getContext('2d'), still = document.createElement('canvas');
let waiting = false, fresh = false;
/** Redraws on the next frame. Without `all` only what is pointed at has changed, and the landscape itself is kept. */
const paint = (all = true) => { fresh ||= all; if (!waiting) { waiting = true; requestAnimationFrame(() => { waiting = false; const f = fresh; fresh = false; if (!flight) frame(f); }); } };
function size() {
  const { clientWidth: w, clientHeight: h } = $('stage'), d = Math.min(2, devicePixelRatio || 1);
  if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); }
  g.density = d;
}
/** The step that was chosen, for the products that do not have it. */
const wanted = () => lands.find((l) => !l.missing)?.focus.short ?? 'such step';
const viewOf = (l, box = l.box) => ({
  root: l.root, focus: l.focus, cam: l.cam, box, safe: state.safe, theme: impact().theme, reference: reference(), haze: l.haze, weave: l.weave, gray: l.gray,
  note: l.missing ? `No ${lower(brief(wanted(), 30))}` : '',
  reveal: (n) => l.reveal.get(n) ?? 0,
  label: (n) => ({ name: labelOf(n), share: percent(n.value / l.focus.value) }),
});
function frame(all) {
  const d = g.density ?? 1;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, canvas.width, canvas.height);
  if (all || still.width !== canvas.width || still.height !== canvas.height) {
    g.setTransform(d, 0, 0, d, 0, 0);
    for (const l of lands) if (l.box && l.cam) l.shown = drawLandscape(g, viewOf(l));
    if (!flight) { still.width = canvas.width; still.height = canvas.height; still.getContext('2d').drawImage(canvas, 0, 0); }
  } else g.drawImage(still, 0, 0);
  if (hover && !flight) { g.setTransform(d, 0, 0, d, 0, 0); for (const l of lands) if (l.box && l.cam) drawHover(g, l === hover.land ? hover.node : find(l.root, hover.node.key), l.cam, l.box); }
}

/* ---------- pointing ---------- */
function under(ev) {
  const r = canvas.getBoundingClientRect(), p = [ev.clientX - r.left, ev.clientY - r.top];
  const l = lands.find(({ box: b }) => b && p[0] >= b.x && p[0] <= b.x + b.w && p[1] >= b.y && p[1] <= b.y + b.h);
  if (!l?.shown) return null;
  const q = unproject(l.cam, l.box, p), node = l.shown.find((n) => polygonContains(n.polygon, q));
  if (node) return { land: l, node, inside: within(node, l.focus) && node !== l.focus, p };
  return !l.focus.depth && l.root.box[2] < 0.995 && Math.hypot(q[0], q[1] - ringMiddle(l.root)) < 1 ? { land: l, ring: true, p } : null;
}
function tip(hit) {
  const t = $('tip');
  t.hidden = !hit || !hit.p;
  if (t.hidden) return;
  const { node, land, p } = hit, w = $('stage').clientWidth, h = $('stage').clientHeight, line = (...x) => el('span', {}, ...x);
  if (hit.ring) {
    const top = most(lands.map((l) => l.root)), less = top.value - land.root.value;
    t.replaceChildren(el('strong', {}, `${percent(1 - land.root.value / top.value)} less`), `${amount(less, unitOf(land.root), top.value)} less than ${brief(top.short, 40)}`, line('The dashed ring has the size of the heaviest one.'));
  } else {
    const words = explain(node), others = lands.length > 1 ? lands.map((l) => find(l.root, node.key)) : [], shown = others.filter(Boolean).length > 1;
    t.replaceChildren(el('strong', {}, node.short),
      ...(shown ? others.map((n, i) => n && el('span', { className: 'versus' }, el('b', {}, LETTERS[lands[i].i ?? i]), figure(n, lands[i].root, most(others)))).filter(Boolean) : [figure(node, land.root)]),
      line(`${percent(node.value / land.root.value)} of ${lands.length > 1 ? 'this product' : 'the whole'}`),
      ...(words ? [line(words)] : []), ...(node.place ? [line(`Place: ${node.place}`)] : []),
      ...(!words && node.name.length > node.short.length + 6 && !node.kind ? [line(`In the data: ${node.name}`)] : []),
      el('span', { className: 'do' }, !hit.inside ? 'Click to fly back' : node.children.length ? `Click to see the ${node.children.length} parts inside` : 'This is as deep as it goes'));
  }
  t.style.left = `${Math.max(4, Math.min(w - t.offsetWidth - 4, p[0] + 16))}px`;
  t.style.top = `${p[1] + 22 + t.offsetHeight > h ? Math.max(4, p[1] - t.offsetHeight - 14) : p[1] + 22}px`;
}
canvas.addEventListener('pointermove', (ev) => {
  if (ev.pointerType === 'touch' || flight) return;
  const hit = under(ev), node = hit?.inside ? hit.node : null;
  canvas.style.cursor = hit?.node && (!hit.inside || hit.node.children.length) ? 'pointer' : 'default';
  if (node !== (hover?.node ?? null)) { hover = node ? hit : null; paint(false); lit(node); }
  tip(hit);
});
canvas.addEventListener('pointerleave', () => { if (hover) { hover = null; paint(false); } tip(); lit(); });
canvas.addEventListener('click', (ev) => {
  const hit = under(ev), l = hit?.land;
  if (!hit || hit.ring) { if (hit?.ring) return tip(hit); return up(); }
  if (state.set !== 'meal') active = lands.indexOf(l); else if (l.i !== active) { active = l.i; controls(); }
  if (!hit.inside) return up();
  let node = hit.node;
  while (node.depth > l.focus.depth + 1) node = node.parent;
  if (node.children.length) goTo(node.key);
  else { hover = hit; tip(hit); paint(false); heads(); panel(node.key); }
});
const up = () => { if (state.at) goTo(state.at.slice(0, state.at.lastIndexOf('/'))); };
addEventListener('keydown', (ev) => {
  if (ev.key !== 'Escape' || ev.defaultPrevented || document.querySelector('dialog[open]') || /^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName)) return;
  if (!$('caption').hidden) endTour(); else up();
});

/* ---------- the words around it ---------- */
function heads() {
  const shown = lands.filter((l) => !l.missing), top = shown.length ? most(shown.map((l) => l.focus)) : null, many = lands.length > 1;
  $('heads').replaceChildren(...lands.map((l, i) => {
    const less = top ? 1 - l.focus.value / top.value : 0, step = state.at && !l.missing ? labelOf(l.focus) : null;
    const line = l.missing ? [`No ${lower(brief(wanted(), 34))} in this one`]
      : [step ? `${step}: ` : null, el('b', {}, figure(l.focus, l.root, top)), many ? (less < 0.005 ? (shown.length > 1 ? ', the most' : '') : `, ${percent(less)} less`) : null];
    const off = state.set === 'foods' ? el('button', { type: 'button', className: 'off', 'aria-label': `Remove ${l.root.short}`, onclick: () => { toggle(l.id); $('seek')?.focus(); } }, '×') : null;
    const inner = [el('h2', { title: l.root.short }, many ? el('span', { className: 'tag' }, LETTERS[l.i]) : null, nameOf(l), narrow.matches && many ? null : off), el('p', {}, ...line)];
    if (!narrow.matches || !many) return el('div', { className: l.missing ? 'out' : '' }, ...inner);
    // on a phone one landscape is in view, so the others get a small one of their own, at the same scale
    const c = el('canvas', { width: 120, height: 120, 'aria-hidden': 'true' }), x = c.getContext('2d');
    x.scale(2, 2);
    if (l.root.open) drawLandscape(x, { ...viewOf(l, { x: 0, y: 0, w: 60, h: 60 }), focus: l.root, cam: { x: 0, y: 0, k: 27 }, label: null, haze: [], weave: null, gray: l.missing ? 1 : 0, reveal: (n) => (n === l.root ? 1 : 0) });
    return el('div', { className: 'card' }, el('button', { type: 'button', className: l.missing ? 'out' : '', 'aria-pressed': String(l === current()), onclick: () => { active = state.set === 'meal' ? l.i : i; if (state.set === 'meal') controls(); goTo(state.at, { fly: false, travel: false }); } }, c, el('span', {}, ...inner)), off);
  }));
}

const listOf = (words) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);
// the same step can occur more than once, and then the sum is what counts
const sums = (n) => { const m = new Map(); for (const c of n.children) m.set(c.base, [...(m.get(c.base) ?? []), c]); return new Map([...m].map(([k, v]) => [k, { nodes: v, value: v.reduce((s, c) => s + c.value, 0) }])); };

function gap() { // what makes the difference between the heaviest and the lightest in view
  const shown = lands.filter((l) => !l.missing).sort((a, b) => b.focus.value - a.focus.value);
  if (shown.length < 2) return '';
  const [a, b] = [shown[0], shown.at(-1)], total = a.focus.value - b.focus.value;
  if (total < a.focus.value * 0.03) return `${listOf(shown.map((l) => LETTERS[l.i]))} weigh about the same.`;
  const low = sums(b.focus), [name, d] = [...sums(a.focus)].map(([k, v]) => [k, v.value - (low.get(k)?.value ?? 0)]).sort((x, y) => y[1] - x[1])[0];
  return `${LETTERS[b.i]} weighs ${percent(total / a.focus.value)} less than ${LETTERS[a.i]}. ${d / total > 0.95 ? 'The difference is' : d / total > 0.5 ? 'Most of the difference is' : 'The largest difference is'} ${lower(brief(name, 40))}.`;
}

const FEW = 5;
function panel(openKey) {
  const l = current(), none = !l || (state.set === 'meal' && l.i !== active);
  $('takeaway').hidden = none;
  extras(none ? null : l);
  if (none) {
    $('rows').replaceChildren(); $('rest').hidden = true; $('about').textContent = ''; $('gap').textContent = ''; $('drive').textContent = '';
    $('story').textContent = state.set === 'own' ? 'Your landscape appears here as soon as you add a table. It stays on your own computer.'
      : state.set === 'meal' ? 'Add what is on your plate and the landscape grows as you go.' : 'Search for a food, or pick one of the popular comparisons in the search box.';
    return;
  }
  const f = l.focus, many = lands.length > 1;
  const [first, same] = [...sums(f)].sort((a, b) => b[1].value - a[1].value)[0], share = same.value / f.value;
  const thing = many ? nameOf(l) : SETS[state.set]?.thing ?? nameOf(l);
  const lead = f.depth ? `${labelOf(f)}: ${percent(f.value / l.root.value)} of the whole. ` : `${capital(thing)}: ${figure(f, l.root)}${per()}. `;
  const steps = same.nodes.length > 1 ? `, in ${same.nodes.length} separate steps` : '';
  $('story').textContent = lead + (f.children.length === 1 ? `All of it is ${lower(brief(first, 50))}.`
    : `${share > 0.9 ? 'Nearly all' : share > 0.5 ? 'More than half' : 'The largest part'} is ${lower(brief(first, 50))}: ${percent(share)}${steps}.`);
  $('gap').textContent = gap();
  const it = many ? LETTERS[l.i] : 'That';
  $('drive').textContent = sideBySide() ? living(f.value, it) : impact().id === 'climate' && unitOf(l.root) === 'kg CO₂e' ? drive(f.value, it) : '';

  const groups = new Map();
  lands.forEach((x, i) => !x.missing && x.focus.children.forEach((c) => { if (!groups.has(c.key)) groups.set(c.key, []); groups.get(c.key)[i] = c; }));
  const sorted = [...groups].map(([key, ns]) => [key, ns, most(ns)]).sort((a, b) => b[2].value - a[2].value), top = sorted[0][2];
  $('rows').replaceChildren(...sorted.map(([key, ns, some]) => {
    const deeper = ns.some((n) => n?.children.length), words = explain(some), mark = sign(some);
    const lines = lands.map((x, i) => (!ns[i] ? null : el('span', { className: `bar${many ? ' many' : ''}` },
      many ? el('em', {}, LETTERS[x.i]) : null,
      el('span', { className: 'fill', style: `width:${(ns[i].value / top.value) * 100}%;background:${shade(ns[i])}` }),
      el('span', { title: ns[i].real?.[1] ?? '' }, ns[i].real && ns[i].real[1].length > 12 ? percent(ns[i].value / x.focus.value) : figure(ns[i], x.root, ns[i].real ? some : top).replace(unitOf(x.root).length > 12 ? unitOf(x.root) : '\u0000', '')))));
    const extra = el('span', { className: 'more', hidden: openKey !== key }, [words, some.name !== some.short && !some.kind ? `In the data: ${some.name}.` : '', some.place ? `Place: ${some.place}.` : ''].filter(Boolean).join(' ') || 'This is as deep as the data goes.');
    const b = el('button', { type: 'button', data: { key }, onclick: () => { if (deeper) goTo(key); else { extra.hidden = !extra.hidden; b.setAttribute('aria-expanded', String(!extra.hidden)); } } },
      el('span', { className: 'name' }, el('span', {}, mark ? picture(mark) : null, some.kind === 'food' ? brief(some.short, 44) : some.short), deeper ? el('i', { 'aria-hidden': 'true' }, '›') : null), ...lines, extra);
    if (!deeper) b.setAttribute('aria-expanded', String(openKey === key));
    const point = () => { hover = { land: lands[ns.indexOf(some)], node: some }; paint(false); }, leave = () => { hover = null; paint(false); };
    Object.assign(b, { onpointerenter: point, onpointerleave: leave, onfocus: point, onblur: leave });
    return el('li', {}, b);
  }));
  // the first few tell the story, the rest is one click away
  const items = [...$('rows').children], hide = (yes) => { items.slice(FEW).forEach((li) => { li.hidden = yes; }); $('rest').hidden = !yes; };
  $('rest').textContent = `Show ${items.length - FEW} smaller ones`;
  $('rest').onclick = () => { hide(false); items[FEW].firstChild.focus(); };
  hide(items.length > FEW + 1 && !items.slice(FEW).some((li) => li.firstChild.dataset.key === openKey));
  // bars can only be compared if every figure beside them gets the same room
  $('rows').style.setProperty('--figure', `${Math.max(...[...$('rows').querySelectorAll('.bar > span:last-child')].map((x) => x.textContent.length)) * 0.58}em`);
  $('about').textContent = aboutText(l);
}
function aboutText(l) {
  if (state.set === 'own') return 'Your table is only read by this page. It is not sent anywhere.';
  if (!measured()) return SETS[state.set].about;
  if (sideBySide()) {
    const f = l.focus;
    if (f.harm) return `${f.about} Counted in ${f.real[1]}.`;
    return f.depth ? '' : 'Only climate change is counted in CO₂. Water, land and the others each have a unit of their own. Points put them side by side.';
  }
  const x = impact(), known = state.set === 'foods' && state.cut === 'ingredients' && lands.some((y) => !y.root.children.some((c) => c.kind === 'ingredient'));
  return `${x.about} Counted from farm to fork, for food as sold in France.${known ? ' Not every food has a known recipe. Those show the journey instead.' : ''}`;
}

/* ---------- where a food stands, and what weighs less ---------- */
let asked = 0;
async function extras(l) {
  const box = $('extras'), mine = ++asked;
  $('more').hidden = !l || state.set !== 'foods' || !!state.at;
  if ($('more').hidden || !$('more').open) { box.replaceChildren(); return; }
  const [index, all] = await Promise.all([foods(), totals(state.impact, state.per)]);
  if (mine !== asked) return;
  const i = index.at.get(l.id), f = index.list[i], { less, count } = standing(all, i), s = spread(all), high = Math.max(...s.bins);
  const kin = standing(all, i, (j) => index.list[j].kind === f.kind), kind = lower(index.kinds[f.kind][0]);
  const better = lighter(index.list, index.kinds, all, i);
  const strip = el('div', { className: 'strip', role: 'img', 'aria-label': `Heavier than ${percent(less)} of all foods` },
    el('div', { className: 'hills' }, ...s.bins.map((n, b) => el('i', { style: `height:${Math.max(n ? 4 : 0, (n / high) * 100)}%;background:${colour((b + 0.5) / s.bins.length, sideBySide() ? 'climate' : impact().theme, state.safe)}` }))),
    ...lands.map((x) => el('b', { className: x === l ? 'on' : '', style: `left:${s.at(all[index.at.get(x.id)]) * 100}%` }, lands.length > 1 ? LETTERS[x.i] : '')));
  box.replaceChildren(
    el('h3', {}, 'Among all foods'), strip, el('p', { className: 'ends' }, el('span', {}, 'lightest'), el('span', {}, 'heaviest')),
    el('p', {}, `Heavier than ${percent(less)} of ${count.toLocaleString('en')} foods${kin.count > 5 ? `, and than ${percent(kin.less)} of ${kin.count} in “${kind}”` : ''}.`),
    ...(better.length ? [el('h3', {}, 'Close to it, but lighter'), el('ul', { className: 'swaps' }, ...better.map((x) => el('li', {}, el('button', { type: 'button', title: x.food.name, onclick: () => add(x.food.code) }, el('span', {}, brief(x.food.name, 40)), el('b', {}, `${percent(x.less)} less`)))))] : []),
    el('p', { className: 'quality' }, `How sure is this? The data scores ${f.quality.toFixed(1)} on a scale from 1, very good, to 5, very poor.${f.quality > 3 ? ' Above 3, take the figure as a rough guess.' : ''}`));
}

$('more').ontoggle = () => { if ($('more').open) extras(current()); };

const pictures = new Map();
/** A small drawing, the same as the one that stands on the land. */
function picture(name, ground) {
  const key = `${name}/${ground}/${state.safe}`;
  if (!pictures.has(key)) {
    const c = el('canvas', { width: 52, height: 52 }), x = c.getContext('2d');
    x.beginPath(); x.roundRect?.(1, 1, 50, 50, 9); if (!x.roundRect) x.rect(1, 1, 50, 50); x.clip();
    if (ground) { x.scale(2, 2); swatch(x, ground, 26, state.safe); } else { x.fillStyle = '#d5d98f'; x.fillRect(0, 0, 52, 52); draw(x, name, 26, 26, name === 'animal' ? 26 : 21, { seed: 5 }); }
    pictures.set(key, c.toDataURL());
  }
  return el('img', { src: pictures.get(key), alt: '', width: 22, height: 22 });
}
/** Only explains what is in view. */
function legend() {
  const side = sideBySide(), items = [], shown = lands.filter((l) => l.box).flatMap((l) => (l.shown ?? []).filter((n) => within(n, l.focus)));
  $('scale').hidden = side;
  $('stretch').hidden = side;
  if (side) for (const [, t] of Object.entries(THEMES)) items.push([picture(t.ground, Object.keys(THEMES).find((k) => THEMES[k] === t)), t.name]);
  const seen = new Map();
  for (const n of shown) { const s = sign(n); if (s && n.area * 1e5 > 20) seen.set(s, (seen.get(s) ?? 0) + n.area); }
  for (const [s] of [...seen].sort((a, b) => b[1] - a[1]).slice(0, side ? 3 : 6)) items.push([picture(s), SIGNS[s]]);
  $('key').replaceChildren(...items.map(([img, name]) => el('li', {}, img, name)));
  const what = state.set === 'own' ? 'Share' : `${impact().name}, as a share`;
  $('scale-what').textContent = `${what} of ${state.relative ? 'the part in view' : lands.length > 1 ? 'the heaviest one' : 'the whole'}`;
}
function ramp() {
  const c = $('ramp').getContext('2d'), t = impact().theme;
  for (let x = 0; x < 640; x++) { c.fillStyle = colour(x / 639, t, state.safe); c.fillRect(x, 0, 1, 36); }
}
const lit = (node) => document.querySelectorAll('.rows button').forEach((b) => b.classList.toggle('lit', !!node && (node.key === b.dataset.key || node.key.startsWith(`${b.dataset.key}/`))));

/** Where you are, as the numbered circles of 2022: the steps you took carry a name, the ones below are layers you can switch on. */
function roadmap() {
  const box = $('route');
  if (!lands.length) { box.replaceChildren(); return; }
  const inside = lands.filter((l) => !l.missing).reduce((a, b) => (a && a.focus.height >= b.focus.height ? a : b), null) ?? current();
  const trail = path(inside.focus), deepest = Math.max(1, inside.focus.height), now = Math.min(state.detail, deepest), had = box.contains(document.activeElement);
  const whole = { meal: 'Whole meal', own: 'Everything' }[state.set] ?? 'Whole product';
  const steps = trail.map((n, i) => {
    const here = i === trail.length - 1;
    return el('li', { className: `named${here ? ' here' : ''}` }, el('button', { type: 'button', 'aria-current': here ? 'location' : null, title: here ? 'You are here' : `Back to ${i ? n.short : lower(whole)}`, onclick: () => (here ? null : goTo(n.key)) },
      el('i', { 'aria-hidden': 'true' }, i ? String(i) : '◉'), el('span', {}, i ? brief(n.short, 34) : whole)));
  });
  steps.push(el('li', { className: 'deeper' }, 'Layers in view'));
  for (let k = 1; k <= deepest; k++) steps.push(el('li', { className: k <= now ? 'shown' : '' }, el('button', { type: 'button', data: { layer: k }, 'aria-pressed': String(k <= now), 'aria-label': `Show ${k === 1 ? 'one layer' : `${k} layers`} deeper`, title: k === 1 ? 'One layer of fields' : `Show ${k} layers of fields at once`, onclick: () => { state.detail = k; goTo(state.at, { travel: false }); } }, el('i', {}, String(trail.length - 1 + k)))));
  box.replaceChildren(el('ol', {}, ...steps));
  const at = box.querySelector('.here');
  if (had) (box.querySelector(`[data-layer="${now}"]`) ?? at.firstChild).focus({ preventScroll: true });
  box.scrollLeft = at.offsetLeft + at.offsetWidth + 58 - box.clientWidth; // on a phone: this step, and as much as fits of the way here
}
$('gear').onclick = () => { const open = $('options').hidden; $('options').hidden = !open; $('gear').setAttribute('aria-expanded', String(open)); };
const closeOptions = () => { if ($('options').hidden) return false; $('options').hidden = true; $('gear').setAttribute('aria-expanded', 'false'); return true; };
addEventListener('pointerdown', (e) => { if (!e.target.closest('.settings')) closeOptions(); });
$('options').addEventListener('keydown', (e) => { if (e.key === 'Escape' && closeOptions()) { e.preventDefault(); e.stopPropagation(); $('gear').focus(); } });
$('relative').onchange = (e) => { state.relative = e.target.checked; paint(); panel(); legend(); };
$('safe').onchange = (e) => { state.safe = e.target.checked; ramp(); paint(); heads(); panel(); legend(); remember(false); };

/* ---------- choosing ---------- */
function choose(set) {
  if (state.set === set && (lands.length || set === 'own')) return;
  const stay = measured() && (set === 'foods' || set === 'meal') && !['all', 'climate'].includes(state.impact);
  Object.assign(state, { set, at: '', detail: 1 });
  if (!stay) state.impact = set === 'foods' ? 'all' : 'climate';
  active = 0;
  state.items = set === 'foods' ? [...POPULAR] : SETS[set] ? [...SETS[set].start] : [];
  show();
}
function toggle(id) {
  const i = state.items.indexOf(id);
  if (i >= 0) { if (state.items.length === 1 && state.set !== 'foods') return; state.items.splice(i, 1); }
  else { if (state.items.length >= MOST) return; state.items.push(id); }
  const order = SETS[state.set]?.items.map((x) => x.id);
  if (order) state.items.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  show({ keep: true });
}
async function add(code) {
  if (state.items.includes(code)) return say('That one is already in view.');
  if (state.items.length >= MOST) { const out = state.items.pop(), index = await foods(); say(`Took the place of ${brief(index.list[index.at.get(out)].name)}.`); }
  state.items.push(code);
  active = state.items.length - 1;
  show({ keep: true });
}
async function take(files) {
  const errors = [];
  for (const f of files.slice(0, MOST)) {
    const name = f.name.replace(/\.(csv|tsv|txt)$/i, '');
    try { const text = typeof f.text === 'function' ? await f.text() : f.text; ownFiles = [...ownFiles.filter((x) => x.name !== name), { name, text, root: own(text, name) }].slice(-MOST); }
    catch (e) { errors.push(`${f.name}: ${e.message}`); }
  }
  if (files.length > MOST) errors.push(`Only the first ${MOST} files were read.`);
  keepOwn();
  await show({ wrong: errors.join(' ') });
}
const keepOwn = () => store(() => sessionStorage, 'own', JSON.stringify(ownFiles.map(({ name, text }) => ({ name, text }))));
const controls = bars({
  state, show, choose, toggle, add, take,
  get active() { return active; }, get ownFiles() { return ownFiles; },
  setActive: (i) => { active = i; },
  setFiles: (files) => { ownFiles = files; keepOwn(); show(); },
  compare: (codes) => { state.items = [...codes]; active = 0; show(); },
  example: async () => { const r = await fetch('data/example-bakery.csv'); take([{ name: 'A bakery (made-up figures)', text: await r.text() }]); },
});
for (const type of ['dragover', 'drop']) addEventListener(type, (e) => { if (state.set === 'own') e.preventDefault(); });

/* ---------- address, link, image, table ---------- */
let shown;
/** Another subject or another place is a step the back button can undo; a finer setting is not. */
function remember(push, travel) {
  const subject = JSON.stringify([state.set, state.set !== 'meal' && state.items, measured() && state.impact, state.set === 'foods' && [state.cut, state.per]]);
  push &&= travel || subject !== shown;
  shown = subject;
  const q = new URLSearchParams({ set: state.set });
  if (SETS[state.set] || state.set === 'foods') q.set('items', state.items.join(','));
  if (state.set === 'meal') { q.set('meals', writeMeals(state.meals)); store(() => localStorage, 'meals', q.get('meals')); }
  if (measured()) q.set('impact', state.impact);
  if (state.set === 'foods') { q.set('cut', state.cut); q.set('per', state.per); }
  if (state.at) q.set('at', state.at);
  if (state.detail > 1) q.set('layers', state.detail);
  if (state.safe) q.set('safe', 1);
  const url = `#${q}`;
  if (url !== location.hash) history[push ? 'pushState' : 'replaceState'](null, '', url);
}
function recall() {
  const q = new URLSearchParams(location.hash.slice(1)), set = q.get('set');
  state.set = SETS[set] || ['foods', 'meal', 'own'].includes(set) ? set : 'foods';
  const wanted = [...new Set((q.get('items') ?? '').split(',').filter(Boolean))].slice(0, MOST);
  state.items = SETS[state.set] ? wanted.filter((i) => SETS[state.set].items.some((x) => x.id === i)) : wanted.filter((c) => /^[\w-]+$/.test(c));
  if (!state.items.length && !['own', 'meal'].includes(state.set) && !(state.set === 'foods' && q.has('items'))) state.items = SETS[state.set] ? [...SETS[state.set].start] : [...POPULAR];
  const meals = q.get('meals') ?? store(() => localStorage, 'meals');
  if (meals) state.meals = readMeals(meals);
  state.impact = q.get('impact') === 'all' || IMPACTS.some((x) => x.id === q.get('impact')) ? q.get('impact') : state.set === 'foods' ? 'all' : 'climate';
  state.cut = q.get('cut') === 'journey' ? 'journey' : 'ingredients';
  state.per = BASES[q.get('per')] ? q.get('per') : 'kilo';
  state.at = q.get('at') ?? '';
  state.detail = Math.max(1, Math.min(20, Math.floor(Number(q.get('layers'))) || 1));
  state.safe = q.get('safe') === '1';
  $('safe').checked = state.safe;
  active = Math.max(0, Math.min(active, (state.set === 'meal' ? state.meals.length : MOST) - 1));
}
const view = () => JSON.stringify([state.set, state.items, state.set === 'meal' && state.meals, measured() && state.impact, state.cut, state.per]);
addEventListener('popstate', () => {
  const old = view();
  recall();
  ramp();
  if (old === view() && lands.length) goTo(state.at, { push: false, travel: false });
  else show({ keep: true, push: false });
});
async function share() {
  if (state.set === 'own') return say('Your own data stays with you, so there is no link to it. Save the image instead.');
  if (navigator.share && narrow.matches) { try { await navigator.share({ title: 'Impact Landscapes', url: location.href }); } catch { /* changed their mind */ } return; }
  try { await navigator.clipboard.writeText(location.href); say('Link copied. It opens on exactly this view.'); } catch { say('Copy the address of this page to share this view.'); }
}
const download = (blob, name) => { const a = el('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
const fileName = (s) => s.normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 50) || 'landscape';
function saveImage() {
  if (!lands.length) return say('There is nothing in view yet.');
  const w = 1600, each = (w - 80) / lands.length, h = Math.round(Math.min(1000, each * 0.95 + 270)), low = h - 1000, c = el('canvas', { width: w * 2, height: h * 2 }), x = c.getContext('2d');
  x.scale(2, 2); x.density = 2;
  x.fillStyle = PAPER; x.fillRect(0, 0, w, h);
  const font = (heavy, s) => { x.font = `${heavy} ${s}px "Work Sans Variable", system-ui, sans-serif`; };
  const all = lands.map((_, i) => ({ x: 40 + i * each + 10, y: 124, w: each - 20, h: 730 + low })), cams = targets(all), top = most(lands.map((l) => l.focus));
  lands.forEach((l, i) => {
    const box = all[i];
    drawLandscape(x, { ...viewOf(l, box), cam: cams[i], weave: null });
    x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = '#1c2612';
    font(640, 26); x.fillText(nameOf(l), box.x + box.w / 2, 68, box.w);
    font(440, 21); x.fillText(l.missing ? '' : `${l.focus.depth ? `${labelOf(l.focus)}: ` : ''}${figure(l.focus, l.root, top)}${per()}`, box.x + box.w / 2, 102, box.w);
  });
  x.textAlign = 'left';
  if (!sideBySide()) {
    for (let i = 0; i < 360; i++) { x.fillStyle = colour(i / 359, impact().theme, state.safe); x.fillRect(50 + i, 892 + low, 1.5, 16); }
    x.fillStyle = '#1c2612'; font(440, 16); x.fillText($('scale-what').textContent, 50, 880 + low);
    x.textAlign = 'center';
    for (const [s, t] of [[0.01, '1%'], [0.05, '5%'], [0.15, '15%'], [0.3, '30%'], [0.5, '50%+']]) x.fillText(t, 50 + weight(s) * 360, 929 + low);
    x.textAlign = 'left';
  }
  let at = sideBySide() ? 50 : 480;
  font(440, 16);
  for (const li of $('key').children) { const t = li.textContent, wide = x.measureText(t).width + 54; if (at + wide > w - 40) break; x.drawImage(li.querySelector('img'), at, 887 + low, 26, 26); x.fillStyle = '#1c2612'; x.fillText(t, at + 34, 906 + low); at += wide; }
  x.textAlign = 'right'; x.fillStyle = '#56624a';
  x.fillText(`Impact Landscapes${state.set === 'own' ? '' : `. Data: ADEME, Agribalyse ${measured() ? '3.2' : '3.0.1'}`}`, w - 50, 965 + low);
  c.toBlob((b) => { download(b, `${fileName(lands.map((l) => nameOf(l)).join(' '))}.png`); say('Image saved.'); });
}
function saveTable() {
  const l = current();
  if (!l) return say('There is nothing in view yet.');
  download(new Blob([`\uFEFF${toTable(l.root)}`], { type: 'text/csv' }), `${fileName(nameOf(l))}.csv`);
  say(`Table of ${nameOf(l)} saved.`);
}
for (const b of document.querySelectorAll('[data-do]')) b.onclick = { share, image: saveImage, table: saveTable, tour: () => tour(), about: () => $('about-box').showModal(), examples: () => { choose('chocolate'); $('choose').scrollIntoView({ block: 'nearest' }); } }[b.dataset.do];
$('about-box').addEventListener('click', (e) => { if (e.target === $('about-box') || e.target.closest('[data-close]')) $('about-box').close(); });

/* ---------- a short flight for newcomers ---------- */
const inFirst = () => lands[0].focus.children[0];
const TOUR = [
  { text: () => 'You are looking at two lasagnas from the air, one with meat and one with vegetables. Each kind of harm has its own land: grain for climate, a lake for water, a ploughed field for land.', do: () => goTo('', { travel: false }) },
  { text: () => 'The larger a field, the more harm it does. The dashed ring around the second lasagna has the size of the first, so you see at once how much it saves.', do: () => goTo('', { travel: false }) },
  { text: () => `Click a field to fly in and see what is behind it. We are now inside ${lower(lands[0].focus.short)}.`, do: () => goTo(inFirst().key) },
  { text: () => 'The numbered circles show where you are. Click a step to go back, or a higher number to see more layers at once.', do: () => { if (inFirst().children.length) goTo(inFirst().key); } },
  { text: () => 'Curious about your own dinner? Put it together under “Your meal”.', do: () => goTo('') },
];
async function tour(i = 0) {
  if (i === 0) {
    if (state.set !== 'foods' || state.items.join() !== POPULAR.join() || state.impact !== 'all') { Object.assign(state, { set: 'foods', items: [...POPULAR], impact: 'all', at: '' }); active = 0; state.detail = 1; await show(); }
    state.detail = 1; active = 0;
  }
  const box = $('caption'), last = i === TOUR.length - 1, button = (name, run, go) => el('button', { type: 'button', className: go ? 'go' : '', onclick: run }, name);
  TOUR[i].do();
  box.hidden = false;
  box.replaceChildren(el('p', { 'aria-live': 'polite' }, TOUR[i].text()),
    el('div', {}, el('small', {}, `${i + 1} of ${TOUR.length}`), button(last ? 'Look around' : 'Skip', endTour), last ? button('Your meal', () => { endTour(); choose('meal'); }, true) : button('Next', () => tour(i + 1), true)));
  if (i) box.querySelector('.go').focus({ preventScroll: true });
}
function endTour() { $('caption').hidden = true; store(() => localStorage, 'seen', '1'); }

/* ---------- start ---------- */
new ResizeObserver(() => {
  size();
  if (!lands.length) return;
  if (flight) return goTo(state.at, { fly: false, push: false, travel: false });
  const all = boxes(), to = targets(all);
  lands.forEach((l, i) => { l.cam = to[i]; l.box = all[i]; });
  frame(true);
}).observe($('stage'));
narrow.addEventListener('change', () => { controls(); goTo(state.at, { fly: false, push: false, travel: false }); });
const kept = store(() => sessionStorage, 'own');
if (kept) try { ownFiles = JSON.parse(kept).map((f) => ({ ...f, root: own(f.text, f.name) })); } catch { ownFiles = []; }
recall();
ramp();
const deep = location.hash.length > 1;
await show({ keep: true, push: false });
document.fonts?.ready.then(() => paint());
if (!deep && !store(() => localStorage, 'seen')) tour();
Object.assign(window, { landscapes: { state, goTo, get lands() { return lands; }, get busy() { return !!flight; }, project, boxes } });
