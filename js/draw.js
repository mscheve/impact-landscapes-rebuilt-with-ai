// Paints landscapes as farmland seen from the air, in the style of the 2022 original: flat green, yellow and brown,
// rows across every field and thick dark hedges. New is what makes it a place: rows that follow the longest side,
// a headland where the tractor turns, one sun for all shadows, trees in the hedges and life on the land.
import { random, edgeDistance } from './layout.js';
import { colour, weight, THEMES, mix, bright } from './colour.js';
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

function fill(g, name, strength, cam, [x, y], turn, zoom = 1) {
  if (strength < 0.02) return;
  const pattern = g.createPattern(texture(name), 'repeat');
  // Rows have one width at rest. During a flight the old ones grow and fade while the new ones come in.
  for (const [k, alpha] of g.weave) {
    if (alpha < 0.02) continue;
    pattern.setTransform(new DOMMatrix().translate(x, y).rotate(turn).scale((cam.k / k) * zoom * 0.5));
    g.globalAlpha = strength * alpha * g.fade;
    g.fillStyle = pattern;
    g.fill();
  }
  g.globalAlpha = g.fade;
}

/** People plough along the longest side of a field. */
function angleOf(node) {
  if (node.angle === undefined) {
    let far = 0;
    const p = node.polygon;
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l > far) { far = l; node.angle = Math.atan2(b[1] - a[1], b[0] - a[0]); }
    }
    if (node.angle > Math.PI / 2) node.angle -= Math.PI;
    if (node.angle <= -Math.PI / 2) node.angle += Math.PI;
  }
  return node.angle;
}

/** The colour of the page around the landscapes. */
export const PAPER = '#f4f6ee';
const HEDGE = '#1a2a05', HEDGE_SAFE = '#0f2b2b';
const hedge = (level, k) => Math.min(level <= 1 ? 6 : level === 2 ? 2.8 : 1.3, Math.max(1, k * 0.045));

/** The current path is the field. base: its colour, heavy: 0..1, sort: what grows on it. */
function field(g, { node, base, heavy, theme, solid, sort, line, safe }, cam, to) {
  const at = to(node.middle), turn = (angleOf(node) * 180) / Math.PI, room = node.room * cam.k, own = THEMES[theme].ground;
  const much = own === 'stubble' ? 0 : solid ? 1 : smooth(0.42, 0.7, heavy);
  const inset = (depth, style, alpha) => { g.globalAlpha = g.fade * alpha; g.strokeStyle = style; g.lineWidth = 2 * depth; g.stroke(); g.globalAlpha = g.fade; };
  g.save();
  g.clip();
  if (much < 1) {
    const ripe = own === 'stubble' ? (solid ? 0.35 : smooth(0.62, 0.95, heavy)) : 0, rows = 1 - much;
    if (sort === 'orchard') fill(g, 'orchard', rows, cam, at, turn);
    else if (sort === 'cleared') fill(g, 'stumps', rows, cam, at, turn);
    else {
      fill(g, 'rows', rows * (1 - ripe), cam, at, turn);
      fill(g, 'stubble', rows * ripe, cam, at, turn);
      const head = Math.min(15, room * 0.24);
      if (head > 6 && !much) { inset(head + line / 2, base, 1); inset(head + line / 2 - 2, '#000', 0.15); inset(head + line / 2 - 4.4, base, 1); }
    }
  }
  if (much > 0) {
    if (own === 'lake') {
      const s = Math.min(9, room * 0.16);
      inset(line / 2 + s * 2.6, 'rgb(255,255,255)', 0.13 * much); inset(line / 2 + s * 1.5, 'rgb(255,255,255)', 0.2 * much); inset(line / 2 + s * 0.7, '#dfc98f', much);
      fill(g, 'waves', much, cam, at, 0);
    } else if (own === 'quarry') {
      const step = Math.min(13, Math.max(6, room * 0.13));
      for (let i = Math.min(9, Math.floor((room * 0.86) / step)); i > 0; i--) {
        const d = line / 2 + i * step + (node.seed % 5) * 0.4;
        inset(d + 1.6, '#2a2116', 0.5 * much); inset(d, mix(base, i % 2 ? '#fff6dc' : '#a08a62', i % 2 ? 0.24 : 0.16), much);
      }
      fill(g, 'gravel', much, cam, at, turn);
    } else if (own === 'air') fill(g, 'rows', much, cam, at, turn);
    else fill(g, own, much, cam, at, turn);
  }
  if (room > 24) fill(g, 'mottle', 1, cam, at, 0, 2.4);
  // the hedge throws its shadow onto the field
  if (room > 12) { g.translate(line * 0.45, line * 0.55); g.globalAlpha = g.fade * 0.26; g.strokeStyle = safe ? '#001a1a' : '#0c1600'; g.lineWidth = line + Math.min(4, room * 0.08); g.stroke(); }
  g.restore();
  g.globalAlpha = g.fade;
}

// Clouds of exhaust and dust that drift over a field.
function clouds(g, node, much, cam, to) {
  if (much < 0.1) return;
  node.clouds ??= (() => {
    const r = random(node.seed + 9), [x0, y0, x1, y1] = node.box, out = [];
    for (let i = 0; i < 7; i++) {
      const s = node.room * (0.17 + r() * 0.16), cx = x0 + r() * (x1 - x0), cy = y0 + r() * (y1 - y0);
      out.push(Array.from({ length: 7 }, (_, j) => [cx + (j - 3) * s * 0.52 + (r() - 0.5) * s * 0.3, cy + (r() - 0.5) * s * 0.7, s * (0.42 + r() * 0.35) * (1 - Math.abs(j - 3) * 0.13)]));
    }
    return out;
  })();
  g.save(); g.clip();
  const puff = (list, dx, dy, grow) => { g.beginPath(); for (const [x, y, s] of list) { const [px, py] = to([x, y]); g.moveTo(px + dx + s * cam.k * grow, py + dy); g.arc(px + dx, py + dy, s * cam.k * grow, 0, 7); } g.fill(); };
  for (const list of node.clouds.slice(0, Math.ceil(much * node.clouds.length))) {
    const lift = list[3][2] * cam.k;
    g.globalAlpha = g.fade * 0.2; g.fillStyle = '#101a10'; puff(list, lift * 0.75, lift * 0.95, 1);
    g.globalAlpha = g.fade; g.fillStyle = '#b9bab1'; puff(list, 0, 0, 1);
    g.fillStyle = '#dfdfd6'; puff(list, -lift * 0.1, -lift * 0.14, 0.82);
  }
  g.restore(); g.globalAlpha = g.fade;
}

// Trees that grew out of the hedge. The drier the field, the fewer are left.
function trees(node) {
  if (node.trees) return node.trees;
  const r = random(node.seed), size = Math.sqrt(node.area), out = [];
  const p = node.polygon, [mx, my] = node.middle;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let d = r() * size * 0.3; d < l; d += size * (r() < 0.55 ? 0.035 + r() * 0.03 : 0.14 + r() * 0.3)) {
      const f = d / l, s = size * (0.015 + r() * 0.016), x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f, m = Math.hypot(mx - x, my - y) || 1;
      out.push([x + ((mx - x) / m) * s * 0.7, y + ((my - y) / m) * s * 0.7, s, r()]);
    }
  }
  return (node.trees = out);
}
function plantTrees(g, node, left, cam, to, safe) {
  const crown = safe ? ['#0f3d3a', '#3f8a80'] : ['#23380a', '#55781c'];
  for (const [x, y, s, luck] of trees(node)) {
    const r = Math.min(9, s * cam.k);
    if (luck > left || r < 1.6) continue;
    const [px, py] = to([x, y]);
    g.fillStyle = 'rgba(10,20,0,.28)'; g.beginPath(); g.arc(px + r * 0.6, py + r * 0.75, r, 0, 7); g.fill();
    g.fillStyle = crown[0]; g.beginPath(); g.arc(px, py, r, 0, 7); g.fill();
    g.fillStyle = crown[1]; g.beginPath(); g.arc(px - r * 0.24, py - r * 0.28, r * 0.56, 0, 7); g.fill();
  }
}

// Where cattle and buildings go: loose over the field, clear of the name in the middle.
function places(node) {
  if (node.places) return node.places;
  const r = random(node.seed + 5), size = Math.min(Math.sqrt(node.area) * 0.1, node.room * 0.28), [mx, my] = node.middle, [x0, y0, x1, y1] = node.box, out = [];
  // roughly how wide this field is on screen once the step above it fills the view, against a name of at most 140 pixels
  const top = (node.parent ?? node).box, wide = (node.room / (top[2] - top[0])) * 360, fx = Math.min(0.95, 74 / wide), fy = Math.min(0.72, 46 / wide);
  for (let i = 0; i < 260 && out.length < 6; i++) {
    const p = [x0 + r() * (x1 - x0), y0 + r() * (y1 - y0)];
    if (!polygonContains(node.polygon, p) || edgeDistance(node.polygon, p) < size * 1.5) continue;
    if (((p[0] - mx) / (node.room * fx + size)) ** 2 + ((p[1] - my) / (node.room * fy + size)) ** 2 < 1) continue;
    if (out.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < size * 2.6)) continue;
    out.push([...p, size, Math.floor(r() * 12)]);
  }
  // the building stands close to the hedge, the rest is spread out
  return (node.places = out.sort((a, b) => edgeDistance(node.polygon, a) - edgeDistance(node.polygon, b)));
}
/** A line across the field, along its rows and clear of the middle: a road or a row of pylons. */
function across(node, off) {
  const a = angleOf(node), dx = Math.cos(a), dy = Math.sin(a), [mx, my] = node.middle;
  const side = edgeDistance(node.polygon, [mx - dy * node.room * 0.5, my + dx * node.room * 0.5]) > 0 && node.seed % 2 ? 1 : -1;
  const c = [mx - dy * node.room * off * side, my + dx * node.room * off * side], reach = Math.hypot(node.box[2] - node.box[0], node.box[3] - node.box[1]);
  return { c, dx, dy, a, from: [c[0] - dx * reach, c[1] - dy * reach], till: [c[0] + dx * reach, c[1] + dy * reach] };
}
function signs(g, node, cam, to, line) {
  const name = sign(node), room = node.room * cam.k;
  if (!name || room < 9) return;
  if (room < 17) { const [x, y] = to(node.middle); draw(g, name, x, y, room * 0.6, node); return; }
  const inside = (p, d) => polygonContains(node.polygon, p) && edgeDistance(node.polygon, p) > d;
  if (name === 'transport' || name === 'energy') {
    const road = name === 'transport', { c, dx, dy, a, from, till } = across(node, 0.7), w = Math.min(26, Math.max(4, Math.sqrt(node.area) * 0.075 * cam.k)), size = Math.min(15, Math.max(5, node.room * cam.k * 0.24));
    g.save(); trace(g, node.polygon, to); g.clip();
    const stroke = (width, style, dash = [], shift = 0) => { g.lineWidth = width; g.strokeStyle = style; g.setLineDash(dash); g.beginPath(); const p = to(from), q = to(till); g.moveTo(p[0] - dy * shift, p[1] + dx * shift); g.lineTo(q[0] - dy * shift, q[1] + dx * shift); g.stroke(); };
    if (road) { stroke(w * 1.5, 'rgba(26,42,5,.3)'); stroke(w * 1.24, '#e6dfc4'); stroke(w, '#74746c'); stroke(Math.max(0.8, w * 0.07), '#fbf7e4', [w * 0.45, w * 0.4]); }
    else for (const s of [-0.62, 0, 0.62]) stroke(Math.max(0.6, size * 0.055), 'rgba(22,28,14,.7)', [], s * size);
    g.setLineDash([]);
    for (const [t, n] of road ? [[-0.62, 0], [0.55, 1]] : [[-1.5, 0], [-0.5, 1], [0.5, 2], [1.5, 3]]) {
      const reach = road ? node.room * 1.3 : Math.max(node.room * 0.8, (size * 4) / cam.k), p = [c[0] + dx * reach * t, c[1] + dy * reach * t];
      if (!inside(p, (road ? w * 0.7 : line) / cam.k)) continue;
      const [x, y] = to(p);
      draw(g, name, x, y, road ? w * 0.62 : size, { ...node, seed: node.seed + n }, a);
    }
    g.restore();
    return;
  }
  const count = { animal: 5, cleared: 3, factory: 1, shop: 1, kitchen: 2, packaging: 2, chemistry: 2, fish: 3, orchard: 0 }[name];
  places(node).slice(0, count).forEach(([x, y, s, n], i) => {
    const size = Math.min(19, s * cam.k), [px, py] = to([x, y]);
    if (size > 4) draw(g, name, px, py, i || name !== 'animal' ? size : size * 1.15, node, i && name === 'animal' ? 0 : angleOf(node), i, n);
  });
}

const outside = (node, cam, box) => {
  const [x0, y0, x1, y1] = node.box, cx = box.x + box.w / 2, cy = box.y + box.h / 2;
  return (x1 - cam.x) * cam.k + cx < box.x || (x0 - cam.x) * cam.k + cx > box.x + box.w || (y1 - cam.y) * cam.k + cy < box.y || (y0 - cam.y) * cam.k + cy > box.y + box.h;
};
/** What a lighter product saves shows as a dashed ring with the size of the heaviest. They touch at the bottom, as in 2022. */
export const ringMiddle = (root) => (root.box[2] < 0.995 ? root.box[2] - 1 : 0);

/**
 * view: { root, focus, cam, box, reveal(node) → 0..1, reference, safe, theme, label(node), haze: [[node, 0..1]],
 *         weave: [[scale the rows were drawn for, 0..1]] }
 * A node may carry its own theme. Then its ground says which harm it is, at full strength, and only the size says how much.
 * Returns the fields that ended up on screen, for pointing at them.
 */
export function drawLandscape(g, view) {
  const { root, focus, cam, box, safe } = view, to = project(cam, box), shown = [], level = (n) => n.depth - focus.depth;
  g.save();
  frameOf(g, box);
  g.fade = 1;
  g.weave = view.weave ?? [[cam.k, 1]];
  g.lineJoin = 'round';

  const density = g.density ?? 1, less = 1 - root.box[2] ** 2;
  if (cam.k < box.w * 3) {
    const [ox, oy] = to([0, 0]);
    g.save();
    g.shadowColor = 'rgba(30,40,15,.22)'; g.shadowBlur = 16 * density; g.shadowOffsetY = 5 * density;
    g.beginPath(); g.arc(ox, oy, cam.k * root.box[2] * 0.998, 0, 7);
    g.fillStyle = HEDGE; g.fill();
    g.restore();
    if (root.box[2] < 0.995) {
      g.globalAlpha = 1 - (view.gray ?? 0) * 0.6;
      const [x, y] = to([0, ringMiddle(root)]), size = Math.max(11.5, Math.min(15, cam.k * 0.085)), text = `${Math.round(less * 100)}% less`;
      g.font = `500 ${size}px ${FONT}`;
      const gap = view.label && cam.k > 70 ? (g.measureText(text).width / 2 + 8) / cam.k : 0;
      g.strokeStyle = '#7d8672'; g.lineWidth = 1.2; g.setLineDash([5, 5]);
      g.beginPath(); g.arc(x, y, cam.k, -Math.PI / 2 + gap, Math.PI * 1.5 - gap); g.stroke(); g.setLineDash([]);
      if (gap) { g.fillStyle = '#4c5a40'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x, y - cam.k); }
      g.globalAlpha = 1;
    }
  }

  const lines = [], standing = [], woods = [], sky = [];
  const visit = (node, fade, own) => {
    if (outside(node, cam, box)) return;
    const solid = node.theme ?? own, t = node.children.length && node.open ? view.reveal(node) : 0;
    if (t < 1) {
      const heavy = weight(node.value / view.reference), theme = solid ?? view.theme, sort = sign(node), line = hedge(level(node), cam.k * root.box[2]);
      g.fade = g.globalAlpha = fade;
      // patches of one crop are never quite the same colour
      const base = solid && !safe ? mix(THEMES[solid].solid, node.seed % 2 ? '#ffffff' : '#000000', (node.seed % 7) * 0.012) : colour(solid ? 0.5 + (node.seed % 7) * 0.03 : heavy, theme, safe);
      node.tint = base;
      trace(g, node.polygon, to);
      g.fillStyle = base; g.fill();
      if (node.area * cam.k * cam.k > 150) {
        field(g, { node, base, heavy, theme, solid, sort, line, safe }, cam, to);
        if (THEMES[theme].ground === 'air') sky.push([node, solid ? 1 : smooth(0.42, 0.7, heavy), fade * (1 - t)]);
        const left = solid ? 0.55 : 0.95 * (1 - smooth(0.3, 0.85, heavy));
        if (left > 0.05) woods.push([node, left, fade * (1 - t)]);
      }
      if (t < 0.5) { shown.push(node); standing.push([node, fade * (1 - 2 * t), line]); }
    }
    if (t > 0) {
      for (const c of node.children) visit(c, fade * t, solid);
      for (const c of node.children) lines.push([c, fade * t]);
    }
  };
  visit(root, 1, null);
  g.setLineDash([]);
  for (const [node, fade, line] of standing) { g.globalAlpha = fade; signs(g, node, cam, to, line); }
  for (const [node, much, fade] of sky) { g.fade = fade; trace(g, node.polygon, to); clouds(g, node, much, cam, to); }
  lines.push([root, 1]);
  // hedges: thick around the large steps, thin further down
  lines.sort((a, b) => b[0].depth - a[0].depth);
  for (const [node, fade] of lines) {
    if (outside(node, cam, box)) continue;
    trace(g, node.polygon, to);
    g.globalAlpha = fade;
    g.strokeStyle = safe ? HEDGE_SAFE : HEDGE;
    g.lineWidth = hedge(level(node), cam.k * root.box[2]);
    g.stroke();
  }
  // inside the circle only, so the outline stays as crisp as it was
  g.save(); trace(g, root.polygon, to); g.clip();
  for (const [node, left, fade] of woods) { g.globalAlpha = fade; plantTrees(g, node, left, cam, to, safe); }
  g.restore();
  g.globalAlpha = 1;

  // the rest of the product stays in sight, under a haze
  for (const [node, alpha] of view.haze ?? []) {
    if (alpha <= 0) continue;
    trace(g, node.polygon, to);
    g.rect(box.x, box.y, box.w, box.h);
    g.globalAlpha = alpha;
    g.fillStyle = 'rgba(244,246,238,.82)'; g.globalCompositeOperation = 'source-atop'; // only on the land, or the page around it shifts a shade
    g.fill('evenodd');
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
  // a product without the step that was chosen steps back: no colour, no names
  const gray = view.gray ?? 0;
  if (gray > 0) {
    g.save();
    const [cx, cy] = to([0, 0]);
    g.beginPath(); g.arc(cx, cy, root.box[2] * cam.k + 4, 0, 7); g.clip();
    g.globalAlpha = gray; g.globalCompositeOperation = 'saturation'; g.fillStyle = '#808080'; g.fillRect(box.x, box.y, box.w, box.h);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = gray * 0.66; g.fillStyle = PAPER; g.fillRect(box.x, box.y, box.w, box.h);
    g.restore();
    if (view.label && view.note) {
      const [x, y] = [box.x + box.w / 2, to([0, 0])[1]];
      g.globalAlpha = gray; g.font = `600 16px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.lineWidth = 9; g.strokeStyle = PAPER; g.fillStyle = '#56624a';
      const lines = wrap(g, view.note, Math.max(110, Math.min(box.w - 40, root.box[2] * cam.k * 1.5)));
      lines.forEach((l, i) => g.strokeText(l, x, y + (i - (lines.length - 1) / 2) * 20)); lines.forEach((l, i) => g.fillText(l, x, y + (i - (lines.length - 1) / 2) * 20));
      g.globalAlpha = 1;
    }
  }
  if (view.label && gray < 0.5) labels(g, view, standing, to);
  g.restore();
  // up close the land runs on beyond the view, so it fades out instead of being cut off
  const [mx, my] = to([0, 0]), wide = cam.k * root.box[2];
  if (mx - wide < box.x - 2 || mx + wide > box.x + box.w + 2 || my - wide < box.y - 2 || my + wide > box.y + box.h + 2) {
    g.globalCompositeOperation = 'source-atop';
    const fade = 30, side = (x0, y0, x1, y1, x, y, w, h) => { const f = g.createLinearGradient(x0, y0, x1, y1); f.addColorStop(0, PAPER); f.addColorStop(1, 'rgba(244,246,238,0)'); g.fillStyle = f; g.fillRect(x, y, w, h); }, r = box.x + box.w, b = box.y + box.h;
    side(box.x + 1, 0, box.x + fade, 0, box.x - 1, box.y - 1, fade, box.h + 2); side(r - 1, 0, r - fade, 0, r - fade + 1, box.y - 1, fade, box.h + 2);
    side(0, box.y + 1, 0, box.y + fade, box.x - 1, box.y - 1, box.w + 2, fade); side(0, b - 1, 0, b - fade, box.x - 1, b - fade + 1, box.w + 2, fade);
    g.globalCompositeOperation = 'source-over';
  }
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
      // a patch in the colour of the field, as in 2022, so the rows do not run through the letters
      const light = bright(node.tint) < 0.19;
      g.strokeStyle = node.tint; g.fillStyle = light ? '#fff6dd' : '#141c03'; g.lineWidth = size * 0.55;
      const rows = only ? [] : lines, top = y - (rows.length * step + size * 0.25) / 2;
      g.shadowBlur = 0;
      rows.forEach((l, i) => g.strokeText(l, x, top + i * step));
      rows.forEach((l, i) => g.fillText(l, x, top + i * step));
      g.font = `480 ${only ? 11.5 : size * 0.9}px ${FONT}`;
      const yy = only ? y : top + rows.length * step + size * 0.1;
      g.strokeText(text.share, x, yy); g.fillText(text.share, x, yy);
      break;
    }
  }
  g.globalAlpha = 1;
}

/** A small field for the legend. */
export function swatch(g, theme, size, safe) {
  const p = [[0, 0], [1, 0], [1, 1], [0, 1]], node = { polygon: p, middle: [0.5, 0.5], room: 0.62, box: [0, 0, 1, 1], seed: 4, angle: -0.5, area: 1 }, to = ([x, y]) => [x * size, y * size];
  const base = safe ? colour(0.55, theme, true) : THEMES[theme].solid;
  g.fade = 1; g.weave = [[1, 1]];
  trace(g, p, to); g.fillStyle = base; g.fill();
  field(g, { node, base, heavy: 0.6, theme, solid: true, line: 0, safe }, { k: 1 }, to);
  if (THEMES[theme].ground === 'air') { trace(g, p, to); node.room = 0.8; clouds(g, node, 1, { k: size }, to); }
}
