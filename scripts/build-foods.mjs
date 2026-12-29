// Turns the open Agribalyse 3.2 tables into small files, one per impact, that the page loads on demand.
// Protein and energy come from Ciqual, the food composition table of Anses, the French food safety agency.
// Usage: node scripts/build-foods.mjs [folder with the downloaded tables]
// Without a folder it downloads them from ADEME and Anses.
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const API = 'https://data.ademe.fr/data-fair/api/v1/datasets/agribalyse-31-';
const folder = process.argv[2];
const table = async (name) =>
  folder
    ? JSON.parse(await readFile(`${folder}/${name}.json`)).results
    : (await (await fetch(`${API}${name}/lines?size=10000`)).json()).results;

const composition = async () => {
  if (folder) return JSON.parse(await readFile(`${folder}/ciqual.json`));
  const query = { size: 10000, _source: ['code', 'compos.constNomEng', 'compos.compoTeneur'], query: { match_all: {} } };
  const r = await fetch('https://ciqual.anses.fr/esearch/aliments/_search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(query) });
  return (await r.json()).hits.hits;
};

export const INDICATORS = [
  ['climate', 'Changement_climatique'],
  ['score', 'Score_unique_EF'],
  ['water', 'Épuisement_des_ressources_eau'],
  ['land', 'Utilisation_du_sol'],
  ['energy', 'Épuisement_des_ressources_énergétiques'],
  ['minerals', 'Épuisement_des_ressources_minéraux'],
  ['acid', 'Acidification_terrestre_et_eaux_douces'],
  ['eutrofresh', 'Eutrophisation_eaux_douces'],
  ['eutromarine', 'Eutrophisation_marine'],
  ['eutroland', 'Eutrophisation_terrestre'],
  ['ecotox', "Écotoxicité_pour_écosystèmes_aquatiques_d'eau_douce"],
  ['cancer', 'Effets_toxicologiques_sur_la_santé_humaine___substances_cancérogènes'],
  ['noncancer', 'Effets_toxicologiques_sur_la_santé_humaine___substances_non-cancérogènes'],
  ['particles', 'Particules_fines'],
  ['smog', "Formation_photochimique_d'ozone"],
  ['ozone', "Appauvrissement_de_la_couche_d'ozone"],
  ['radiation', 'Rayonnements_ionisants'],
];
const STAGES = ['Agriculture', 'Transformation', 'Emballage', 'Transport', 'Supermarché_et_distribution', 'Consommation'];
const GROUPS = {
  'viandes, œufs, poissons': 'Meat, eggs and fish',
  'fruits, légumes, légumineuses et oléagineux': 'Fruit, vegetables, pulses and nuts',
  'produits céréaliers': 'Cereal products',
  'entrées et plats composés': 'Ready meals and starters',
  'lait et produits laitiers': 'Dairy',
  'aides culinaires et ingrédients divers': 'Condiments and cooking aids',
  boissons: 'Drinks',
  'matières grasses': 'Fats and oils',
  'produits sucrés': 'Sweets and chocolate',
  'aliments infantiles': 'Baby food',
  'glaces et sorbets': 'Ice cream and sorbet',
};
const SUBGROUPS = {
  'aides culinaires': 'Cooking aids', algues: 'Seaweed', condiments: 'Condiments', 'denrées destinées à une alimentation particulière': 'Special diets', herbes: 'Herbs',
  'ingrédients divers': 'Other ingredients', sauces: 'Sauces', sels: 'Salt', épices: 'Spices', 'céréales et biscuits infantiles': 'Baby cereals and biscuits',
  'desserts infantiles': 'Baby desserts', 'laits et boissons infantiles': 'Baby milk and drinks', 'petits pots salés et plats infantiles': 'Baby meals',
  'boisson alcoolisées': 'Alcoholic drinks', 'boissons sans alcool': 'Soft drinks, juice, coffee and tea', eaux: 'Water', 'feuilletées et autres entrées': 'Pastries and starters',
  'pizzas, tartes et crêpes salées': 'Pizzas, quiches and savoury pancakes', 'plats composés': 'Dishes with meat or fish', 'plats végétariens': 'Vegetarian dishes',
  'salades composées et crudités': 'Salads', sandwichs: 'Sandwiches', soupes: 'Soups', fruits: 'Fruit', 'fruits à coque et graines oléagineuses': 'Nuts and seeds',
  légumes: 'Vegetables', légumineuses: 'Beans, peas and lentils', 'pommes de terre et autres tubercules': 'Potatoes and tubers', 'desserts glacés': 'Frozen desserts',
  glaces: 'Ice cream', sorbets: 'Sorbet', 'crèmes et spécialités à base de crème': 'Cream', fromages: 'Cheese', laits: 'Milk', 'produits laitiers frais et assimilés': 'Yoghurt and fresh dairy',
  'autres matières grasses': 'Other fats', beurres: 'Butter', 'huiles de poissons': 'Fish oil', 'huiles et graisses végétales': 'Vegetable oils and fats', margarines: 'Margarine',
  'céréales de petit-déjeuner et biscuits': 'Breakfast cereals and biscuits', 'farines et pâtes à tarte': 'Flour and dough', 'gâteaux et pâtisseries': 'Cakes and pastries',
  'pains et viennoiseries': 'Bread and rolls', 'pâtes, riz et céréales': 'Pasta, rice and grains', 'chocolats et produits à base de chocolat': 'Chocolate',
  'confiseries non chocolatées': 'Confectionery', 'confitures et assimilés': 'Jam', 'sucres, miels et assimilés': 'Sugar and honey', 'autres produits à base de viande': 'Other meat products',
  charcuteries: 'Cold cuts and sausages', 'mollusques et crustacés crus': 'Shellfish, raw', 'mollusques et crustacés cuits': 'Shellfish, cooked', 'poissons crus': 'Fish, raw',
  'poissons cuits': 'Fish, cooked', 'produits à base de poissons et produits de la mer': 'Fish products', 'substituts de charcuterie': 'Alternatives to cold cuts',
  'substituts de viande': 'Alternatives to meat', 'viandes crues': 'Meat, raw', 'viandes cuites': 'Meat, cooked', œufs: 'Eggs',
};
const REST = 'Autres étapes';

const english = JSON.parse(await readFile(new URL('./ingredients-en.json', import.meta.url)));
const [byIngredient, byStage, summary, ciqual] = await Promise.all([table('detail-par-ingredient'), table('detail-par-etape'), table('synthese'), composition()]);
const round = (v) => (v ? Number(v.toPrecision(3)) : 0);

const stageValue = (row, column, stage) => {
  const key = Object.keys(row).find((k) => k.replace(/_+/g, '_') === `${column}_-_${stage}`.replace(/_+/g, '_'));
  return key ? row[key] : 0;
};

const overview = new Map(summary.map((r) => [String(r.Code_AGB).padStart(4, '0'), r])); // one table drops the leading zeros
const figure = (t) => { const n = parseFloat(String(t ?? '').replace(',', '.').replace('<', '')); return t === 'traces' ? 0 : Number.isFinite(n) ? n : null; };
const nutrition = new Map(ciqual.map(({ _source: a }) => {
  const get = (...names) => names.map((n) => figure(a.compos.find((c) => c.constNomEng === n)?.compoTeneur)).find((v) => v !== null) ?? null;
  return [String(a.code), [
    get('Protein (g/100g)', 'Protein, crude, N x 6.25 (g/100g)'),
    get('Energy, Regulation EU No 1169/2011 (kcal/100g)', "Energy, N x Jones' factor, with fibres (kcal/100g)"),
  ]];
}));
const groups = Object.values(GROUPS);
const kinds = Object.entries(SUBGROUPS).map(([french, name]) => [name, groups.indexOf(GROUPS[summary.find((r) => r["Sous-groupe_d'aliment"] === french)?.["Groupe_d'aliment"]])]);
const french = Object.keys(SUBGROUPS);
const ingredients = Object.values(english).filter((v, i, all) => all.indexOf(v) === i);
const recipe = new Map();
for (const row of byIngredient) {
  const code = String(row.Ciqual__AGB);
  if (!recipe.has(code)) recipe.set(code, []);
  recipe.get(code).push(row);
}

const foods = byStage
  .map((row) => ({ row, code: String(row.Code_AGB), parts: recipe.get(String(row.Code_AGB)) ?? [] }))
  .sort((a, b) => a.row.LCI_Name.localeCompare(b.row.LCI_Name, 'en'));

for (const { parts } of foods)
  for (const p of parts) if (p.Ingredients !== REST && !english[p.Ingredients]) throw new Error(`No English name for ${p.Ingredients}`);

const kindOf = (code) => { const i = french.indexOf(overview.get(code)["Sous-groupe_d'aliment"]); if (i < 0) throw new Error(`No English name for the kind of ${code}`); return i; };
const real = (f) => f.parts.filter((p) => p.Ingredients !== REST);
await mkdir('data/foods', { recursive: true });
await writeFile(
  'data/foods/index.json',
  JSON.stringify({
    source: 'ADEME, Agribalyse 3.2, 2024, Licence Ouverte 2.0. Protein (g per 100 g) and energy (kcal per 100 g): Anses, Ciqual table 2025.',
    fields: ['code', 'name', 'French name', 'group', 'ingredients', 'kind', 'data quality, 1 good to 5 poor', 'protein', 'energy'],
    groups,
    kinds,
    ingredients,
    foods: foods.map((f) => [
      f.code,
      f.row.LCI_Name.replace(/^"|"$/g, '').replace(/""/g, '"').trim(),
      f.row['Nom_du_Produit_en_Français'],
      groups.indexOf(GROUPS[f.row["Groupe_d'aliment"]]),
      real(f).map((p) => ingredients.indexOf(english[p.Ingredients])),
      kindOf(f.code),
      Number(overview.get(f.code).DQR.toFixed(1)),
      ...(nutrition.get(String(overview.get(f.code).Code_CIQUAL)) ?? [null, null]),
    ]),
  }),
);
for (const [id, column] of INDICATORS) {
  const rows = foods.map((f) => {
    const rest = f.parts.find((p) => p.Ingredients === REST);
    return [STAGES.map((s) => round(stageValue(f.row, column, s))), real(f).map((p) => round(p[column])), rest ? round(rest[column]) : 0];
  });
  if (!rows.some((r) => r[0].some(Boolean))) throw new Error(`No values for ${id}`);
  await writeFile(`data/foods/${id}.json`, JSON.stringify(rows));
}
console.log(`${foods.length} foods, ${foods.filter((f) => real(f).length).length} with a recipe, ${INDICATORS.length} impacts`);
