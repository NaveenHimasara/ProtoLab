// node tools/copy.js [address of the live products]
// Writes js/products.js: a copy of the shop's products for the first moment of a visit, and for when the server cannot be reached.
// Stock is left out, because an old stock number would be a wrong promise. Run it before each update of the site.
const fs = require("fs"), path = require("path"), {createHash} = require("crypto"), root = path.join(__dirname, "..");
const base = process.argv[2] || fs.readFileSync(path.join(root, "js/data.js"), "utf8").match(/accounts: "([^"]+)"/)[1];
(async () => {
  const d = await (await fetch(base + "/shop")).json(); if (!d.items.length) throw new Error("no items");
  for (const i of d.items) {
    delete i.stock; delete i.back; if (!i.picture) continue;
    const file = path.join(root, "img", i.id + ".webp"), sum = b => createHash("sha256").update(b).digest("hex").slice(0, 40);
    if (fs.existsSync(file) && i.picture.startsWith(sum(fs.readFileSync(file)))) i.here = 1;   // this picture is on the site itself, which is faster
  }
  fs.writeFileSync(path.join(root, "js/products.js"), "/* Made by tools/copy.js from the ERP. Do not edit: change the items in the ERP. */\nconst COPY = {\"categories\": [\n" + d.categories.map(c => JSON.stringify(c)).join(",\n") + "\n], \"items\": [\n" + d.items.map(i => JSON.stringify(i)).join(",\n") + "\n], \"settings\": " + JSON.stringify(d.settings) + "};\n");
  console.log(d.categories.length, "categories,", d.items.length, "items,", d.items.filter(i => i.here).length, "pictures on the site");
})();
