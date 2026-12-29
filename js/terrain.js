// What the ground looks like, and what stands on it. The ground tells which harm it is and how heavy,
// the things on it tell what kind of step it is: cattle, a factory, a road.
import { random } from './layout.js';

const TILE = 256;
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function tile(paint) {
  const c = document.createElement('canvas');
  c.width = c.height = TILE;
  paint(c.getContext('2d'));
  return c;
}

// Distance to the nearest and second nearest of n × n loose dots, on a surface that repeats.
const cellular = (r, n) => {
  const dots = Array.from({ length: n * n }, (_, i) => [((i % n) + 0.05 + r() * 0.9) / n, (Math.floor(i / n) + 0.05 + r() * 0.9) / n, r()]);
  return (u, v) => {
    let a = 9, b = 9, tone = 0;
    for (const [px, py, t] of dots) {
      let dx = Math.abs(u - px) % 1, dy = Math.abs(v - py) % 1;
      dx = Math.min(dx, 1 - dx); dy = Math.min(dy, 1 - dy);
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < a) { b = a; a = d; tone = t; } else if (d < b) b = d;
    }
    return [a, b - a, tone];
  };
};
const W = (2 * Math.PI) / TILE;
/** at(x, y) → [r, g, b, alpha 0..1] */
const pixels = (at) => tile((g) => {
  const img = g.createImageData(TILE, TILE);
  for (let y = 0, k = 0; y < TILE; y++) for (let x = 0; x < TILE; x++, k += 4) {
    const p = at(x, y);
    img.data[k] = p[0]; img.data[k + 1] = p[1]; img.data[k + 2] = p[2]; img.data[k + 3] = 255 * Math.max(0, Math.min(1, p[3]));
  }
  g.putImageData(img, 0, 0);
});
const tone = (v, light = [255, 240, 205], dark = [20, 10, 0]) => [...(v > 0 ? light : dark), Math.abs(v)];

// Each texture is made once, when it is first needed. They darken and lighten, the colour comes from the field itself.
const PAINT = {
  // crops in rows, bushy and uneven
  lush: () => tile((g) => {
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
  dry: () => tile((g) => {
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
  // bare earth, torn open by heat
  scorched: () => {
    const r = random(23), large = cellular(r, 4), fine = cellular(r, 9);
    return pixels((x, y) => {
      const u = x / TILE + 0.011 * Math.sin(y * W * 5) + 0.006 * Math.sin(y * W * 13 + 1), v = y / TILE + 0.011 * Math.sin(x * W * 5 + 2) + 0.006 * Math.sin(x * W * 11);
      const [, d1, t1] = large(u, v), [, d2, t2] = fine(u, v);
      const crack = Math.max(0.66 * (1 - smooth(0.003, 0.014, d1)), 0.3 * (1 - smooth(0.002, 0.008, d2)) * (t1 > 0.35 ? 1 : 0.3));
      return crack > 0.04 ? [38, 8, 2, crack] : tone((t1 - 0.5) * 0.1 + (t2 - 0.5) * 0.07 + (r() - 0.5) * 0.07, [255, 205, 150]);
    });
  },
  // ripples with the light on them
  lake: () => {
    const r = random(31), a = cellular(r, 5), b = cellular(r, 8);
    return pixels((x, y) => {
      const u = x / TILE + 0.02 * Math.sin(y * W * 3), v = (y / TILE) + 0.02 * Math.sin(x * W * 2 + 1);
      const glint = 0.42 * (1 - smooth(0, 0.028, a(u, v)[1])) + 0.2 * (1 - smooth(0, 0.016, b(u, v)[1]));
      return glint > 0.03 ? [235, 250, 255, glint * (0.55 + 0.45 * Math.sin(y * W * 2 + x * W))] : tone(-0.06 - 0.05 * Math.sin(y * W * 3 + Math.sin(x * W * 2)), undefined, [0, 20, 60]);
    });
  },
  // bare soil in deep, straight furrows
  ploughed: () => {
    const r = random(41);
    return pixels((x, y) => {
      const f = ((y + 1.6 * Math.sin(x * W * 3)) % 16) / 16, ridge = Math.sin(f * 2 * Math.PI);
      return tone(ridge * (ridge > 0 ? 0.2 : 0.34) + (r() - 0.5) * 0.16, [255, 236, 205], [35, 18, 4]);
    });
  },
  // drifting smoke
  smog: () => pixels((x, y) => {
    let v = 0;
    for (const [fx, fy, p, s] of [[1, 2, 0, 1], [2, 1, 2, 0.8], [3, 4, 1, 0.55], [5, 3, 4, 0.4], [7, 8, 3, 0.25], [11, 9, 5, 0.18]])
      v += s * Math.sin(x * W * fx + p + 1.4 * Math.sin(y * W * fy)) * Math.cos(y * W * fy + p);
    return tone(v * 0.17, [255, 255, 255], [30, 28, 38]);
  }),
  // terraces dug down in steps
  quarry: () => {
    const r = random(53), a = cellular(r, 3);
    return pixels((x, y) => {
      const [d, , t] = a(x / TILE + 0.012 * Math.sin(y * W * 6), y / TILE + 0.012 * Math.sin(x * W * 5)), step = (d * 26 + t) % 1;
      return step < 0.16 ? [20, 18, 14, 0.42] : tone((step - 0.5) * 0.24 + (r() - 0.5) * 0.12);
    });
  },
  // a film of something that should not be there
  toxic: () => pixels((x, y) => {
    const v = Math.sin(9 * (Math.sin(x * W + 1.2 * Math.sin(y * W * 2)) + Math.cos(y * W + 0.8 * Math.sin(x * W * 3))) * 0.8);
    return v > 0.55 ? [232, 255, 190, (v - 0.55) * 0.75] : tone(-0.1 - 0.12 * smooth(0.2, -0.9, v), undefined, [30, 8, 50]);
  }),
  // a closed forest from above
  forest: () => tile((g) => {
    const r = random(61), trees = Array.from({ length: 230 }, () => [r() * TILE, r() * TILE, 9 + r() * 7, r()]).sort((a, b) => a[2] - b[2]);
    g.fillStyle = '#1d4430'; g.fillRect(0, 0, TILE, TILE);
    for (const [x, y, s, t] of trees) for (const dx of [-TILE, 0, TILE]) for (const dy of [-TILE, 0, TILE]) {
      if (x + dx < -20 || x + dx > TILE + 20 || y + dy < -20 || y + dy > TILE + 20) continue;
      g.fillStyle = 'rgba(6,24,14,.5)';
      g.beginPath(); g.arc(x + dx + s * 0.28, y + dy + s * 0.34, s, 0, 7); g.fill();
      g.fillStyle = ['#2b5f3f', '#336b45', '#2a6650', '#3f7549'][Math.floor(t * 4)];
      g.beginPath(); g.arc(x + dx, y + dy, s, 0, 7); g.fill();
      g.fillStyle = 'rgba(190,225,150,.2)';
      g.beginPath(); g.arc(x + dx - s * 0.28, y + dy - s * 0.32, s * 0.52, 0, 7); g.fill();
    }
  }),
};
const made = {};
export const texture = (name) => (made[name] ??= PAINT[name]());

/* ---------- what kind of step is it ---------- */
export const SIGNS = {
  cleared: 'Felled forest', animal: 'Livestock', fish: 'Fishing', orchard: 'Trees and shrubs', energy: 'Energy', transport: 'Transport',
  chemistry: 'Fertiliser and chemicals', factory: 'Factory', packaging: 'Packaging', shop: 'Shop', kitchen: 'Kitchen',
};
// The order matters: "drying milk" is a factory, "heat for the dairy" is energy.
const TELLS = [
  ['cleared', /clear-cutting|land use change|deforest/i],
  ['energy', /electric|\bheat\b|heat production|natural gas|\bdiesel|\bfuel|\bsteam|\bpower\b|\bcooking$|\bbaking\b|^cooking\b|boiler|\bcoal\b|energy/i],
  ['transport', /transport|freight|lorry|\bship\b|\btruck|\btravel|\bcommut|\bvans?\b|\bdelivery|\bcar\b|\bflight/i],
  ['packaging', /packag|cardboard|\bplastic|\bglass\b|\bcan\b|carton|pallet/i],
  ['chemistry', /fertili|\burea\b|ammoni|nitrogen|nitrate|phosphate|phosphor|potassium|pesticid|herbicid|fungicid|\blime\b|chemical|\bacid\b/i],
  ['shop', /^shop$|supermarket|\bretail/i],
  ['kitchen', /^kitchen$|consum(er|ption) stage/i],
  ['factory', /^factory$|process(ing)?\b|drying|evaporat|refin|\bmill\b|milling|pasteuri|production of|manufactur|crushing|slaughter|\bplant\b.*operation|\bprinting|\bwaste/i],
  ['fish', /\bfish|tuna|salmon|\bcod\b|anchov|sardine|mackerel|herring|shrimp|prawn|squid|mussel|oyster|scallop|crab|lobster|surimi|trout|haddock|pollock|trawl|seine/i],
  ['animal', /beef|\bcow\b|cows\b|cattle|veal|\bpork|\bpig|\bham\b|sausage|bacon|\blamb|sheep|\bgoat|chicken|turkey|\bduck|goose|poultry|broiler|\beggs?\b|\bmilk|cheese|butter|cream|yogh?urt|mozzarella|gruyere|emmental|parmesan|\bwhey|salami|\bmeat|\bliver\b|\blivestock|\brabbit|\bhorse|manure|enteric|heifer|\bcalf|bull/i],
  ['orchard', /apple|\bpear|peach|apricot|cherr|\bplum|orange|lemon|citrus|mandarin|banana|mango|pineapple|avocado|cocoa|coffee|\btea\b|olive|almond|hazelnut|walnut|cashew|pistachio|coconut|\bpalm|grape|\bwine|berry|berries|\bfig\b|\bdate\b|\bkiwi|orchard/i],
];
export function sign(node) {
  if (node.sign === undefined) {
    const spread = /(peanut|cocoa|shea|coconut|almond) (butter|milk|cream)/gi, plants = /butternut|butter ?bean|eggplant|horseradish|(soy|oat|almond|rice)[\w -]*(milk|drink|cream)|cream of tartar/i;
    const words = [node.short, node.name].filter(Boolean).map((s) => s.replace(spread, '$1').replace(plants, ''));
    node.sign = null;
    if (node.kind !== 'rest' && node.kind !== 'after' && node.kind !== 'harm')
      for (const w of words) { const hit = TELLS.find(([, re]) => re.test(w)); if (hit) { node.sign = hit[0]; break; } }
    if (node.kind === 'direct' || (node.kind === 'stage' && node.short === 'Farming' && node.parent)) node.sign = sign(node.parent);
  }
  return node.sign;
}

/* ---------- drawing them, seen from the air ---------- */
const INK = 'rgba(25,30,15,.75)', SHADE = 'rgba(15,20,5,.32)';
const block = (g, x, y, w, h, fill, ridge) => {
  const lift = Math.min(w, h) * 0.22;
  g.fillStyle = SHADE; g.fillRect(x + lift, y + lift, w, h);
  g.fillStyle = fill; g.fillRect(x, y, w, h);
  if (ridge) { g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(x, y + h / 2, w, h / 2); }
  g.strokeStyle = INK; g.lineWidth = 0.05; g.strokeRect(x, y, w, h);
};
const dot = (g, x, y, r, fill) => { g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const drum = (g, x, y, r, fill) => { dot(g, x + r * 0.3, y + r * 0.35, r, SHADE); dot(g, x, y, r, fill); g.strokeStyle = INK; g.lineWidth = 0.045; g.stroke(); dot(g, x - r * 0.25, y - r * 0.28, r * 0.4, 'rgba(255,255,255,.45)'); };
/** Every drawing fits in a square of 2 × 2 around the middle. n varies the one from the other. */
const DRAW = {
  animal(g, n) {
    if (n % 3 === 0) return block(g, -0.85, -0.5, 1.7, 1, '#a8412f', true);
    for (const [x, y, a] of [[-0.55, -0.3, 0.4], [0.35, -0.5, 2.2], [0.1, 0.45, 1.1], [0.75, 0.3, 2.9], [-0.7, 0.6, 0]].slice(0, 3 + (n % 3))) {
      g.save(); g.translate(x, y); g.rotate(a);
      g.fillStyle = SHADE; g.beginPath(); g.ellipse(0.06, 0.08, 0.27, 0.15, 0, 0, 7); g.fill();
      g.fillStyle = '#fbfaf3'; g.beginPath(); g.ellipse(0, 0, 0.27, 0.15, 0, 0, 7); g.fill();
      dot(g, 0.27, 0, 0.09, '#3a2a1c'); dot(g, -0.08, 0.03, 0.085, '#3a2a1c');
      g.restore();
    }
  },
  cleared(g, n) {
    for (const [x, y, r] of [[-0.6, -0.45, 0.24], [0.45, -0.55, 0.19], [0.65, 0.4, 0.23]].slice(0, 2 + (n % 2))) {
      dot(g, x + 0.06, y + 0.07, r, SHADE); dot(g, x, y, r, '#5b3a1f'); dot(g, x, y, r * 0.78, '#e2c08c'); dot(g, x, y, r * 0.42, '#c0935a'); dot(g, x, y, r * 0.2, '#e2c08c');
    }
    g.save(); g.translate(-0.15, 0.4); g.rotate(-0.35 + (n % 4) * 0.25);
    g.fillStyle = SHADE; g.fillRect(-0.55, -0.02, 1.1, 0.24); g.fillStyle = '#80552f'; g.fillRect(-0.6, -0.12, 1.1, 0.24); dot(g, 0.5, 0, 0.12, '#e2c08c');
    g.restore();
  },
  energy(g) {
    g.strokeStyle = SHADE; g.lineWidth = 0.09; g.beginPath(); g.moveTo(-0.3, 0.75); g.lineTo(0.65, 0.3); g.stroke();
    g.strokeStyle = '#2b2f33'; g.lineWidth = 0.1; g.lineCap = 'round'; g.beginPath();
    g.moveTo(-0.38, 0.8); g.lineTo(0, -0.9); g.lineTo(0.38, 0.8); g.moveTo(-0.62, -0.42); g.lineTo(0.62, -0.42); g.moveTo(-0.5, 0); g.lineTo(0.5, 0); g.moveTo(-0.28, 0.42); g.lineTo(0.2, 0); g.moveTo(0.28, 0.42); g.lineTo(-0.2, 0); g.stroke();
    for (const [x, y] of [[-0.62, -0.36], [0.62, -0.36], [-0.5, 0.06], [0.5, 0.06]]) dot(g, x, y, 0.09, '#f5d34d');
  },
  factory(g, n) {
    block(g, -0.85, -0.15, 1.45, 0.85, '#b9b3a6', false);
    g.fillStyle = 'rgba(0,0,0,.16)'; for (let i = 0; i < 4; i++) g.fillRect(-0.85 + i * 0.363, -0.15, 0.17, 0.85);
    drum(g, 0.5, -0.5, 0.22, '#8d4b36');
    if (n % 2) drum(g, 0, -0.52, 0.18, '#8d4b36');
    for (const [x, y, r, a] of [[0.72, -0.8, 0.2, 0.75], [0.95, -1.05, 0.27, 0.5]]) dot(g, x, y, r, `rgba(250,250,248,${a})`);
  },
  transport(g, n) {
    g.fillStyle = SHADE; g.fillRect(-0.82, -0.2, 1.7, 0.56);
    g.fillStyle = ['#e9e6dc', '#c9463a', '#2f6f9e'][n % 3]; g.fillRect(-0.9, -0.3, 1.2, 0.56);
    g.fillStyle = '#2b2f33'; g.fillRect(0.36, -0.26, 0.42, 0.48); g.fillStyle = '#cfe4ee'; g.fillRect(0.6, -0.2, 0.12, 0.36);
    g.strokeStyle = INK; g.lineWidth = 0.05; g.strokeRect(-0.9, -0.3, 1.2, 0.56);
  },
  chemistry(g, n) { drum(g, -0.4, -0.2, 0.42, '#e8e6dd'); drum(g, 0.45, -0.35, 0.34, '#e8e6dd'); drum(g, 0.2, 0.45, n % 2 ? 0.36 : 0.28, '#d9c14a'); },
  packaging(g) { block(g, -0.75, -0.6, 0.72, 0.6, '#c79a5e', false); block(g, 0.05, -0.7, 0.6, 0.6, '#d7b27a', false); block(g, -0.4, 0.08, 0.9, 0.62, '#c08f52', false); g.fillStyle = 'rgba(255,245,215,.7)'; g.fillRect(-0.45, -0.6, 0.1, 0.6); g.fillRect(0, 0.08, 0.12, 0.62); g.fillRect(0.3, -0.7, 0.09, 0.6); },
  shop(g) { block(g, -0.85, -0.55, 1.7, 0.8, '#efece2', false); for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#fff' : '#c9463a'; g.fillRect(-0.85 + i * 0.283, 0.25, 0.283, 0.24); } for (let i = 0; i < 4; i++) { g.fillStyle = ['#2f6f9e', '#444', '#c9463a', '#e9e6dc'][i]; g.fillRect(-0.7 + i * 0.4, 0.66, 0.18, 0.3); } },
  kitchen(g, n) { block(g, -0.6, -0.55, 1.2, 1.1, ['#b85c3e', '#7d6a5a', '#a34a36'][n % 3], true); block(g, 0.18, -0.42, 0.2, 0.2, '#e9e6dc', false); },
  fish(g, n) {
    g.save(); g.rotate(-0.5 + (n % 3) * 0.4);
    for (const [s, c] of [[0.1, SHADE], [0, n % 2 ? '#2f6f9e' : '#c9463a']]) { g.fillStyle = c; g.beginPath(); g.moveTo(0.95 + s, s); g.quadraticCurveTo(0.45 + s, -0.42 + s, -0.75 + s, -0.34 + s); g.lineTo(-0.75 + s, 0.34 + s); g.quadraticCurveTo(0.45 + s, 0.42 + s, 0.95 + s, s); g.fill(); }
    g.fillStyle = '#e8d9b8'; g.beginPath(); g.moveTo(0.68, 0); g.quadraticCurveTo(0.35, -0.26, -0.62, -0.22); g.lineTo(-0.62, 0.22); g.quadraticCurveTo(0.35, 0.26, 0.68, 0); g.fill();
    g.fillStyle = '#fff'; g.fillRect(-0.45, -0.16, 0.36, 0.32); g.strokeStyle = INK; g.lineWidth = 0.04; g.strokeRect(-0.45, -0.16, 0.36, 0.32);
    g.restore();
  },
  orchard(g) { for (const [x, y] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) { dot(g, x + 0.1, y + 0.12, 0.36, SHADE); dot(g, x, y, 0.36, '#2f5a1c'); dot(g, x - 0.1, y - 0.11, 0.2, '#75a345'); } },
};
export function draw(g, name, x, y, size, n = 1) {
  g.save();
  g.translate(x, y); g.scale(size, size);
  DRAW[name](g, n);
  g.restore();
}
