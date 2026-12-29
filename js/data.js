import { readTable, foodTree, mealTree, harmTree } from './tree.js';

const csv = (id, name, file) => ({ id, name, file: `data/2022/${file}_ClimateChange.csv` });
export const SETS = {
  chocolate: {
    title: 'Chocolate', about: 'A 180 g bar of milk chocolate, up to the factory gate. Only the origin of the cocoa differs.',
    items: [
      csv('id', 'Cocoa from Indonesia', 'MilkChocolate180g_ID'), csv('gh', 'Cocoa from Ghana', 'MilkChocolate180g_GH'),
      csv('ci', 'Cocoa from Côte d’Ivoire', 'MilkChocolate180g_CI'), csv('mix', 'Average cocoa mix', 'MilkChocolate180g'),
    ], start: ['id', 'ci'], thing: 'this bar of chocolate',
  },
  pizza: {
    title: 'Pizza', about: 'A 300 g ready-made pizza. Ingredients and baking only, no packaging or transport to the shop.',
    items: [
      csv('quattro', 'Quattro stagioni', 'PizzaQuattroStagioni300g'), csv('salami', 'Salami', 'PizzaSalami300g'),
      csv('margherita', 'Margherita', 'PizzaMargherita300g'), csv('bolognese', 'Bolognese', 'PizzaBolognese300g'),
      csv('cheese', 'Four cheeses', 'PizzaFourCheeses300g'), csv('tuna', 'Tuna', 'PizzaTuna300g'),
    ], start: ['quattro', 'salami', 'margherita'], thing: 'this pizza',
  },
  apple: {
    title: 'Apple', about: 'One kilo of apples, from a French orchard to the kitchen.',
    items: [csv('apple', 'Table apples', 'TableApple1kg')], start: ['apple'], thing: 'a kilo of apples',
  },
};

// theme: the ground this harm is drawn with. norm and share: how the European Commission adds the kinds of harm up into one score
// (Environmental Footprint 3.1): the amount, divided by what an average world citizen causes in a year, times a weight in percent.
// Checked: this gives Agribalyse's own score back within 1% for 2,446 of the 2,451 foods.
export const IMPACTS = [
  ['climate', 'Climate change', 'kg CO₂e', 'climate', 7553.08316, 21.06, 'Greenhouse gases such as CO₂ and methane, added up as if they were all CO₂.'],
  ['ozone', 'Ozone layer', 'kg CFC-11 eq', 'climate', 0.0523483826, 6.31, 'Gases that thin the layer that protects us from the sun.'],
  ['water', 'Water scarcity', 'm³ of water', 'water', 11468.7086, 8.51, 'Water that is taken and does not come back. A litre counts for more where water is scarce, so this can be more than what flows through the tap.'],
  ['eutrofresh', 'Algae in lakes and rivers', 'kg P eq', 'water', 1.60685212, 2.8, 'Phosphorus that washes into fresh water. Algae bloom and fish run out of oxygen.'],
  ['eutromarine', 'Algae in the sea', 'kg N eq', 'water', 19.5451816, 2.96, 'Nitrogen that washes out to sea and feeds algae there.'],
  ['ecotox', 'Poison in fresh water', 'CTUe', 'water', 56716.5863, 1.92, 'Pesticides and metals that harm life in lakes and rivers.'],
  ['land', 'Land use', 'soil points', 'land', 819498.183, 7.94, 'How much land is taken, for how long, and what that does to the quality of the soil.'],
  ['acid', 'Acid rain', 'mol H⁺ eq', 'land', 55.5695433, 6.2, 'Mostly ammonia from manure and exhaust fumes, which turn soil and water sour.'],
  ['eutroland', 'Too much nitrogen on land', 'mol N eq', 'land', 176.754999, 3.71, 'Nitrogen that comes down on nature, where grass and nettles then push out the rest.'],
  ['particles', 'Fine dust', 'cases of disease', 'air', 5.95367357e-4, 8.96, 'Fine particles in the air that people breathe in.'],
  ['smog', 'Summer smog', 'kg NMVOC eq', 'air', 40.8591973, 4.78, 'Fumes that turn into ozone at ground level on sunny days.'],
  ['energy', 'Fossil energy', 'MJ', 'resources', 65004.2597, 8.32, 'Oil, gas, coal and uranium that are used up.'],
  ['minerals', 'Metals and minerals', 'kg Sb eq', 'resources', 0.0636226134, 7.55, 'Metals and minerals that are used up, counted by how scarce they are.'],
  ['radiation', 'Radiation', 'kBq U-235 eq', 'health', 4220.16339, 5.01, 'Radioactive substances released, mostly along the way to nuclear power.'],
  ['cancer', 'Harmful to people, cancer', 'CTUh', 'health', 1.72529437e-5, 2.13, 'Substances that can cause cancer.'],
  ['noncancer', 'Harmful to people, other', 'CTUh', 'health', 1.28735646e-4, 1.84, 'Substances that can make people ill in other ways.'],
].map(([id, name, unit, theme, norm, share, about]) => ({ id, name, unit, theme, norm, share, about }));
export const ALL = { id: 'all', name: 'All kinds of harm', unit: 'points', theme: 'climate', about: '' };
/** A million points is what an average person in the world causes in a year. */
export const YEAR = 1e6;
export const impactOf = (id) => IMPACTS.find((x) => x.id === id) ?? ALL;

const cache = new Map();
export function load(url, kind = 'json') {
  if (!cache.has(url)) {
    const p = fetch(url).then((r) => { if (!r.ok) throw new Error(`${url}: ${r.status}`); return r[kind](); });
    p.catch(() => cache.delete(url));
    cache.set(url, p);
  }
  return cache.get(url);
}

export async function classic(item) {
  const root = readTable(await load(item.file, 'text'), item.name);
  root.unit = 'kg CO₂e';
  return root;
}

export const foods = async () => {
  const index = await load('data/foods/index.json');
  if (!index.at) {
    index.at = new Map(index.foods.map((f, i) => [f[0], i]));
    index.list = index.foods.map(([code, name, french, group, parts, kind, quality, protein, energy]) => ({ code, name, french, group, parts, kind, quality, protein, energy }));
  }
  return index;
};
export const lookup = async (code) => { const index = await foods(); return index.list[index.at.get(code)]; };

/** What the figures are counted over. gives: how many kilos of a food that takes, or null if the food has next to nothing of it. */
export const BASES = {
  kilo: { name: 'Per kilo', words: 'per kilo', gives: () => 1 },
  protein: { name: 'Per 100 g protein', words: 'per 100 g of protein', gives: (f) => (f.protein >= 1 ? 10 / f.protein : null) },
  energy: { name: 'Per 1,000 kcal', words: 'per 1,000 kcal', gives: (f) => (f.energy >= 10 ? 100 / f.energy : null) },
};

async function oneFood(code, impact, cut, times) {
  const [index, rows] = await Promise.all([foods(), load(`data/foods/${impact}.json`)]), i = index.at.get(code);
  if (i === undefined) throw new Error('This food is not in the list.');
  const [stages, amounts, rest] = rows[i], f = index.list[i], scale = (v) => v * times;
  return foodTree({ name: f.name, unit: impactOf(impact).unit, stages: stages.map(scale), ingredients: f.parts.map((p) => index.ingredients[p]), amounts: amounts.map(scale), rest: rest * times }, cut);
}
/** With impact "all" the first fields are the kinds of harm, and what causes them lies below. */
const perHarm = async (name, make) => harmTree(name, await Promise.all(IMPACTS.map(async (x) => [x, await make(x.id)])));

export async function food(code, impact, cut, basis = 'kilo') {
  const f = await lookup(code);
  if (!f) throw new Error('This food is not in the list.');
  const times = BASES[basis].gives(f) ?? 1, make = (x) => oneFood(code, x, cut, times);
  return impact === 'all' ? perHarm(f.name, make) : make(impact);
}

/** parts: [[code, grams], …] */
export async function meal({ name, parts }, impact) {
  const make = async (x) => mealTree(name, impactOf(x).unit, await Promise.all(parts.map(([code, grams]) => oneFood(code, x, 'ingredients', grams / 1000))));
  return impact === 'all' ? perHarm(name, make) : make(impact);
}

/** The total of every food, for ranking them. */
export async function totals(impact, basis = 'kilo') {
  const id = impact === 'all' ? 'all' : impact, key = `${id}/${basis}`, index = await foods();
  if (!cache.has(key)) {
    const sum = (rows) => rows.map(([stages]) => stages.reduce((s, v) => s + Math.max(0, v), 0));
    const per = id === 'all' ? (await load('data/foods/score.json')).map(([stages]) => stages.reduce((s, v) => s + v, 0) * 1000) : sum(await load(`data/foods/${id}.json`));
    cache.set(key, per.map((v, i) => { const t = BASES[basis].gives(index.list[i]); return t === null ? null : v * t; }));
  }
  return cache.get(key);
}

export const own = (text, name) => {
  const root = readTable(text, name);
  root.unit = root.unit.replace(/CO2 ?(eq\.?|e)\b\.?/i, 'CO₂e').replace(/CO2/i, 'CO₂');
  return root;
};

/** The figure ADEME gives for driving one kilometre in a petrol or diesel car, fuel only (Impact CO2, 2025). */
export const CAR = 0.2142;

// In plain words, for people who do not work with life cycle assessments.
export const WORDS = [
  [/^cocoa liquor/i, 'Cocoa beans ground to a paste. There is no alcohol in it.'],
  [/^land use change/i, 'Nature that was turned into farmland, spread over the harvests since.'],
  [/^clear-cutting, primary/i, 'Felling forest that had never been cut before.'],
  [/^clear-cutting, secondary/i, 'Felling forest that had grown back after an earlier cut.'],
  [/^milk powder/i, 'Milk with the water taken out.'],
  [/^nitrogen fertili|^ammonium|^urea/i, 'Fertiliser. Making it takes a lot of natural gas.'],
  [/^soybean meal/i, 'What is left of soybeans after pressing out the oil, used as animal feed.'],
  [/^electricity/i, 'Power from the grid.'],
  [/^heat production/i, 'Fuel burned to make heat.'],
];
export const explain = (node) => {
  if (node.about) return node.about;
  if (node.kind === 'direct') return `What “${node.parent.short}” gives off by itself, not through anything it uses.`;
  if (node.kind === 'rest') return 'Everything too small to list one by one.';
  if (node.kind === 'after') return 'Making, packing, moving, selling and preparing it.';
  return WORDS.find(([re]) => re.test(node.name))?.[1] ?? '';
};
