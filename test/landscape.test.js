import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { parseCSV, treeFromRows, foodTree, find } from '../js/tree.js';
import { plant, open } from '../js/layout.js';

const dir = new URL('../data/2022/', import.meta.url);
const files = readdirSync(dir);
const load = (f) => treeFromRows(parseCSV(readFileSync(new URL(f, dir), 'utf8')));
const every = (n, f) => { f(n); n.children.forEach((c) => every(c, f)); };

test('all 11 products of 2022 load, and the parts add up to the whole', () => {
  const off = [];
  assert.equal(files.length, 11);
  for (const f of files) {
    const root = load(f), keys = new Set();
    every(root, (n) => {
      assert.ok(!keys.has(n.key), `${f}: ${n.key} twice`);
      keys.add(n.key);
      if (n.children.length) {
        const sum = n.children.reduce((s, c) => s + c.value, 0);
        if (Math.abs(sum - n.value) > n.value * 0.0201) off.push(`${f} ${n.base}`);
      }
    });
  }
  // Making urea takes up some CO2. The 2022 export left out that negative line, so there the parts exceed the whole.
  assert.ok(off.length <= 4 && off.every((o) => o.endsWith('Urea')), off.join(', '));
});

test('the totals are those of the thesis', () => {
  const total = (f) => Number(load(f).value.toFixed(2));
  assert.equal(total('MilkChocolate180g_ID_ClimateChange.csv'), 4.9);
  assert.equal(total('MilkChocolate180g_ClimateChange.csv'), 2.97);
  assert.equal(total('PizzaMargherita300g_ClimateChange.csv'), 0.38);
});

test('no step repeats the name of the step above it', () => {
  for (const f of files) every(load(f), (n) => n.parent && assert.ok(!(n.children.length === 0 && n.name === n.parent.name && n.kind !== 'direct'), n.key));
});

test('the size of a field follows its impact, at every depth', () => {
  let worst = 0, sum = 0, count = 0;
  for (const f of files) {
    const root = plant(load(f), 1);
    every(root, (n) => {
      open(n);
      if (!n.children.length) return;
      const total = n.children.reduce((s, c) => s + c.value, 0);
      for (const c of n.children) {
        const off = Math.abs(c.area / n.area - c.value / total);
        worst = Math.max(worst, off); sum += off; count++;
      }
    });
  }
  console.log(`  field size: ${count} fields, average error ${((sum / count) * 100).toFixed(2)} points, largest ${(worst * 100).toFixed(1)} points`);
  assert.ok(sum / count < 0.005);
  assert.ok(worst < 0.05);
});

test('the same product always gives the same map, whatever is opened first', () => {
  const f = 'PizzaSalami300g_ClimateChange.csv';
  const a = plant(load(f), 1), b = plant(load(f), 1);
  every(a, open);
  const deep = [];
  every(b, (n) => deep.push(n));
  deep.reverse().forEach((n) => n.parent && open(n.parent));
  every(a, (n) => assert.deepEqual(find(b, n.key).polygon, n.polygon));
});

test('steps with the same name are told apart', () => {
  const root = load('MilkChocolate180g_ID_ClimateChange.csv'), names = [];
  every(root, (n) => names.push(n.short));
  assert.ok(names.includes('Clear-cutting, primary forest'));
  every(root, (n) => assert.equal(new Set(n.children.map((c) => c.short)).size, n.children.length, n.key));
});

test('a food can be cut by ingredient and by journey', () => {
  const food = { name: 'Pizza', unit: 'kg CO2 eq', stages: [0.9, 0.2, 0.3, 0.2, 0.05, 0.1], ingredients: ['Cheese', 'Flour'], amounts: [0.7, 0.2], rest: 0.85 };
  assert.deepEqual(foodTree(food, 'journey').children.map((c) => c.short), ['Farming', 'Packaging', 'Factory', 'Transport', 'Kitchen', 'Shop']);
  const cut = foodTree(food, 'ingredients');
  assert.deepEqual(cut.children.map((c) => c.short), ['After the ingredients', 'Cheese', 'Flour']);
  assert.equal(cut.children[0].children.length, 5);
});

test('every food in Agribalyse 3.2 gives a landscape for climate', () => {
  const read = (f) => JSON.parse(readFileSync(new URL(`../data/foods/${f}.json`, import.meta.url)));
  const index = read('index'), rows = read('climate');
  assert.equal(index.foods.length, rows.length);
  index.foods.forEach(([, name, , , parts], i) => {
    const [stages, amounts, rest] = rows[i];
    for (const cut of ['ingredients', 'journey'])
      assert.ok(foodTree({ name, unit: '', stages, ingredients: parts.map((p) => index.ingredients[p]), amounts, rest }, cut).value > 0, name);
  });
});

test('a broken file is refused with a reason', () => {
  assert.throws(() => treeFromRows(parseCSV('a,b\n1,2')), /column called "id"/);
  const head = 'id,parent_id,Process,Amount\n';
  assert.throws(() => treeFromRows(parseCSV(`${head}0,,A,x`)), /not a number/);
  assert.throws(() => treeFromRows(parseCSV(`${head}0,,A,2\n1,9,B,1`)), /not in the file/);
  assert.throws(() => treeFromRows(parseCSV(`${head}0,,A,2\n1,2,B,1\n2,1,C,1`)), /circle/);
  assert.equal(treeFromRows(parseCSV('id;parent_id;Process;Amount\n0;;A;2,5\n1;0;B;1,5\n2;0;C;1')).value, 2.5);
});
