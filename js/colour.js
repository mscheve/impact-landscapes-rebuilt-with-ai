// The colours of 2022: a light step is a green field, then yellow, then brown. Where another harm than climate is shown,
// a heavy step turns into the ground of that harm instead: a lake for water, ploughed soil for land, a quarry for raw materials.
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

/** ground: name of the texture. solid: the colour of the ground at full strength. ramp: from a light step to a heavy one. */
export const THEMES = {
  climate: { name: 'Climate', ground: 'stubble', word: 'a parched field', solid: '#dca30f', ramp: ['#4e8200', '#87a103', '#c4c305', '#fbdf08', '#dcb90c', '#b38d12', '#6b4119'], safe: ['#018571', '#80c0b0', '#f5efd2', '#d2a468', '#8f4e12'] },
  water: { name: 'Water', ground: 'lake', word: 'open water', solid: '#3a93bd', ramp: ['#4e8200', '#a7b503', '#b9cf6a', '#4b9fc0', '#1c5f8d'], safe: ['#f0ead0', '#c9dcd3', '#8fc0cc', '#4a8fb8', '#1b4a78'] },
  land: { name: 'Land', ground: 'furrows', word: 'ploughed soil', solid: '#8a5b38', ramp: ['#4e8200', '#a7b503', '#e3cc4a', '#a3733f', '#5c3820'], safe: ['#f0ead0', '#dccb9c', '#bf9f69', '#926b41', '#4f321d'] },
  air: { name: 'Air', ground: 'air', word: 'smog over the fields', solid: '#7d9a1c', ramp: ['#4e8200', '#a7b503', '#d9d24a', '#9c9a52', '#66664c'], safe: ['#f0ead0', '#d5d2c5', '#adaaad', '#7d7a83', '#403e48'] },
  resources: { name: 'Raw materials', ground: 'quarry', word: 'a quarry', solid: '#c4ac7c', ramp: ['#4e8200', '#a7b503', '#e6d568', '#bfa878', '#7f6d50'], safe: ['#f0ead0', '#d6ccae', '#aea48d', '#7b7467', '#3b3731'] },
  health: { name: 'Health', ground: 'heather', word: 'spoiled ground', solid: '#9068ad', ramp: ['#4e8200', '#a7b503', '#dcc985', '#a07ab3', '#5d3a80'], safe: ['#f0ead0', '#dccfd6', '#b7a3c4', '#8468a6', '#432c68'] },
};
for (const t of Object.values(THEMES)) { t.ramp = t.ramp.map(hex); t.safe = t.safe.map(hex); }

export const FULL = 0.5; // half of the total or more is as heavy as it gets

/** 0 is a light step, 1 a heavy one. The root keeps small steps apart: 1% → 0.14, 5% → 0.32, 25% → 0.71. */
export const weight = (share) => Math.min(1, Math.sqrt(Math.max(0, share) / FULL));

export function colour(t, theme = 'climate', safe = false) {
  const stops = THEMES[theme][safe ? 'safe' : 'ramp'], x = Math.min(0.9999, Math.max(0, t)) * (stops.length - 1), i = Math.floor(x), f = x - i;
  return `rgb(${stops[i].map((v, c) => Math.round(v + (stops[i + 1][c] - v) * f)).join(',')})`;
}

const parts = (c) => (Array.isArray(c) ? c : c[0] === '#' ? hex(c) : c.match(/\d+/g).slice(0, 3).map(Number));
/** a with t parts of b through it */
export const mix = (a, b, t) => { const p = parts(a), q = parts(b); return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * t)).join(',')})`; };
/** How light a colour is to the eye, 0..1 */
export const bright = (c) => { const [r, g, b] = parts(c).map((v) => (v / 255) ** 2.2); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
