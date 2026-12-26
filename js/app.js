(() => {
const $ = id => document.getElementById(id);
const byId = Object.fromEntries(PRODUCTS.map(p => [p.id, p]));
/* 1530 -> "Rs 1 530.00" */
const rs = n => "Rs\u00a0" + n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
const esc = s => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const pic = p => `<img src="${esc(p.photo || `img/${p.id}.webp`)}" alt="" width="800" height="640" loading="lazy">`;
const X = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 3l14 14M17 3L3 17"/></svg>`;
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

/* ---------- matching typed text to products ---------- */
const norm = s => s.toLowerCase().replace(/[^a-z0-9.]+/g, " ").trim();
/* true when two words differ by a small typing mistake */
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
const words = PRODUCTS.map(p => norm(p.name + " " + p.tags + " " + p.spec).split(" "));
/* share of the typed words found in the product. A part number that is not there means no match. */
function score(p, text) {
  const typed = norm(text).split(" ").filter(Boolean).map(w => w.length > 3 && /^[a-z]+s$/.test(w) ? w.slice(0, -1) : w), has = words[PRODUCTS.indexOf(p)];
  if (!typed.length) return 0;
  const joined = typed.join("");
  if (has.includes(joined)) return 2;
  let hit = 0;
  for (const w of typed) {
    const code = /\d/.test(w);
    if (has.some(h => h.startsWith(w))) hit += 1;
    else if (code && w.length > 2) return 0;
    else if (!code && has.some(h => near(w, h))) hit += .9;
  }
  return hit / typed.length;
}
const find = q => { const all = PRODUCTS.map(p => [score(p, q), p]).filter(r => r[0] >= .85); return all.sort((a, b) => b[0] - a[0]).map(r => r[1]); };

/* ---------- top of the page ---------- */
$("hours").textContent = SHOP.hours;
$("mail").href = "mailto:" + SHOP.email; $("mail").querySelector("span").textContent = SHOP.email;
$("tel").href = "tel:" + SHOP.phone.replace(/[^\d+]/g, ""); $("tel").querySelector("span").textContent = SHOP.phone;
if (SHOP.map) { $("map").href = SHOP.map; $("map").target = "_blank"; $("map").rel = "noopener"; }
$("free").textContent = rs(SHOP.freeDelivery);
$("cats").innerHTML = CATEGORIES.map(([k, n]) => `<button class="pill" type="button" data-cat="${k}">${n.replace("&", "&amp;")}</button>`).join("");

/* ---------- most popular: slide show ---------- */
{
  const box = $("popular"), n = POPULAR.length;
  const card = (p, copy) => `<button type="button" data-open="${p.id}"${copy ? ` tabindex="-1" aria-hidden="true"` : ""}><span>${pic(p).replace(' loading="lazy"', "")}</span><b>${p.name}</b><em>${rs(p.price)}</em></button>`;
  // the list is there twice, so the show can run on without a visible jump back
  box.innerHTML = [0, 1].map(copy => POPULAR.map(id => card(byId[id], copy)).join("")).join("");
  $("dots").innerHTML = POPULAR.map((id, i) => `<button type="button" data-slide="${i}" aria-label="Show ${byId[id].name}"></button>`).join("");
  const step = () => box.children[1].offsetLeft - box.children[0].offsetLeft, at = () => Math.round(box.scrollLeft / step());
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const jump = i => box.scrollTo({left: i * step(), behavior: "instant"}), glide = i => box.scrollTo({left: i * step(), behavior: calm ? "instant" : "smooth"});
  const move = d => { let i = at(); if (d > 0 && i >= n) jump(i -= n); if (d < 0 && i <= 0) jump(i += n); glide(i + d); };
  const mark = () => { const i = at() % n; [...$("dots").children].forEach((b, k) => b.setAttribute("aria-current", k === i)); };
  let on = !calm, over = false;
  const label = () => { $("play").innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${on ? "M7 4v12M13 4v12" : "M6 4l10 6-10 6z"}"/></svg>`; $("play").setAttribute("aria-label", on ? "Pause slide show" : "Play slide show"); };
  $("prev").addEventListener("click", () => move(-1)); $("next").addEventListener("click", () => move(1));
  $("dots").addEventListener("click", e => { const i = e.target.dataset.slide; if (i !== undefined) glide(+i); });
  $("play").addEventListener("click", () => { on = !on; label(); });
  box.addEventListener("scroll", mark, {passive: true});
  const wrap = box.closest(".pop");
  wrap.addEventListener("pointerenter", e => { over = e.pointerType === "mouse"; }); wrap.addEventListener("pointerleave", () => { over = false; });
  let touched = 0; box.addEventListener("touchstart", () => { touched = Date.now(); }, {passive: true});
  setInterval(() => { if (on && !over && !document.hidden && !document.querySelector("dialog[open]") && !wrap.querySelector(":focus-visible") && Date.now() - touched > 8000) move(1); }, 3500);
  label(); mark();
}

/* ---------- product grid ---------- */
let view = {tab: "new"};
function drawGrid() {
  const {tab, cat, q} = view;
  const list = q ? find(q) : cat ? PRODUCTS.filter(p => p.cat.split(" ").includes(cat)) : (tab === "new" ? NEW_ARRIVALS : RESTOCK).map(id => byId[id]);
  document.querySelectorAll("[data-tab]").forEach(b => b.setAttribute("aria-pressed", b.dataset.tab === tab));
  document.querySelectorAll("[data-cat]").forEach(b => b.setAttribute("aria-pressed", b.dataset.cat === cat));
  $("hs").textContent = q ? `${plural(list.length, "result")} for “${q}”` : cat ? CATEGORIES.find(c => c[0] === cat)[1] : "";
  $("grid").innerHTML = list.map(p => `<article><button class="pic" type="button" data-open="${p.id}" tabindex="-1" aria-hidden="true">${pic(p)}</button>
    <h3><button type="button" data-open="${p.id}">${p.name}</button></h3><p>${rs(p.price)}</p>
    <button class="add" type="button" data-add="${p.id}" aria-label="Add ${p.name} to cart"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3v14M3 10h14"/></svg></button></article>`).join("")
    || `<div class="empty"><h3>We have no match for “${esc(q)}”</h3><p>Ask for it anyway and we will tell you if we can get it.</p><button class="pill solid" type="button" data-ask="${esc(q)}">Add it to my order as a request</button></div>`;
}
const show = (v, go) => { view = v; drawGrid(); if (go) $("shop").scrollIntoView(); };

/* ---------- item list / BOM ---------- */
/* one line of text to {line, q}. "2x sg90", "Arduino Uno x 1", "10 LEDs", "LED 10 pcs" */
function parse(s) {
  s = s.trim(); let m;
  if (m = s.match(/^(.*[^\d\s])\s*[x×*]\s*(\d{1,5})$/i) || s.match(/^(.*\S)\s+[x×*]\s*(\d{1,5})$/i) || s.match(/^(.+?)\s+[-:=]?\s*(\d{1,5})\s*(?:pcs?|nos?|pieces)\.?$/i))
    if (!/16$/.test(m[1]) || m[2] !== "2") return {line: m[1], q: +m[2]};
  if (/^16\s*[x×]\s*2\b/i.test(s)) return {line: s, q: 1};
  if (m = s.match(/^(\d{1,5})\s*(?:[x×*]|pcs?|nos?)\s*(?!\d+\s*$)(.+)$/i)) return {line: m[2], q: +m[1]};
  if (m = s.match(/^(\d{1,5})\s+(?!(?:v|volts?|ohms?|k|w|watts?|mm|a|amps?|ma|mah|uf|µf|nf|pf|inch|pins?|channel|ch|segment|digit|axis|points?)\b)(.+)$/i)) return {line: m[2], q: +m[1]};
  return {line: s, q: 1};
}
/* text copied from a sheet or a message has line breaks and tabs, but the box holds one line */
const oneLine = t => t.split(/\r?\n/).map(l => l.includes("\t") ? l.split("\t").map(c => c.trim()).filter(Boolean) : [l.trim()]).filter(c => c.length && c[0])
  .filter(c => !/^(item|name|part|product|description)s?$/i.test(c[0])).map(c => c.length > 1 && /^\d+$/.test(c[c.length - 1]) ? c.slice(0, -1).join(" ") + " x " + c[c.length - 1] : c.join(" ")).map((l, i, a) => a.length > 1 ? l.replace(/[,;]\s*$/, "").replace(/[,;]/g, " ") : l).join(", ");
for (const id of ["q", "bomText"]) $(id).addEventListener("paste", e => {
  const t = e.clipboardData.getData("text"); if (!/[\r\n\t]/.test(t.trim())) return;
  e.preventDefault(); const el = $(id); el.setRangeText(oneLine(t), el.selectionStart, el.selectionEnd, "end"); el.dispatchEvent(new Event("input"));
});
const split = t => t.split(/[,;\n]/).map(s => s.trim()).filter(Boolean).map(parse);

let bom = [];
function match(list) {
  bom = [];
  for (const {line, q} of list.slice(0, 200)) {
    let best = null, top = .55;
    for (const p of PRODUCTS) { const s = score(p, line) - (p.pack && !/\b(kit|pack|set|box)s?\b/i.test(line) ? .01 : 0); if (s > top) { top = s; best = p; } }
    let n = Math.min(9999, Math.max(1, q || 1));
    if (best && best.pack && !/\b(kit|pack|set|box)s?\b/i.test(line)) n = 1;
    const same = best && bom.find(b => b.p === best);
    if (same) { same.q = Math.min(9999, same.q + n); same.line += ", " + line; } else bom.push({line, q: n, p: best});
  }
  drawBom(); $("result").hidden = false; $("result").scrollIntoView({block: "nearest"});
  $("hr").focus({preventScroll: true});
}
const bomSum = () => bom.reduce((s, b) => s + (b.p ? b.p.price * b.q : 0), 0);
function drawBom() {
  const hit = bom.filter(b => b.p).length;
  $("result").innerHTML = `<div class="rh"><h2 id="hr" tabindex="-1">Your price list</h2><p>${hit} of ${plural(bom.length, "item")} found</p><button class="x" type="button" data-closebom aria-label="Close price list">${X}</button></div>
  <ul>${bom.map((b, i) => `<li>${b.p ? pic(b.p) : `<span class="no">?</span>`}<div class="n">${b.p ? `<button type="button" data-open="${b.p.id}">${b.p.name}</button>` : esc(b.line)}<small>${b.p ? `You wrote: ${esc(b.line)}` : "Not in the shop. We will check and tell you the price."}</small></div>
    <span class="u">${b.p ? rs(b.p.price) + " each" : ""}</span>
    <label class="qf"><span class="vh">Quantity of ${esc(b.p ? b.p.name : b.line)}</span><input type="number" min="1" max="9999" value="${b.q}" data-bq="${i}"></label>
    <b class="t" id="bt${i}">${b.p ? rs(b.p.price * b.q) : ""}</b><button class="x" type="button" data-bdel="${i}" aria-label="Remove ${esc(b.p ? b.p.name : b.line)}">${X}</button></li>`).join("")}</ul>
  <div class="rf"><p>Total <b id="bsum">${rs(bomSum())}</b></p><button class="pill solid" type="button" data-addbom>Add order</button></div>`;
}
$("result").addEventListener("input", e => {
  const i = e.target.dataset.bq; if (i === undefined) return;
  const b = bom[i], n = Math.round(+e.target.value); if (!(n >= 1)) return;
  b.q = Math.min(9999, n); if (b.p) $("bt" + i).textContent = rs(b.p.price * b.q); $("bsum").textContent = rs(bomSum());
});
$("result").addEventListener("change", e => { const i = e.target.dataset.bq; if (i !== undefined) e.target.value = bom[i].q; });
$("bomForm").addEventListener("submit", e => {
  e.preventDefault(); const l = split($("bomText").value);
  if (l.length) match(l); else { toast("Paste your list first, or upload a sheet"); $("bomText").focus(); }
});
$("pick").addEventListener("click", () => $("file").click());
$("file").addEventListener("change", async () => {
  const f = $("file").files[0]; $("file").value = ""; if (!f) return;
  try { match((await readSheet(f)).map(r => r.q ? r : parse(r.line))); }
  catch (err) { toast(err instanceof TypeError || err instanceof RangeError ? "We could not read this file. Copy the items into the box instead." : err.message, 6000); }
});

/* ---------- search box ---------- */
const closeSugg = () => { $("sugg").hidden = true; };
$("q").addEventListener("input", () => {
  const q = $("q").value.trim();
  if (!q || /[,;]/.test(q)) return closeSugg();
  $("sugg").innerHTML = find(q).slice(0, 6).map(p => `<button type="button" data-open="${p.id}">${pic(p)}<span>${p.name}</span><b>${rs(p.price)}</b></button>`).join("") || `<p>No match yet. Press Search to ask us for it.</p>`;
  $("sugg").hidden = false;
});
$("searchForm").addEventListener("submit", e => {
  e.preventDefault(); const q = $("q").value.trim(); closeSugg(); if (!q) return $("q").focus();
  if (/[,;]/.test(q) || parse(q).line !== q) match(split(q)); else show({q}, true);
  $("q").blur();
});
$("searchForm").addEventListener("keydown", e => { if (e.key === "Escape") closeSugg(); });
document.addEventListener("pointerdown", e => { if (!e.target.closest("#searchForm")) closeSugg(); });
$("searchForm").addEventListener("focusout", e => { if (e.relatedTarget && !e.relatedTarget.closest("#searchForm")) closeSugg(); });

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
function keep() {
  try { localStorage.setItem("protolab-cart", JSON.stringify(cart)); } catch {}
  const n = Object.values(cart.items).reduce((s, q) => s + q, 0) + cart.asks.length;
  $("cartCount").textContent = n > 999 ? "999+" : n;
}
function save() { keep(); drawCart(); }
let timer;
function toast(t, ms = 2400) { $("toast").textContent = t; $("toast").classList.toggle("on", ms > 0); clearTimeout(timer); timer = setTimeout(() => $("toast").classList.remove("on"), ms); }
const add = (id, q = 1) => { cart.items[id] = Math.min(9999, (cart.items[id] || 0) + q); };
const ask = t => { t = t.slice(0, 120); if (t && !cart.asks.includes(t)) cart.asks.push(t); };

const orderText = () => ["ProtoLab order", ...Object.entries(cart.items).map(([id, q]) => `${q} x ${byId[id].name} - ${rs(byId[id].price * q)}`),
  ...(cart.asks.length ? ["", "Can you get:", ...cart.asks.map(a => "- " + a)] : []), "", `Total before delivery: ${rs(sum())}`].join("\n").replace(/\u00a0/g, " ");
const cartPic = p => pic(p).replace(' loading="lazy"', ' decoding="sync"');
function drawCart() {
  const rows = Object.entries(cart.items), top = $("cart").querySelector(".items")?.scrollTop || 0;
  $("cart").innerHTML = `<div class="dh"><h2 id="hc" tabindex="-1">Cart</h2><button class="x" type="button" data-closecart aria-label="Close cart">${X}</button></div>
  <ul class="items">${rows.map(([id, q]) => { const n = byId[id].name; return `<li data-row="${id}">${cartPic(byId[id])}<button class="nm" type="button" data-open="${id}">${n}</button><button class="x" type="button" data-remove="${id}" aria-label="Remove ${n}">${X}</button>
    <div class="qty"><button type="button" data-q="-1" data-id="${id}" aria-label="One less ${n}">−</button><input type="number" min="1" max="9999" value="${q}" data-cq="${id}" aria-label="Quantity of ${n}"><button type="button" data-q="1" data-id="${id}" aria-label="One more ${n}">+</button></div><b class="lt">${rs(byId[id].price * q)}</b></li>`; }).join("")}
    ${cart.asks.map((a, i) => `<li><span class="no">?</span><span class="nm">${esc(a)}</span><button class="x" type="button" data-unask="${i}" aria-label="Remove request ${esc(a)}">${X}</button><small>Request, price to be confirmed</small></li>`).join("")}
    ${rows.length || cart.asks.length ? "" : `<li class="none">Your cart is empty. Press + on any product to add it here.</li>`}</ul><div class="pay" id="pay"></div>`;
  $("cart").querySelector(".items").scrollTop = top;
  drawPay();
}
function drawPay() {
  const left = SHOP.freeDelivery - sum(), wa = SHOP.whatsapp.replace(/\D/g, "");
  $("pay").hidden = !Object.keys(cart.items).length && !cart.asks.length;
  $("pay").innerHTML = `<p>${left > 0 ? `Add ${rs(left)} more for free delivery.` : "This order gets free delivery."}</p><div class="row"><span>Total</span><span>${rs(sum())}</span></div>
    ${wa ? `<a class="pill solid" target="_blank" rel="noopener" href="https://wa.me/${wa}?text=${encodeURIComponent(orderText())}">Send order<span> on WhatsApp</span></a>` : `<button class="pill solid" type="button" data-copy>Copy order<span> message</span></button>`}
    ${SHOP.preview ? "<small>Test site. Prices are samples and orders are not open yet.</small>" : ""}`;
}
/* typing a quantity in the cart: only the numbers change, so the box keeps its cursor */
$("cart").addEventListener("input", e => {
  const id = e.target.dataset.cq, n = Math.round(+e.target.value); if (!id || !(n >= 1)) return;
  cart.items[id] = Math.min(9999, n); keep(); drawPay();
  e.target.closest("li").querySelector(".lt").textContent = rs(byId[id].price * cart.items[id]);
});
$("cart").addEventListener("change", e => { const id = e.target.dataset.cq; if (id) e.target.value = cart.items[id]; });
/* the item just added: bring it into view and light it up */
function flash(id) {
  const li = $("cart").querySelector(`[data-row="${id}"]`), box = li.parentNode;
  const t = li.offsetTop - box.offsetTop;
  if (t < box.scrollTop || t + li.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = t - box.clientHeight + li.offsetHeight + 10;
  li.classList.add("new");
}

/* The cart is a side panel of the page, not a window over it. The page gets narrower and stays usable. */
const root = document.documentElement, cartOpen = () => !$("cart").hidden;
function setCart(open, focus) {
  if (open !== cartOpen()) {
    // the page changes width, so hold the thing the customer is looking at in its place
    const mark = scrollY > 40 && [...document.querySelectorAll(".grid article,.result,.promise,.hero>*,.cols>*")].find(el => { const r = el.getBoundingClientRect(); return r.height && r.top >= -r.height / 3; });
    const was = mark && mark.getBoundingClientRect().top;
    root.style.overflowAnchor = "none";
    $("cart").hidden = !open; root.classList.toggle("cart-open", open); $("openCart").setAttribute("aria-expanded", open);
    if (mark) scrollBy({top: mark.getBoundingClientRect().top - was, behavior: "instant"});
    requestAnimationFrame(() => requestAnimationFrame(() => { root.style.overflowAnchor = ""; }));
  }
  if (focus) (open ? $("hc") : $("openCart")).focus({preventScroll: true});
}
$("openCart").addEventListener("click", () => setCart(!cartOpen(), !cartOpen()));
$("cart").addEventListener("keydown", e => { if (e.key === "Escape") setCart(false, true); });
$("signIn").addEventListener("click", () => $("account").showModal());

/* ---------- product detail ---------- */
function openDetail(id) {
  const p = byId[id]; closeSugg();
  $("detail").innerHTML = `<div class="dgrid"><div class="big">${pic(p)}</div><div class="dt"><button class="x" type="button" data-close aria-label="Close">${X}</button>
    <h2>${p.name}</h2><p class="spec">${p.spec}</p><p>${p.info}</p>
    <div class="buy"><b>${rs(p.price)}</b><button class="pill solid" type="button" data-add="${id}">Add to cart</button></div>
    <h3>Often used with</h3><div class="goes">${p.with.map(w => `<button type="button" data-open="${w}">${pic(byId[w])}<span>${byId[w].name}</span><b>${rs(byId[w].price)}</b></button>`).join("")}</div></div></div>`;
  if (!$("detail").open) $("detail").showModal();
  $("detail").scrollTop = 0;
}

/* ---------- shared clicks ---------- */
document.addEventListener("click", async e => {
  if (e.target.matches("dialog")) return e.target.close();
  const el = e.target.closest("button"); if (!el) return;
  const d = el.dataset;
  if (d.open) openDetail(d.open);
  else if (d.add) { add(d.add); save(); if ($("detail").open) $("detail").close(); toast(byId[d.add].name + " added to cart", cartOpen() ? 0 : 2400); if (cartOpen()) flash(d.add); }
  else if (d.tab) show({tab: d.tab});
  else if (d.cat) show(view.cat === d.cat ? {tab: "new"} : {cat: d.cat}, true);
  else if ("ask" in d) { ask(d.ask); save(); toast("Request added to your order"); }
  else if (d.bdel) { bom.splice(+d.bdel, 1); if (bom.length) { drawBom(); $("hr").focus(); } else $("result").hidden = true; }
  else if ("closebom" in d) { $("result").hidden = true; $("bomText").focus({preventScroll: true}); }
  else if ("addbom" in d) { bom.forEach(b => b.p ? add(b.p.id, b.q) : ask(`${b.q} x ${b.line}`)); bom = []; $("result").hidden = true; $("bomText").value = ""; save(); setCart(true, true); }
  else if (d.q) {
    cart.items[d.id] = Math.min(9999, cart.items[d.id] + +d.q); if (cart.items[d.id] < 1) delete cart.items[d.id];
    save(); ($("cart").querySelector(`[data-id="${d.id}"][data-q="${d.q}"]`) || $("hc")).focus();
  }
  else if (d.remove) { delete cart.items[d.remove]; save(); $("hc").focus(); }
  else if (d.unask) { cart.asks.splice(+d.unask, 1); save(); $("hc").focus(); }
  else if ("closecart" in d) setCart(false, true);
  else if (d.go === "openCart") setCart(true, true);
  else if (d.go) $(d.go).click();
  else if (d.policy) { const [t, l] = POLICIES[d.policy]; $("policy").innerHTML = `<div class="dt"><h2 id="hpol">${t}</h2><ul>${l.map(x => `<li>${x}</li>`).join("")}</ul>${SHOP.preview ? "<small>Draft text for the test site.</small>" : ""}<button class="pill solid" type="button" data-close>OK</button></div>`; $("policy").showModal(); }
  else if ("close" in d) el.closest("dialog").close();
  else if ("copy" in d) {
    try { await navigator.clipboard.writeText(orderText()); el.textContent = "Copied"; toast("Order copied. Paste it in a message to us", 4000); }
    catch { el.insertAdjacentHTML("beforebegin", `<textarea rows="6" readonly aria-label="Order message">${esc(orderText())}</textarea>`); el.remove(); }
  }
});

/* ---------- footer ---------- */
const ICON = {
  facebook: ["Facebook", `<path d="M14 8.500h2.500V5H14c-2.500 0-4 1.600-4 4v2H7.500v3.500H10V22h3.500v-7.500h2.700l.6-3.500h-3.300V9.300c0-.5.200-.8.500-.8z" fill="currentColor" stroke="none"/>`],
  instagram: ["Instagram", `<rect x="3.500" y="3.500" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17" cy="7" r=".6" fill="currentColor"/>`],
  youtube: ["YouTube", `<rect x="2" y="5" width="20" height="14" rx="4.500" fill="currentColor" stroke="none"/><path d="M10 9l5 3-5 3z" fill="#17634a" stroke="none"/>`],
  x: ["X", `<path d="M4.500 4h3.800l11.200 16h-3.800zM19 4l-6.300 7M5 20l6.300-7"/>`]
};
const mapLink = SHOP.map ? `<a href="${esc(SHOP.map)}" target="_blank" rel="noopener">Open in Google Maps</a>` : "";
$("contact").innerHTML = `<div class="cols">
  <section><h2>Contact Details</h2><dl><div><dt>Phone</dt><dd><a href="${$("tel").href}">${esc(SHOP.phone)}</a></dd></div><div><dt>Email</dt><dd><a href="${$("mail").href}">${esc(SHOP.email)}</a></dd></div></dl>
    <h3>Business Hours</h3><dl>${SHOP.days.map(([d, h]) => `<div><dt>${d}</dt><dd>${h}</dd></div>`).join("")}</dl>
    <p class="social">${Object.entries(ICON).filter(([k]) => SHOP.social[k] || SHOP.preview).map(([k, [name, d]]) => { const i = `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`; return SHOP.social[k] ? `<a href="${esc(SHOP.social[k])}" target="_blank" rel="noopener" aria-label="${name}">${i}</a>` : `<span title="${name} link not added yet">${i}</span>`; }).join("")}</p></section>
  <section><h2>Store Location</h2><p>${esc(SHOP.address || "Our shop address will be added here soon.")}</p>${mapLink}</section>
  <nav aria-label="Quick links"><h2>Quick Links</h2><a href="#shop">Shop</a><button type="button" data-go="openCart">Checkout</button><button type="button" data-go="signIn">My Account</button><button type="button" data-policy="privacy">Privacy Policy</button><button type="button" data-policy="returns">Return Policy</button><button type="button" data-policy="terms">Terms and Conditions</button></nav></div>
  <div class="end"><p>© ${new Date().getFullYear()} ProtoLab. All rights reserved.${SHOP.preview ? "<small>Test site. Prices and stock are samples and orders are not open yet.</small>" : ""}</p>
  ${SHOP.cards ? `<span class="pays"><svg viewBox="0 0 48 30" role="img" aria-label="Visa"><text x="24" y="21" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-style="italic" font-size="16.500" fill="#1a1f71" stroke="none">VISA</text></svg><svg viewBox="0 0 48 30" role="img" aria-label="Mastercard"><g stroke="none"><circle cx="18.500" cy="15" r="9.500" fill="#eb001b"/><circle cx="29.500" cy="15" r="9.500" fill="#f79e1b"/><path d="M24 7.250a9.500 9.500 0 0 1 0 15.500 9.500 9.500 0 0 1 0-15.500z" fill="#ff5f00"/></g></svg></span>` : ""}
  <a class="totop" href="#top" aria-label="Back to top"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 12.500l6-6 6 6"/></svg></a></div>`;
drawGrid(); save();
})();
