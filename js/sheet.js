/* Reads an item list from .xlsx, .csv or .txt inside the browser. The file is not uploaded.
   readSheet(file) gives [{line, q, alt}] (alt: the description column, q: null when no quantity is given), or throws an Error with a message for the customer. */
const readSheet = (() => {
/* .xlsx is a zip: find the files through its central directory */
async function unzip(buf) {
  const v = new DataView(buf), u = new Uint8Array(buf), out = {};
  let e = buf.byteLength - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error("This file is not an Excel .xlsx sheet. Save it as .xlsx or .csv and try again.");
  let p = v.getUint32(e + 16, true);
  for (let n = v.getUint16(e + 10, true); n--;) {
    const how = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u.subarray(p + 46, p + 46 + nl)), from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
    out[name] = async () => { const b = new Blob([u.subarray(from, from + size)]); return new Response(how ? b.stream().pipeThrough(new DecompressionStream("deflate-raw")) : b).text(); };
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return out;
}
const tags = (x, t) => [...x.getElementsByTagNameNS("*", t)];
const xml = s => new DOMParser().parseFromString(s, "text/xml");
const words = x => tags(x, "t").map(t => t.textContent).join("");
async function xlsx(buf) {
  const z = await unzip(buf), first = Object.keys(z).filter(k => /^xl\/worksheets\/[^/]+\.xml$/.test(k)).sort((a, b) => a.localeCompare(b, "en", {numeric: true}));
  if (!first.length) throw new Error("There is no sheet in this file.");
  const shared = z["xl/sharedStrings.xml"] ? tags(xml(await z["xl/sharedStrings.xml"]()), "si").map(words) : [];
  const sheet = async name => tags(xml(await z[name]()), "row").map(r => {
    const row = [];
    tags(r, "c").forEach((c, i) => {
      const ref = (c.getAttribute("r") || "").replace(/\d/g, ""), col = ref ? [...ref].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1 : i;
      const val = tags(c, "v")[0]?.textContent || "", type = c.getAttribute("t");
      row[col] = type === "s" ? shared[+val] || "" : type === "inlineStr" ? words(c) : val;
    });
    return Array.from(row, c => c || "");
  });
  for (const name of first) { const l = rowsToList(await sheet(name)); if (l.length) return l; }      // the first sheet that has items
  return [];
}
function csv(text) {
  const head = text.split("\n")[0], sep = ["\t", ";", ","].find(s => head.includes(s)) || ",", rows = [[""]]; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i], row = rows[rows.length - 1];
    if (q) { if (c !== '"') row[row.length - 1] += c; else if (text[i + 1] === '"') { row[row.length - 1] += c; i++; } else q = false; }
    else if (c === '"') q = true;
    else if (c === sep) row.push("");
    else if (c === "\n") rows.push([""]);
    else if (c !== "\r") row[row.length - 1] += c;
  }
  return rows;
}
/* Finds the columns by their titles (also in a BOM from KiCad, EasyEDA or Altium), or by what is in them when there are no titles. */
const TITLE = {qty: /^(qty|q'?ty|quantit|count|pcs|pieces|nos\.?$|(no|number)\.? of|required|needed|units?$|amount$|order qty)/i, part: /(part\s*(no|num|#)|\bmpn\b|^model|manufacturer.*part|mfr.*part)/i, ref: /^(ref|designator|symbol)/i, value: /^(value|comment)/i,
  desc: /^(desc|detail|spec)/i, item: /^(items?|products?|materials?|parts?|components?|names?|title|device)\b(?!.*(price|cost))/i};
const NOUN = {R: "resistor", C: "capacitor", D: "diode", LED: "LED", Q: "transistor", SW: "button", BZ: "buzzer", RV: "potentiometer"};      // R1 with the value 10k is a 10k resistor
const whole = c => /^\d+(\.0+)?$/.test(c), counts = l => l.length > 1 && l.every((c, i) => whole(c) && +c === i + 1);      // 1, 2, 3: only numbers the rows
function rowsToList(rows) {
  rows = rows.map(r => r.map(c => String(c).replace(/\s+/g, " ").trim())).filter(r => r.some(Boolean));
  const kind = c => c.length < 40 && Object.keys(TITLE).find(k => TITLE[k].test(c)), at = {};
  let h = rows.slice(0, 30).findIndex(r => new Set(r.map(kind).filter(Boolean)).size > 1);
  if (h < 0 && rows[0] && /^(items?|components?|parts?|names?|products?|description|item list|bom)$/i.test(rows[0].find(Boolean))) h = 0;
  if (h >= 0) { rows[h].forEach((c, i) => { const k = kind(c); if (k && !(k in at)) at[k] = i; }); rows = rows.slice(h + 1); }
  const col = i => rows.map(r => r[i] || "").filter(Boolean);
  if ("item" in at && col(at.item).every(whole)) delete at.item;
  if (!["item", "value", "part", "desc"].some(k => k in at)) {
    const n = Math.max(0, ...rows.map(r => r.length)), text = i => col(i).join("").replace(/[^a-z]/gi, "").length, cols = [...Array(n).keys()];
    at.item = cols.reduce((b, i) => text(i) > text(b) ? i : b, 0);
    if (!("qty" in at)) { const q = cols.filter(i => i !== at.item && col(i).length && col(i).filter(whole).length > col(i).length * .6); at.qty = q.find(i => i > at.item) ?? q.find(i => !counts(col(i))); }
  }
  return rows.map(r => {
    const get = k => k in at && at[k] !== undefined ? r[at[k]] || "" : "", refs = get("ref").split(/[\s,;]+/).filter(Boolean), said = [];
    for (const k of ["item", "value", "part"]) { const v = get(k); if (v && !said.some(s => s.toLowerCase().includes(v.toLowerCase()))) said.push(v); }
    let line = said.join(" "), alt = get("desc"); if (!line) { line = alt; alt = ""; }
    const noun = NOUN[(refs[0] || "").replace(/[\d?].*/, "").toUpperCase()]; if (line && noun && !/[a-z]{4}/i.test(line) && !/[a-z]+\d{3}/i.test(line) && !/^led/i.test(line)) line += " " + noun;
    const n = Math.round(parseFloat(get("qty").replace(/^[^\d.]+/, "")));
    return {line, alt, q: n > 0 ? n : "qty" in at && get("qty") ? null : refs.length || null};
  }).filter(r => /[a-z0-9]/i.test(r.line) && !/^(grand |sub ?)?total\b/i.test(r.line));
}
const read = async file => {
  if (file.size > 5e6) throw new Error("This file is larger than 5 MB. Copy the items into the box instead.");
  if (/\.xls$/i.test(file.name)) throw new Error("Old .xls sheets cannot be read. Save it as .xlsx and try again.");
  if (!/\.(xlsx|csv|txt)$/i.test(file.name)) throw new Error("Please choose an Excel (.xlsx) or .csv file.");
  const list = /\.xlsx$/i.test(file.name) ? await xlsx(await file.arrayBuffer()) : rowsToList(csv((await file.text()).replace(/^\uFEFF/, "")));
  if (!list.length) throw new Error("We found no items in this file. Put the item names in one column and the quantities in another one.");
  return list;
};
read.table = rowsToList;      // for rows that are copied from a sheet and pasted
return read;
})();
