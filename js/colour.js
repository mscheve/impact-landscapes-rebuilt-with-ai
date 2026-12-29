// One ground for one kind of harm, everywhere on the page. A light step is a green field. The heavier it gets,
// the more it turns into the ground of the harm you are looking at: scorched for climate, a lake for water,
// ploughed soil for land. In 2022 heavy always meant brown earth, and people took it for land use.
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

/** ground: name of the texture. solid: the colour of the ground at full strength. ramp: from a light step to a heavy one. */
export const THEMES = {
  climate: { name: 'Climate', ground: 'scorched', word: 'scorched earth', solid: '#b5562a', ramp: ['#4d7d1f', '#8fa52b', '#e6bf3f', '#d17f2e', '#9a3d1d'], safe: ['#1c6f86', '#5fa3a5', '#e9dfb4', '#cf8a3f', '#7d3410'] },
  water: { name: 'Water', ground: 'lake', word: 'open water', solid: '#3f8db8', ramp: ['#5d8a2a', '#8fb35a', '#8cc4bd', '#4796bd', '#1d5484'], safe: ['#f0ead0', '#c9dcd3', '#8fc0cc', '#4a8fb8', '#1b4a78'] },
  land: { name: 'Land', ground: 'ploughed', word: 'ploughed soil', solid: '#a3855a', ramp: ['#4d7d1f', '#93a040', '#cdb878', '#a37f52', '#64452c'], safe: ['#f0ead0', '#dccb9c', '#bf9f69', '#926b41', '#4f321d'] },
  air: { name: 'Air', ground: 'smog', word: 'smog', solid: '#a9a7ab', ramp: ['#5d8a2a', '#9caf6b', '#c3c4b4', '#94929a', '#53515c'], safe: ['#f0ead0', '#d5d2c5', '#adaaad', '#7d7a83', '#403e48'] },
  resources: { name: 'Raw materials', ground: 'quarry', word: 'a quarry', solid: '#8d887e', ramp: ['#5d8a2a', '#a3ab62', '#cfc6a4', '#918979', '#4a453e'], safe: ['#f0ead0', '#d6ccae', '#aea48d', '#7b7467', '#3b3731'] },
  health: { name: 'Health', ground: 'toxic', word: 'spoiled ground', solid: '#9180b3', ramp: ['#5d8a2a', '#a5ab74', '#c5b7c4', '#8f79ad', '#4f3a74'], safe: ['#f0ead0', '#dccfd6', '#b7a3c4', '#8468a6', '#432c68'] },
};
for (const t of Object.values(THEMES)) { t.ramp = t.ramp.map(hex); t.safe = t.safe.map(hex); }

export const FULL = 0.5; // half of the total or more is as heavy as it gets

/** 0 is a light step, 1 a heavy one. The root keeps small steps apart: 1% → 0.14, 5% → 0.32, 25% → 0.71. */
export const weight = (share) => Math.min(1, Math.sqrt(Math.max(0, share) / FULL));

export function colour(t, theme = 'climate', safe = false) {
  const stops = THEMES[theme][safe ? 'safe' : 'ramp'], x = Math.min(0.9999, Math.max(0, t)) * (stops.length - 1), i = Math.floor(x), f = x - i;
  return `rgb(${stops[i].map((v, c) => Math.round(v + (stops[i + 1][c] - v) * f)).join(',')})`;
}
