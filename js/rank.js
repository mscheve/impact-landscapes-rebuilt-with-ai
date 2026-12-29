// Where a food stands among the others, and what comes close to it but weighs less.
const NOISE = new Set('with without and the for from raw cooked prepacked canned drained fat plain unsalted salted dried frozen not added type made home style water baked roasted boiled average food filled containing sugar'.split(' '));
const words = (name) => new Set(name.toLowerCase().split(/[^a-zà-ÿ]+/).filter((w) => w.length > 2 && !NOISE.has(w)).map((w) => w.replace(/(?<=[a-z]{3})s$/, '')));
const FORMS = [/\braw\b/i, /\b(cooked|roasted|baked|boiled|grilled|fried)\b/i, /\bdr(y|ied)\b|dehydrated|powder/i];
const ORGANS = /\b(heart|kidney|tongue|gizzard|liver|brain|tripe|sweetbread|foot|feet|head|cheek|bone marrow|blood|lung|spleen)\b/i, LIQUID = /drink|beverage|juice|ready-to-drink|brewed|\bsoup\b/i;
const form = (name) => FORMS.findIndex((re) => re.test(name)), isDry = (name) => FORMS[2].test(name) || /\bground\b|instant/i.test(name) && !LIQUID.test(name);

// Things people put in the same place on their plate, although the table files them apart.
const BESIDE = {
  'Meat, raw': ['Alternatives to meat'], 'Meat, cooked': ['Alternatives to meat'], 'Other meat products': ['Alternatives to meat'], 'Cold cuts and sausages': ['Alternatives to cold cuts'],
  'Dishes with meat or fish': ['Vegetarian dishes'], Butter: ['Margarine', 'Vegetable oils and fats'], Milk: ['Soft drinks, juice, coffee and tea'],
};

/** Of all foods with a figure, the part that weighs less than this one. */
export function standing(all, i, only = () => true) {
  let less = 0, count = 0;
  all.forEach((v, j) => { if (v !== null && j !== i && only(j)) { count++; if (v < all[i]) less++; } });
  return { less: count ? less / count : 0, count: count + 1 };
}

/** Up to `most` foods that resemble this one and weigh at least a fifth less, the most alike first. */
export function lighter(list, kinds, all, i, most = 3) {
  const me = list[i], mine = words(me.name), shape = form(me.name), beside = (BESIDE[kinds[me.kind][0]] ?? []).map((n) => kinds.findIndex(([k]) => k === n));
  const found = [];
  list.forEach((f, j) => {
    if (j === i || all[j] === null || !(all[j] > 0) || all[j] > all[i] * 0.8) return;
    const near = f.kind === me.kind, next = beside.includes(f.kind);
    if (!near && !next) return;
    if (next && f.kind === kinds.findIndex(([k]) => k === 'Soft drinks, juice, coffee and tea') && !/^(soy|oat|almond|rice|coconut|hazelnut|spelt)[\w -]*(drink|beverage)/i.test(f.name)) return;
    // water makes things light, so dry is only compared with dry, and a drink only with a drink
    if (isDry(f.name) !== isDry(me.name) || (near && LIQUID.test(f.name) !== LIQUID.test(me.name))) return;
    const theirs = words(f.name);
    let alike = 0;
    for (const w of theirs) if (mine.has(w)) alike++;
    const first = [...mine][0] === [...theirs][0] ? 0.6 : 0;
    found.push({ i: j, food: f, less: 1 - all[j] / all[i], score: alike / Math.sqrt(theirs.size || 1) + first + (next ? 0.5 : 0) + (form(f.name) === shape ? 0.4 : 0) - (ORGANS.test(f.name) && !ORGANS.test(me.name) ? 1.5 : 0) });
  });
  found.sort((a, b) => b.score - a.score || b.less - a.less);
  const out = [], seen = new Set();
  for (const x of found) {
    const key = `${[...words(x.food.name)].slice(0, 2).join(' ')}|${x.less.toFixed(2)}`, start = [...words(x.food.name)][0];
    if (seen.has(key) || (seen.has(start) && start !== [...mine][0])) continue;
    seen.add(key); seen.add(start);
    out.push(x);
    if (out.length === most) break;
  }
  return out;
}

/** How many foods fall in each step from the lightest to the heaviest, on a scale where every step is the same number of times more. */
export function spread(all, steps = 44) {
  const v = all.filter((x) => x > 0).sort((a, b) => a - b), lo = Math.log(v[Math.floor(v.length * 0.004)]), hi = Math.log(v[Math.ceil(v.length * 0.998) - 1]);
  const at = (x) => Math.max(0, Math.min(1, (Math.log(Math.max(x, 1e-30)) - lo) / (hi - lo))), bins = Array(steps).fill(0);
  for (const x of v) bins[Math.min(steps - 1, Math.floor(at(x) * steps))]++;
  return { bins, at, low: Math.exp(lo), high: Math.exp(hi) };
}
