// Paints landscapes as farmland seen from the air.
import { random } from './layout.js';
import { colour, drought } from './colour.js';

const TILE = 256;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function tile(paint) {
  const c = document.createElement('canvas');
  c.width = c.height = TILE;
  paint(c.getContext('2d'));
  return c;
}

// Three kinds of ground. They only darken and lighten, the colour comes from the field itself.
const makeTiles = () => ({
  // crops in rows, bushy and uneven
  lush: tile((g) => {
    const r = random(7);
    for (let y = 0; y < TILE; y += 16) {
      g.fillStyle = 'rgba(12,30,0,.26)';
      g.fillRect(0, y + 10, TILE, 6);
      for (let x = 0; x < TILE; x += 8) {
        const s = 3.6 + r() * 2;
        for (const dx of x < 8 ? [0, TILE] : [0]) {
          g.fillStyle = `rgba(10,30,0,${0.1 + r() * 0.12})`;
          g.beginPath(); g.arc(x + dx + 1, y + 6.4, s, 0, 7); g.fill();
          g.fillStyle = `rgba(236,255,170,${0.08 + r() * 0.17})`;
          g.beginPath(); g.arc(x + dx - 0.6, y + 4.2, s * 0.62, 0, 7); g.fill();
        }
      }
    }
  }),
  // ripe grain with the double track of a tractor
  dry: tile((g) => {
    const r = random(11);
    for (let y = 0; y < TILE; y += 4) {
      g.fillStyle = `rgba(90,60,0,${0.05 + r() * 0.13})`;
      g.fillRect(0, y, TILE, 1.6);
      g.fillStyle = `rgba(255,250,210,${r() * 0.16})`;
      g.fillRect(0, y + 2, TILE, 1.4);
    }
    g.fillStyle = 'rgba(80,50,0,.27)';
    for (const y of [58, 70, 186, 198]) g.fillRect(0, y, TILE, 3.4);
  }),
  // bare earth, torn open
  arid: tile((g) => {
    const r = random(23), near = (n) => {
      const dots = Array.from({ length: n * n }, (_, i) => [((i % n) + 0.05 + r() * 0.9) / n, (Math.floor(i / n) + 0.05 + r() * 0.9) / n, r()]);
      return (u, v) => {
        let a = 9, b = 9, tone = 0;
        for (const [px, py, t] of dots) {
          let dx = Math.abs(u - px) % 1, dy = Math.abs(v - py) % 1;
          dx = Math.min(dx, 1 - dx); dy = Math.min(dy, 1 - dy);
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d < a) { b = a; a = d; tone = t; } else if (d < b) b = d;
        }
        return [b - a, tone];
      };
    }, large = near(4), fine = near(9), img = g.createImageData(TILE, TILE), w = 2 * Math.PI / TILE;
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      const u = x / TILE + 0.011 * Math.sin(y * w * 5) + 0.006 * Math.sin(y * w * 13 + 1), v = y / TILE + 0.011 * Math.sin(x * w * 5 + 2) + 0.006 * Math.sin(x * w * 11);
      const [d1, t1] = large(u, v), [d2, t2] = fine(u, v), k = (y * TILE + x) * 4;
      const crack = Math.max(0.62 * (1 - smooth(0.003, 0.014, d1)), 0.3 * (1 - smooth(0.002, 0.008, d2)) * (t1 > 0.35 ? 1 : 0.3));
      const light = (t1 - 0.5) * 0.09 + (t2 - 0.5) * 0.07 + (r() - 0.5) * 0.07;
      const on = crack > 0.04;
      img.data[k] = on ? 26 : light > 0 ? 255 : 20; img.data[k + 1] = on ? 11 : light > 0 ? 226 : 8; img.data[k + 2] = on ? 2 : light > 0 ? 180 : 0;
      img.data[k + 3] = 255 * (on ? crack : Math.abs(light));
    }
    g.putImageData(img, 0, 0);
  }),
});
let tiles;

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

function ground(g, node, dryness, cam, to) {
  const kinds = [['lush', 1 - smooth(0.3, 0.52, dryness)], ['dry', smooth(0.3, 0.52, dryness) * (1 - smooth(0.62, 0.84, dryness))], ['arid', smooth(0.62, 0.84, dryness)]];
  const [x, y] = to(node.middle), turn = ((node.seed % 180) * Math.PI) / 180;
  for (const [kind, weight] of kinds) {
    if (weight < 0.02) continue;
    const pattern = g.createPattern(tiles[kind], 'repeat');
    // Rows have one width at rest. During a flight the old ones grow and fade while the new ones come in.
    for (const [k, alpha] of g.weave) {
      if (alpha < 0.02) continue;
      const s = (cam.k / k) * (kind === 'arid' ? 0.8 : 0.5);
      pattern.setTransform(new DOMMatrix().translate(x, y).rotate((turn * 180) / Math.PI).scale(s));
      g.globalAlpha = weight * alpha * g.fade;
      g.fillStyle = pattern;
      g.fill();
    }
  }
  g.globalAlpha = g.fade;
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

function plantTrees(g, node, dryness, cam, to, palette) {
  const left = 0.85 * (1 - smooth(0.2, 0.62, dryness));
  if (left <= 0) return;
  const crown = palette === 'safe' ? ['#0f4353', '#3c8a96'] : ['#264a10', '#6c9a35'];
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

const outside = (node, cam, box) => {
  const [x0, y0, x1, y1] = node.box, cx = box.x + box.w / 2, cy = box.y + box.h / 2;
  return (x1 - cam.x) * cam.k + cx < box.x || (x0 - cam.x) * cam.k + cx > box.x + box.w || (y1 - cam.y) * cam.k + cy < box.y || (y0 - cam.y) * cam.k + cy > box.y + box.h;
};

/**
 * view: { root, focus, cam, box, reveal(node) → 0..1, reference, palette, hover, label(node), haze: [[node, 0..1]], ring: 0..1,
 *         weave: [[scale the rows were drawn for, 0..1]] }
 * Returns the fields that ended up on screen, for pointing at them.
 */
export function drawLandscape(g, view) {
  tiles ??= makeTiles();
  const { root, focus, cam, box, palette } = view, to = project(cam, box), shown = [];
  g.save();
  const c = 14, r = box.x + box.w, b = box.y + box.h;
  g.beginPath(); g.moveTo(box.x + c, box.y);
  g.arcTo(r, box.y, r, b, c); g.arcTo(r, b, box.x, b, c); g.arcTo(box.x, b, box.x, box.y, c); g.arcTo(box.x, box.y, r, box.y, c);
  g.closePath(); g.clip();
  g.fade = 1;
  g.weave = view.weave ?? [[cam.k, 1]];
  g.lineJoin = 'round';

  // a slab of land: shadow on the table, earth along the edge
  const edge = Math.min(9, cam.k * 0.03);
  if (cam.k * root.box[2] < box.w * 3) {
    g.save();
    g.shadowColor = 'rgba(30,40,15,.35)'; g.shadowBlur = 20 * (g.density ?? 1); g.shadowOffsetY = 7 * (g.density ?? 1);
    trace(g, root.polygon, (p) => { const q = to(p); return [q[0], q[1] + edge]; });
    g.fillStyle = '#3d2817'; g.fill();
    g.restore();
  }

  const lines = [];
  const visit = (node, fade) => {
    if (outside(node, cam, box)) return;
    const t = node.children.length && node.open ? view.reveal(node) : 0;
    if (t < 1) {
      const dryness = drought(node.value / view.reference);
      g.fade = g.globalAlpha = fade;
      trace(g, node.polygon, to);
      g.fillStyle = colour(dryness, palette); g.fill();
      if (node.area * cam.k * cam.k > 150) {
        ground(g, node, dryness, cam, to);
        plantTrees(g, node, dryness, cam, to, palette);
      }
      if (t < 0.5) shown.push(node);
    }
    if (t > 0) {
      for (const c of node.children) visit(c, fade * t);
      for (const c of node.children) lines.push([c, fade * t]);
    }
  };
  visit(root, 1);
  lines.push([root, 1]);
  // hedges: thick around the large steps, thin further down
  lines.sort((a, b) => b[0].depth - a[0].depth);
  for (const [node, fade] of lines) {
    if (outside(node, cam, box)) continue;
    const level = node.depth - focus.depth;
    trace(g, node.polygon, to);
    g.globalAlpha = fade;
    g.strokeStyle = palette === 'safe' ? '#12303a' : '#1f3310';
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
  if (view.ring > 0) {
    const [x, y] = to([0, 0]);
    g.globalAlpha = view.ring;
    g.strokeStyle = '#6d7762'; g.lineWidth = 1.5; g.setLineDash([5, 6]);
    g.beginPath(); g.arc(x, y, cam.k, 0, 7); g.stroke();
    g.setLineDash([]);
    g.globalAlpha = 1;
  }
  if (view.hover && view.hover.polygon) {
    trace(g, view.hover.polygon, to);
    g.fillStyle = 'rgba(255,255,255,.16)'; g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 4; g.stroke();
    g.strokeStyle = '#1c2612'; g.lineWidth = 1.5; g.stroke();
  }
  if (view.label) labels(g, view, shown, to);
  g.restore();
  return shown;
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

function labels(g, view, shown, to) {
  const inFocus = (n) => { while (n && n.depth > view.focus.depth) n = n.parent; return n === view.focus; };
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  for (const node of shown) {
    if (!inFocus(node)) continue;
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
      g.strokeStyle = 'rgba(250,251,244,.62)'; g.fillStyle = '#131a0b'; g.lineWidth = size * 0.24;
      const rows = only ? [] : lines, top = y - (rows.length * step + size * 0.25) / 2;
      g.shadowBlur = 0;
      rows.forEach((l, i) => { g.strokeText(l, x, top + i * step); g.fillText(l, x, top + i * step); });
      g.font = `480 ${only ? 11.5 : size * 0.9}px ${FONT}`;
      const yy = only ? y : top + rows.length * step + size * 0.1;
      g.strokeText(text.share, x, yy); g.fillText(text.share, x, yy);
      break;
    }
  }
}
