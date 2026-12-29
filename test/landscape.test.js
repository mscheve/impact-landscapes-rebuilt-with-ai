import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { readTable, number, foodTree, mealTree, harmTree, toTable, find } from '../js/tree.js';
import { IMPACTS, BASES } from '../js/data.js';
import { sign } from '../js/terrain.js';
import { standing, lighter, spread } from '../js/rank.js';
import { plant, open } from '../js/layout.js';

const dir = new URL('../data/2022/', import.meta.url);
const files = readdirSync(dir);
const load = (f) => readTable(readFileSync(new URL(f, dir), 'utf8'));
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
  const index = read('index'), rows = read('climate');
  assert.equal(index.foods.length, rows.length);
  index.foods.forEach(([, name, , , parts], i) => {
    const [stages, amounts, rest] = rows[i];
    for (const cut of ['ingredients', 'journey'])
      assert.ok(foodTree({ name, unit: '', stages, ingredients: parts.map((p) => index.ingredients[p]), amounts, rest }, cut).value > 0, name);
  });
});

test('a broken file is refused with a reason', () => {
  const head = 'id,parent_id,Process,Amount\n';
  assert.throws(() => readTable('a,b'), /no rows/);
  assert.throws(() => readTable('a,b\nx,y'), /column with numbers/);
  assert.throws(() => readTable('a,b\n1,2'), /column with names/);
  assert.throws(() => readTable(`${head}0,,A,x`), /not a number/);
  assert.throws(() => readTable(`${head}0,,A,2\n1,9,B,1`), /not in the file/);
  assert.throws(() => readTable(`${head}0,,A,2\n1,2,B,1\n2,1,C,1`), /circle/);
  assert.equal(readTable('id;parent_id;Process;Amount\n0;;A;2,5\n1;0;B;1,5\n2;0;C;1').value, 2.5);
});

test('numbers are read the Dutch, French and English way', () => {
  assert.equal(number('1.234,50'), 1234.5);
  assert.equal(number('1,234.50'), 1234.5);
  assert.equal(number('1 234,5'), 1234.5);
  assert.equal(number('€ 12'), 12);
  assert.equal(number('2,5'), 2.5);
  assert.equal(number('1,234'), 1234);
  assert.equal(number('1.234', true), 1234);
  assert.equal(number('0.125'), 0.125);
});

test('a plain spreadsheet with a column per level becomes a landscape', () => {
  const root = readTable('Department\tKind\tAmount (kWh)\nOffice\tHeating\t1.200,5\nOffice\tLighting\t300\nVans\tDiesel\t2.000,0\nTotal\t\t3500,5', 'Us');
  assert.equal(root.value, 3500.5);
  assert.equal(root.unit, 'kWh');
  assert.deepEqual(root.children.map((c) => [c.short, c.value]), [['Vans', 2000], ['Office', 1500.5]]);
  assert.deepEqual(root.children[1].children.map((c) => c.short), ['Heating', 'Lighting']);
});

test('a saved table can be read again', () => {
  const root = load('PizzaSalami300g_ClimateChange.csv'), again = readTable(toTable(root));
  assert.deepEqual(again.children.map((c) => c.short), root.children.map((c) => c.short));
  assert.ok(Math.abs(again.value - root.value) < 1e-5);
});

const read = (f) => JSON.parse(readFileSync(new URL(`../data/foods/${f}.json`, import.meta.url)));
test('the kinds of harm side by side add up to the score Agribalyse gives', () => {
  const index = read('index'), score = read('score'), all = IMPACTS.map((x) => [x, read(x.id)]);
  assert.ok(Math.abs(IMPACTS.reduce((s, x) => s + x.share, 0) - 100) < 1e-9);
  let close = 0;
  index.foods.forEach(([, name, , , parts], i) => {
    const tree = harmTree(name, all.map(([x, rows]) => [x, foodTree({ name, unit: x.unit, stages: rows[i][0], ingredients: parts.map((p) => index.ingredients[p]), amounts: rows[i][1], rest: rows[i][2] }, 'journey')]));
    if (Math.abs(tree.value / 1000 / score[i][0].reduce((s, v) => s + v, 0) - 1) < 0.02) close++;
  });
  console.log(`  harm: ${close} of ${index.foods.length} foods within 2% of the published score`);
  assert.ok(close > index.foods.length * 0.97);
});

test('a meal is the sum of what is on the plate', () => {
  const food = (v) => foodTree({ name: `Food ${v}`, unit: 'kg CO₂e', stages: [v, 0, 0, 0, 0, 0], ingredients: [], amounts: [], rest: 0 }, 'journey');
  const root = mealTree('Dinner', 'kg CO₂e', [food(1), food(3)]);
  assert.equal(root.value, 4);
  assert.deepEqual(root.children.map((c) => c.short), ['Food 3', 'Food 1']);
});

test('what stands on a field fits the step', () => {
  const kind = (short, name = short) => sign({ short, name });
  for (const [name, expected] of [['Clear-cutting, primary forest', 'cleared'], ['Milk powder', 'animal'], ['Peanut butter', null], ['Coconut milk', 'orchard'], ['Soy drink', null], ['Delivery vans', 'transport'], ['Chicken liver', 'animal'],
    ['Electricity', 'energy'], ['Heat production', 'energy'], ['Cocoa beans processing', 'factory'], ['Cocoa beans', 'orchard'], ['Urea', 'chemistry'], ['Packaging', 'packaging'], ['Wheat', null], ['Tuna', 'fish'], ['Eggplant', null]])
    assert.equal(kind(name), expected, name);
});

test('lighter choices weigh at least a fifth less and look like the food', () => {
  const index = read('index'), list = index.foods.map(([code, name, , , , kind, , protein, energy]) => ({ code, name, kind, protein, energy }));
  const all = read('climate').map(([s]) => s.reduce((a, b) => a + Math.max(0, b), 0)), at = (code) => list.findIndex((f) => f.code === code);
  const lasagna = lighter(list, index.kinds, all, at('25081'));
  assert.ok(lasagna[0].food.name.startsWith('Lasagna'));
  for (const code of ['25081', '6254', '19041', '12120']) for (const x of lighter(list, index.kinds, all, at(code))) assert.ok(x.less >= 0.2, x.food.name);
  assert.ok(lighter(list, index.kinds, all, at('19041')).some((x) => /drink/.test(x.food.name)));
  assert.ok(standing(all, at('6254')).less > 0.9);
  assert.equal(spread(all).bins.reduce((a, b) => a + b), all.filter((v) => v > 0).length);
  assert.equal(BASES.protein.gives({ protein: 20 }), 0.5);
  assert.equal(BASES.protein.gives({ protein: null }), null);
});
