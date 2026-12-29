// Turns tables into the tree that a landscape is drawn from.
// A node: { name, short, value, place, phase, kind, via, children, parent, depth, key }

const clean = (s) => (s ?? '').trim();
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function parseCSV(text) {
  text = text.replace(/^\uFEFF/, '');
  const first = text.slice(0, text.indexOf('\n') + 1 || undefined);
  const count = (c) => first.split(c).length, sep = count('\t') > 1 ? '\t' : count(';') > count(',') ? ';' : ',';
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((v) => v !== '')) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((v) => v !== '')) rows.push(row);
  return rows.map((r) => r.map(clean));
}

/** 1.234,5 and 1,234.5 and 1 234.5 all mean the same. comma: whether the table writes its decimals with a comma. */
export function number(text, comma = false) {
  let t = clean(text).replace(/[\s\u00a0'’]/g, '').replace(/[€$£%]/g, '');
  if (t.includes(',') && t.includes('.')) t = t.lastIndexOf(',') > t.lastIndexOf('.') ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  else if (t.includes(',')) t = comma || !/^-?\d{1,3}(,\d{3})+$/.test(t) ? t.replace(',', '.') : t.replace(/,/g, '');
  else if (comma && /^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  return t === '' ? NaN : Number(t);
}
const writesCommas = (texts) => texts.some((t) => /,\d{1,2}$|,\d{4,}$|\.\d{3},/.test(clean(t))) && !texts.some((t) => /\.\d{1,2}$|,\d{3}\./.test(clean(t)));

/** Reads a table in one of two shapes: rows with an id and a parent_id, or one column per level and the amount at the end. */
export function readTable(text, title) {
  const [head = [], ...rows] = parseCSV(text), names = head.map((h) => h.toLowerCase());
  if (!rows.length) throw new Error('There are no rows below the first line. The first line should hold the names of the columns.');
  if (names.includes('id') && names.includes('parent_id')) return treeFromRows(rows.map((r) => Object.fromEntries(names.map((h, i) => [h, r[i] ?? '']))), title);
  return treeFromLevels(head, rows, title);
}

/** Department; Kind; Detail; Amount (kWh). Every row is one item, the levels above it are added up. */
export function treeFromLevels(head, rows, title) {
  const last = head.reduce((best, _, i) => (rows.filter((r) => Number.isFinite(number(r[i] ?? ''))).length >= rows.length * 0.6 ? i : best), -1);
  if (last < 0) throw new Error('No column with numbers was found. The last column should hold the amounts.');
  if (last === 0) throw new Error('There is no column with names in front of the amounts.');
  const comma = writesCommas(rows.map((r) => r[last] ?? ''));
  const levels = head.map((_, i) => i).filter((i) => i < last && !rows.every((r) => Number.isFinite(number(r[i] ?? ''))));
  if (!levels.length) throw new Error('There is no column with names in front of the amounts.');
  const make = (name) => ({ name, short: upper(name), value: 0, children: [], place: '', phase: '' });
  const root = make(title ?? 'Everything');
  rows.forEach((r, i) => {
    const value = number(r[last] ?? '', comma), names = levels.map((l) => r[l] ?? '').filter(Boolean);
    if (!Number.isFinite(value)) { if (!names.length || !clean(r[last])) return; throw new Error(`Row ${i + 2}: "${r[last]}" is not a number.`); }
    if (value <= 0) return;
    if (!names.length || /^(sub)?tota+l/i.test(names[0])) return;
    let node = root;
    root.value += value;
    for (const name of names) {
      let next = node.children.find((c) => c.name.toLowerCase() === name.toLowerCase());
      if (!next) node.children.push((next = make(name)));
      next.value += value;
      node = next;
    }
  });
  if (!root.children.length) throw new Error('No row has both a name and an amount above zero.');
  const [, unit] = head[last].match(/[([]([^)\]]+)[)\]]/) ?? [];
  root.unit = unit ?? '';
  if (/^\s*[€$£]/.test(rows[0][last] ?? '')) root.unit ||= clean(rows[0][last])[0];
  tidy(root);
  return finish(root);
}

const id = (v) => clean(v).replace(/\.0$/, '');

/** Rows in the 2022 format: id, parent_id, Process, Process_shorthand, Amount, Unit, Phase, Location. */
export function treeFromRows(rows, title) {
  for (const need of ['id', 'parent_id', 'process', 'amount'])
    if (!rows.length || !(need in rows[0])) throw new Error(`The file needs a column called "${need}".`);
  const nodes = new Map(), comma = writesCommas(rows.map((r) => r.amount));
  for (const r of rows) {
    const value = number(r.amount, comma);
    if (!Number.isFinite(value)) throw new Error(`"${r.amount}" in the column "amount" is not a number.`);
    if (nodes.has(id(r.id))) throw new Error(`The id "${id(r.id)}" is used twice.`);
    const name = clean(r.process);
    nodes.set(id(r.id), {
      name, short: upper(clean(r.process_shorthand) || name.split(',')[0]), value, children: [],
      place: /^[-–]?$/.test(clean(r.location)) ? '' : clean(r.location).replace("Cote d'", "Côte d'"), phase: clean(r.phase), up: id(r.parent_id),
    });
  }
  let root;
  for (const n of nodes.values()) {
    if (n.up === '') {
      if (root) throw new Error('There is more than one row without a parent. A landscape needs exactly one starting row.');
      root = n;
    } else if (nodes.has(n.up)) nodes.get(n.up).children.push(n);
    else throw new Error(`The parent "${n.up}" of "${n.name}" is not in the file.`);
  }
  if (!root) throw new Error('No row without a parent was found, so there is no starting point.');
  if (!(root.value > 0)) throw new Error('The starting row needs an amount above zero.');
  let reached = 0;
  const walk = (n) => { reached++; n.children.forEach(walk); };
  walk(root);
  if (reached !== nodes.size) throw new Error('Some rows point at each other in a circle.');
  root.unit = clean(rows[0].unit) || '';
  if (title) root.short = title;
  tidy(root);
  return finish(root);
}

// Two of the five testers in 2022 stumbled over steps that seemed to repeat themselves. There were two causes:
// a leaf that carries its parent's name (what the step releases itself) and chains where a step has one child of the
// same size. The first gets its own name, the second becomes one field that remembers the chain.
function tidy(node) {
  node.children = node.children.filter((c) => c.value > 0);
  for (const c of node.children) {
    tidy(c);
    if (!c.children.length && c.name === node.name) {
      c.kind = 'direct';
      c.short = `${node.short}, direct`;
    }
  }
  const known = node.children.reduce((s, c) => s + c.value, 0);
  const rest = node.value - known;
  if (node.children.length && rest > node.value * 0.01)
    node.children.push({ name: 'Smaller steps', short: 'Smaller steps', value: rest, children: [], place: '', phase: '', kind: 'rest' });
  if (node.children.length === 1) {
    const only = node.children[0];
    if (only.kind !== 'direct' && only.short !== node.short) node.via = [only.name, ...(only.via ?? [])];
    node.children = only.children;
  }
}

// Steps with the same name are told apart by where they happen, or by the first part of the full name that differs.
function difference(twins, one) {
  const unique = (of) => { const all = twins.map(of); return !all.includes('') && new Set(all).size === all.length; };
  if (unique((t) => t.place)) return one.place;
  for (let i = 1; i < 6; i++) {
    const part = (t) => (t.name.split(',')[i] ?? '').trim().replace(/ to .*$/, '');
    if (unique(part)) return part(one);
  }
  return '';
}

/** Sorts, links parents, and gives every node a key that is the same in every product with the same step. */
export function finish(root) {
  const visit = (node, parent, depth, key) => {
    Object.assign(node, { parent, depth, key });
    const seen = new Map();
    node.children.sort((a, b) => b.value - a.value);
    const twins = new Map();
    for (const c of node.children) twins.set(c.short, [...(twins.get(c.short) ?? []), c]);
    for (const c of node.children) {
      const same = twins.get(c.short), base = (c.base = c.short);
      const n = (seen.get(base) ?? 0) + 1;
      seen.set(base, n);
      const extra = same.length > 1 ? difference(same, c) : '';
      if (same.length > 1) c.tell = extra ? `${base}, ${extra}` : `${base} ${n}`;
      visit(c, node, depth + 1, `${key}/${extra ? c.tell : base + (n > 1 ? `~${n}` : '')}`);
    }
    for (const c of node.children) if (c.tell) c.short = c.tell;
    node.height = node.children.length ? 1 + Math.max(...node.children.map((c) => c.height)) : 0;
  };
  visit(root, null, 0, '');
  return root;
}

export const STAGES = ['Farming', 'Factory', 'Packaging', 'Transport', 'Shop', 'Kitchen'];

const leaf = (short, value, kind, phase = '') => ({ name: short, short, value, children: [], place: '', phase, kind });

/** One food from Agribalyse 3.2, sliced by ingredient or by the journey from farm to fork. */
export function foodTree({ name, unit, stages, ingredients, amounts, rest }, cut) {
  let children;
  if (cut === 'ingredients' && ingredients.length) {
    children = ingredients.map((n, i) => leaf(n, amounts[i], 'ingredient'));
    if (rest > 0) {
      const after = leaf('After the ingredients', rest, 'after');
      const later = stages.slice(2).map((v, i) => leaf(STAGES[i + 2], v, 'stage'));
      const sum = later.reduce((s, c) => s + Math.max(0, c.value), 0);
      // Agribalyse gives one figure for everything after the ingredients. It is only split up where the parts fit in it.
      if (sum <= rest * 1.02) {
        after.children = later;
        if (rest - sum > rest * 0.02) after.children.push(leaf('Factory', rest - sum, 'stage'));
      }
      children.push(after);
    }
  } else children = stages.map((v, i) => leaf(STAGES[i], v, 'stage'));
  const drop = (n) => { n.children = n.children.filter((c) => c.value > 0); n.children.forEach(drop); };
  const root = { name, short: name, unit, children, place: '', phase: '', value: 0 };
  drop(root);
  root.value = root.children.reduce((s, c) => s + c.value, 0);
  return finish(root);
}

/** A meal: one field for every food, already scaled to what is on the plate. */
export function mealTree(name, unit, foods) {
  const children = foods.filter((f) => f.value > 0).map((f) => ({ ...f, kind: 'food', depth: 0, sign: undefined }));
  return finish({ name, short: name, unit, children, place: '', phase: '', kind: 'meal', value: children.reduce((s, c) => s + c.value, 0) });
}

// The six families are a choice made for this page. The kinds of harm in them and their weights come from the European Commission.
export const FAMILIES = [['climate', 'Climate'], ['water', 'Water'], ['land', 'Land'], ['air', 'Air'], ['resources', 'Raw materials'], ['health', 'Health']];

/** One tree per kind of harm becomes one landscape: family of harm, kind of harm, and then what causes it. */
export function harmTree(name, trees) {
  const scale = (n, by, unit) => ({ ...n, value: n.value * by, real: [n.value, unit], children: n.children.map((c) => scale(c, by, unit)) });
  const children = FAMILIES.map(([theme, title]) => {
    const kinds = trees.filter(([x, t]) => x.theme === theme && t.value > 0)
      .map(([x, t]) => ({ ...scale(t, (x.share / 100 / x.norm) * 1e6, x.unit), name: x.name, short: x.name, kind: 'harm', about: x.about, harm: x.id }));
    return { name: title, short: title, value: kinds.reduce((s, k) => s + k.value, 0), children: kinds, place: '', phase: '', kind: 'harm', theme };
  }).filter((f) => f.value > 0);
  return finish({ name, short: name, unit: 'points', children, place: '', phase: '', value: children.reduce((s, c) => s + c.value, 0) });
}

export function find(root, key) {
  if (!key) return root;
  let node = root;
  for (;;) {
    if (node.key === key) return node;
    const next = node.children.find((c) => key === c.key || key.startsWith(`${c.key}/`));
    if (!next) return null;
    node = next;
  }
}

export const path = (node) => (node ? [...path(node.parent), node] : []);

/** The figures behind a landscape, as a table that this page can read again. */
export function toTable(root) {
  const quote = (v) => (/[",\n]/.test(v) ? `"${String(v).replace(/"/g, '""')}"` : v), rows = [['id', 'parent_id', 'Process', 'Process_shorthand', 'Amount', 'Unit', 'Phase', 'Location']];
  const visit = (n, up) => { const id = rows.length - 1; rows.push([id, up, n.name, n.short, Number(n.value.toPrecision(6)), root.unit, n.phase ?? '', n.place ?? '']); n.children.forEach((c) => visit(c, id)); };
  visit(root, '');
  return rows.map((r) => r.map(quote).join(',')).join('\r\n');
}
