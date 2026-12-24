(() => {
const $ = id => document.getElementById(id);
const COLORS = ["#1c1c1e","#7a4420","#d42a2a","#f07c1b","#f5cf1d","#2f9b4b","#2563c9","#8a45b5","#8b9299","#fafafa"];
const NAMES = ["black","brown","red","orange","yellow","green","blue","violet","grey","white"];
const byId = Object.fromEntries(PRODUCTS.map(p => [p.id, p]));
const rs = n => "Rs " + n.toLocaleString("en-US");
const esc = s => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const pic = p => p.photo ? `<img src="${esc(p.photo)}" alt="" loading="lazy">` : ART(p.id);
const X = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 3l14 14M17 3L3 17"/></svg>`;
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

/* ---------- price as resistor bands ---------- */
function digits(n) {
  let s = String(n), keep = s.replace(/0+$/, "");
  if (keep.length < 2) keep = s.slice(0, 2);
  return [...keep].map(Number).concat(s.length - keep.length);
}
function tag(n) {
  const d = digits(n);
  return `<svg class="tag" viewBox="0 0 84 18" aria-hidden="true"><path d="M0 9h84" stroke="#8b989f" stroke-width="2"/><rect x="9" width="66" height="18" rx="7" fill="#ecd3a8"/>` +
    d.map((c, i) => `<rect x="${17 + i * 10}" width="6" height="18" fill="${COLORS[c]}"/>`).join("") +
    `<rect x="64" width="5" height="18" fill="#c9a24b"/></svg>`;
}
const price = n => `<div>${tag(n)}<span class="price">${rs(n)}</span></div>`;

/* ---------- budget resistor ---------- */
const b = [4, 7, 2];
const LIM = [[1, 9], [0, 9], [1, 3]];
const POS = [7, 30, 43.5, 57], LABEL = ["First digit", "Second digit", "Number of zeros"];
const total = pr => Object.entries(pr.parts).reduce((s, [id, q]) => s + byId[id].price * q, 0);
const sorted = PROJECTS.map(p => ({...p, total: total(p)})).sort((x, y) => x.total - y.total);

$("bands").innerHTML = LABEL.map((l, i) => {
  const mid = POS[i] + 3.75, ch = d => `<svg viewBox="0 0 20 20"><path d="${d}"/></svg>`;
  return `<button class="step up" type="button" tabindex="-1" aria-hidden="true" data-i="${i}" data-d="1" style="left:${mid}%">${ch("M4 13l6-6 6 6")}</button>
  <div class="band ${i ? "" : "cap"}" style="left:${POS[i]}%" role="spinbutton" tabindex="0" aria-label="${l}" aria-valuemin="${LIM[i][0]}" aria-valuemax="${LIM[i][1]}" data-i="${i}"><div class="paint" style="animation-delay:${.15 + i * .12}s"></div></div>
  <button class="step dn" type="button" tabindex="-1" aria-hidden="true" data-i="${i}" data-d="-1" style="left:${mid}%">${ch("M4 7l6 6 6-6")}</button>`;
}).join("") + `<div class="band cap" style="left:86%;width:5.5%"><div class="paint" style="background:#c9a24b;animation-delay:.5s"></div></div>`;
const bandEls = [...document.querySelectorAll(".band[tabindex]")];

function turn(i, d) {
  const [lo, hi] = LIM[i];
  b[i] = b[i] + d > hi ? lo : b[i] + d < lo ? hi : b[i] + d;
  drawBudget();
}
function drawBudget() {
  const v = (b[0] * 10 + b[1]) * 10 ** b[2];
  bandEls.forEach((el, i) => {
    el.firstChild.style.backgroundColor = COLORS[b[i]];
    el.setAttribute("aria-valuenow", b[i]);
    el.setAttribute("aria-valuetext", `${b[i]}, ${NAMES[b[i]]}`);
    el.title = `${LABEL[i]}: ${b[i]} (${NAMES[b[i]]})`;
  });
  const n = sorted.filter(p => p.total <= v).length;
  $("fits").textContent = n ? `${rs(v)} covers ${n === sorted.length ? "all " + n + " projects" : plural(n, "project")}` : `${rs(v)} buys parts, but not a full project yet`;
  $("builds").innerHTML = sorted.map(p => `<button type="button" class="build ${p.total <= v ? "" : "no"}" data-go="${p.id}"><strong>${p.name}</strong><span>${p.total <= v ? rs(p.total) : rs(p.total - v) + " more"}</span></button>`).join("");
}
$("bands").addEventListener("click", e => {
  const el = e.target.closest("[data-i]");
  if (el) turn(+el.dataset.i, +(el.dataset.d || 1));
});
$("bands").addEventListener("keydown", e => {
  const d = {ArrowUp: 1, ArrowRight: 1, Enter: 1, " ": 1, ArrowDown: -1, ArrowLeft: -1}[e.key];
  const el = e.target.closest(".band");
  if (d && el) { e.preventDefault(); turn(+el.dataset.i, d); }
});
$("builds").addEventListener("click", e => {
  const el = e.target.closest("[data-go]"); if (!el) return;
  const row = $("p-" + el.dataset.go);
  row.scrollIntoView({block: "center"});
  row.classList.remove("flash"); void row.offsetWidth; row.classList.add("flash");
});

/* ---------- shop grid ---------- */
let cat = "";
$("key").innerHTML = COLORS.map((c, i) => `<li title="${NAMES[i]}"><i style="background:${c}"></i>${i}</li>`).join("");
$("cats").innerHTML = [["", "Everything"], ...CATEGORIES].map(([k, n]) => `<button type="button" data-cat="${k}" aria-pressed="${!k}">${n}</button>`).join("");

const norm = s => s.toLowerCase().replace(/[^a-z0-9.]+/g, " ").trim();
const hay = p => norm(p.name + " " + p.tags + " " + p.spec);
/* share of the typed words that start a word in the product text */
function score(p, text) {
  const words = norm(text).split(" ").filter(Boolean).map(w => w.length > 3 ? w.replace(/s$/, "") : w), h = " " + hay(p);
  if (!words.length) return 0;
  if (h.includes(" " + words.join(""))) return 2;
  return words.filter(w => h.includes(" " + w)).length / words.length;
}
function drawGrid() {
  const q = $("q").value.trim(), sort = $("sort").value;
  let list = PRODUCTS.filter(p => (!cat || p.cat === cat) && (!q || score(p, q) >= 1));
  if (sort) list = list.sort((x, y) => sort === "lo" ? x.price - y.price : y.price - x.price);
  $("count").textContent = plural(list.length, "part") + " shown";
  $("grid").innerHTML = list.map(p => `<article class="card">
    <button class="pic" type="button" data-open="${p.id}" tabindex="-1" aria-hidden="true">${pic(p)}</button>
    <h3><button type="button" data-open="${p.id}">${p.name}</button></h3><p>${p.spec}</p>
    <div class="buy">${price(p.price)}<button class="add" type="button" data-add="${p.id}" aria-label="Add ${p.name} to cart">Add</button></div></article>`).join("")
    || `<div class="empty"><h3>Nothing here matches “${esc(q)}”</h3><p>Ask for it anyway and we will tell you if we can get it.</p><button class="btn" type="button" data-ask="${esc(q)}">Add it to my order as a request</button></div>`;
}
function setCat(k) {
  cat = k;
  document.querySelectorAll("[data-cat]").forEach(x => x.setAttribute("aria-pressed", x.dataset.cat === k));
}
$("cats").addEventListener("click", e => { const el = e.target.closest("[data-cat]"); if (el) { setCat(el.dataset.cat); drawGrid(); } });
$("sort").addEventListener("change", drawGrid);
$("q").addEventListener("input", () => {
  setCat(""); drawGrid();
  const r = $("shop").querySelector(".tools").getBoundingClientRect();
  if ($("q").value && (r.top < 60 || r.top > innerHeight * .5)) $("shop").querySelector(".tools").scrollIntoView();
});

/* ---------- projects ---------- */
$("plist").innerHTML = sorted.map(p => `<article class="proj" id="p-${p.id}">
  <div><h3>${p.name}</h3><p>${p.what}</p></div>
  <ul class="parts">${Object.entries(p.parts).map(([id, q]) => `<li><button type="button" data-open="${id}" title="${byId[id].name}" aria-label="${byId[id].name}, quantity ${q}">${pic(byId[id])}${q > 1 ? `<b>×${q}</b>` : ""}</button></li>`).join("")}</ul>
  <div class="ptotal"><span class="price">${rs(p.total)}</span><button class="btn" type="button" data-kit="${p.id}" aria-label="Add all parts for ${p.name}">Add all parts</button></div></article>`).join("");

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
  <ul class="items">${rows.map(([id, q]) => `<li><div class="thumb">${pic(byId[id])}</div><div>${byId[id].name}<small>${rs(byId[id].price * q)}</small></div>
    <div class="qty"><button type="button" data-q="-1" data-id="${id}" aria-label="One less ${byId[id].name}">−</button><b>${q}</b><button type="button" data-q="1" data-id="${id}" aria-label="One more ${byId[id].name}">+</button></div></li>`).join("")}
    ${cart.asks.map((a, i) => `<li><div></div><div>${esc(a)}<small>Request, price to be confirmed</small></div><div class="qty"><button type="button" data-unask="${i}" aria-label="Remove request ${esc(a)}">−</button></div></li>`).join("")}
    ${any ? "" : `<li style="display:block">Your cart is empty. Add a part, or start from a project.</li>`}</ul>
  ${any ? `<div class="pay"><div class="row"><span>Total</span><span>${rs(sum())}</span></div><p>Delivery is added when we confirm your order.</p>
    ${wa ? `<a class="btn" target="_blank" rel="noopener" href="https://wa.me/${wa}?text=${encodeURIComponent(orderText())}">Send order on WhatsApp</a>` : `<button class="btn" type="button" data-copy>Copy order message</button>`}</div>` : ""}`;
}
$("openCart").addEventListener("click", () => $("cart").showModal());

/* ---------- product detail ---------- */
function openDetail(id) {
  const p = byId[id], d = digits(p.price);
  $("detail").innerHTML = `<div class="dgrid"><div class="big">${pic(p)}</div><div class="dt"><button class="x" type="button" data-close aria-label="Close">${X}</button>
    <h2>${p.name}</h2><p class="spec">${p.spec}</p><p>${p.info}</p>
    <div class="buy" title="${d.map(c => NAMES[c]).join(", ")}, gold">${price(p.price)}<button class="btn" type="button" data-add="${id}">Add to cart</button></div>
    <h3>Often used with</h3><div class="goes">${p.with.map(w => `<button type="button" data-open="${w}">${pic(byId[w])}<span>${byId[w].name}</span><b>${rs(byId[w].price)}</b></button>`).join("")}</div></div></div>`;
  if (!$("detail").open) $("detail").showModal();
  $("detail").scrollTop = 0;
}

/* ---------- paste a list ---------- */
const intro = `<h3>Your matches appear here</h3><p style="margin-top:8px">Anything we cannot match goes into the order as a request, so nothing on your list is lost.</p>`;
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
  if (!found.length) { $("listOut").innerHTML = `<h3>The list is empty</h3><p style="margin-top:8px">Type at least one part, such as “2x sg90 servo”.</p>`; return; }
  const hit = found.filter(f => f.p), t = hit.reduce((s, f) => s + f.p.price * f.q, 0);
  $("listOut").innerHTML = `<h3>${hit.length} of ${plural(found.length, "line")} matched</h3><ul class="lines" style="margin-top:12px">${found.map(f => f.p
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
  else if (d.kit) { const p = PROJECTS.find(x => x.id === d.kit); for (const [id, q] of Object.entries(p.parts)) add(id, q); save(); $("cart").showModal(); }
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

drawBudget(); drawGrid(); save();
})();
