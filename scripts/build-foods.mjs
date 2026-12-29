// Turns the open Agribalyse 3.2 tables into small files, one per impact, that the page loads on demand.
// Usage: node scripts/build-foods.mjs [folder with the two downloaded tables]
// Without a folder it downloads them from ADEME, the French environment agency.
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const API = 'https://data.ademe.fr/data-fair/api/v1/datasets/agribalyse-31-';
const folder = process.argv[2];
const table = async (name) =>
  folder
    ? JSON.parse(await readFile(`${folder}/${name}.json`)).results
    : (await (await fetch(`${API}${name}/lines?size=10000`)).json()).results;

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
const REST = 'Autres étapes';

const english = JSON.parse(await readFile(new URL('./ingredients-en.json', import.meta.url)));
const [byIngredient, byStage] = await Promise.all([table('detail-par-ingredient'), table('detail-par-etape')]);
const round = (v) => (v ? Number(v.toPrecision(3)) : 0);

const stageValue = (row, column, stage) => {
  const key = Object.keys(row).find((k) => k.replace(/_+/g, '_') === `${column}_-_${stage}`.replace(/_+/g, '_'));
  return key ? row[key] : 0;
};

const groups = Object.values(GROUPS);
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

const real = (f) => f.parts.filter((p) => p.Ingredients !== REST);
await mkdir('data/foods', { recursive: true });
await writeFile(
  'data/foods/index.json',
  JSON.stringify({
    source: 'Agribalyse 3.2, ADEME, Licence Ouverte 2.0',
    groups,
    ingredients,
    foods: foods.map((f) => [
      f.code,
      f.row.LCI_Name.replace(/^"|"$/g, '').replace(/""/g, '"').trim(),
      f.row['Nom_du_Produit_en_Français'],
      groups.indexOf(GROUPS[f.row["Groupe_d'aliment"]]),
      real(f).map((p) => ingredients.indexOf(english[p.Ingredients])),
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
