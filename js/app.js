(() => {
const $ = id => document.getElementById(id);
const byId = Object.fromEntries(PRODUCTS.map(p => [p.id, p]));
const rs = n => "Rs " + n.toLocaleString("en-US");
const esc = s => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const pic = p => `<img src="${esc(p.photo || `img/${p.id}.webp`)}" alt="" width="800" height="640" loading="lazy">`;
const X = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 3l14 14M17 3L3 17"/></svg>`;
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

const price = n => `<span class="price">${rs(n)}</span>`;

/* ---------- shop grid ---------- */
let cat = "";
const FACE = {boards: "esp32", sensors: "hcsr04", motion: "tt", power: "buck", modules: "oled", bench: "meter"};
$("cats").innerHTML = CATEGORIES.map(([k, n]) => `<button type="button" data-cat="${k}" aria-pressed="false">${pic(byId[FACE[k]])}${n}</button>`).join("");

const norm = s => s.toLowerCase().replace(/[^a-z0-9.]+/g, " ").trim();
const hay = p => norm(p.name + " " + p.tags + " " + p.spec);
/* share of the typed words that start a word in the product text */
function score(p, text) {
  const words = norm(text).split(" ").filter(Boolean).map(w => w.length > 3 ? w.replace(/s$/, "") : w), h = " " + hay(p);
  if (!words.length) return 0;
  if (h.includes(" " + words.join(""))) return 2;
  return words.filter(w => h.includes(" " + w)).length / words.length;
}
const find = q => PRODUCTS.filter(p => score(p, q) >= 1);
let query = "";
function drawGrid() {
  const sort = $("sort").value;
  let list = (query ? find(query) : PRODUCTS).filter(p => !cat || p.cat === cat);
  if (sort) list = [...list].sort((x, y) => sort === "lo" ? x.price - y.price : y.price - x.price);
  $("hs").textContent = query ? `Results for “${query}”` : cat ? CATEGORIES.find(c => c[0] === cat)[1] : "All parts";
  $("count").textContent = plural(list.length, "part") + " shown";
  $("grid").innerHTML = list.map(p => `<article class="card">
    <button class="pic" type="button" data-open="${p.id}" tabindex="-1" aria-hidden="true">${pic(p)}</button>
    <h3><button type="button" data-open="${p.id}">${p.name}</button></h3><p>${p.spec}</p>
    <div class="buy">${price(p.price)}<button class="add" type="button" data-add="${p.id}" aria-label="Add ${p.name} to cart">Add</button></div></article>`).join("")
    || `<div class="empty"><h3>We have no match for “${esc(query)}”</h3><p>Ask for it anyway and we will tell you if we can get it.</p><button class="btn" type="button" data-ask="${esc(query)}">Add it to my order as a request</button></div>`;
}
function setCat(k) {
  cat = k;
  document.querySelectorAll("[data-cat]").forEach(x => x.setAttribute("aria-pressed", x.dataset.cat === k));
}
$("cats").addEventListener("click", e => {
  const el = e.target.closest("[data-cat]"); if (!el) return;
  setCat(el.dataset.cat === cat ? "" : el.dataset.cat); query = ""; $("q").value = ""; drawGrid(); $("shop").scrollIntoView();
});
$("sort").addEventListener("change", drawGrid);

/* search box with quick results */
const closeSugg = () => { $("sugg").hidden = true; };
$("q").addEventListener("input", () => {
  const q = $("q").value.trim();
  if (!q) { closeSugg(); if (query) { query = ""; drawGrid(); } return; }
  const hit = find(q);
  $("sugg").innerHTML = hit.slice(0, 5).map(p => `<button type="button" data-open="${p.id}">${pic(p)}<span>${p.name}</span><b>${rs(p.price)}</b></button>`).join("") || `<p>No match yet. Press Enter to ask us for it.</p>`;
  $("sugg").hidden = false;
});
$("searchForm").addEventListener("submit", e => { e.preventDefault(); query = $("q").value.trim(); setCat(""); closeSugg(); drawGrid(); $("q").blur(); $("shop").scrollIntoView(); });
$("searchForm").addEventListener("keydown", e => { if (e.key === "Escape") closeSugg(); });
document.addEventListener("pointerdown", e => { if (!e.target.closest("#searchForm")) closeSugg(); });
$("searchForm").addEventListener("focusout", e => { if (e.relatedTarget && !e.relatedTarget.closest("#searchForm")) closeSugg(); });

/* ---------- projects ---------- */
let proj = "robot";
$("ptabs").innerHTML = PROJECTS.map(p => `<button type="button" role="tab" id="t-${p.id}" aria-controls="proj" data-proj="${p.id}">${p.name}</button>`).join("");
function drawProject() {
  const p = PROJECTS.find(p => p.id === proj);
  document.querySelectorAll("[data-proj]").forEach(b => { const on = b.dataset.proj === proj; b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1; });
  $("proj").style.setProperty("--c", p.color); $("proj").setAttribute("aria-labelledby", "t-" + proj);
  $("proj").innerHTML = `<div class="show"><h3>${p.name}</h3><p>${p.what}</p><img src="img/project-${p.id}.webp" alt="" width="1300" height="1000" loading="lazy"></div>
  <div class="need"><h4>Main parts. Untick what you already have.</h4><ul>${Object.entries(p.parts).map(([id, q]) => `<li><label><input type="checkbox" checked value="${id}">${pic(byId[id])}<span>${q > 1 ? q + " × " : ""}${byId[id].name}</span><b>${rs(byId[id].price * q)}</b></label></li>`).join("")}</ul>
  <div class="sum"><span class="price" id="psum" aria-live="polite"></span><button class="btn" type="button" data-kit>Add to cart</button></div></div>`;
  sumProject();
}
const picked = () => [...$("proj").querySelectorAll("input:checked")].map(i => [i.value, PROJECTS.find(p => p.id === proj).parts[i.value]]);
function sumProject() { const l = picked(); $("psum").textContent = rs(l.reduce((s, [id, q]) => s + byId[id].price * q, 0)); $("proj").querySelector("[data-kit]").disabled = !l.length; }
$("proj").addEventListener("change", sumProject);
$("ptabs").addEventListener("click", e => { const b = e.target.closest("[data-proj]"); if (b) { proj = b.dataset.proj; drawProject(); } });
$("ptabs").addEventListener("keydown", e => {
  const d = {ArrowRight: 1, ArrowLeft: -1}[e.key]; if (!d) return;
  proj = PROJECTS[(PROJECTS.findIndex(p => p.id === proj) + d + PROJECTS.length) % PROJECTS.length].id; drawProject(); $("t-" + proj).focus();
});

/* ---------- cart ---------- */
let cart = {items: {}, asks: []};
try {
  const s = JSON.parse(localStorage.getItem("protolab-cart"));
  if (s) {
    for (const [id, q] of Object.entries(s.items || {})) if (byId[id] && q > 0) cart.items[id] = q;
    cart.asks = (s.asks || []).filter(a => typeof a === "string");
  }
} catch {}
const sum = () => Object.entries(cart.items).reduce((s, [id, q]) => s + byId[id].price * q, 0);
function save() {
  try { localStorage.setItem("protolab-cart", JSON.stringify(cart)); } catch {}
  $("cartCount").textContent = Object.values(cart.items).reduce((s, q) => s + q, 0) + cart.asks.length;
  drawCart();
}
let timer;
function toast(t) { $("toast").textContent = t; $("toast").classList.add("on"); clearTimeout(timer); timer = setTimeout(() => $("toast").classList.remove("on"), 2200); }
const add = (id, q = 1) => { cart.items[id] = Math.min(999, (cart.items[id] || 0) + q); };
const ask = t => { t = t.slice(0, 120); if (t && !cart.asks.includes(t)) cart.asks.push(t); };

function orderText() {
  return ["ProtoLab order", ...Object.entries(cart.items).map(([id, q]) => `${q} x ${byId[id].name} - ${rs(byId[id].price * q)}`),
    ...(cart.asks.length ? ["", "Can you get:", ...cart.asks.map(a => "- " + a)] : []), "", `Total before delivery: ${rs(sum())}`].join("\n");
}
function drawCart() {
  const rows = Object.entries(cart.items), any = rows.length || cart.asks.length;
  const wa = SHOP.whatsapp.replace(/\D/g, "");
  $("cart").innerHTML = `<div class="dh"><h2 id="hc">Cart</h2><button class="x" type="button" data-close aria-label="Close cart">${X}</button></div>
  <ul class="items">${rows.map(([id, q]) => `<li>${pic(byId[id])}<div>${byId[id].name}<small>${rs(byId[id].price * q)}</small></div>
    <div class="qty"><button type="button" data-q="-1" data-id="${id}" aria-label="One less ${byId[id].name}">−</button><b>${q}</b><button type="button" data-q="1" data-id="${id}" aria-label="One more ${byId[id].name}">+</button></div></li>`).join("")}
    ${cart.asks.map((a, i) => `<li><div></div><div>${esc(a)}<small>Request, price to be confirmed</small></div><div class="qty"><button type="button" data-unask="${i}" aria-label="Remove request ${esc(a)}">−</button></div></li>`).join("")}
    ${any ? "" : `<li style="display:block">Your cart is empty. Add a part, or start from a project.</li>`}</ul>
  ${any ? `<div class="pay"><div class="row"><span>Total</span><span>${rs(sum())}</span></div><p>Delivery is added when we confirm your order.</p>
    ${wa ? `<a class="btn" target="_blank" rel="noopener" href="https://wa.me/${wa}?text=${encodeURIComponent(orderText())}">Send order on WhatsApp</a>` : `<button class="btn" type="button" data-copy>Copy order message</button>`}</div>` : ""}`;
}
$("openCart").addEventListener("click", () => $("cart").showModal());

/* ---------- product detail ---------- */
function openDetail(id) {
  const p = byId[id]; closeSugg();
  $("detail").innerHTML = `<div class="dgrid"><div class="big">${pic(p)}</div><div class="dt"><button class="x" type="button" data-close aria-label="Close">${X}</button>
    <h2>${p.name}</h2><p class="spec">${p.spec}</p><p>${p.info}</p>
    <div class="buy">${price(p.price)}<button class="btn" type="button" data-add="${id}">Add to cart</button></div>
    <h3>Often used with</h3><div class="goes">${p.with.map(w => `<button type="button" data-open="${w}">${pic(byId[w])}<span>${byId[w].name}</span><b>${rs(byId[w].price)}</b></button>`).join("")}</div></div></div>`;
  if (!$("detail").open) $("detail").showModal();
  $("detail").scrollTop = 0;
}

/* ---------- paste a list ---------- */
const intro = `<h3>Your matches appear here</h3><p>Anything we cannot match goes into the order as a request, so nothing on your list is lost.</p>`;
let found = [];
$("listOut").innerHTML = intro;
$("listForm").addEventListener("submit", e => {
  e.preventDefault();
  found = $("listText").value.split(/\n|,|;/).map(s => s.trim()).filter(Boolean).slice(0, 60).map(line => {
    let q = 1, t = line, m;
    if (m = t.match(/^(\d{1,3})\s*(?:x|×|\*|pcs|nos)?\s+(.+)$/i) || t.match(/^(\d{1,3})\s*[x×*]\s*(.+)$/i)) { q = +m[1]; t = m[2]; }
    else if (m = t.match(/^(.+?)\s*(?:[x×*]\s*(\d{1,3})|\s(\d{1,3})\s*(?:pcs|nos))$/i)) { t = m[1]; q = +(m[2] || m[3]); }
    let best = null, top = 0;
    for (const p of PRODUCTS) { const s = score(p, t); if (s > top) { top = s; best = p; } }
    const p = top > .5 ? best : null;
    if (p && p.pack && !/\b(kit|pack|set|box)s?\b/i.test(t)) q = 1;  // "10 resistors" means pieces, not ten kits
    return {line, q: Math.max(1, q), p};
  });
  if (!found.length) { $("listOut").innerHTML = `<h3>The list is empty</h3><p>Type at least one part, such as “2x sg90 servo”.</p>`; return; }
  const hit = found.filter(f => f.p), t = hit.reduce((s, f) => s + f.p.price * f.q, 0);
  $("listOut").innerHTML = `<h3>${hit.length} of ${plural(found.length, "line")} matched</h3><ul class="lines">${found.map(f => f.p
    ? `<li>${pic(f.p)}<div>${f.p.name}<small>You wrote: ${esc(f.line)}</small></div><b>${f.q} × ${rs(f.p.price)}</b></li>`
    : `<li><span></span><div>${esc(f.line)}<small>Not in the shop. Will be sent as a request.</small></div><b></b></li>`).join("")}</ul>
    <button class="btn" type="button" data-addlist>Add all to cart${t ? ", " + rs(t) : ""}</button>`;
});

/* ---------- shared clicks ---------- */
document.addEventListener("click", async e => {
  if (e.target.matches("dialog")) return e.target.close();
  const el = e.target.closest("button"); if (!el) return;
  const d = el.dataset;
  if (d.open) openDetail(d.open);
  else if (d.add) { add(d.add); save(); if ($("detail").open) $("detail").close(); toast(byId[d.add].name + " added"); }
  else if ("kit" in d) { picked().forEach(([id, q]) => add(id, q)); save(); $("cart").showModal(); }
  else if (el.id === "heroKit") { Object.entries(PROJECTS.find(p => p.id === "robot").parts).forEach(([id, q]) => add(id, q)); save(); $("cart").showModal(); }
  else if ("ask" in d) { ask(d.ask); save(); toast("Request added to your order"); }
  else if ("addlist" in d) { found.forEach(f => f.p ? add(f.p.id, f.q) : ask(f.line)); found = []; $("listText").value = ""; $("listOut").innerHTML = intro; save(); $("cart").showModal(); }
  else if (d.q) {
    cart.items[d.id] += +d.q; if (cart.items[d.id] < 1) delete cart.items[d.id]; else if (cart.items[d.id] > 999) cart.items[d.id] = 999;
    save(); ($("cart").querySelector(`[data-id="${d.id}"][data-q="${d.q}"]`) || $("cart").querySelector("[data-close]")).focus();
  }
  else if (d.unask) { cart.asks.splice(+d.unask, 1); save(); $("cart").querySelector("[data-close]").focus(); }
  else if ("close" in d) el.closest("dialog").close();
  else if ("copy" in d) {
    try { await navigator.clipboard.writeText(orderText()); el.textContent = "Copied. Paste it in a message to us"; }
    catch { el.insertAdjacentHTML("beforebegin", `<textarea rows="6" readonly aria-label="Order message">${esc(orderText())}</textarea>`); el.remove(); }
  }
});

/* ---------- contact, preview notice ---------- */
$("contact").innerHTML = [["WhatsApp", SHOP.whatsapp && "+" + SHOP.whatsapp.replace(/\D/g, "")], ["Phone", SHOP.phone], ["Email", SHOP.email], ["Address", SHOP.address], ["Open", SHOP.hours]]
  .filter(r => r[1]).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("");
if (SHOP.preview) { $("preview").textContent = "Test site. Prices are samples and orders are not open yet."; $("preview").hidden = false; }

$("heroKit").textContent = `Add the whole kit, ${rs(Object.entries(PROJECTS.find(p => p.id === "robot").parts).reduce((s, [id, q]) => s + byId[id].price * q, 0))}`;
drawGrid(); drawProject(); save();
})();
