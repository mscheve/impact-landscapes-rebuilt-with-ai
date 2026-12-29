// Gives every step a field. Fields are cut out of their parent's field once and never move again,
// so zooming in is flying closer, not drawing a new map.
import { voronoiMapSimulation, polygonArea, polygonCentroid, polygonContains } from '../vendor/voronoi.js';

export function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The outer edge of a landscape. Its area follows the total impact, so two landscapes can be compared by eye. */
export function disc(radius, corners = 120) {
  return Array.from({ length: corners }, (_, i) => {
    const a = (i / corners) * 2 * Math.PI;
    return [Math.cos(a) * radius, Math.sin(a) * radius];
  });
}

const WORK = 1000; // every field is cut at the same working size, however deep it lies
const TRIES = 5;

function cut(polygon, items) {
  const xs = polygon.map((p) => p[0]), ys = polygon.map((p) => p[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys);
  const scale = WORK / Math.max(Math.max(...xs) - x0, Math.max(...ys) - y0);
  const clip = polygon.map(([x, y]) => [(x - x0) * scale, (y - y0) * scale]);
  const w = Math.max(...clip.map((p) => p[0])), h = Math.max(...clip.map((p) => p[1]));
  const total = items.reduce((s, c) => s + c.value, 0), area = Math.abs(polygonArea(clip));
  let best = null, error = Infinity;
  for (let t = 0; t < TRIES && error > 0.02; t++) {
    let cells;
    try {
      const sim = voronoiMapSimulation(items)
        .weight((d) => d.value)
        .clip(clip)
        .prng(random(hash(`${items[0].parent.key}|${t}`)))
        .minWeightRatio(0.002)
        .convergenceRatio(0.004)
        .maxIterationCount(140)
        // the place follows from the name, so the same step lands in the same corner of every product
        .initialPosition((d) => {
          const r = random(hash(`${d.key}|${t}`));
          for (let i = 0; i < 400; i++) {
            const p = [r() * w, r() * h];
            if (polygonContains(clip, p)) return p;
          }
          const c = polygonCentroid(clip);
          return [c[0] + r(), c[1] + r()];
        })
        .stop();
      for (let i = 0; i < 160 && !sim.state().ended; i++) sim.tick();
      cells = sim.state().polygons;
    } catch { continue; }
    if (cells.length !== items.length) continue;
    const off = cells.reduce((s, c) => s + Math.abs(Math.abs(polygonArea(c)) / area - c.site.originalObject.data.originalData.value / total), 0);
    if (off < error) { error = off; best = cells; }
  }
  if (!best) return strips(polygon, items, total);
  return new Map(best.map((c) => [c.site.originalObject.data.originalData, c.map(([x, y]) => [x / scale + x0, y / scale + y0])]));
}

// Never needed in the supplied data, but somebody's own file may hold a mix that the algorithm cannot settle.
function strips(polygon, items, total) {
  const clipX = (poly, x, keepLeft) => {
    const out = [];
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length], inA = keepLeft ? a[0] <= x : a[0] >= x, inB = keepLeft ? b[0] <= x : b[0] >= x;
      if (inA) out.push(a);
      if (inA !== inB) { const f = (x - a[0]) / (b[0] - a[0]); out.push([x, a[1] + f * (b[1] - a[1])]); }
    });
    return out;
  };
  const cells = new Map(), whole = Math.abs(polygonArea(polygon));
  let left = polygon;
  items.forEach((item, i) => {
    if (i === items.length - 1) return cells.set(item, left);
    let lo = Math.min(...left.map((p) => p[0])), hi = Math.max(...left.map((p) => p[0]));
    for (let k = 0; k < 40; k++) {
      const mid = (lo + hi) / 2;
      if (Math.abs(polygonArea(clipX(left, mid, true))) < (item.value / total) * whole) lo = mid; else hi = mid;
    }
    cells.set(item, clipX(left, lo, true));
    left = clipX(left, lo, false);
  });
  return cells;
}

function measure(node) {
  const p = node.polygon;
  node.area = Math.abs(polygonArea(p));
  node.box = [Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1]))];
  Object.assign(node, inside(p, polygonCentroid(p)));
  node.seed = hash(node.key || node.name);
}

export const edgeDistance = (p, [x, y]) => {
  let d = Infinity;
  for (let i = 0; i < p.length; i++) {
    const [ax, ay] = p[i], [bx, by] = p[(i + 1) % p.length];
    const l = Math.hypot(bx - ax, by - ay);
    if (l > 0) d = Math.min(d, Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / l);
  }
  return d;
};

// The middle of the widest spot. Fields are convex, so stepping towards more room always ends there.
function inside(p, c) {
  let r = edgeDistance(p, c), step = r;
  for (let i = 0; i < 60 && step > r * 0.01; i++) {
    let moved = false;
    for (let a = 0; a < 8; a++) {
      const q = [c[0] + Math.cos((a * Math.PI) / 4) * step, c[1] + Math.sin((a * Math.PI) / 4) * step];
      if (!polygonContains(p, q)) continue;
      const d = edgeDistance(p, q);
      if (d > r) { r = d; c = q; moved = true; }
    }
    if (!moved) step /= 2;
  }
  return { middle: c, room: r };
}

export function plant(root, radius) {
  root.polygon = disc(radius);
  measure(root);
  return root;
}

/** Cuts the fields inside this one, the first time they are needed. */
export function open(node) {
  if (node.open || !node.children.length) return node;
  if (!node.polygon) open(node.parent);
  if (node.children.length === 1) node.children[0].polygon = node.polygon;
  else for (const [child, polygon] of cut(node.polygon, node.children)) child.polygon = polygon;
  node.children.forEach(measure);
  node.open = true;
  return node;
}
