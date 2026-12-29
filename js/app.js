import { find, path } from './tree.js';
import { plant, open } from './layout.js';
import { drawLandscape, project, unproject } from './draw.js';
import { colour, drought } from './colour.js';
import { SETS, IMPACTS, classic, food, foods, own, explain, load } from './data.js';
import { polygonContains } from '../vendor/voronoi.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const { data, ...rest } = props, n = document.createElement(tag);
  for (const [k, v] of Object.entries(rest)) k in n && k !== 'role' ? (n[k] = v) : n.setAttribute(k, v);
  Object.assign(n.dataset, data);
  n.append(...kids.filter((k) => k != null));
  return n;
};
const calm = matchMedia('(prefers-reduced-motion: reduce)'), narrow = matchMedia('(max-width: 820px)');
const LETTERS = 'ABC', MOST = 3, POPULAR = ['25081', '25131'];

const state = { set: 'chocolate', items: [], at: '', detail: 1, impact: 'climate', cut: 'ingredients', relative: false, safe: false };
let lands = [];   // the landscapes in view: { root, focus, missing, cam, from, to, reveal, haze }
let active = 0, hover = null, flight = null, ownFiles = [], turn = 0;
const palette = () => (state.safe ? 'safe' : 'land');
const heaviest = () => Math.max(...lands.map((l) => l.root.value));
const reference = () => (state.relative ? Math.max(...lands.map((l) => l.focus.value)) : heaviest());

/* ---------- numbers in words ---------- */
const small = (v) => {
  const e = Math.floor(Math.log10(v)), up = String(Math.abs(e)).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]);
  return `${(v / 10 ** e).toFixed(2)} × 10${e < 0 ? '⁻' : ''}${up}`;
};
// grams as soon as the largest figure beside it stays under a kilo, so that figures in one list share a unit
function amount(v, unit, largest = v) {
  if (unit === 'kg CO₂e' && largest < 1) return `${v * 1000 < 1 ? (v * 1000).toFixed(1) : Math.round(v * 1000)} g CO₂e`;
  if (v < largest && largest >= 1 && largest < 1000) return `${v < 0.005 ? '<0.01' : v.toFixed(Math.max(0, 2 - Math.floor(Math.log10(largest))))} ${unit}`.trim();
  const n = v === 0 ? '0' : v < 0.001 ? small(v) : v >= 100 ? Math.round(v).toLocaleString('en') : v.toPrecision(3);
  return `${n} ${unit}`.trim();
}
const percent = (f) => (f >= 0.995 && f < 1 ? '99%' : f < 0.01 ? (f < 0.001 ? '<0.1%' : `${(f * 100).toFixed(1)}%`) : `${Math.round(f * 100)}%`);
const lower = (s) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

/* ---------- choosing and loading ---------- */
async function show({ keep = false, push = true } = {}) {
  const mine = ++turn;
  let roots;
  try {
    if (state.set === 'foods') roots = await Promise.all(state.items.map((c) => food(c, state.impact, state.cut)));
    else if (state.set === 'own') roots = ownFiles.map((f) => f.root);
    else roots = await Promise.all(state.items.map((i) => classic(SETS[state.set].items.find((x) => x.id === i))));
  } catch (e) {
    if (mine === turn) $('story').textContent = `This landscape could not be loaded. ${navigator.onLine ? e.message : 'You seem to be offline.'}`;
    return;
  }
  if (mine !== turn) return;
  const max = Math.max(...roots.map((r) => r.value));
  lands = roots.map((root) => {
    plant(root, Math.sqrt(root.value / max));
    return { root, focus: root, missing: false, reveal: new Map(), haze: [], cam: null };
  });
  active = Math.min(active, Math.max(0, lands.length - 1));
  if (!keep) state.at = '';
  hover = null;
  controls();
  heads();
  size();
  goTo(state.at, { fly: false, push });
  document.body.classList.toggle('empty', !lands.length);
}

/* ---------- flying ---------- */
const boxes = () => {
  const { clientWidth: w, clientHeight: h } = $('stage'), gap = 10;
  if (narrow.matches) return lands.map((_, i) => (i === active ? { x: 0, y: 0, w, h } : null));
  const each = (w - gap * (lands.length - 1)) / Math.max(1, lands.length);
  return lands.map((_, i) => ({ x: i * (each + gap), y: 0, w: each, h }));
};
const fit = (node, box) => {
  const [x0, y0, x1, y1] = node.depth ? node.box : [-1, -1, 1, 1], pad = node.depth ? 0.84 : 0.88;
  return Math.min((box.w * pad) / (x1 - x0), (box.h * pad - (node.depth ? 0 : 14)) / (y1 - y0));
};
function targets() {
  const all = boxes(), some = all.find(Boolean);
  const together = Math.min(...lands.map((l) => (l.missing ? Infinity : fit(l.focus, all[lands.indexOf(l)] ?? some))));
  return lands.map((l, i) => {
    const [x0, y0, x1, y1] = l.focus.box;
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, k: l.missing ? fit(l.focus, all[i] ?? some) : together };
  });
}
// The smooth path of Van Wijk and Nuij: out a little, across, and in again.
function route(a, b) {
  const w0 = 1 / a.k, w1 = 1 / b.k, dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy, rho = 1.3, r2 = rho * rho;
  if (d2 < 1e-14) {
    const S = Math.log(w1 / w0) / rho;
    return { length: Math.abs(S), at: (t) => ({ x: a.x + t * dx, y: a.y + t * dy, k: 1 / (w0 * Math.exp(rho * t * S)) }) };
  }
  const d1 = Math.sqrt(d2), b0 = (w1 * w1 - w0 * w0 + r2 * r2 * d2) / (2 * w0 * r2 * d1), b1 = (w1 * w1 - w0 * w0 - r2 * r2 * d2) / (2 * w1 * r2 * d1);
  const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0), r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1), S = (r1 - r0) / rho;
  return {
    length: Math.abs(S),
    at: (t) => {
      const s = t * S, c = Math.cosh(r0), u = (w0 / (r2 * d1)) * (c * Math.tanh(rho * s + r0) - Math.sinh(r0));
      return { x: a.x + u * dx, y: a.y + u * dy, k: Math.cosh(rho * s + r0) / (w0 * c) };
    },
  };
}
const within = (n, top) => { while (n && n.depth > top.depth) n = n.parent; return n === top; };
const isOpen = (n, focus) => within(focus, n) || (within(n, focus) && n.depth < focus.depth + state.detail);

function goTo(key, { fly = true, push = true } = {}) {
  if (!lands.length) { paint(); panel(); return; }
  state.at = key;
  const before = lands.map((l) => l.focus);
  for (const l of lands) {
    let k = key, node = find(l.root, k);
    while (!node || (!node.children.length && node.depth)) { k = k.slice(0, k.lastIndexOf('/')); node = find(l.root, k); }
    l.missing = k !== key;
    l.focus = node;
    const openAll = (n) => { if (n.children.length && isOpen(n, node)) { open(n); n.children.forEach(openAll); } };
    path(node).forEach(open);
    openAll(node);
  }
  const deepest = Math.max(...lands.map((l) => l.focus.depth));
  if (lands[active].missing) active = lands.findIndex((l) => l.focus.depth === deepest);
  const to = targets();
  let start = null;
  const jump = !fly || calm.matches;
  const routes = lands.map((l, i) => route(l.cam ?? to[i], to[i]));
  lands.forEach((l, i) => {
    const fades = new Map(), collect = (n) => {
      if (!n.open) return;
      const now = l.reveal.get(n) ?? 0, goal = isOpen(n, l.focus) ? 1 : 0;
      if (now || goal) fades.set(n, [now, goal]);
      n.children.forEach(collect);
    };
    collect(l.root);
    l.fades = fades;
    l.hazes = [...new Set([before[i], l.focus])].filter((n) => n.depth).map((n) => [n, l.haze.find((h) => h[0] === n)?.[1] ?? 0, n === l.focus ? 1 : 0]);
    l.ring0 = l.ring ?? 0;
    l.k0 = l.cam?.k ?? to[i].k;
  });
  const time = jump ? 0 : Math.min(1500, 420 + 330 * Math.max(...routes.map((r) => r.length)));
  hover = null;
  tip();
  const step = (now) => {
    start ??= now;
    const t = time ? Math.min(1, (now - start) / time) : 1, e = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
    lands.forEach((l, i) => {
      l.cam = t === 1 ? to[i] : routes[i].at(e);
      l.reveal = new Map([...l.fades].map(([n, [a, b]]) => [n, a + (b - a) * e]));
      l.haze = l.hazes.map(([n, a, b]) => [n, a + (b - a) * e]);
      l.weave = t === 1 ? null : [[l.k0, 1 - e], [to[i].k, e]];
      l.ring = l.ring0 + ((l.focus.depth || lands.length < 2 || l.root.value >= heaviest() ? 0 : 1) - l.ring0) * e;
    });
    paint();
    flight = t < 1 ? requestAnimationFrame(step) : null;
  };
  cancelAnimationFrame(flight);
  jump ? step(0) : (flight = requestAnimationFrame(step));
  remember(push && fly);
  heads(); panel(); layerButtons();
}

/* ---------- painting ---------- */
const canvas = $('land'), g = canvas.getContext('2d');
let waiting = false;
const paint = () => { if (!waiting) { waiting = true; requestAnimationFrame(() => { waiting = false; frame(); }); } };
function size() {
  const { clientWidth: w, clientHeight: h } = $('stage'), d = Math.min(2, devicePixelRatio || 1);
  if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); }
  g.density = d;
}
const viewOf = (l, box) => ({
  root: l.root, focus: l.focus, cam: l.cam, box, palette: palette(), reference: reference(), haze: l.haze, ring: l.ring, weave: l.weave,
  reveal: (n) => l.reveal.get(n) ?? 0,
  hover: hover && (hover.land === l || hover.shared) ? (hover.land === l ? hover.node : find(l.root, hover.node.key)) : null,
  label: (n) => ({ name: n.short, share: percent(n.value / l.focus.value) }),
});
function frame() {
  const d = g.density ?? 1;
  g.setTransform(d, 0, 0, d, 0, 0);
  g.clearRect(0, 0, canvas.width, canvas.height);
  boxes().forEach((box, i) => { if (box && lands[i].cam) lands[i].shown = drawLandscape(g, viewOf(lands[i], box)); });
}
function ramp() {
  const c = $('ramp').getContext('2d');
  for (let x = 0; x < 640; x++) { c.fillStyle = colour(x / 639, palette()); c.fillRect(x, 0, 1, 36); }
}

/* ---------- pointing ---------- */
function under(ev) {
  const r = canvas.getBoundingClientRect(), p = [ev.clientX - r.left, ev.clientY - r.top], all = boxes();
  const i = all.findIndex((b) => b && p[0] >= b.x && p[0] <= b.x + b.w && p[1] >= b.y && p[1] <= b.y + b.h);
  if (i < 0 || !lands[i]?.shown) return null;
  const q = unproject(lands[i].cam, all[i], p);
  const node = lands[i].shown.find((n) => polygonContains(n.polygon, q));
  return node ? { land: lands[i], index: i, node, inside: within(node, lands[i].focus) && node !== lands[i].focus, p } : null;
}
function tip(hit) {
  const t = $('tip');
  t.hidden = !hit || !hit.p;
  if (t.hidden) return;
  const { node, land, p } = hit, w = $('stage').clientWidth, h = $('stage').clientHeight, words = explain(node);
  t.replaceChildren(
    el('strong', {}, node.short),
    `${amount(node.value, land.root.unit)}, ${percent(node.value / land.root.value)} of the whole product`,
    ...(words ? [el('span', {}, words)] : []),
    ...(node.place ? [el('span', {}, `Place: ${node.place}`)] : []),
    ...(!words && node.name.length > node.short.length + 6 && !node.kind ? [el('span', {}, `In the data: ${node.name}`)] : []),
    el('span', {}, !hit.inside ? 'Click to fly back' : node.children.length ? `Click to see the ${node.children.length} steps inside` : 'This is as deep as it goes'),
  );
  t.style.left = `${Math.max(4, Math.min(w - t.offsetWidth - 4, p[0] + 16))}px`;
  t.style.top = `${p[1] + 22 + t.offsetHeight > h ? Math.max(4, p[1] - t.offsetHeight - 14) : p[1] + 22}px`;
}
canvas.addEventListener('pointermove', (ev) => {
  if (ev.pointerType === 'touch' || flight) return;
  const hit = under(ev);
  canvas.style.cursor = hit && (!hit.inside || hit.node.children.length) ? 'pointer' : 'default';
  if (hit?.node !== hover?.node) {
    hover = hit?.inside ? hit : null;
    paint();
    lit(hit?.inside ? hit.node : null);
  }
  tip(hit);
});
canvas.addEventListener('pointerleave', () => { hover = null; tip(); lit(); paint(); });
canvas.addEventListener('click', (ev) => {
  const hit = under(ev), l = hit?.land;
  if (!hit) return up();
  active = hit.index;
  if (!hit.inside) return up();
  let node = hit.node;
  while (node.depth > l.focus.depth + 1) node = node.parent;
  if (node.children.length) goTo(node.key);
  else { hover = hit; tip(hit); paint(); panel(node.key); }
});
const up = () => { if (state.at) goTo(state.at.slice(0, state.at.lastIndexOf('/'))); };
addEventListener('keydown', (ev) => {
  if (ev.key !== 'Escape' || ev.defaultPrevented) return;
  if (!$('caption').hidden) endTour(); else up();
});

/* ---------- the words around it ---------- */
function heads() {
  const max = Math.max(...lands.map((l) => (l.missing ? 0 : l.focus.value)));
  $('heads').replaceChildren(...lands.map((l, i) => {
    const less = 1 - l.focus.value / max, many = lands.length > 1;
    const step = state.at && !l.missing ? l.focus.short : null;
    const line = l.missing ? [`No “${lands[active].focus.short}” in this one`]
      : [step ? `${step}: ` : null, el('b', {}, amount(l.focus.value, l.root.unit, max)), many && max ? (less < 0.005 ? (many ? ', the most' : '') : `, ${percent(less)} less`) : null];
    const off = state.set === 'foods' && !narrow.matches ? el('button', { type: 'button', className: 'off', 'aria-label': `Remove ${l.root.short}`, onclick: () => { toggle(state.items[i]); $('seek').focus(); } }, '×') : null;
    const inner = [el('h2', {}, many ? el('span', { className: 'tag' }, LETTERS[i]) : null, l.root.short, off), el('p', {}, ...line)];
    if (!narrow.matches || !many) return el('div', {}, ...inner);
    const b = el('button', { type: 'button', 'aria-pressed': String(i === active), onclick: () => { active = i; heads(); goTo(state.at, { fly: false }); } }, ...inner);
    return b;
  }));
}

function panel(openKey) {
  const l = lands[active];
  const none = !l;
  $('follow').hidden = none;
  if (none) {
    $('trail').replaceChildren(); $('rows').replaceChildren(); $('about').textContent = '';
    $('story').textContent = state.set === 'own' ? 'Your landscape appears here as soon as you add a file. The file stays on your own computer.' : 'Search for a food to see its landscape.';
    return;
  }
  const f = l.focus, unit = l.root.unit, trail = path(f);
  $('trail').replaceChildren(...(trail.length > 1 ? trail : []).map((n) => (n === f ? el('span', { 'aria-current': 'location' }, n.short) : el('button', { type: 'button', onclick: () => goTo(n.key) }, n.short))));
  const big = f.children[0];
  const thing = lands.length > 1 ? `${l.root.short}` : SETS[state.set]?.thing ?? l.root.short;
  // the same step can occur more than once, and then the sum is what counts
  const sums = new Map();
  for (const c of f.children) sums.set(c.base, [...(sums.get(c.base) ?? []), c]);
  const [first, same] = [...sums].map(([k, v]) => [k, v, v.reduce((s, c) => s + c.value, 0)]).sort((a, b) => b[2] - a[2])[0];
  const share = same.reduce((s, c) => s + c.value, 0) / f.value;
  const lead = f.depth
    ? `${f.short}: ${percent(f.value / l.root.value)} of the whole product. `
    : `${thing[0].toUpperCase()}${thing.slice(1)}: ${amount(f.value, unit)}${state.set === 'foods' ? ' per kilo' : ''}. `;
  const steps = same.length > 1 ? `, in ${same.length} separate steps` : '';
  $('story').textContent = lead + (f.children.length === 1 ? `All of it is ${lower(first)}.`
    : `${share > 0.9 ? 'Nearly all' : share > 0.5 ? 'More than half' : 'The largest part'} is ${lower(first)}: ${percent(share)}${steps}.`);
  $('follow').hidden = !big.children.length;
  $('follow').textContent = `Fly to ${lower(big.short)}`;
  $('follow').onclick = () => goTo(big.key);

  const groups = new Map();
  lands.forEach((x, i) => !x.missing && x.focus.children.forEach((c) => { if (!groups.has(c.key)) groups.set(c.key, []); groups.get(c.key)[i] = c; }));
  const sorted = [...groups].sort((a, b) => Math.max(...b[1].filter(Boolean).map((n) => n.value)) - Math.max(...a[1].filter(Boolean).map((n) => n.value)));
  const top = Math.max(...sorted.flatMap(([, ns]) => ns.filter(Boolean).map((n) => n.value))), many = lands.length > 1, ref = reference();
  $('rows').replaceChildren(...sorted.map(([key, ns]) => {
    const some = ns.find(Boolean), deeper = ns.some((n) => n?.children.length), words = explain(some);
    const bars = lands.map((x, i) => (!ns[i] ? null : el('span', { className: `bar${many ? ' many' : ''}` },
      many ? el('em', {}, LETTERS[i]) : null,
      el('span', { className: 'fill', style: `width:${(ns[i].value / top) * 100}%;background:${colour(drought(ns[i].value / ref), palette())}` }),
      el('span', {}, amount(ns[i].value, unit.length > 9 ? '' : unit, top)))));
    const extra = el('span', { className: 'more', hidden: openKey !== key }, [words, some.name !== some.short && !some.kind ? `In the data: ${some.name}.` : '', some.place ? `Place: ${some.place}.` : ''].filter(Boolean).join(' ') || 'This is as deep as the data goes.');
    const b = el('button', { type: 'button', data: { key }, onclick: () => { if (deeper) goTo(key); else { extra.hidden = !extra.hidden; b.setAttribute('aria-expanded', String(!extra.hidden)); } } },
      el('span', { className: 'name' }, some.short, deeper ? el('i', { 'aria-hidden': 'true' }, '›') : null), ...bars, extra);
    if (!deeper) b.setAttribute('aria-expanded', String(openKey === key));
    const point = () => { hover = { land: ns[active] ? l : lands[ns.findIndex(Boolean)], node: some, shared: true }; paint(); }, leave = () => { hover = null; paint(); };
    Object.assign(b, { onpointerenter: point, onpointerleave: leave, onfocus: point, onblur: leave });
    return el('li', {}, b);
  }));
  const impact = state.set === 'foods' ? IMPACTS.find((x) => x.id === state.impact) : IMPACTS[0];
  $('about').textContent = state.set === 'own' ? 'Your file is only read by this page. It is not sent anywhere.'
    : state.set === 'foods' ? `Per kilo of food as sold in France, from farm to fork. ${impact.name} in ${impact.unit}.${state.cut === 'ingredients' && lands.some((x) => !x.root.children.some((c) => c.kind === 'ingredient')) ? ' No recipe is known for every food here, so some show the journey instead.' : ''}`
    : SETS[state.set].about;
  $('scale-what').textContent = state.relative ? 'Share of the current view' : lands.length > 1 ? 'Share of the heaviest product' : 'Share of the whole product';
}
const lit = (node) => document.querySelectorAll('.rows button').forEach((b) => b.classList.toggle('lit', !!node && (node.key === b.dataset.key || node.key.startsWith(`${b.dataset.key}/`))));

const deepestLayer = () => Math.max(1, ...lands.map((l) => l.focus.height));
function layerButtons() {
  const most = deepestLayer(), now = Math.min(state.detail, most);
  $('layers').textContent = `${now} of ${most}`;
  $('less').disabled = now <= 1;
  $('more').disabled = now >= most;
}
$('less').onclick = () => { state.detail = Math.max(1, Math.min(state.detail, deepestLayer()) - 1); goTo(state.at, { push: false }); };
$('more').onclick = () => { state.detail = Math.min(deepestLayer(), state.detail + 1); goTo(state.at, { push: false }); };
$('relative').onchange = (e) => { state.relative = e.target.checked; paint(); panel(); };
$('safe').onchange = (e) => { state.safe = e.target.checked; ramp(); paint(); panel(); remember(false); };

/* ---------- the bar with choices ---------- */
function choose(set) {
  if (state.set === set && lands.length) return;
  Object.assign(state, { set, at: '', detail: 1 });
  active = 0;
  state.items = set === 'foods' ? [...POPULAR] : set === 'own' ? [] : [...SETS[set].start];
  show();
}
const toggle = (id) => {
  const i = state.items.indexOf(id);
  if (i >= 0) { if (state.items.length === 1 && state.set !== 'foods') return; state.items.splice(i, 1); }
  else { if (state.items.length >= MOST) return; state.items.push(id); }
  const order = SETS[state.set]?.items.map((x) => x.id);
  if (order) state.items.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  show({ keep: true });
};
function controls() {
  const tabs = [...Object.entries(SETS).map(([id, s]) => [id, s.title]), ['foods', '2,451 foods'], ['own', 'Your own data']];
  if (!$('sets').children.length) $('sets').append(...tabs.map(([id, name]) => el('button', { type: 'button', data: { id }, onclick: () => choose(id) }, name)));
  for (const b of $('sets').children) {
    b.setAttribute('aria-pressed', String(b.dataset.id === state.set));
    if (b.dataset.id === state.set && narrow.matches) $('sets').scrollLeft = b.offsetLeft - 60;
  }
  const kind = SETS[state.set] ? 'classic' : state.set;
  if (kind === 'foods') return foodBar();
  $('choose').dataset.kind = kind;
  if (kind === 'own') return ownBar();
  const s = SETS[state.set], full = state.items.length >= MOST;
  if (s.items.length < 2) return $('choose').replaceChildren(el('span', { className: 'hint' }, s.about));
  const had = document.activeElement?.dataset?.pick;
  $('choose').replaceChildren(...s.items.map((x) => {
    const on = state.items.includes(x.id);
    return el('button', { type: 'button', className: 'pick', data: { pick: x.id }, 'aria-pressed': String(on), disabled: !on && full, onclick: () => toggle(x.id) }, x.name);
  }), el('span', { className: 'hint' }, full ? 'Three at a time. Switch one off to add another.' : 'Compare up to three, at the same scale.'));
  if (had) $('choose').querySelector(`[data-pick="${had}"]`)?.focus();
}

async function foodBar() {
  const bar = $('choose');
  if (bar.dataset.kind !== 'foods') {
    bar.dataset.kind = 'foods';
    const input = el('input', { type: 'text', id: 'seek', placeholder: 'Search a food, like “lentils”', role: 'combobox', autocomplete: 'off', 'aria-expanded': 'false', 'aria-controls': 'found', 'aria-label': 'Search a food to add', 'aria-autocomplete': 'list' });
    const list = el('ul', { id: 'found', className: 'found', role: 'listbox', hidden: true });
    const select = el('select', { id: 'impact', 'aria-label': 'Kind of impact', onchange: (e) => { state.impact = e.target.value; show({ keep: true }); } }, ...IMPACTS.map((x) => el('option', { value: x.id }, x.name)));
    const either = el('div', { className: 'either', role: 'group', 'aria-label': 'Slice by' }, ...[['ingredients', 'Ingredients'], ['journey', 'Farm to fork']].map(([id, name]) => el('button', { type: 'button', data: { cut: id }, onclick: () => { state.cut = id; show(); } }, name)));
    bar.replaceChildren(el('div', { className: 'seek' }, input, list), either, select, el('span', { id: 'picked', style: 'display:contents' }));
    search(input, list);
  }
  $('impact').value = state.impact;
  bar.querySelectorAll('[data-cut]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cut === state.cut)));
  const index = await foods();
  $('picked')?.replaceChildren(...(narrow.matches ? state.items : []).map((c) => {
    const name = index.foods[index.at.get(c)]?.[1] ?? c;
    return el('button', { type: 'button', className: 'pick', 'aria-label': `Remove ${name}`, onclick: () => { toggle(c); $('seek').focus(); } }, `${name.length > 34 ? `${name.slice(0, 32)}…` : name}  ×`);
  }));
  const full = state.items.length >= MOST;
  $('seek').disabled = full;
  $('seek').placeholder = full ? 'Remove one to add another' : 'Search a food, like “lentils”';
}

const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').toLowerCase();
function search(input, list) {
  let hits = [], at = -1;
  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); at = -1; };
  const mark = () => { [...list.children].forEach((li, i) => { li.setAttribute('aria-selected', String(i === at)); if (i === at) { li.scrollIntoView({ block: 'nearest' }); input.setAttribute('aria-activedescendant', li.id); } }); };
  const take = (code) => { input.value = ''; close(); if (!state.items.includes(code)) toggle(code); };
  input.oninput = async () => {
    const words = plain(input.value).split(/\s+/).filter(Boolean);
    if (!words.length) return close();
    const index = await foods();
    index.plain ??= index.foods.map((f) => plain(`${f[1]} ${f[2]}`));
    const score = (i) => { const name = plain(index.foods[i][1]); return (name.startsWith(words[0]) ? 0 : new RegExp(`\\b${words[0].replace(/\W/g, '')}`).test(name) ? 1 : 2) * 1000 + name.length; };
    hits = index.plain.map((t, i) => (words.every((w) => t.includes(w)) ? i : -1)).filter((i) => i >= 0).sort((a, b) => score(a) - score(b)).slice(0, 40).map((i) => index.foods[i]);
    at = hits.length ? 0 : -1;
    list.replaceChildren(...(hits.length ? hits.map((f, i) => el('li', { role: 'option', id: `hit-${i}`, onpointerdown: (e) => { e.preventDefault(); take(f[0]); } }, el('span', {}, f[1]), el('small', {}, index.groups[f[3]].split(/,| and /)[0])))
      : [el('li', { className: 'none' }, 'Nothing found. Try a single word, in English or French.')]));
    list.hidden = false;
    list.scrollTop = 0;
    input.setAttribute('aria-expanded', 'true');
    mark();
  };
  input.onkeydown = (e) => {
    if (e.key === 'Escape' && !list.hidden) { e.preventDefault(); close(); }
    else if (e.key === 'Enter' && at >= 0) { e.preventDefault(); take(hits[at][0]); }
    else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && hits.length && !list.hidden) { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length; mark(); }
  };
  input.onblur = close;
}

function ownBar(wrong) {
  const input = el('input', { type: 'file', accept: '.csv,text/csv', multiple: true, id: 'file' });
  const box = el('div', { className: 'drop' }, el('label', { htmlFor: 'file' }, 'Choose a CSV file'), input,
    el('p', {}, ownFiles.length ? `In view: ${ownFiles.map((f) => f.name).join(', ')}` : 'or drop it here. Columns: id, parent_id, Process, Amount. Handy to have: Process_shorthand, Unit, Location.'),
    el('p', {}, el('a', { href: 'data/2022/TableApple1kg_ClimateChange.csv', download: 'example.csv' }, 'Download an example')),
    ownFiles.length ? el('button', { type: 'button', className: 'pick', onclick: () => { ownFiles = []; show(); } }, 'Clear') : null,
    wrong ? el('p', { className: 'wrong', role: 'alert' }, wrong) : null);
  input.onchange = () => take([...input.files]);
  box.ondragover = (e) => { e.preventDefault(); box.classList.add('over'); };
  box.ondragleave = () => box.classList.remove('over');
  box.ondrop = (e) => { e.preventDefault(); take([...e.dataTransfer.files]); };
  $('choose').replaceChildren(box);
}
async function take(files) {
  const errors = [];
  for (const f of files.slice(0, MOST)) {
    const name = f.name.replace(/\.csv$/i, '');
    try { ownFiles = [...ownFiles.filter((x) => x.name !== name), { name, root: own(await f.text(), name) }].slice(-MOST); }
    catch (e) { errors.push(`${f.name}: ${e.message}`); }
  }
  await show();
  if (errors.length) ownBar(errors.join(' '));
}
for (const type of ['dragover', 'drop']) addEventListener(type, (e) => { if (state.set === 'own') e.preventDefault(); });

/* ---------- address, link, image ---------- */
function remember(push) {
  const q = new URLSearchParams({ set: state.set });
  if (state.set !== 'own') q.set('items', state.items.join(','));
  if (state.set === 'foods') { q.set('impact', state.impact); q.set('cut', state.cut); }
  if (state.at) q.set('at', state.at);
  if (state.detail > 1) q.set('layers', state.detail);
  if (state.safe) q.set('safe', 1);
  const url = `#${q}`;
  if (url !== location.hash) history[push ? 'pushState' : 'replaceState'](null, '', url);
}
function recall() {
  const q = new URLSearchParams(location.hash.slice(1)), set = q.get('set');
  state.set = SETS[set] || set === 'foods' || set === 'own' ? set : 'chocolate';
  const asked = (q.get('items') ?? '').split(',').filter(Boolean).slice(0, MOST);
  state.items = SETS[state.set] ? asked.filter((i) => SETS[state.set].items.some((x) => x.id === i)) : asked.filter((c) => /^[\w-]+$/.test(c));
  if (!state.items.length && state.set !== 'own') state.items = SETS[state.set] ? [...SETS[state.set].start] : [...POPULAR];
  state.impact = IMPACTS.some((x) => x.id === q.get('impact')) ? q.get('impact') : 'climate';
  state.cut = q.get('cut') === 'journey' ? 'journey' : 'ingredients';
  state.at = q.get('at') ?? '';
  state.detail = Math.max(1, Math.min(20, Number(q.get('layers')) || 1));
  state.safe = q.get('safe') === '1';
  $('safe').checked = state.safe;
}
addEventListener('popstate', () => {
  const old = JSON.stringify([state.set, state.items, state.impact, state.cut]);
  recall();
  ramp();
  if (old === JSON.stringify([state.set, state.items, state.impact, state.cut]) && lands.length) goTo(state.at, { push: false });
  else show({ keep: true, push: false });
});
function say(text) {
  document.querySelector('.said')?.remove();
  const s = el('div', { className: 'said', role: 'status' }, text);
  document.body.append(s);
  setTimeout(() => s.remove(), 2600);
}
$('share').onclick = async () => {
  if (state.set === 'own') return say('Your own data stays with you, so there is no link to it.');
  try { await navigator.clipboard.writeText(location.href); say('Link copied. It opens on exactly this view.'); } catch { say('Copy the address of this page to share this view.'); }
};
$('save').onclick = () => {
  if (!lands.length) return;
  const w = 1600, h = 1000, c = el('canvas', { width: w * 2, height: h * 2 }), x = c.getContext('2d'), each = (w - 80) / lands.length;
  x.scale(2, 2); x.density = 2;
  x.fillStyle = '#eef2e7'; x.fillRect(0, 0, w, h);
  const font = (weight, s) => { x.font = `${weight} ${s}px "Work Sans Variable", system-ui, sans-serif`; };
  const cams = targets(), old = boxes().find(Boolean), grow = Math.min((each - 20) / old.w, 740 / old.h);
  lands.forEach((l, i) => {
    const box = { x: 40 + i * each + 10, y: 128, w: each - 20, h: 740 };
    drawLandscape(x, { ...viewOf(l, box), cam: { ...cams[i], k: cams[i].k * grow }, hover: null });
    x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = '#1c2612';
    font(640, 26); x.fillText(l.root.short, box.x + box.w / 2, 72, box.w);
    font(440, 21); x.fillText(l.missing ? '' : `${l.focus.depth ? `${l.focus.short}: ` : ''}${amount(l.focus.value, l.root.unit)}`, box.x + box.w / 2, 104, box.w);
  });
  for (let i = 0; i < 360; i++) { x.fillStyle = colour(i / 359, palette()); x.fillRect(50 + i, 905, 1.5, 16); }
  x.fillStyle = '#1c2612'; x.textAlign = 'center'; font(440, 16);
  for (const [s, t] of [[0.01, '1%'], [0.05, '5%'], [0.15, '15%'], [0.3, '30%'], [0.5, '50%+']]) x.fillText(t, 50 + drought(s) * 360, 942);
  x.textAlign = 'left'; x.fillText($('scale-what').textContent, 440, 919);
  x.textAlign = 'right'; x.fillStyle = '#56624a';
  x.fillText(`Impact Landscapes${state.set === 'own' ? '' : `. Data: Agribalyse ${state.set === 'foods' ? '3.2' : '3.0.1'}, ADEME`}`, w - 50, 942);
  c.toBlob((b) => { const a = el('a', { href: URL.createObjectURL(b), download: 'impact-landscape.png' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); say('Image saved.'); });
};

/* ---------- a short flight for newcomers ---------- */
const TOUR = [
  { text: () => 'You are looking at two bars of chocolate from the air. Every field is one step in making them.', do: () => goTo('') },
  { text: () => 'The bigger and browner a field, the more it adds to climate change. Small and green is good news.', do: () => goTo('') },
  { text: () => `Click a field to fly in and see what is behind it. We are now inside the largest one: ${lower(lands[active].focus.short)}, a paste of ground cocoa beans.`, do: () => goTo(lands[0].root.children[0].key) },
  { text: () => 'Keep going and you find the cause. For cocoa from Indonesia it is mostly forest that was cut down.', do: () => { let n = lands[0].focus; for (let i = 0; i < 2 && n.children[0].children.length; i++) n = n.children[0]; goTo(n.key); } },
  { text: () => 'Press Esc or use the path to fly back. Then try a pizza, or look up what you had for dinner.', do: () => goTo('') },
];
async function tour(i = 0) {
  if (i === 0 && (state.set !== 'chocolate' || state.items.join() !== 'id,ci')) { Object.assign(state, { set: 'chocolate', items: ['id', 'ci'], at: '', detail: 1 }); await show(); }
  if (i === 0) { state.detail = 1; active = 0; }
  const box = $('caption'), last = i === TOUR.length - 1;
  TOUR[i].do();
  box.hidden = false;
  box.replaceChildren(el('p', { 'aria-live': 'polite' }, TOUR[i].text()),
    el('div', {}, el('small', {}, `${i + 1} of ${TOUR.length}`), last ? null : el('button', { type: 'button', onclick: endTour }, 'Close'), el('button', { type: 'button', className: 'go', onclick: () => (last ? endTour() : tour(i + 1)) }, last ? 'Start exploring' : 'Next')));
  if (i) box.querySelector('.go').focus({ preventScroll: true });
}
function endTour() { $('caption').hidden = true; try { localStorage.setItem('seen', '1'); } catch { /* private window */ } }
$('tour').onclick = () => tour();

/* ---------- start ---------- */
new ResizeObserver(() => { if (!lands.length) return size(); size(); const to = targets(); if (flight) goTo(state.at, { fly: false, push: false }); else lands.forEach((l, i) => (l.cam = to[i])); frame(); }).observe($('stage'));
narrow.addEventListener('change', () => { heads(); controls(); goTo(state.at, { fly: false, push: false }); });
recall();
ramp();
const deep = location.hash.length > 1;
await show({ keep: true, push: false });
document.fonts?.ready.then(paint);
let seen; try { seen = localStorage.getItem('seen'); } catch { /* private window */ }
if (!deep && !seen) tour();
Object.assign(window, { landscapes: { state, goTo, get lands() { return lands; }, get busy() { return !!flight; }, project, boxes } });
