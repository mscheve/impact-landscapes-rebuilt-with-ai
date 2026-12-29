// What the ground looks like, and what stands on it. The ground tells which harm it is and how heavy,
// the things on it tell what kind of step it is: cattle, a factory, a road.
import { random } from './layout.js';

const TILE = 256; // on screen. The tiles are made twice as large, for sharp screens.
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function tile(paint) {
  const c = document.createElement('canvas');
  c.width = c.height = TILE * 2;
  const g = c.getContext('2d');
  g.scale(2, 2);
  paint(g);
  return c;
}
const ball = (g, x, y, r, style) => { g.fillStyle = style; for (const dx of [-TILE, 0, TILE]) for (const dy of [-TILE, 0, TILE]) if (x + dx > -r && x + dx < TILE + r && y + dy > -r && y + dy < TILE + r) { g.beginPath(); g.arc(x + dx, y + dy, r, 0, 7); g.fill(); } };
// One row: a stripe with a slightly uneven edge, like a crop and not like a ruler.
const row = (g, r, y, h, style, step = 8, wobble = 0.5) => { g.fillStyle = style; for (let x = 0; x < TILE; x += step) { const a = (r() - 0.5) * wobble, b = (r() - 0.5) * wobble; g.fillRect(x, y + a, step, h - a + b); } };

// Each texture is made once, when it is first needed. They only darken and lighten, the colour comes from the field itself.
const PAINT = {
  // the rows of 2022, now with the double track of a tractor
  rows: () => tile((g) => {
    const r = random(7);
    for (let i = 0; i < 32; i++) {
      const y = i * 8;
      row(g, r, y, 3.7, `rgba(0,0,0,${0.165 + r() * 0.035})`);
      g.fillStyle = 'rgba(255,255,220,.1)'; g.fillRect(0, y + 4.6, TILE, 1.1);
      if (i % 11 === 5) { g.fillStyle = 'rgba(0,0,0,.13)'; g.fillRect(0, y + 4.4, TILE, 1.1); g.fillRect(0, y + 6.6, TILE, 1.1); }
    }
  }),
  // after a drought: the crop is gone in patches and the dust shows
  stubble: () => {
    const c = PAINT.rows(), g = c.getContext('2d'), r = random(11);
    const patches = Array.from({ length: 7 }, () => { const x = r() * TILE, y = r() * TILE, s = 11 + r() * 15; return Array.from({ length: 9 }, () => [x + (r() - 0.5) * s * 3.4, y + (r() - 0.5) * s * 1.3, s * (0.3 + r() * 0.45)]); }).flat();
    g.globalCompositeOperation = 'destination-out';
    for (const [x, y, s] of patches) for (const f of [1, 0.8, 0.6]) ball(g, x, y, s * f, 'rgba(0,0,0,.34)');
    g.globalCompositeOperation = 'source-over';
    for (const [x, y, s] of patches) for (const f of [1.1, 0.7]) ball(g, x, y, s * f, 'rgba(255,222,150,.055)');
    for (const [x, y, s] of patches) for (let i = 0; i < 5; i++) ball(g, x + (r() - 0.5) * s * 2, y + (r() - 0.5) * s * 2, 0.6 + r() * 0.7, 'rgba(40,20,0,.3)');
    return c;
  },
  // lines of trees with mown grass between them
  orchard: () => tile((g) => {
    const r = random(17), step = TILE / 10;
    for (let i = 0; i < 30; i++) row(g, r, i * (TILE / 30), 3.6, 'rgba(0,0,0,.1)');
    for (let i = 0; i < 10; i++) {
      const line = Array.from({ length: 24 }, (_, j) => [(j + 0.5) * (TILE / 24) + (r() - 0.5) * 1.6, (i + 0.5) * step + (r() - 0.5) * 1.4, 4.9 + r() * 1.5]).filter(() => r() > 0.05);
      for (const [x, y, d] of line) ball(g, x + 2.2, y + 3, d, 'rgba(0,0,0,.1)');
      for (const [x, y, d] of line) { ball(g, x, y, d, 'rgba(35,56,10,.82)'); ball(g, x - d * 0.24, y - d * 0.28, d * 0.56, 'rgba(122,156,36,.75)'); }
    }
  }),
  // felled forest
  stumps: () => tile((g) => {
    const r = random(19);
    for (let i = 0; i < 62; i++) { const x = r() * TILE, y = r() * TILE, d = 1.8 + r() * 1.7; ball(g, x + 1.2, y + 1.5, d, 'rgba(0,0,0,.22)'); ball(g, x, y, d, 'rgba(245,214,160,.8)'); ball(g, x, y, d * 0.45, 'rgba(120,75,30,.7)'); }
    g.lineCap = 'round';
    for (let i = 0; i < 26; i++) { const x = 14 + r() * (TILE - 28), y = 14 + r() * (TILE - 28), a = r() * 7, l = 5 + r() * 7; for (const [o, w, c] of [[1.4, 2.6, 'rgba(0,0,0,.2)'], [0, 2.2, 'rgba(60,34,10,.75)']]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x + o - Math.cos(a) * l, y + o - Math.sin(a) * l); g.lineTo(x + o + Math.cos(a) * l, y + o + Math.sin(a) * l); g.stroke(); } }
  }),
  // short waves, as on an old map
  waves: () => tile((g) => {
    const r = random(31);
    g.lineCap = 'round';
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
      const x = (j + 0.25 + (i % 2) * 0.4 + r() * 0.2) * 51 % 226 + 8, y = (i + 0.3 + r() * 0.4) * 51, w = 5 + r() * 1.5;
      g.strokeStyle = `rgba(255,255,255,${0.34 + r() * 0.25})`; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + w * 0.5, y - w * 0.6, x + w * 0.7, y - w * 0.6, x + w * 1.2, y); g.bezierCurveTo(x + w * 1.7, y + w * 0.6, x + w * 1.9, y + w * 0.6, x + w * 2.4, y); g.stroke();
    }
  }),
  // deep, straight furrows with the light on one side
  furrows: () => tile((g) => {
    const r = random(41);
    for (let i = 0; i < 32; i++) { row(g, r, i * 8, 3.4, `rgba(25,8,0,${0.26 + r() * 0.07})`, 6, 1.1); row(g, r, i * 8 + 4.3, 1.5, 'rgba(255,228,185,.2)', 6, 0.7); }
    for (let i = 0; i < 90; i++) ball(g, r() * TILE, r() * TILE, 0.7 + r() * 0.8, 'rgba(30,12,0,.3)');
  }),
  gravel: () => tile((g) => { const r = random(53); for (let i = 0; i < 260; i++) ball(g, r() * TILE, r() * TILE, 0.5 + r() * 0.9, r() < 0.6 ? 'rgba(50,38,18,.2)' : 'rgba(255,250,230,.35)'); }),
  // purple bushes in rows, with bare patches
  heather: () => tile((g) => {
    const r = random(67), bare = Array.from({ length: 5 }, () => [r() * TILE, r() * TILE, 14 + r() * 14]);
    for (let y = 6; y < TILE; y += 256 / 21) for (let x = 0; x < TILE; x += 6.4) {
      if (bare.some(([a, b, s]) => Math.hypot(a - x, b - y) < s * (0.8 + r() * 0.4))) { if (r() < 0.3) ball(g, x, y, 1.2, 'rgba(60,45,30,.4)'); continue; }
      const s = 3.7 + r() * 1.1;
      ball(g, x + 0.9, y + 2, s, 'rgba(30,0,50,.17)'); ball(g, x, y, s, 'rgba(70,20,110,.2)'); ball(g, x - 0.7, y - 1, s * 0.55, 'rgba(255,225,255,.3)');
    }
  }),
  // soil is never the same everywhere
  mottle: () => tile((g) => { const r = random(71); for (let i = 0; i < 26; i++) { const x = r() * TILE, y = r() * TILE, s = 12 + r() * 30, c = i % 2 ? '0,0,0' : '255,255,210'; for (const f of [1, 0.75, 0.5]) ball(g, x, y, s * f, `rgba(${c},.016)`); } }),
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
const INK = 'rgba(25,30,10,.8)', SHADE = 'rgba(12,20,0,.3)';
let sun = [1, 1]; // where shadows fall, seen from the drawing: it turns with the field, the sun does not
const dot = (g, x, y, r, style) => { g.fillStyle = style; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const oval = (g, x, y, a, b, style) => { g.fillStyle = style; g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 7); g.fill(); };
/** A roof: two slopes, the one in the sun lighter. */
const house = (g, x, y, w, h, roof, high = 0.16) => {
  const [sx, sy] = sun;
  g.fillStyle = SHADE; g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y); g.lineTo(x + w + sx * high, y + sy * high); g.lineTo(x + w + sx * high, y + h + sy * high); g.lineTo(x + sx * high, y + h + sy * high); g.lineTo(x, y + h); g.fill();
  g.fillRect(x + sx * high, y + sy * high, w, h);
  g.fillStyle = roof; g.fillRect(x, y, w, h);
  g.fillStyle = sy > 0 ? 'rgba(0,0,0,.2)' : 'rgba(255,255,255,.16)'; g.fillRect(x, y + h / 2, w, h / 2);
  g.fillStyle = sy > 0 ? 'rgba(255,255,255,.16)' : 'rgba(0,0,0,.2)'; g.fillRect(x, y, w, h / 2);
  g.strokeStyle = INK; g.lineWidth = 0.055; g.strokeRect(x, y, w, h);
};
const drum = (g, x, y, r, style) => { dot(g, x + sun[0] * r * 0.4, y + sun[1] * r * 0.4, r, SHADE); dot(g, x, y, r, style); g.strokeStyle = INK; g.lineWidth = 0.05; g.stroke(); dot(g, x - sun[0] * r * 0.25, y - sun[1] * r * 0.25, r * 0.42, 'rgba(255,255,255,.4)'); };
const BEASTS = [
  ['pig', /\bpork|\bpig|\bham\b|sausage|bacon|salami/i], ['hen', /chicken|turkey|\bduck|goose|poultry|broiler|\beggs?\b/i],
  ['cow', /beef|\bcow|cattle|veal|\bmilk|butter|cream|yogh?urt|cheese|mozzarella|gruyere|emmental|parmesan|whey|heifer|\bcalf|bull/i],
];
const beastOf = (node) => { for (let n = node; n; n = n.parent) { const hit = BEASTS.find(([, re]) => re.test(n.short ?? '')); if (hit) return hit[0]; } return 'sheep'; };
const BEAST = {
  sheep(g) { oval(g, 0.05, 0.08, 0.29, 0.2, SHADE); for (const [x, y] of [[-0.14, 0], [0.02, -0.06], [0.02, 0.07], [0.13, 0]]) dot(g, x, y, 0.15, '#fffdf2'); oval(g, 0.31, 0, 0.1, 0.075, '#2c241a'); },
  cow(g, n) { oval(g, 0.05, 0.08, 0.34, 0.19, SHADE); oval(g, 0, 0, 0.34, 0.18, n % 3 ? '#fffdf2' : '#8a4f28'); if (n % 3) { oval(g, -0.12, -0.05, 0.11, 0.08, '#2c241a'); oval(g, 0.12, 0.06, 0.09, 0.07, '#2c241a'); } oval(g, 0.37, 0, 0.1, 0.085, '#2c241a'); },
  pig(g) { oval(g, 0.05, 0.08, 0.28, 0.17, SHADE); oval(g, 0, 0, 0.28, 0.16, '#f3b6a6'); oval(g, 0.26, 0, 0.1, 0.09, '#eda08f'); dot(g, 0.34, 0, 0.04, '#c26f60'); },
  hen(g) { oval(g, 0.04, 0.06, 0.15, 0.11, SHADE); oval(g, 0, 0, 0.15, 0.11, '#fffdf2'); dot(g, 0.15, 0, 0.06, '#fffdf2'); dot(g, 0.19, 0, 0.035, '#d8402b'); },
};
/** Every drawing fits in a square of 2 × 2 around the middle. n varies the one from the other, i counts them on one field. */
const DRAW = {
  animal(g, n, i, node) {
    if (i === 0) { house(g, -0.9, -0.6, 1.3, 0.72, '#b4472e', 0.2); house(g, -0.75, 0.42, 0.8, 0.44, '#c2643f', 0.15); drum(g, 0.72, -0.3, 0.22, '#e6dfc9'); return; }
    const beast = beastOf(node), many = beast === 'hen' ? 6 : 3 + (n % 3), r = random(node.seed + i * 31);
    for (let k = 0; k < many; k++) {
      const a = (k / (many - 1)) * 6.3 + r() * 0.8, d = k ? 0.72 + r() * 0.4 : 0.08;
      g.save(); g.translate(Math.cos(a) * d, Math.sin(a) * d * 0.85); g.rotate(r() * 6.3); BEAST[beast](g, k + n); g.restore();
    }
  },
  cleared(g, n) {
    for (const [x, y] of [[-0.35, -0.24], [-0.35, 0], [-0.35, 0.24], [-0.27, -0.12], [-0.27, 0.12]]) { g.fillStyle = SHADE; g.fillRect(x + sun[0] * 0.07, y - 0.1 + sun[1] * 0.07, 1, 0.2); }
    for (const [x, y] of [[-0.35, -0.24], [-0.35, 0], [-0.35, 0.24], [-0.27, -0.12], [-0.27, 0.12]]) { g.fillStyle = n % 2 ? '#7a4d27' : '#8a5a30'; g.fillRect(x, y - 0.1, 1, 0.2); g.fillStyle = 'rgba(255,220,160,.25)'; g.fillRect(x, y - 0.08, 1, 0.05); dot(g, x, y, 0.1, '#ecc990'); }
  },
  energy(g) {
    g.strokeStyle = SHADE; g.lineWidth = 0.09; g.beginPath(); g.moveTo(0, 0); g.lineTo(sun[0] * 0.8, sun[1] * 0.8); g.stroke();
    g.strokeStyle = '#262c1d'; g.lineWidth = 0.1; g.strokeRect(-0.2, -0.2, 0.4, 0.4); g.lineWidth = 0.07; g.beginPath(); g.moveTo(-0.2, -0.2); g.lineTo(0.2, 0.2); g.moveTo(0.2, -0.2); g.lineTo(-0.2, 0.2); g.stroke();
    g.lineWidth = 0.14; g.beginPath(); g.moveTo(0, -0.74); g.lineTo(0, 0.74); g.stroke();
    for (const y of [-0.62, 0, 0.62]) dot(g, 0, y, 0.09, '#fff6dd');
  },
  factory(g, n) {
    for (let k = 0; k < 3; k++) house(g, -0.95 + k * 0.5, -0.35, 0.5, 1.05, '#b7b2a0', 0.2);
    drum(g, 0.85, 0.35, 0.24, '#d9d4c2'); if (n % 2) drum(g, 0.85, -0.18, 0.2, '#d9d4c2');
    drum(g, -0.6, -0.62, 0.15, '#9c4a34');
    for (const [k, r, a] of [[0.2, 0.17, 0.85], [0.44, 0.23, 0.6], [0.74, 0.3, 0.36]]) dot(g, -0.6 + sun[0] * -0.1 + k, -0.62 - k * 0.5, r, `rgba(250,250,245,${a})`);
  },
  transport(g, n) {
    g.fillStyle = SHADE; g.fillRect(-0.9 + sun[0] * 0.12, -0.3 + sun[1] * 0.12, 1.7, 0.56);
    g.fillStyle = ['#fffaf0', '#c9432f', '#2f6f9e'][n % 3]; g.fillRect(-0.9, -0.3, 1.2, 0.56); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(-0.9, -0.3, 1.2, 0.2);
    g.fillStyle = ['#c9432f', '#2b2f33', '#fffaf0'][n % 3]; g.fillRect(0.36, -0.26, 0.44, 0.48); g.fillStyle = '#26323a'; g.fillRect(0.6, -0.2, 0.12, 0.36);
    g.strokeStyle = INK; g.lineWidth = 0.05; g.strokeRect(-0.9, -0.3, 1.2, 0.56);
  },
  chemistry(g, n) { drum(g, -0.42, -0.2, 0.42, '#efe9d8'); drum(g, 0.45, -0.35, 0.33, '#efe9d8'); drum(g, 0.18, 0.45, n % 2 ? 0.34 : 0.27, '#e3c63c'); },
  packaging(g) { house(g, -0.85, -0.55, 1.1, 0.75, '#c9a45f', 0.18); for (const [x, y] of [[0.4, -0.5], [0.4, -0.12], [0.74, -0.5], [-0.5, 0.42], [-0.14, 0.42]]) { g.fillStyle = SHADE; g.fillRect(x + sun[0] * 0.06, y + sun[1] * 0.06, 0.28, 0.28); g.fillStyle = '#d9b478'; g.fillRect(x, y, 0.28, 0.28); g.strokeStyle = INK; g.lineWidth = 0.04; g.strokeRect(x, y, 0.28, 0.28); g.fillStyle = 'rgba(255,248,220,.8)'; g.fillRect(x + 0.11, y, 0.06, 0.28); } },
  shop(g) { house(g, -0.85, -0.6, 1.7, 0.8, '#e9e3d0', 0.2); for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? '#fffaf0' : '#c9432f'; g.fillRect(-0.85 + k * 0.2125, 0.2, 0.2125, 0.2); } for (let k = 0; k < 5; k++) { g.fillStyle = ['#2f6f9e', '#33392a', '#c9432f', '#fffaf0', '#e3c63c'][k]; g.fillRect(-0.76 + k * 0.34, 0.62, 0.17, 0.28); } },
  kitchen(g, n) { house(g, -0.6, -0.5, 1.15, 0.95, ['#c2643f', '#9d6b4a', '#b4472e'][n % 3], 0.2); house(g, 0.2, -0.4, 0.2, 0.2, '#e9e3d0', 0.08); dot(g, -0.75, 0.62, 0.2, '#38560f'); dot(g, 0.72, 0.6, 0.16, '#4d7016'); },
  fish(g, n) {
    g.rotate(-0.5 + (n % 3) * 0.4);
    const hull = (s, x, y, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(0.95 * s + x, y); g.quadraticCurveTo(0.45 * s + x, -0.42 * s + y, -0.75 * s + x, -0.32 * s + y); g.lineTo(-0.75 * s + x, 0.32 * s + y); g.quadraticCurveTo(0.45 * s + x, 0.42 * s + y, 0.95 * s + x, y); g.fill(); };
    hull(1, 0.1, 0.14, SHADE); hull(1, 0, 0, n % 2 ? '#2f6f9e' : '#c9432f'); hull(0.74, -0.03, 0, '#ecd9ab');
    g.fillStyle = '#fffaf0'; g.fillRect(-0.5, -0.17, 0.4, 0.34); g.strokeStyle = INK; g.lineWidth = 0.05; g.strokeRect(-0.5, -0.17, 0.4, 0.34);
  },
  orchard(g) { for (const [x, y] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) { dot(g, x + 0.1, y + 0.14, 0.36, SHADE); dot(g, x, y, 0.36, '#38560f'); dot(g, x - 0.1, y - 0.11, 0.2, '#7d9d2c'); } },
};
export function draw(g, name, x, y, size, node = { seed: 4 }, angle = 0, i = 1, n = node.seed % 12) {
  sun = [Math.cos(angle) + Math.sin(angle), Math.cos(angle) - Math.sin(angle)];
  g.save();
  g.translate(x, y); g.rotate(angle); g.scale(size, size);
  DRAW[name](g, n, i, node);
  g.restore();
}
