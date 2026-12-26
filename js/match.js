/* Finds the shop's product for a line of a customer's item list.
   makeMatcher(products)(text) gives {kind, ids, why}:
     exact  every word, value and part number fits, and only one product does. ids[0] is that product.
     maybe  something fits, but the customer must choose. ids: up to 3, best first. why: what is not certain.
     none   not in the shop. ids: up to 2 similar products.
   makeMatcher(products).parts(text) gives the items of a line that names more than one.
   Values are compared as numbers, so 0.1 uF = 100nF and 4k7 = 4.7 kΩ, and 10k is never taken for 4.7k. */
const makeMatcher = (() => {
const UNITS = {ohm: ["ohm", 1], ohms: ["ohm", 1], r: ["ohm", 1], k: ["ohm", 1e3], kohm: ["ohm", 1e3], kohms: ["ohm", 1e3], "k ohm": ["ohm", 1e3], "k ohms": ["ohm", 1e3], mohm: ["ohm", 1e6], meg: ["ohm", 1e6],
  p: ["farad", 1], pf: ["farad", 1], n: ["farad", 1e3], nf: ["farad", 1e3], u: ["farad", 1e6], uf: ["farad", 1e6], mfd: ["farad", 1e6], v: ["volt", 1], vdc: ["volt", 1], vac: ["volt", 1], volt: ["volt", 1], volts: ["volt", 1],
  w: ["watt", 1], watt: ["watt", 1], watts: ["watt", 1], mm: ["mm", 1], cm: ["mm", 10], a: ["amp", 1], amp: ["amp", 1], amps: ["amp", 1], ma: ["amp", .001], mah: ["mah", 1], ah: ["mah", 1000], hz: ["hz", 1], khz: ["hz", 1e3], mhz: ["hz", 1e6],
  inch: ["inch", 1], inches: ["inch", 1], pin: ["pin", 1], pins: ["pin", 1], channel: ["channel", 1], channels: ["channel", 1], ch: ["channel", 1], digit: ["digit", 1], digits: ["digit", 1], point: ["point", 1], points: ["point", 1], "%": ["%", 1]};
const VALUE = new RegExp(`(?<![a-z0-9.])(\\d+(?:\\.\\d+)?|\\.\\d+)[\\s-]*(${Object.keys(UNITS).sort((a, b) => b.length - a.length).join("|")})(?![a-z0-9])`, "g");
const STOP = new Set("a an the of for with and or to in x pcs pc piece nos no qty each some one please need want i me type new original genuine good quality electronic component item".split(" "));
const SOFT = new Set("module board dev development sensor motor unit ic chip kit breakout shield".split(" "));      // often added to a part number
const SAME = {cap: "capacitor", res: "resistor", temp: "temperature", batt: "battery", pushbutton: "button", wifi: "wifi", colour: "color", bluetooth: "bluetooth", microcontroller: "microcontroller"};
const LIKE = {lipo: "lithium"};      // near enough to show, but never the same thing
const one = w => w.length > 3 && /^[a-z]+[^s]s$/.test(w) ? w.slice(0, -1) : w;
const isCode = w => w.length > 2 && /\d/.test(w) && !/^\d+x\d+$/.test(w);
const clean = s => s.toLowerCase().replace(/[µμ]/g, "u").replace(/[Ωω]/g, "ohm").replace(/×/g, "x").replace(/[″”"]/g, " inch ").replace(/wi-fi/g, "wifi")
  .replace(/\b(\d+)k(\d+)\b/g, "$1.$2k").replace(/\b(\d+)r(\d+)\b/g, "$1.$2ohm").replace(/\b(\d+)\s*\/\s*(\d+)\s*w(?:atts?)?\b/g, (m, a, b) => `${a / b}w`).replace(/(\d)\s*x\s*(\d)/g, "$1x$2");
/* text to {words, values, said}. known: joined words such as "hcsr04", so "HC-SR04" and "hc sr 04" are the same */
function read(text, known) {
  const values = [], said = {};
  let s = clean(text); if (known) s = s.replace(/\b([a-z]{1,4})[\s-](\d+[a-z]*)\b/g, (m, a, b) => known.has(a + b) ? a + b : m);      // "mg 996r" is not 996 ohm
  s = s.replace(VALUE, (m, n, u) => { const [d, x] = UNITS[u], k = `${d}:${+(n * x).toPrecision(4)}`; if (!values.includes(k)) { values.push(k); said[k] = m.trim(); } return " | "; });
  const raw = s.replace(/[^a-z0-9.|]+/g, " ").split(" ").map(w => w.replace(/^\.+|\.+$/g, "")).filter(Boolean), words = [];
  for (let i = 0; i < raw.length; i++) {
    let w = raw[i]; if (w === "|") continue;
    if (known) for (const n of [4, 3, 2]) { const p = raw.slice(i, i + n); if (p.length === n && !p.includes("|") && known.has(p.join(""))) { w = p.join(""); i += n - 1; break; } }
    w = one(SAME[w] || w);
    if (known && !known.has(w) && w.length > 6 && /^[a-z]+$/.test(w)) for (let k = 3; k < w.length - 2; k++) if (known.has(w.slice(0, k)) && known.has(w.slice(k))) { words.push(w.slice(0, k)); w = w.slice(k); break; }
    if (!STOP.has(w) && !words.includes(w)) words.push(w);
  }
  if (words.includes("resistor")) for (const w of [...words]) if (/^\d+(\.\d+)?$/.test(w)) { words.splice(words.indexOf(w), 1); values.push(`ohm:${+w}`); said[`ohm:${+w}`] = w; }      // "resistor 220"
  return {words, values, said};
}
/* a small typing mistake. Never used for part numbers: BC548 is not BC547 */
function near(a, b) {
  const max = a.length > 7 ? 2 : 1;
  if (a.length < 5 || Math.abs(a.length - b.length) > max || a[0] !== b[0]) return false;
  const d = Array.from({length: a.length + 1}, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] !== b[j - 1]));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length] <= max;
}
/* NE555P and NE555, BC547B and BC547, LM555 and NE555 */
const variant = (a, b) => isCode(b) && ((b.length > 3 && a.startsWith(b) && /^[a-z]{1,3}\d?$/.test(a.slice(b.length))) || (a.length > 3 && b.startsWith(a) && /^[a-z]{1,2}$/.test(b.slice(a.length)))
  || (/^[a-z]{1,3}\d{3,}[a-z]{0,2}$/.test(a) && /^\d{3,}$/.test(b) && a.match(/\d+/)[0] === b));
const letters = w => (w.match(/^[a-z]{3,}/) || [""])[0];

return products => {
  const known = new Set();
  for (const p of products) { for (const w of clean(`${p.name} ${p.full} ${p.tags}`).split(/[\s,;()]+/)) { const j = w.replace(/[^a-z0-9]/g, ""); if (j.length > 2) known.add(j).add(one(j)); } known.add(p.sku.toLowerCase().replace(/[^a-z0-9]/g, "")); }
  const list = products.map(p => {
    const head = s => s.split(/\swith\s/i)[0], name = read(`${head(p.name)} ; ${head(p.full)}`, known), whole = read(`${p.name} ; ${p.full}`, known), tags = read(p.tags, known), spec = read(p.spec, known), w = new Map();
    for (const [l, v] of [[spec.words, .5], [whole.words, .4], [tags.words, .8], [name.words, 1], [[p.sku.toLowerCase().replace(/[^a-z0-9]/g, "")], 1]]) for (const x of l) w.set(x, l === whole.words ? Math.max(v, w.get(x) || 0) : v);
    return {id: p.id, w, own: name.values.filter(v => !/^(point|pin|digit):/.test(v)).length, v: new Set([...whole.values, ...tags.values]), more: new Set(spec.values)};
  });
  const find = text => {
    const t = read(text, known), total = t.words.reduce((s, w) => s + (isCode(w) ? 3 : 1), 0) + t.values.length * 2;
    if (!total) return {kind: "none", ids: [], why: ""};
    const all = list.map(p => {
      let sum = 0, code = false, lost = false, value = false, word = !t.words.some(w => !SOFT.has(w)), head = false, clash = false, kin = false; const miss = [], close = [], soft = [];
      for (const w of t.words) {
        const c = isCode(w), k = c ? 3 : 1;
        if (p.w.has(w)) { sum += k * p.w.get(w); if (c) code = true; if (!SOFT.has(w)) { word = true; if (p.w.get(w) >= .8) head = true; } continue; }
        if (LIKE[w] && p.w.has(LIKE[w])) { sum += k * .5; if (p.w.has("charger")) word = true; else clash = head = true; close.push(w); continue; }
        const like = c ? [...p.w.keys()].find(h => variant(w, h)) : [...p.w.keys()].find(h => !isCode(h) && (near(w, h) || (w.length > 3 && h.startsWith(w))));
        if (like) { sum += k * .7; close.push(w); word = true; }
        else if (c) { clash = lost = true; miss.push(w); if ([...p.w.keys()].some(h => isCode(h) && (letters(w) ? letters(h) === letters(w) : /^[a-z0-9]?[a-z]/.test(w) && h.length === w.length && h.slice(0, 3) === w.slice(0, 3)))) kin = true; }
        else (SOFT.has(w) ? soft : miss).push(w);
      }
      for (const v of t.values) {
        const d = v.split(":")[0] + ":";
        if (p.v.has(v)) { sum += 2; value = true; }
        else if (p.more.has(v)) sum += 1.6;
        else { if ([...p.v].some(x => x.startsWith(d))) clash = true; miss.push(t.said[v]); }
      }
      const size = !code && !value && p.own > 0;      // the customer did not say which size, ours has one
      return {id: p.id, score: sum / (total - soft.length * (code ? 1 : .5)), code, value, clash, kin, lost, word, head, miss, close, size, soft: !code && soft.length > 0, full: !clash && !(soft.length && !code) && !miss.length && !close.length};
    }).sort((a, b) => a.clash - b.clash || b.score - a.score);
    const fit = all.filter(r => !r.clash && r.word && r.score > .5), best = fit[0];
    if (!best) return {kind: "none", ids: all.filter(r => (r.head && r.score >= (r.lost ? .15 : .3)) || (r.kin && r.clash)).sort((a, b) => b.score - a.score).slice(0, 2).map(r => r.id), why: ""};
    const also = fit.filter(r => r !== best && r.full && best.score - r.score < (best.code || best.value ? .05 : .3));
    if (best.full && best.score >= .75 && !also.length && !best.size) return {kind: "exact", ids: [best.id], why: ""};
    const ids = fit.filter(r => best.score - r.score < .35).slice(0, 3).map(r => r.id), q = l => l.map(x => `“${x}”`).join(", ");
    return {kind: "maybe", ids, why: best.miss.length ? `We did not find ${q(best.miss)} in our item.` : best.close.length ? `${q(best.close)} is written a little differently in our shop.` : also.length ? "More than one of our items fits." : best.size ? "Please check the size or value." : "Please check that this is what you need."};
  };
  /* "3.7V LiPo + 5V Boost Module" is two items. With "and" or "&" only when we know both parts and not the whole line. */
  const named = s => read(s, known).words.some(w => isCode(w) || (/[a-z]{3}/.test(w) && !SOFT.has(w)));
  find.parts = text => {
    const plus = text.split(/\s+\+\s*|\s*\+\s+/).map(s => s.trim()).filter(Boolean); if (plus.length > 1 && plus.every(named)) return plus.flatMap(find.parts);
    const and = text.split(/\s+(?:and|&)\s+/i).map(s => s.trim()).filter(Boolean);
    return and.length > 1 && and.every(named) && find(text).kind !== "exact" && and.every(s => find(s.replace(/^\d{1,4}\s*(?:x|pcs?)?\s+/i, "")).kind === "exact") ? and : [text];
  };
  return find;
};
})();
