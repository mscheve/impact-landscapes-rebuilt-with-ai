// Colour says how heavy a step weighs against the heaviest product in view: lush, dry, arid.
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const PALETTES = {
  land: ['#4d7d1f', '#8fa52b', '#e0bd3a', '#b98236', '#74492a'].map(hex),
  // told apart by lightness and by blue against orange, for people who mix up green and brown
  safe: ['#1c6f86', '#5fa3a5', '#e9dfb4', '#cf8a3f', '#7d3410'].map(hex),
};
export const FULL = 0.5; // half of the total or more is as brown as it gets

/** 0 is lush, 1 is arid. The root keeps small steps apart: 1% → 0.14, 5% → 0.32, 25% → 0.71. */
export const drought = (share) => Math.min(1, Math.sqrt(Math.max(0, share) / FULL));

export function colour(t, palette = 'land') {
  const stops = PALETTES[palette], x = Math.min(0.9999, Math.max(0, t)) * (stops.length - 1), i = Math.floor(x), f = x - i;
  return `rgb(${stops[i].map((v, c) => Math.round(v + (stops[i + 1][c] - v) * f)).join(',')})`;
}
