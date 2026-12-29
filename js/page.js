// Small helpers for the page itself.
export const $ = (id) => document.getElementById(id);
export const el = (tag, props = {}, ...kids) => {
  const { data, style, ...rest } = props, n = document.createElement(tag);
  for (const [k, v] of Object.entries(rest)) if (v !== null) k in n && k !== 'role' ? (n[k] = v) : n.setAttribute(k, v);
  if (style) n.style.cssText = style;
  Object.assign(n.dataset, data);
  n.append(...kids.filter((k) => k != null && k !== false));
  return n;
};
export const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const narrow = matchMedia('(max-width: 820px)');
export function say(text) {
  document.querySelector('.said')?.remove();
  const s = el('div', { className: 'said', role: 'status' }, text);
  document.body.append(s);
  setTimeout(() => s.remove(), 3200);
}
export const store = (area, key, value) => {
  try { if (value === undefined) return area().getItem(key); value === null ? area().removeItem(key) : area().setItem(key, value); } catch { /* private window */ }
  return null;
};
