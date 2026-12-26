/* Reads an item list from .xlsx, .csv or .txt inside the browser. Nothing is uploaded.
   readSheet(file) gives [{line, q}], or throws an Error with a message for the customer. */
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
  const z = await unzip(buf), first = Object.keys(z).filter(k => /^xl\/worksheets\/[^/]+\.xml$/.test(k)).sort((a, b) => a.localeCompare(b, "en", {numeric: true}))[0];
  if (!first) throw new Error("There is no sheet in this file.");
  const shared = z["xl/sharedStrings.xml"] ? tags(xml(await z["xl/sharedStrings.xml"]()), "si").map(words) : [];
  return tags(xml(await z[first]()), "row").map(r => {
    const row = [];
    tags(r, "c").forEach((c, i) => {
      const ref = (c.getAttribute("r") || "").replace(/\d/g, ""), col = ref ? [...ref].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1 : i;
      const val = tags(c, "v")[0]?.textContent || "", type = c.getAttribute("t");
      row[col] = type === "s" ? shared[+val] || "" : type === "inlineStr" ? words(c) : val;
    });
    return Array.from(row, c => c || "");
  });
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
/* use the header row if there is one, otherwise item then quantity */
function rowsToList(rows) {
  rows = rows.map(r => r.map(c => String(c).trim())).filter(r => r.some(Boolean));
  let item = 0, qty = 1;
  const h = rows.findIndex(r => r.some(c => /^(qty|quantity|count|pcs|nos)\b/i.test(c)));
  if (h >= 0 && h < 15) {
    qty = rows[h].findIndex(c => /^(qty|quantity|count|pcs|nos)\b/i.test(c));
    for (const re of [/^(item|product)/i, /^(value|part|component)/i, /^(name|description|comment)/i]) { const i = rows[h].findIndex((c, k) => k !== qty && re.test(c)); if (i >= 0) { item = i; break; } }
    if (item === qty) item = qty ? 0 : 1;
    rows = rows.slice(h + 1);
  }
  return rows.filter(r => r[item]).map(r => { const n = Math.round(parseFloat(r[qty])); return {line: r[item], q: n > 0 ? n : null}; });
}
const read = async file => {
  if (file.size > 5e6) throw new Error("This file is larger than 5 MB. Copy the items into the box instead.");
  if (/\.xls$/i.test(file.name)) throw new Error("Old .xls sheets cannot be read. Save it as .xlsx and try again.");
  if (!/\.(xlsx|csv|txt)$/i.test(file.name)) throw new Error("Please choose an Excel (.xlsx) or .csv file.");
  const rows = /\.xlsx$/i.test(file.name) ? await xlsx(await file.arrayBuffer()) : csv((await file.text()).replace(/^\uFEFF/, ""));
  const list = rowsToList(rows);
  if (!list.length) throw new Error("We found no items in this file. Put the item in the first column and the quantity in the second.");
  return list;
};
return read;
})();
