import { parseCSV, treeFromRows, foodTree } from './tree.js';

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

export const IMPACTS = [
  ['climate', 'Climate change', 'kg CO₂e', 'adds to climate change'],
  ['score', 'All impacts in one score', 'mPt', 'adds to the overall score'],
  ['water', 'Water scarcity', 'm³ deprived', 'adds to water scarcity'],
  ['land', 'Land use', 'Pt', 'adds to pressure on land'],
  ['energy', 'Energy resources', 'MJ', 'uses up energy resources'],
  ['minerals', 'Minerals and metals', 'kg Sb eq', 'uses up minerals and metals'],
  ['acid', 'Acidification', 'mol H⁺ eq', 'adds to acidification'],
  ['eutrofresh', 'Nutrients in fresh water', 'kg P eq', 'adds nutrients to fresh water'],
  ['eutromarine', 'Nutrients in the sea', 'kg N eq', 'adds nutrients to the sea'],
  ['eutroland', 'Nutrients on land', 'mol N eq', 'adds nutrients to the land'],
  ['ecotox', 'Toxicity in fresh water', 'CTUe', 'adds to toxicity in fresh water'],
  ['cancer', 'Human toxicity, cancer', 'CTUh', 'adds to human toxicity'],
  ['noncancer', 'Human toxicity, other', 'CTUh', 'adds to human toxicity'],
  ['particles', 'Fine particles', 'disease incidence', 'adds fine particles to the air'],
  ['smog', 'Summer smog', 'kg NMVOC eq', 'adds to summer smog'],
  ['ozone', 'Ozone layer', 'kg CFC-11 eq', 'thins the ozone layer'],
  ['radiation', 'Ionising radiation', 'kBq U-235 eq', 'adds to ionising radiation'],
].map(([id, name, unit, verb]) => ({ id, name, unit, verb }));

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
  const root = treeFromRows(parseCSV(await load(item.file, 'text')), item.name);
  root.unit = 'kg CO₂e';
  return root;
}

export const foods = async () => {
  const index = await load('data/foods/index.json');
  index.at ??= new Map(index.foods.map((f, i) => [f[0], i]));
  return index;
};

export async function food(code, impact, cut) {
  const [index, rows] = await Promise.all([foods(), load(`data/foods/${impact}.json`)]);
  const i = index.at.get(code);
  if (i === undefined) throw new Error('This food is not in the list.');
  const [stages, amounts, rest] = rows[i], [, name, , , parts] = index.foods[i];
  return foodTree({ name, unit: IMPACTS.find((x) => x.id === impact).unit, stages, ingredients: parts.map((p) => index.ingredients[p]), amounts, rest }, cut);
}

export const own = (text, name) => {
  const root = treeFromRows(parseCSV(text), name);
  root.unit = root.unit.replace(/CO2 ?eq\.?/i, 'CO₂e');
  return root;
};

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
  if (node.kind === 'direct') return `What “${node.parent.short}” gives off by itself, not through anything it uses.`;
  if (node.kind === 'rest') return 'Everything too small to list one by one.';
  if (node.kind === 'after') return 'Making, packing, moving, selling and preparing it.';
  return WORDS.find(([re]) => re.test(node.name))?.[1] ?? '';
};
