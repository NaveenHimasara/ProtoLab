// Draws every product and project picture into img/. Needs Chrome and Node 22 or newer.
// node tools/render.js            all pictures
// node tools/render.js uno plant  only these
const {spawn} = require("child_process"), fs = require("fs"), path = require("path"), os = require("os");
const root = path.join(__dirname, ".."), only = process.argv.slice(2), port = 9400 + process.pid % 500;
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "protolab-"));
  spawn(process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", "--remote-debugging-port=" + port, "--user-data-dir=" + dir, "--ignore-gpu-blocklist", "about:blank"]);
  let t; for (let i = 0; i < 50 && !t; i++) { await new Promise(r => setTimeout(r, 200)); try { t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x => x.type === "page"); } catch {} }
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  let n = 0; const w = {}; ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) w[d.id](d.result || d); };
  const s = (method, params = {}) => new Promise(r => { w[++n] = r; ws.send(JSON.stringify({id: n, method, params})); });
  const ev = async e => { const r = await s("Runtime.evaluate", {expression: e, returnByValue: true}); if (r.exceptionDetails) console.log("ERROR", e, r.exceptionDetails.exception?.description?.slice(0, 300)); return r.result?.value; };
  await s("Page.enable"); await s("Page.navigate", {url: "file:///" + path.join(root, "tools/render.html").replace(/\\/g, "/").replace(/ /g, "%20")}); await new Promise(r => setTimeout(r, 1500));
  for (const [list, fn, pre] of [["PRODUCTS", "product", ""], ["PROJECTS", "layout", "project-"]])
    for (const id of await ev(`${list}.map(p=>p.id)`) || []) { if (only.length && !only.includes(id)) continue; const d = await ev(`${fn}("${id}")`); if (d) fs.writeFileSync(path.join(root, "img", pre + id + ".webp"), Buffer.from(d.split(",")[1], "base64")); }
  await s("Browser.close"); process.exit();
})();
