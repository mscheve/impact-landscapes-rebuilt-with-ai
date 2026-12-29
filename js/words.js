// Numbers and names in plain words.
import { CAR, YEAR } from './data.js';

const small = (v) => {
  const e = Math.floor(Math.log10(v)), up = String(Math.abs(e)).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]);
  return `${(v / 10 ** e).toFixed(1)} × 10${e < 0 ? '⁻' : ''}${up}`;
};
/** grams as soon as the largest figure beside it stays under a kilo, so that figures in one list share a unit */
export function amount(v, unit, largest = v) {
  if (unit === 'kg CO₂e' && largest < 1) return `${v * 1000 < 1 ? (v * 1000).toFixed(1) : Math.round(v * 1000)} g CO₂e`;
  if (/^[€$£]$/.test(unit)) return `${unit}${Math.round(v).toLocaleString('en')}`;
  if (v < largest && largest >= 1 && largest < 1000) {
    const d = Math.max(0, 2 - Math.floor(Math.log10(largest)));
    return `${v < 0.5 * 10 ** -d ? `<${10 ** -d}` : v.toFixed(d)} ${unit}`.trim();
  }
  const n = v === 0 ? '0' : v < 0.001 ? small(v) : v >= 100 ? Math.round(v).toLocaleString('en') : v.toPrecision(3);
  return `${n} ${unit}`.trim();
}
export const percent = (f) => (f >= 0.995 && f < 1 ? '99%' : f < 0.01 ? (f < 0.001 ? '<0.1%' : `${(f * 100).toFixed(1)}%`) : `${Math.round(f * 100)}%`);
export const lower = (s) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
export const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** "Beef, minced steak, 15% fat, raw" is too long to stand in a field. */
export function brief(name, most = 26) {
  let s = name.replace(/\s*\([^)]*\)/g, '').replace(/, (raw|cooked|unsalted|prepacked|canned|drained|plain|UHT|pasteurised)\b/g, '').trim();
  while (s.length > most && s.includes(',')) s = s.slice(0, s.lastIndexOf(','));
  return s.length > most * 1.7 ? `${s.slice(0, most * 1.6).replace(/\s\S*$/, '')}…` : s;
}

const round = (n) => (n < 10 ? Number(n.toFixed(1)) : n < 100 ? Math.round(n) : Number(n.toPrecision(2))).toLocaleString('en');
export function drive(kg, what = 'That') {
  const km = kg / CAR;
  return km < 0.1 ? '' : `${what} is like driving ${round(km)} km in a petrol car.`;
}
export function living(points, what = 'That') {
  const hours = (points / YEAR) * 365 * 24, [n, unit] = hours < 1 ? [hours * 60, 'minute'] : hours < 48 ? [hours, 'hour'] : [hours / 24, 'day'];
  return n < 1 ? '' : `${what} is as much harm as an average person in the world causes in ${round(n)} ${unit}${round(n) === '1' ? '' : 's'}.`;
}
