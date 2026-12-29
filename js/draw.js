// Paints landscapes as farmland seen from the air.
import { random, edgeDistance } from './layout.js';
import { colour, weight, THEMES } from './colour.js';
import { polygonContains } from '../vendor/voronoi.js';
import { texture, smooth, sign, draw } from './terrain.js';

/** Everything needed to turn map coordinates into pixels. */
export const project = (cam, box) => {
  const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
  return ([x, y]) => [(x - cam.x) * cam.k + cx, (y - cam.y) * cam.k + cy];
};
export const unproject = (cam, box, [px, py]) => [(px - box.x - box.w / 2) / cam.k + cam.x, (py - box.y - box.h / 2) / cam.k + cam.y];

function trace(g, polygon, to) {
  g.beginPath();
  polygon.forEach((p, i) => { const [x, y] = to(p); i ? g.lineTo(x, y) : g.moveTo(x, y); });
  g.closePath();
}

function fill(g, name, strength, cam, [x, y], turn, zoom) {
  if (strength < 0.02) return;
  const pattern = g.createPattern(texture(name), 'repeat');
  // Rows have one width at rest. During a flight the old ones grow and fade while the new ones come in.
  for (const [k, alpha] of g.weave) {
    if (alpha < 0.02) continue;
    pattern.setTransform(new DOMMatrix().translate(x, y).rotate(turn).scale((cam.k / k) * zoom));
    g.globalAlpha = strength * alpha * g.fade;
    g.fillStyle = pattern;
    g.fill();
  }
  g.globalAlpha = g.fade;
}
const ZOOM = { lush: 0.5, dry: 0.5, ploughed: 0.6, scorched: 0.8, lake: 0.8, smog: 1.1, quarry: 0.9, toxic: 1, forest: 0.52 };
function ground(g, node, heavy, theme, solid, cam, to) {
  const own = THEMES[theme].ground, turn = node.seed % 180, at = to(node.middle);
  const grain = theme === 'climate' || theme === 'land', [from, till] = grain ? [0.62, 0.84] : [0.4, 0.66];
  const last = solid ? 1 : smooth(from, till, heavy), first = solid ? 0 : 1 - smooth(...(grain ? [0.3, 0.52] : [from, till]), heavy);
  fill(g, 'lush', first, cam, at, turn, ZOOM.lush);
  if (grain && !solid) fill(g, 'dry', smooth(0.3, 0.52, heavy) * (1 - last), cam, at, turn, ZOOM.dry);
  fill(g, own, last, cam, at, turn, ZOOM[own]);
}

// Trees along the hedges of a healthy field. The drier the field, the fewer are left.
function trees(node) {
  if (node.trees) return node.trees;
  const r = random(node.seed), size = Math.sqrt(node.area), out = [];
  const p = node.polygon, [mx, my] = node.middle;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let d = r() * size * 0.12; d < l; d += size * (0.05 + r() * 0.16)) {
      const f = d / l, s = size * (0.022 + r() * 0.02), x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f;
      const m = Math.hypot(mx - x, my - y) || 1, inward = s * 1.1;
      out.push([x + ((mx - x) / m) * inward, y + ((my - y) / m) * inward, s, r()]);
    }
  }
  return (node.trees = out);
}

function plantTrees(g, node, heavy, cam, to, safe) {
  const left = 0.85 * (1 - smooth(0.2, 0.62, heavy));
  if (left <= 0) return;
  const crown = safe ? ['#0f4353', '#3c8a96'] : ['#264a10', '#6c9a35'];
  for (const [x, y, s, luck] of trees(node)) {
    const r = s * cam.k;
    if (luck > left || r < 1.3) continue;
    const [px, py] = to([x, y]);
    g.fillStyle = 'rgba(10,20,0,.3)';
    g.beginPath(); g.arc(px + r * 0.5, py + r * 0.6, r, 0, 7); g.fill();
    g.fillStyle = crown[0];
    g.beginPath(); g.arc(px, py, r, 0, 7); g.fill();
    g.fillStyle = crown[1];
    g.beginPath(); g.arc(px - r * 0.25, py - r * 0.3, r * 0.58, 0, 7); g.fill();
  }
}

// Where cattle, factories and roads go: loose over the field, clear of the name in the middle.
function places(node) {
  if (node.places) return node.places;
  const r = random(node.seed + 5), size = Math.min(Math.sqrt(node.area) * 0.095, node.room * 0.3), [mx, my] = node.middle, [x0, y0, x1, y1] = node.box, out = [];
  // roughly how wide this field is on screen once the step above it fills the view, against a name of at most 140 pixels
  const top = (node.parent ?? node).box, wide = (node.room / (top[2] - top[0])) * 360, fx = Math.min(0.95, 70 / wide), fy = Math.min(0.72, 46 / wide);
  for (let i = 0; i < 260 && out.length < 5; i++) {
    const p = [x0 + r() * (x1 - x0), y0 + r() * (y1 - y0)];
    if (!polygonContains(node.polygon, p) || edgeDistance(node.polygon, p) < size * 1.15) continue;
    if (((p[0] - mx) / (node.room * fx + size)) ** 2 + ((p[1] - my) / (node.room * fy + size)) ** 2 < 1) continue;
    if (out.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < size * 3)) continue;
    out.push([...p, size, Math.floor(r() * 12)]);
  }
  return (node.places = out);
}
function road(g, node, cam, to) {
  const angle = ((node.seed % 180) * Math.PI) / 180, dx = Math.cos(angle), dy = Math.sin(angle), [mx, my] = node.middle, off = node.room * 0.74;
  const c = [mx - dy * off, my + dx * off], reach = Math.hypot(node.box[2] - node.box[0], node.box[3] - node.box[1]), w = Math.sqrt(node.area) * 0.1 * cam.k;
  const a = to([c[0] - dx * reach, c[1] - dy * reach]), b = to([c[0] + dx * reach, c[1] + dy * reach]);
  g.save(); g.clip();
  const line = (width, style, dash = []) => { g.lineWidth = width; g.strokeStyle = style; g.setLineDash(dash); g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); };
  line(w * 1.25, 'rgba(240,236,220,.75)'); line(w, '#6a6b68'); line(Math.max(0.8, w * 0.07), '#fbfaf3', [w * 0.45, w * 0.4]);
  g.restore();
  return { c, dx, dy, size: w / cam.k };
}
function signs(g, node, cam, to) {
  const name = sign(node), room = node.room * cam.k;
  if (!name || room < 9) return;
  if (room < 17) { const [x, y] = to(node.middle); draw(g, name, x, y, room * 0.62, node.seed % 12); return; }
  if (name === 'transport') {
    trace(g, node.polygon, to);
    const { c, dx, dy, size } = road(g, node, cam, to);
    for (const [t, n] of [[-0.45, 0], [0.5, 1]]) {
      const p = [c[0] + dx * node.room * t * 1.3, c[1] + dy * node.room * t * 1.3];
      if (!polygonContains(node.polygon, p) || edgeDistance(node.polygon, p) < size * 0.7) continue;
      const [x, y] = to(p);
      g.save(); g.translate(x, y); g.rotate(Math.atan2(dy, dx)); draw(g, name, 0, 0, size * cam.k * 0.62, node.seed + n); g.restore();
    }
    return;
  }
  for (const [x, y, s, n] of places(node)) if (s * cam.k > 4) { const [px, py] = to([x, y]); draw(g, name, px, py, s * cam.k, n); }
}

const outside = (node, cam, box) => {
  const [x0, y0, x1, y1] = node.box, cx = box.x + box.w / 2, cy = box.y + box.h / 2;
  return (x1 - cam.x) * cam.k + cx < box.x || (x0 - cam.x) * cam.k + cx > box.x + box.w || (y1 - cam.y) * cam.k + cy < box.y || (y0 - cam.y) * cam.k + cy > box.y + box.h;
};

/**
 * view: { root, focus, cam, box, reveal(node) → 0..1, reference, safe, theme, label(node), haze: [[node, 0..1]],
 *         weave: [[scale the rows were drawn for, 0..1]] }
 * A node may carry its own theme. Then its ground says which harm it is, at full strength, and only the size says how much.
 * Returns the fields that ended up on screen, for pointing at them.
 */
export function drawLandscape(g, view) {
  const { root, focus, cam, box, safe } = view, to = project(cam, box), shown = [];
  g.save();
  frameOf(g, box);
  g.fade = 1;
  g.weave = view.weave ?? [[cam.k, 1]];
  g.lineJoin = 'round';

  // A slab of land: shadow on the table, earth along the edge. All slabs in view have the size of the heaviest product.
  // What a lighter one saves is forest, so its area is exactly the difference.
  const edge = Math.min(9, cam.k * 0.03), full = root.box[2] < 0.995, density = g.density ?? 1, [ox, oy] = to([0, 0]);
  if (cam.k < box.w * 3) {
    g.save();
    g.shadowColor = 'rgba(30,40,15,.35)'; g.shadowBlur = 20 * density; g.shadowOffsetY = 7 * density;
    g.beginPath(); g.arc(ox, oy + edge, cam.k, 0, 7);
    g.fillStyle = '#3d2817'; g.fill();
    g.restore();
  }
  if (full) {
    g.beginPath(); g.arc(ox, oy, cam.k, 0, 7);
    g.fillStyle = '#2b5f3f'; g.fill();
    fill(g, 'forest', 1, cam, [ox, oy], 0, ZOOM.forest);
    g.globalAlpha = 1;
    g.strokeStyle = '#173324'; g.lineWidth = 2; g.stroke();
  }

  const lines = [], standing = [];
  const visit = (node, fade, own) => {
    if (outside(node, cam, box)) return;
    const solid = node.theme ?? own, t = node.children.length && node.open ? view.reveal(node) : 0;
    if (t < 1) {
      const heavy = weight(node.value / view.reference);
      g.fade = g.globalAlpha = fade;
      trace(g, node.polygon, to);
      g.fillStyle = solid && !safe ? THEMES[solid].solid : colour(solid ? 0.5 + (node.seed % 7) * 0.03 : heavy, solid ?? view.theme, safe); g.fill();
      if (node.area * cam.k * cam.k > 150) {
        ground(g, node, heavy, solid ?? view.theme, !!solid, cam, to);
        if (!solid) plantTrees(g, node, heavy, cam, to, safe);
      }
      if (t < 0.5) { shown.push(node); standing.push([node, fade * (1 - 2 * t)]); }
    }
    if (t > 0) {
      for (const c of node.children) visit(c, fade * t, solid);
      for (const c of node.children) lines.push([c, fade * t]);
    }
  };
  visit(root, 1, null);
  g.setLineDash([]);
  for (const [node, fade] of standing) { g.globalAlpha = fade; signs(g, node, cam, to); }
  lines.push([root, 1]);
  // hedges: thick around the large steps, thin further down
  lines.sort((a, b) => b[0].depth - a[0].depth);
  for (const [node, fade] of lines) {
    if (outside(node, cam, box)) continue;
    const level = node.depth - focus.depth;
    trace(g, node.polygon, to);
    g.globalAlpha = fade;
    g.strokeStyle = safe ? '#12303a' : '#1f3310';
    g.lineWidth = level <= 1 ? 4.5 : level === 2 ? 2.2 : 1.1;
    g.stroke();
  }
  g.globalAlpha = 1;

  // the rest of the product stays in sight, under a haze
  for (const [node, alpha] of view.haze ?? []) {
    if (alpha <= 0) continue;
    trace(g, node.polygon, to);
    g.rect(box.x, box.y, box.w, box.h);
    g.globalAlpha = alpha;
    g.fillStyle = 'rgba(238,242,231,.8)';
    g.fill('evenodd');
    g.globalAlpha = 1;
  }
  if (view.label) labels(g, view, standing, to);
  g.restore();
  return shown;
}

function frameOf(g, box) {
  const c = Math.min(14, box.w / 4), r = box.x + box.w, b = box.y + box.h;
  g.beginPath(); g.moveTo(box.x + c, box.y);
  g.arcTo(r, box.y, r, b, c); g.arcTo(r, b, box.x, b, c); g.arcTo(box.x, b, box.x, box.y, c); g.arcTo(box.x, box.y, r, box.y, c);
  g.closePath(); g.clip();
}

/** A bright edge around the field that is pointed at. */
export function drawHover(g, node, cam, box) {
  if (!node?.polygon) return;
  g.save();
  frameOf(g, box);
  g.lineJoin = 'round';
  trace(g, node.polygon, project(cam, box));
  g.fillStyle = 'rgba(255,255,255,.14)'; g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 4.5; g.stroke();
  g.strokeStyle = '#1c2612'; g.lineWidth = 1.5; g.stroke();
  g.restore();
}

const FONT = '"Work Sans Variable", "Work Sans", system-ui, sans-serif';

function wrap(g, text, width) {
  const lines = [];
  for (const word of text.split(' ')) {
    const last = lines[lines.length - 1];
    if (last !== undefined && g.measureText(`${last} ${word}`).width <= width) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

function labels(g, view, standing, to) {
  const inFocus = (n) => { while (n && n.depth > view.focus.depth) n = n.parent; return n === view.focus; };
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  for (const [node, fade] of standing) {
    // names change over halfway a flight, so two never stand on top of each other
    if (fade <= 0.5 || !inFocus(node)) continue;
    g.globalAlpha = 2 * fade - 1;
    const text = view.label(node), room = node.room * view.cam.k * 0.92;
    const [x, y] = to(node.middle);
    if (room < 13 || x < view.box.x || x > view.box.x + view.box.w || y < view.box.y || y > view.box.y + view.box.h) continue;
    for (const size of [19, 17, 15, 13, 11.5]) {
      g.font = `640 ${size}px ${FONT}`;
      const lines = wrap(g, text.name, room * 1.72), step = size * 1.14, h = lines.length * step + size * 1.25;
      const w = Math.max(...lines.map((l) => g.measureText(l).width), g.measureText(text.share).width);
      const only = !text.name || lines.length > 3 || Math.hypot(w / 2, h / 2) > room;
      if (only && size > 11.5) continue;
      if (only && room < 17) break;
      g.strokeStyle = 'rgba(250,251,244,.74)'; g.fillStyle = '#131a0b'; g.lineWidth = size * 0.28;
      const rows = only ? [] : lines, top = y - (rows.length * step + size * 0.25) / 2;
      g.shadowBlur = 0;
      rows.forEach((l, i) => { g.strokeText(l, x, top + i * step); g.fillText(l, x, top + i * step); });
      g.font = `480 ${only ? 11.5 : size * 0.9}px ${FONT}`;
      const yy = only ? y : top + rows.length * step + size * 0.1;
      g.strokeText(text.share, x, yy); g.fillText(text.share, x, yy);
      break;
    }
  }
  g.globalAlpha = 1;
}
