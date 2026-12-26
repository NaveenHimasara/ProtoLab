(() => {
const $ = id => document.getElementById(id);
/* 1530 -> "Rs 1 530.00" */
const rs = n => "Rs\u00a0" + n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
const esc = s => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const pic = p => `<img src="${esc(p.photo)}" alt="" width="800" height="640" loading="lazy">`;
const X = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 3l14 14M17 3L3 17"/></svg>`;
const EYE = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.600-7 10-7 10 7 10 7-3.600 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>`;
const eye = (p, off) => `<button class="eye" type="button" data-quick="${p.id}" aria-label="Quick view of ${esc(p.name)}"${off ? ` tabindex="-1" aria-hidden="true"` : ""}>${EYE}</button>`;
const HEART = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.500S3 15 3 8.800A4.800 4.800 0 0 1 12 6.500a4.800 4.800 0 0 1 9 2.300c0 6.200-9 11.700-9 11.700z"/></svg>`;

/* ---------- products and categories: from the ERP, through the account server ---------- */
/* The page starts with the copy it got last time (or js/products.js) and changes to the live data as soon as it is here.
   stock is undefined while we do not know it. */
const PRODUCTS = [], words = [], CATS = new Map();   // CATS: "motors/servo-motors" -> category
let byId = {}, shopText = "", live = false, shopAt = 0;
const slug = s => s.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
function setShop(d, known) {
  const cats = {}; CATS.clear(); PRODUCTS.length = words.length = 0;
  for (const c of d.categories) {   // parents come before their children
    const up = cats[c.parent]; let path = (up ? up.path + "/" : "") + (slug(c.name) || c.id); if (CATS.has(path)) path += "-" + c.id;
    const me = cats[c.id] = {name: c.name, path, up, sub: [], trail: []}; me.trail = [...(up ? up.trail : []), me]; if (up) up.sub.push(me); CATS.set(path, me);
  }
  const here = Object.fromEntries(COPY.items.filter(i => i.here).map(i => [i.id, i.picture]));
  for (const i of d.items) {
    PRODUCTS.push({...i, stock: known ? i.stock : undefined, cats: i.cats.map(c => cats[c]).filter(Boolean), photo: !i.picture ? "favicon.svg" : here[i.id] === i.picture ? `img/${i.id}.webp` : `${SHOP.accounts}/picture/${i.picture}`});
    words.push(norm(`${i.name} ${i.full} ${i.tags} ${i.spec}`).split(" "));
  }
  if (d.settings) for (const k of ["phone", "email", "courier", "freeDelivery", "bank"]) SHOP[k] = d.settings[k];      // from Web settings in the staff office
  byId = Object.fromEntries(PRODUCTS.map(p => [p.id, p]));
  for (const p of PRODUCTS) p.with = p.with.filter(w => byId[w]);
}
const inCat = (p, c) => p.cats.some(k => k.trail.includes(c));
const byCat = c => PRODUCTS.filter(p => inCat(p, c));
const isOut = p => p.stock === 0;
const most = id => Math.min(9999, byId[id].stock ?? 9999);                 // how many a customer can buy
const cap = (id, n) => Math.max(1, Math.min(most(id), n));
const onlyText = id => most(id) ? `Only ${most(id)} in stock: ${byId[id].name}` : `${byId[id].name} is out of stock`;
const stockSign = p => p.stock === undefined ? `<small class="st">&nbsp;</small>` : p.stock ? `<small class="st in">In stock</small>` : `<small class="st out">Out of stock</small>`;
const norm = s => s.toLowerCase().replace(/[^a-z0-9.]+/g, " ").trim();
{
  let old = null; try { old = JSON.parse(localStorage.getItem("protolab-shop")); if (!old.text || !JSON.parse(old.text).items.length) old = null; } catch { old = null; }
  if (old && Date.now() - old.at < 7 * 864e5) { shopText = old.text; setShop(JSON.parse(old.text), Date.now() - old.at < 36e5); } else setShop(COPY, false);
}

let shown = null, favs = new Set();
try { favs = new Set((JSON.parse(localStorage.getItem("protolab-favs")) || []).filter(id => byId[id])); } catch {}
const storeFavs = () => { try { localStorage.setItem("protolab-favs", JSON.stringify([...favs])); } catch {} };
const heart = p => `<button class="heart" type="button" data-fav="${p.id}" aria-pressed="${favs.has(p.id)}" aria-label="Save ${esc(p.name)} to favourites">${HEART}</button>`;
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

/* ---------- matching typed text to products ---------- */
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
if (SHOP.map) { $("map").href = SHOP.map; $("map").target = "_blank"; $("map").rel = "noopener"; }

/* ---------- categories: a list of sub-categories opens under the mouse; a press opens the category page #c/<path> ---------- */
const catLink = (c, more = "") => `<a href="#c/${c.path}"${more}>${esc(c.name)}`;
const subList = l => `<ul>${l.map(c => `<li>${catLink(c)}${c.sub.length ? `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7.500 4l6 6-6 6"/></svg>` : ""}</a>${c.sub.length ? subList(c.sub) : ""}</li>`).join("")}</ul>`;
function drawCats() {
  closeMenu();
  $("cats").innerHTML = [...CATS.values()].filter(c => !c.up).map(c => `<div class="cat">${catLink(c, ` class="pill"`)}</a>${c.sub.length ? `<div class="menu" hidden>${subList(c.sub)}</div>` : ""}</div>`).join("");
  markCats();
}
const catOf = id => CATS.get((id || "").startsWith("@c/") ? id.slice(3) : "");
function markCats() { const c = catOf(shown); $("cats").querySelectorAll("a").forEach(a => { const k = CATS.get(a.hash.slice(3)); if (c && c.trail.includes(k)) a.setAttribute("aria-current", k === c ? "page" : "true"); else a.removeAttribute("aria-current"); }); }
let menu = null, menuTimer, menuQuiet = 0;
function closeMenu() { clearTimeout(menuTimer); if (menu) menu.lastElementChild.hidden = true; menu = null; }
function openMenu(box) {
  if (menu === box) return; closeMenu(); const m = box.querySelector(".menu"); if (!m) return;
  menu = box; m.style.left = ""; m.hidden = false; m.classList.remove("left");
  const room = $("cats").parentNode.getBoundingClientRect().right, r = m.getBoundingClientRect();
  const move = Math.min(0, room - r.right) || Math.max(0, 8 - r.left); if (move) m.style.left = `calc(50% + ${move}px)`;
  m.style.setProperty("--tip", `${-move}px`); m.classList.toggle("left", r.right + move + 215 > room);
}
$("cats").addEventListener("pointerover", e => {
  if (e.pointerType !== "mouse" || Date.now() < menuQuiet) return;
  const box = e.target.closest(".cat"); clearTimeout(menuTimer); if (box && box !== menu) menuTimer = setTimeout(openMenu, menu ? 70 : 110, box);
});
$("cats").addEventListener("pointerleave", () => { clearTimeout(menuTimer); menuTimer = setTimeout(closeMenu, 240); });
$("cats").addEventListener("click", e => { if (e.target.closest("a")) { menuQuiet = Date.now() + 500; closeMenu(); } });
$("cats").addEventListener("focusout", e => { if (menu && e.relatedTarget && !menu.contains(e.relatedTarget)) closeMenu(); });
$("cats").addEventListener("keydown", e => {
  const box = e.target.closest(".cat"); if (!box) return;
  if (e.key === "Escape" && menu) { const p = menu.firstElementChild; closeMenu(); p.focus(); }
  else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    if (!box.querySelector(".menu")) return; e.preventDefault(); openMenu(box);
    const l = [...box.querySelectorAll("a")].filter(a => a.offsetParent), i = l.indexOf(e.target) + (e.key === "ArrowDown" ? 1 : -1); (l[i] || l[0]).focus();
  }
});
document.addEventListener("pointerdown", e => { if (menu && !menu.contains(e.target)) closeMenu(); });

/* ---------- most popular: slide show ---------- */
let drawPopular;
{
  const box = $("popular"); let n = 0;
  const card = (p, copy) => `<div${copy ? ` aria-hidden="true"` : ""}><a href="#p/${p.id}"${copy ? ` tabindex="-1"` : ""}><span>${pic(p).replace(' loading="lazy"', "")}</span><b>${esc(p.name)}</b><em>${rs(p.price)}</em></a>${eye(p, copy)}</div>`;
  // the list is there twice, so the show can run on without a visible jump back
  drawPopular = () => {
    const l = POPULAR.filter(id => byId[id]), x = box.scrollLeft; n = l.length; box.closest(".pop").hidden = !n;
    box.innerHTML = [0, 1].map(copy => l.map(id => card(byId[id], copy)).join("")).join("");
    $("dots").innerHTML = l.map((id, i) => `<button type="button" data-slide="${i}" aria-label="Show ${esc(byId[id].name)}"></button>`).join("");
    box.scrollTo({left: x, behavior: "instant"}); if (n) mark();
  };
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
  setInterval(() => { if (on && box.offsetParent && !over && !document.hidden && !document.querySelector("dialog[open]") && !wrap.querySelector(":focus-visible") && Date.now() - touched > 8000) move(1); }, 3500);
  label(); drawPopular();
}

/* ---------- product grid ---------- */
const tile = p => `<article><div class="pw"><a class="pic" href="#p/${p.id}" tabindex="-1" aria-hidden="true">${pic(p)}</a>${heart(p)}${eye(p)}</div>
    <h3><a href="#p/${p.id}">${esc(p.name)}</a></h3>${stockSign(p)}<p>${rs(p.price)}</p>
    ${isOut(p) ? "" : `<button class="add" type="button" data-add="${p.id}" aria-label="Add ${esc(p.name)} to cart"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3v14M3 10h14"/></svg></button>`}</article>`;
const TABS = {
  new: () => [...new Set([...PRODUCTS.filter(p => p.id.includes("-")).reverse().map(p => p.id), ...NEW_ARRIVALS])].filter(id => byId[id]).slice(0, 21).map(id => byId[id]),
  all: order => [...PRODUCTS].sort((a, b) => order.indexOf(a.cats[0]) - order.indexOf(b.cats[0])),
  // was out of stock and came back in the last 60 days, the latest first. Never an item that is out of stock now.
  restock: () => PRODUCTS.filter(p => p.back && !isOut(p) && Date.now() / 1000 - p.back < 60 * 86400).sort((a, b) => b.back - a.back).slice(0, 21)
};
let view = {tab: "new"};
function drawGrid() {
  const {tab, q} = view, order = [...CATS.values()];   // a "-" in the id: added in the ERP, so newer than the first items
  const list = q ? find(q) : TABS[tab](order);
  document.querySelectorAll("[data-tab]").forEach(b => b.setAttribute("aria-pressed", b.dataset.tab === tab));
  $("hs").textContent = q ? `${plural(list.length, "result")} for “${q}”` : tab === "all" ? plural(list.length, "product") : "";
  $("grid").innerHTML = list.map(tile).join("") || (!q ? `<div class="empty"><h3>Nothing came back in stock lately</h3><p>When an item that was out of stock is here again, you see it in this list.</p></div>` : "")
    || `<div class="empty"><h3>We have no match for “${esc(q)}”</h3><p>Ask for it anyway and we will tell you if we can get it.</p><button class="pill solid" type="button" data-ask="${esc(q)}">Add it to my order as a request</button></div>`;
}
const show = (v, go) => { goHome(); view = v; drawGrid(); if (go) $("shop").scrollIntoView(); };

/* ---------- item list / BOM ---------- */
/* one line of text to {line, q}. "2x sg90", "Arduino Uno x 1", "10 LEDs", "LED 10 pcs", "SG90 (2)". q is null when no quantity is written */
function parse(s) {
  s = s.replace(/^\s*(?:[-•*–]\s+|\d{1,3}[.)]\s+)/, "").trim(); let m;
  if (m = s.match(/^(.*[^\d\s])\s*[x×*]\s*(\d{1,5})$/i) || s.match(/^(.*\S)\s+[x×*]\s*(\d{1,5})$/i) || s.match(/^(.+?)\s+[-:=]?\s*(\d{1,5})\s*(?:pcs?|nos?|pieces)\.?$/i) || s.match(/^(.+?)(?:\s*[(:=]\s*|\s+[-–]\s*)(?:qty\W*)?(\d{1,5})\s*(?:pcs?|nos?|pieces)?\.?\s*\)?$/i))
    if (!/16$/.test(m[1]) || m[2] !== "2") return {line: m[1], q: +m[2]};
  if (/^\d{1,3}\s*[x×]\s*\d{1,3}\b/i.test(s)) return {line: s, q: null};      // 16x2, 128x64
  if (m = s.match(/^(\d{1,5})\s*(?:[x×*]|pcs?|nos?)\s*(?!\d+\s*$)(.+)$/i)) return {line: m[2], q: +m[1]};
  if (m = s.match(/^(\d{1,5})\s+(?!(?:v|volts?|ohms?|k|w|watts?|mm|a|amps?|ma|mah|uf|µf|nf|pf|inch|pins?|channel|ch|segment|digit|axis|points?|in 1)\b)(.+)$/i)) return {line: m[2], q: +m[1]};
  return {line: s, q: null};
}
/* text copied from a sheet or a message has line breaks and tabs, but the box holds one line */
const oneLine = t => (t.includes("\t") ? readSheet.table(t.split(/\r?\n/).map(l => l.split("\t"))).map(r => r.q ? `${r.line} x ${r.q}` : r.line) : t.split(/\r?\n/).map(l => l.trim()).filter(l => l && !/^(item|name|part|product|description)s?$/i.test(l)))
  .map((l, i, a) => a.length > 1 ? l.replace(/[,;]\s*$/, "").replace(/[,;]/g, " ") : l).join(", ");
for (const id of ["q", "bomText"]) $(id).addEventListener("paste", e => {
  const t = e.clipboardData.getData("text"); if (!/[\r\n\t]/.test(t.trim())) return;
  e.preventDefault(); const el = $(id); el.setRangeText(oneLine(t), el.selectionStart, el.selectionEnd, "end"); el.dispatchEvent(new Event("input"));
});
const parts = t => (matcher ||= makeMatcher(PRODUCTS)).parts(t);      // "LiPo + Boost Module" is two items
const split = t => t.split(/[,;\n]/).map(s => s.trim()).filter(Boolean).flatMap(parts).map(parse);

/* The list of the customer. pick: a product id, "ask" (ask the shop for a price), or null while the customer has to choose. want: the quantity they wrote. */
let bom = [], matcher = null, cutOff = 0;
const MOST = 300, KINDS = {
  exact: ["Exact match", "These are the items you wrote."],
  maybe: ["Not sure, please check", "Choose the right one for each line."],
  none: ["Not in our shop", "We check if we can get these and tell you the price. You see the answer in My Account."]
};
function lookUp({line, q, alt}) {
  matcher ||= makeMatcher(PRODUCTS); let r = matcher(line);
  const m = q ? null : line.match(/^(.*\D)\s+(\d{1,4})$/);      // "Arduino Uno 2": the number is a quantity if the name fits better without it
  if (m && r.kind !== "exact" && !/resistor|capacitor/i.test(line)) { const s = matcher(m[1]); if (s.kind === "exact" || (s.kind === "maybe" && (r.kind === "maybe" || +m[2] <= 100))) { r = s; line = m[1]; q = +m[2]; } }
  if (alt && r.kind === "maybe") { const s = matcher(`${line} ${alt}`), t = s.kind === "exact" ? s : matcher(alt); if (t.kind === "exact" && r.ids.includes(t.ids[0])) r = t; }
  else if (alt && r.kind === "none" && !/\d/.test(line)) { const s = matcher(alt); if (s.kind !== "none") { r = s; line += ", " + alt; } }
  return {line, want: Math.min(9999, Math.max(1, q || 1)), ...r, pick: r.kind === "exact" ? r.ids[0] : r.kind === "none" ? "ask" : null};
}
/* resistors and wires come in packs: 100 wires are 3 packs of 40 */
const packOf = p => p.pack ? +(p.name.match(/(\d+) pieces/) || [0, 0])[1] : 0;
const byPack = (b, p) => packOf(p) && !/\b(kit|pack|set|box)s?\b/i.test(b.line) ? Math.ceil(b.want / packOf(p)) : b.want;
const chosen1 = b => byId[b.pick], choose = (b, pick) => { b.pick = pick; b.q = byId[pick] ? byPack(b, byId[pick]) : b.want; };
/* puts one line into the list, or raises the quantity when it is there already */
function putLine(l) {
  const b = lookUp(l); if (b.kind === "none" && /^(hi|hello|hey|dear|thanks?|please|good (morning|afternoon|evening)|regards)\b/i.test(b.line) && !/\d/.test(b.line)) return null;      // the greeting of a message
  const same = bom.find(o => b.kind === "exact" ? o.pick === b.pick && o.kind === "exact" : o.line.toLowerCase() === b.line.toLowerCase());
  if (same) { same.want = Math.min(9999, same.want + b.want); if (same.line.toLowerCase() !== b.line.toLowerCase()) same.line += ", " + b.line; choose(same, same.pick); return same; }
  choose(b, b.pick); bom.push(b); return b;
}
function match(list) {
  list = list.flatMap(l => { const p = parts(l.line); return p.length > 1 ? p.map(parse).map(o => ({...o, q: o.q || l.q})) : l; });
  if (!list.length) return toast("We found no items in this list", 5000);
  goHome(); bom = []; cutOff = Math.max(0, list.length - MOST);
  list.slice(0, MOST).forEach(putLine);
  if (!bom.length) return toast("We found no items in this list", 5000);
  for (const b of bom) b.kind === "exact" ? note("item", "", b.pick) : note(b.kind === "none" ? "none" : "word", b.line);
  drawBom(); $("bomBox").showModal(); $("bomBox").scrollTop = 0; $("hr").focus({preventScroll: true});
}
const sold = b => chosen1(b) && !isOut(chosen1(b));      // a request has no price yet
const bomSum = () => bom.reduce((s, b) => s + (sold(b) ? chosen1(b).price * b.q : 0), 0);
const lineNote = b => { const p = chosen1(b); return !p ? "" : isOut(p) ? `<small class="bad">Out of stock. We add it as a request.</small>` : b.q > most(p.id) ? `<small class="bad">Only ${most(p.id)} in stock</small>` : packOf(p) && b.q !== b.want ? `<small>You wrote ${b.want}. One pack has ${packOf(p)} pieces.</small>` : ""; };
const lineSum = b => sold(b) ? rs(chosen1(b).price * b.q) : b.pick ? "<small>Price later</small>" : "";
const newTab = p => `<a href="#p/${p.id}" target="_blank" rel="noopener" title="Opens in a new tab">${esc(p.name)}</a>`;
function bomRow(b, i) {
  const p = byId[b.ids[0]], tail = `<label class="qf"><span class="vh">Quantity of ${esc(b.line)}</span><input type="number" min="1" max="9999" value="${b.q}" data-bq="${i}"></label><b class="t" id="bt${i}">${lineSum(b)}</b><button class="x" type="button" data-bdel="${i}" aria-label="Remove ${esc(b.line)}">${X}</button>`;
  if (b.kind === "exact") return `<li id="b${i}">${pic(p)}<div class="n">${newTab(p)}<small>You wrote: ${esc(b.line)}</small><span id="bn${i}">${lineNote(b)}</span></div>${tail}</li>`;
  const opt = (v, body) => `<label class="bopt"><input type="radio" name="b${i}" value="${v}" data-bpick="${i}"${b.pick === v ? " checked" : ""}>${body}</label>`, item = o => opt(o.id, `${pic(o)}<span>${newTab(o)}<small>${esc(o.spec)}</small></span><b>${rs(o.price)}</b>`);
  const later = opt("ask", `<span class="no">?</span><span>${b.kind === "maybe" ? "None of these" : "Ask the shop"}<small>${b.kind === "maybe" ? "Ask the shop for it" : "We tell you the price before you pay"}</small></span>`), like = b.ids.map(id => byId[id]).map(item).join("");
  return `<li id="b${i}" class="ask${b.pick ? "" : " todo"}"><div class="n"><small>You wrote</small><b>${esc(b.line)}</b>${b.why ? `<small>${esc(b.why)}</small>` : ""}<span id="bn${i}">${lineNote(b)}</span></div>${tail}<div class="bopts" role="radiogroup" aria-label="${esc(b.line)}">${b.kind === "maybe" ? like + later : later + (like ? `<p>Similar, but not the same:</p>${like}` : "")}</div></li>`;
}
function drawBom() {
  const rows = bom.map((b, i) => [b, i]), n = k => bom.filter(b => b.kind === k).length;
  $("bomBox").innerHTML = `<div class="rh"><h2 id="hr" tabindex="-1">Check your item list</h2><button class="x" type="button" data-close aria-label="Close the list">${X}</button></div>
  <p class="bsay">${Object.entries(KINDS).filter(([k]) => n(k)).map(([k, [t]]) => `<span class="${k}"><b>${n(k)}</b> ${t.split(",")[0].toLowerCase()}</span>`).join("")}</p>${cutOff ? `<p class="err">We read the first ${MOST} lines. ${plural(cutOff, "line")} at the end ${cutOff === 1 ? "is" : "are"} not in this list.</p>` : ""}
  ${Object.entries(KINDS).filter(([k]) => n(k)).map(([k, [t, x]]) => `<section class="bk ${k}"><h3>${t}<small>${x}</small></h3><ul>${rows.filter(([b]) => b.kind === k).map(([b, i]) => bomRow(b, i)).join("")}</ul></section>`).join("")}
  <div class="rf"><p>Total <b id="bsum"></b><small id="bleft" role="status"></small></p><button class="pill" type="button" data-morebom>+ Add more components</button><button class="pill solid" type="button" data-confirmbom>Confirm and order</button></div>`;
  bomFoot();
}
function bomFoot() {
  const left = bom.filter(b => !b.pick).length, later = bom.filter(b => b.pick && !sold(b)).length;
  $("bsum").textContent = rs(bomSum()); $("bleft").textContent = left ? `${plural(left, "line")} to check first` : later ? `${plural(later, "request")} without a price yet` : "";
  $("bomBox").querySelectorAll(".ask").forEach(li => li.classList.toggle("todo", !bom[+li.id.slice(1)].pick));
}
/* after the window is closed, a small bar on the front page keeps the list */
$("bomBox").addEventListener("close", () => {
  $("result").hidden = !bom.length; if (!bom.length) return;
  $("result").innerHTML = `<h2>Your item list</h2><p>${plural(bom.length, "item")}, ${rs(bomSum())}</p><button class="pill solid" type="button" data-openbom>Open the list</button><button class="x" type="button" data-closebom aria-label="Remove the list">${X}</button>`;
});
$("bomBox").addEventListener("input", e => {
  const i = e.target.dataset.bq; if (i === undefined) return;
  const b = bom[i], n = Math.round(+e.target.value), p = chosen1(b); if (!(n >= 1)) return;
  b.q = p && !isOut(p) ? cap(p.id, n) : Math.min(9999, n); b.want = b.q * (p && packOf(p) || 1); $("bt" + i).innerHTML = lineSum(b); $("bn" + i).innerHTML = lineNote(b); bomFoot();
});
$("bomBox").addEventListener("change", e => {
  const {bq, bpick} = e.target.dataset; if (bq !== undefined) e.target.value = bom[bq].q; if (bpick === undefined) return;
  const b = bom[bpick]; choose(b, e.target.value); $("bomBox").querySelector(`[data-bq="${bpick}"]`).value = b.q; $("bt" + bpick).innerHTML = lineSum(b); $("bn" + bpick).innerHTML = lineNote(b); bomFoot();
});
/* more: the list goes into the cart and the shop opens, to add other components there. Otherwise straight to the checkout. */
function confirmBom(more) {
  const open = bom.findIndex(b => !b.pick);
  if (open >= 0) { $("b" + open).scrollIntoView({block: "center"}); $("b" + open).querySelector("input[type=radio]").focus({preventScroll: true}); return; }
  const items = {}, asks = []; let less = "";
  for (const b of bom) { const p = chosen1(b); if (!p || isOut(p)) asks.push(`${b.q} x ${p ? p.name : b.line}`); else { items[p.id] = (items[p.id] || 0) + b.q; if (items[p.id] > most(p.id)) { items[p.id] = most(p.id); less = p.id; } } }
  $("bomBox").close();      // the list stays until it is really in the cart: the customer can still press Cancel
  toCart({items, asks}, () => { bom = []; $("result").hidden = true; $("bomText").value = "";
    if (more) { freshHome(); setCart(true, true); toast("Your list is in the cart. Add more components, then press Checkout", 5000); } else goTo("#checkout");
    if (less) toast(onlyText(less), 5000); });
}
$("bomForm").addEventListener("submit", e => {
  e.preventDefault(); const l = split($("bomText").value);
  if (l.length) match(l); else { toast("Paste your list first, or upload a sheet"); $("bomText").focus(); }
});
$("pick").addEventListener("click", () => $("file").click());
$("file").addEventListener("change", async () => {
  const f = $("file").files[0]; $("file").value = ""; if (!f) return;
  try { match((await readSheet(f)).map(r => r.q || r.alt ? r : parse(r.line))); }
  catch (err) { toast(err instanceof TypeError || err instanceof RangeError ? "We could not read this file. Copy the items into the box instead." : err.message, 6000); }
});

/* ---------- search box ---------- */
/* The shop wants to know what customers look for. Only the words or the product are counted, never who it was. Each thing once per visit. */
let seen = [], seenAll = new Set(), seenTimer;
try { seenAll = new Set(JSON.parse(sessionStorage.getItem("protolab-seen")) || []); } catch {}
function note(kind, text, item = "") {
  text = text.toLowerCase().replace(/\s+/g, " ").trim().slice(0, 60); const key = `${kind}|${item || text}`;
  if (!SHOP.accounts || seenAll.has(key) || !(item || text)) return;
  seenAll.add(key); seen.push({kind, text: item ? "" : text, item}); try { sessionStorage.setItem("protolab-seen", JSON.stringify([...seenAll])); } catch {}
  clearTimeout(seenTimer); seenTimer = setTimeout(sendSeen, 3000);
}
function sendSeen() {
  clearTimeout(seenTimer); if (!seen.length) return;
  fetch(SHOP.accounts + "/seen", {method: "POST", keepalive: true, headers: {"Content-Type": "application/json"}, body: JSON.stringify({list: seen.splice(0, 60)})}).then(() => { if (seen.length) seenTimer = setTimeout(sendSeen, 3000); }, () => {});
}
document.addEventListener("visibilitychange", () => { if (document.hidden) sendSeen(); });
const noteFind = (q, l) => l.length && (l.length === 1 || (score(l[0], q) === 2 && score(l[1], q) < 2)) ? note("item", "", l[0].id) : note(l.length ? "word" : "none", q);

const closeSugg = () => { $("sugg").hidden = true; };
$("q").addEventListener("input", () => {
  const q = $("q").value.trim();
  if (!q || /[,;]/.test(q)) return closeSugg();
  $("sugg").innerHTML = find(q).slice(0, 6).map(p => `<a href="#p/${p.id}">${pic(p)}<span>${esc(p.name)}${isOut(p) ? `<small class="bad">Out of stock</small>` : ""}</span><b>${rs(p.price)}</b></a>`).join("") || `<p>No match yet. Press Search to ask us for it.</p>`;
  $("sugg").hidden = false;
});
$("searchForm").addEventListener("submit", e => {
  e.preventDefault(); const q = $("q").value.trim(); closeSugg(); if (!q) return $("q").focus();
  if (/[,;]/.test(q) || parse(q).line !== q) match(split(q)); else { noteFind(q, find(q)); show({q}, true); }
  $("q").blur();
});
$("sugg").addEventListener("click", e => { const a = e.target.closest("a"); if (a) note("item", "", a.hash.slice(3)); });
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
function storeCart() {
  try { localStorage.setItem("protolab-cart", JSON.stringify(cart)); } catch {}
  const n = Object.values(cart.items).reduce((s, q) => s + q, 0) + cart.asks.length;
  $("cartCount").textContent = n > 999 ? "999+" : n;
}
const keep = () => { storeCart(); syncSoon(); };
function save() { keep(); drawCart(); }
let timer;
function toast(t, ms = 2400) { $("toast").textContent = t; $("toast").classList.toggle("on", ms > 0); clearTimeout(timer); timer = setTimeout(() => $("toast").classList.remove("on"), ms); }
/* puts items in the cart, but never more than we have. false: not all of them fitted */
const add = (id, q = 1) => { const want = (cart.items[id] || 0) + q, n = Math.min(most(id), want); if (n) cart.items[id] = Math.max(n, cart.items[id] || 0); return n >= Math.min(9999, want); };
const tooMany = () => Object.entries(cart.items).some(([id, q]) => q > most(id));
const lineStock = (id, q) => q > most(id) ? `<small class="bad">${isOut(byId[id]) ? "Out of stock" : `Only ${most(id)} in stock`}</small>` : "";
/* + and - on a line. "+" stops at what we have; under 1 the line goes away */
function stepQty(items, id, d) {
  if (d > 0 && items[id] >= most(id)) return toast(onlyText(id));
  const n = items[id] + d; if (n < 1) delete items[id]; else items[id] = cap(id, n);
}
const ask = t => { t = t.slice(0, 120); if (t && !cart.asks.includes(t)) cart.asks.push(t); };

/* a request is a text such as "2 x GC9A01 Round Display". One of our own products that is out of stock keeps its picture and link. */
const asked = a => { const m = a.match(/^(\d{1,4}) x (.+)$/), name = m ? m[2] : a; return {q: m ? +m[1] : 1, name, p: PRODUCTS.find(p => p.name === name)}; };
const askPic = a => { const {p} = asked(a); return p ? cartPic(p) : `<span class="no">?</span>`; };
const askName = a => { const {p} = asked(a); return p ? `<a class="nm" href="#p/${p.id}">${esc(a)}</a>` : `<span class="nm">${esc(a)}</span>`; };
/* the answer of the shop, from the staff office: [colour, text] */
const askSay = s => ({calling: ["wait", "We asked our supplier. We tell you soon."], can: ["yes", `We can get it${s?.price ? `, ${rs(s.price)} each` : ""}. We call you about it.`], no: ["no", "Sorry, we cannot get this one."], here: ["yes", "It is in our shop now."]}[s?.state] || ["wait", "Request sent. We check if we can get it."]);
const cartPic = p => pic(p).replace(' loading="lazy"', ' decoding="sync"');
function drawCart(follow = true) {
  const rows = Object.entries(cart.items), top = $("cart").querySelector(".items")?.scrollTop || 0;
  $("cart").innerHTML = `<div class="dh"><h2 id="hc" tabindex="-1">Cart</h2><button class="x" type="button" data-closecart aria-label="Close cart">${X}</button></div>
  <ul class="items">${rows.map(([id, q]) => { const n = esc(byId[id].name); return `<li data-row="${id}">${cartPic(byId[id])}<a class="nm" href="#p/${id}">${n}</a><button class="x" type="button" data-remove="${id}" aria-label="Remove ${n}">${X}</button>
    <div class="qty"><button type="button" data-q="-1" data-id="${id}" aria-label="One less ${n}">−</button><input type="number" min="1" max="9999" value="${q}" data-cq="${id}" aria-label="Quantity of ${n}"><button type="button" data-q="1" data-id="${id}" aria-label="One more ${n}">+</button></div><b class="lt">${rs(byId[id].price * q)}</b>${lineStock(id, q)}</li>`; }).join("")}
    ${cart.asks.map((a, i) => `<li>${askPic(a)}${askName(a)}<button class="x" type="button" data-unask="${i}" aria-label="Remove request ${esc(a)}">${X}</button><small>Request, price to be confirmed</small></li>`).join("")}
    ${rows.length || cart.asks.length ? "" : `<li class="none">Your cart is empty. Press + on any product to add it here.</li>`}</ul><div class="pay" id="pay"></div>`;
  $("cart").querySelector(".items").scrollTop = top;
  drawPay();
  if (!follow) return;
  if ($("asks")) drawAsks();
  if (shown === "@checkout" || (shown === "@checkout/details" && (!hasOrder() || tooMany()))) drawCheck(); else if ($("orderForm")) fitDetails();
}
function drawPay() {
  const left = toFree();
  $("pay").hidden = !Object.keys(cart.items).length && !cart.asks.length;
  $("pay").innerHTML = `<p>${left > 0 ? `Add ${rs(left)} more for free delivery.` : "This order gets free delivery."}</p><div class="row"><span>Total</span><span>${rs(sum())}</span></div>
    ${me ? `<a class="to" href="#account">${me.address || me.city ? `Deliver to: ${esc([me.address, me.city].filter(Boolean).join(", "))}` : "Add your delivery address"}</a>` : ""}
    <a class="pill solid" href="#checkout">Checkout</a>
    ${SHOP.preview ? "<small>Test site. Prices are samples. We confirm the real price before you pay.</small>" : ""}`;
}
/* typing a quantity in the cart: only the numbers change, so the box keeps its cursor */
$("cart").addEventListener("input", e => {
  const id = e.target.dataset.cq, n = Math.round(+e.target.value); if (!id || !(n >= 1)) return;
  cart.items[id] = cap(id, n); keep(); drawPay(); if (shown === "@checkout") drawCheck(); else if ($("orderForm")) fitDetails();
  e.target.closest("li").querySelector(".lt").textContent = rs(byId[id].price * cart.items[id]);
});
$("cart").addEventListener("change", e => { const id = e.target.dataset.cq; if (!id) return; if (+e.target.value > cart.items[id]) toast(onlyText(id)); e.target.value = cart.items[id]; e.target.closest("li").querySelector(".bad")?.remove(); });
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
    const mark = scrollY > 40 && [...document.querySelectorAll(".grid article,.result,.promise,.hero>*,.cols>*,.top2>*,.about>*")].find(el => { const r = el.getBoundingClientRect(); return r.height && r.top >= -r.height / 3; });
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

/* ---------- quick view ---------- */
/* mouse over the eye: a card beside it that goes away with the mouse. Click or tap: the same card in the middle, until it is closed. */
const quick = $("detail");
let peekEye = null, nextEye = null, hoverTimer, leaving = false, quiet = 0;
function fillQuick(id) {
  const p = byId[id]; closeSugg();
  quick.innerHTML = `<div class="dgrid"><a class="big" href="#p/${id}" tabindex="-1" aria-hidden="true">${pic(p).replace(' loading="lazy"', "")}</a><div class="dt"><button class="x" type="button" data-close aria-label="Close">${X}</button>
    <h2 tabindex="-1" autofocus>${esc(p.name)}</h2><p class="spec">${esc(p.spec)}</p><p>${esc(p.info)}</p>
    <div class="buy"><b>${rs(p.price)}${stockSign(p)}</b>${isOut(p) ? `<button class="pill solid" type="button" data-ask="${esc(p.name)}">Ask for this item</button>` : `<button class="pill solid" type="button" data-add="${id}">Add to cart</button>`}</div><a class="more" href="#p/${id}">See full details</a>
    ${p.with.length ? `<h3>Often used with</h3><div class="goes">${p.with.map(w => `<a href="#p/${w}">${pic(byId[w])}<span>${esc(byId[w].name)}</span><b>${rs(byId[w].price)}</b></a>`).join("")}</div>` : ""}</div></div>`;
}
function closeQuick() {
  clearTimeout(hoverTimer); leaving = false; nextEye = null;
  if (quick.open && !peekEye) quiet = Date.now() + 500;
  if (peekEye) { peekEye = null; quick.classList.remove("peek"); quick.removeAttribute("style"); quick.removeAttribute("open"); } else if (quick.open) quick.close();
}
function openQuick(id) { closeQuick(); fillQuick(id); quick.showModal(); quick.scrollTop = 0; }
function peek(el) {
  if (peekEye === el || !el.isConnected) return;
  closeQuick(); fillQuick(el.dataset.quick); peekEye = el;
  const r = el.getBoundingClientRect(), W = root.clientWidth, H = innerHeight, right = W - r.right - 18, left = r.left - 18;
  const toRight = right >= 700 || right >= left, w = Math.min(780, Math.max(toRight ? right : left, 320));
  quick.classList.add("peek"); quick.classList.toggle("slim", w < 540); quick.style.width = w + "px";
  quick.setAttribute("open", "");   // not show(): that would move the keyboard focus
  quick.style.left = Math.max(8, toRight ? r.right + 6 : r.left - 6 - w) + "px";
  quick.style.top = Math.max(10, Math.min(r.top - 90, H - quick.offsetHeight - 10)) + "px"; quick.scrollTop = 0;
}
// pointermove, not pointerover: a page that scrolls under a still mouse must not open the card
document.addEventListener("pointermove", e => {
  if (e.pointerType !== "mouse" || quick.open && !peekEye || Date.now() < quiet) return;
  const el = e.target.closest("[data-quick]");
  if (el && el !== peekEye) { if (el !== nextEye) { clearTimeout(hoverTimer); leaving = false; nextEye = el; hoverTimer = setTimeout(peek, 130, el); } }
  else if (el || e.target.closest("#detail")) { clearTimeout(hoverTimer); leaving = false; nextEye = null; }
  else if (!leaving) { clearTimeout(hoverTimer); nextEye = null; if (peekEye) { leaving = true; hoverTimer = setTimeout(closeQuick, 220); } }
}, {passive: true});
root.addEventListener("pointerleave", () => { if (peekEye) closeQuick(); else { clearTimeout(hoverTimer); nextEye = null; } });
addEventListener("scroll", () => { if (peekEye) closeQuick(); }, {passive: true});
document.addEventListener("keydown", e => { if (e.key === "Escape" && peekEye) closeQuick(); });

/* ---------- product page: index.html#p/<id> ---------- */
const catY = {};
let homeY = 0, clicked = "", backTo = "", wantTopic = null;   // backTo: where to go after signing in
const title = document.title;
/* the small bar at the top of every inside page: Home | ... | this page. Home has data-home: see freshHome */
const crumbs = (here, middle = "") => `<nav class="crumbs pill" aria-label="You are here"><a href="#top" data-home>Home</a>${middle}<span aria-current="page">${here}</span></nav>`;
function drawProduct(id) {
  const p = byId[id], name = esc(p.full), stock = p.stock, max = most(id);
  const line = s => { const i = s.indexOf(": "); return (i < 0 ? ["", s] : [s.slice(0, i), s.slice(i + 2)]).map(esc); };
  const save1 = `<button class="pill save" type="button" data-fav="${id}" aria-pressed="${favs.has(id)}">${HEART}<span>${favs.has(id) ? "Saved" : "Save"}</span></button>`;
  const near1 = PRODUCTS.filter(o => p.cats.some(c => inCat(o, c))), same = PRODUCTS.filter(o => p.cats.some(c => inCat(o, c.trail[0])));
  const more = [...new Set([...p.with, ...[...near1, ...same].map(o => o.id), ...p.with.flatMap(w => byId[w].with), ...POPULAR])].filter(i => i !== id && byId[i]).slice(0, 7);
  $("product").innerHTML = `${crumbs(name, p.cats[0] ? p.cats[0].trail.map(c => catLink(c) + "</a>").join("") : "")}
  <div class="top2"><div class="shot">${pic(p).replace(' loading="lazy"', "")}</div>
    <div class="buybox"><h1 id="pn" tabindex="-1">${name}</h1>
      <p class="price">${rs(p.price)}</p><p class="stock">Status: ${stock === undefined ? `<b class="wait">${live ? "We check it for you" : "Checking the stock..."}</b>` : `<b${stock ? "" : ` class="out"`}>${stock ? stock + " in stock" : "Out of stock"}</b>`}</p><p class="sku">SKU: ${esc(p.sku)}</p>
      <div class="qi"><h2>Quick Info</h2><ul>${p.quick.map(s => { const [k, v] = line(s); return `<li>${k ? k + ": " : ""}<b>${v}</b></li>`; }).join("")}</ul></div>
      ${stock !== 0 ? `<div class="qrow"><div class="qty"><button type="button" data-pq="-1" aria-label="One less">−</button><input id="pq" type="number" min="1" max="${max}" value="1" aria-label="Quantity"><button type="button" data-pq="1" aria-label="One more">+</button></div>
      <button class="pill solid" type="button" data-addmany="${id}">${document.querySelector("#openCart svg").outerHTML}Add to cart</button>${save1}</div>` : `<div class="qrow"><button class="pill solid ask" type="button" data-ask="${name}">Ask for this item</button>${save1}</div>`}</div></div>
  <div class="about"><section><h2>Description</h2>${p.text.map(t => `<p>${esc(t)}</p>`).join("")}</section>
    <section><h2>Specification</h2><dl>${p.list.map(s => { const [k, v] = line(s); return `<div><dt>${k}</dt><dd>${v}</dd></div>`; }).join("")}</dl></section></div>
  <section aria-labelledby="hrel"><h2 id="hrel">Related products</h2><div class="grid">${more.map(i => tile(byId[i])).join("")}</div></section>`;
}
/* a category page: the bar, the sub-categories as buttons (a phone has no mouse to open the list) and the products */
function drawCat(c) {
  const list = byCat(c), base = c.sub.length || !c.up ? c : c.up;
  const chip = (k, t) => `<a class="pill" href="#c/${k.path}"${k === c ? ` aria-current="page"` : ""}>${t} <small>${byCat(k).length}</small></a>`;
  $("product").innerHTML = `${crumbs(esc(c.name), c.trail.slice(0, -1).map(k => catLink(k) + "</a>").join(""))}<h1 id="pn" class="vh" tabindex="-1">${esc(c.name)}</h1>
  ${base.sub.length ? `<nav class="subs" aria-label="Parts of ${esc(base.name)}">${chip(base, "All " + esc(base.name))}${base.sub.map(k => chip(k, esc(k.name))).join("")}</nav>` : ""}
  <div class="grid catgrid">${list.map(tile).join("")}</div>`;
}
/* a page that is not in the copy yet, for example a new item: wait for the live products */
const drawWait = () => { $("product").innerHTML = `${crumbs("Loading...")}<h1 id="pn" tabindex="-1" class="vh">Loading</h1><p class="sub">Getting the products...</p>`; };
const inHash = () => { const c = location.hash.match(/^#c\/([\w\/-]+)$/); if (c && CATS.has(c[1])) return "@c/" + c[1]; if (/^#(account$|reset\/)/.test(location.hash)) return "@account"; if (/^#checkout(\/details|\/placed)?$/.test(location.hash)) return "@" + location.hash.slice(1); if (/^#edit\/PL-\d{6}-\d{4}$/.test(location.hash)) return "@edit"; const m = location.hash.match(/^#p\/([\w-]+)$/); return m && byId[m[1]] ? m[1] : (c || m) && !shopAt && SHOP.accounts ? "@wait" : null; };
function setPage(id) {
  if (id === shown) return false;
  closeQuick(); closeSugg();
  if (!shown) homeY = scrollY; else if (catOf(shown)) catY[shown] = scrollY;
  if (id !== "@account") isNew = false;
  shown = id; closeMenu(); markCats(); $("home").hidden = !!id; $("product").hidden = !id;
  if (id === "@account") { topic = null; editMe = false; editAddr = null; openOrder = null; drawAccount(); if (me && orders) loadOrders(); } else if (id === "@edit") { setCart(false); drawEdit(); } else if (isCheckout()) { setCart(false); drawCheckout(); } else if (id === "@wait") drawWait(); else if (catOf(id)) drawCat(catOf(id)); else if (id) { drawProduct(id); note("view", "", id); } else { $("product").innerHTML = ""; $("popular").dispatchEvent(new Event("scroll")); drawHearts(); }
  document.title = id === "@account" ? "My Account | ProtoLab" : id === "@edit" ? "Edit order | ProtoLab" : isCheckout() ? "Checkout | ProtoLab" : id === "@wait" ? title : catOf(id) ? `${catOf(id).name} | ProtoLab` : id ? `${byId[id].full} | ProtoLab` : title;
  return true;
}
function goHome() { if (shown) { setPage(null); history.pushState(null, "", "#shop"); } }
/* Home and the logo: the main page as if it was just opened. The cart, favourites and sign-in stay; only the cart panel closes. */
function freshHome() {
  setPage(null); if (location.hash) history.pushState(null, "", location.pathname + location.search);
  closeQuick(); closeSugg(); setCart(false); mode = "in"; backTo = ""; homeY = 0;
  view = {tab: "new"}; drawGrid(); $("q").value = ""; $("bomText").value = ""; bom = []; $("result").hidden = true; $("popular").scrollTo({left: 0, behavior: "instant"});
  scrollTo({top: 0, behavior: "instant"});
}
function route() {
  const id = inHash(), link = clicked; clicked = "";
  if (!setPage(id)) return;
  if (catOf(id)) {   // on a phone the buttons at the top fill the screen, so go straight to the products. The Back button returns to the same place.
    $("pn").focus({preventScroll: true}); wantTopic = null;
    if (!link && catY[id]) scrollTo({top: catY[id], behavior: "instant"}); else if (innerWidth < 740) $("product").scrollIntoView({behavior: "instant"}); else scrollTo({top: 0, behavior: "instant"});
  }
  else if (id) { scrollTo({top: 0, behavior: "instant"}); $("pn").focus({preventScroll: true}); if (id === "@account") toOrders(); else wantTopic = null; }
  else if (link === "#shop") $("shop").scrollIntoView({behavior: "instant"});
  else scrollTo({top: link ? 0 : homeY, behavior: "instant"});   // the Back button returns to the same place in the list
}
/* the same page again, for example after signing in on it */
function route1() { const id = shown; shown = null; setPage(id); scrollTo({top: 0, behavior: "instant"}); }
addEventListener("hashchange", route);
document.addEventListener("click", e => {
  const a = e.target.closest('a[href^="#"]'); if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const to = a.getAttribute("href");
  if (a.matches("[data-home],.logo")) { e.preventDefault(); return freshHome(); }
  if (to === "#checkout" && shown === "@checkout") { setCart(false); scrollTo({top: 0}); }
  if (catOf(shown) && to === "#c/" + shown.slice(3)) $("product").scrollIntoView();
  if (to === "#p/" + shown) { closeQuick(); closeSugg(); scrollTo({top: 0}); }
  if (shown && (to === "#contact" || a.matches(".totop,.skip"))) {
    e.preventDefault();
    if (a.id === "skip") $("pn").focus(); else if (to === "#contact") $("contact").scrollIntoView(); else scrollTo({top: 0});
  } else clicked = to;
});
$("product").addEventListener("change", e => { if (e.target.id === "pq") { const v = Math.round(+e.target.value) || 1; if (v > most(shown)) toast(onlyText(shown)); e.target.value = cap(shown, v); } });

/* ---------- customer accounts (server/accounts.py) ---------- */
/* The cart and favourites always live in this browser too, so the shop works without an account or a server.
   base = what the account had at the last sync. Only the difference is sent, so two devices do not overwrite each other. */
let me = null, login = null, base = {items: {}, asks: [], favs: []}, server = null, syncTimer, syncing = false, syncAgain = false, lastSync = 0;
try { const l = JSON.parse(localStorage.getItem("protolab-login")); if (l && l.token) { login = l.token; me = l.me; base = l.base || base; } } catch {}
const keepLogin = () => { try { login ? localStorage.setItem("protolab-login", JSON.stringify({token: login, me, base})) : localStorage.removeItem("protolab-login"); } catch {} };

async function api(act, data) {
  let r, d;
  try {
    r = await fetch(SHOP.accounts + "/" + act, {method: data ? "POST" : "GET", signal: AbortSignal.timeout(30000), ...(data ? {body: JSON.stringify(data)} : {}),
      headers: {...(data ? {"Content-Type": "application/json"} : {}), ...(login ? {Authorization: "Bearer " + login} : {})}});
    d = await r.json();
  } catch { throw Object.assign(new Error("We cannot reach the accounts right now. You can still order without signing in."), {status: 0}); }
  if (!r.ok) throw Object.assign(new Error(d.error || "Something went wrong."), {status: r.status});
  return d;
}
const state = () => ({items: {...cart.items}, asks: [...cart.asks], favs: [...favs]});
const listDiff = (was, is) => Object.fromEntries([...is.filter(x => !was.includes(x)).map(x => [x, true]), ...was.filter(x => !is.includes(x)).map(x => [x, false])]);
const itemDiff = (was, is) => Object.fromEntries([...new Set([...Object.keys(was), ...Object.keys(is)])].filter(k => (was[k] || 0) !== (is[k] || 0)).map(k => [k, is[k] || 0]));
const diff = (was, is) => ({items: itemDiff(was.items, is.items), asks: listDiff(was.asks, is.asks), favs: listDiff(was.favs, is.favs)});
const changed = d => Object.keys(d.items).length + Object.keys(d.asks).length + Object.keys(d.favs).length > 0;
/* keeps the order the customer sees and puts new things at the end */
const patch = (list, d) => [...list.filter(x => d[x] !== false), ...Object.keys(d).filter(x => d[x] && !list.includes(x))];

async function sync() {
  clearTimeout(syncTimer); if (!login) return; if (syncing) { syncAgain = true; return; }
  syncing = true; const token = login, sent = state();
  try {
    const d = await api("sync", diff(base, sent)); if (login !== token) return;
    base = {items: Object.fromEntries(Object.entries(d.items).filter(([k]) => byId[k])), asks: d.asks, favs: d.favs.filter(k => byId[k])}; const was = JSON.stringify(me); me = d.me; lastSync = Date.now(); keepLogin();
    const inc = diff(sent, base);   // what other devices changed. Anything pressed here while we waited stays.
    if (changed(inc)) {
      for (const [k, q] of Object.entries(inc.items)) if ((cart.items[k] || 0) === (sent.items[k] || 0)) { if (q) cart.items[k] = q; else delete cart.items[k]; }
      cart.asks = patch(cart.asks, inc.asks); favs = new Set(patch([...favs], inc.favs));
      storeCart(); storeFavs(); drawCart(); drawHearts();
    }
    drawWho();
    if (was !== JSON.stringify(me)) { if (shown === "@account" && !$("product").querySelector(".topic form")) drawMine(); else if ($("orderForm") && was && !JSON.parse(was).addresses) drawDetails(); }
  } catch (e) { if (e.status === 401 && login === token) { signedOut(false); toast("Please sign in again", 4000); } }
  finally { syncing = false; if (syncAgain) { syncAgain = false; syncSoon(); } }
}
const syncSoon = () => { if (login) { clearTimeout(syncTimer); syncTimer = setTimeout(sync, 700); } };
document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - lastSync > 3000) sync(); });

/* favourites */
function drawHearts() {
  document.querySelectorAll("[data-fav]").forEach(b => { const on = favs.has(b.dataset.fav); b.setAttribute("aria-pressed", on); if (b.lastElementChild.tagName === "SPAN") b.lastElementChild.textContent = on ? "Saved" : "Save"; });
  if (shown === "@account" && $("favgrid")) drawFavs();
}
const drawFavs = () => { $("favgrid").innerHTML = [...favs].filter(id => byId[id]).map(id => tile(byId[id])).join("") || `<p class="none">Nothing saved yet. Press the heart on a product to keep it here.</p>`; $("favgrid").querySelectorAll("[data-fav]").forEach(b => b.setAttribute("aria-pressed", true)); };

/* the button at the top */
function drawWho() { $("signIn").textContent = me ? me.name.split(" ")[0] || "My Account" : "Sign In"; $("signIn").classList.toggle("in", !!me); $("signIn").setAttribute("aria-label", me ? `My account, ${me.name}` : "Sign In"); }
$("signIn").addEventListener("click", () => { backTo = isCheckout() && !me && hasOrder() ? location.hash : ""; clicked = "#account"; location.hash = "#account"; if (shown === "@account") scrollTo({top: 0}); });

function signedIn(d) { orders = null; ordersError = ""; login = d.token; me = d.me; base = {items: {}, asks: [], favs: []}; keepLogin(); drawWho(); drawCart(); sync(); }
function signedOut(clear) {
  login = null; me = null; orders = null; ordersError = ""; topic = null; isNew = false; base = {items: {}, asks: [], favs: []}; keepLogin(); clearTimeout(syncTimer);
  if (clear) { draft = {}; keepDraft(); edit = null; keepEdit(); cart = {items: {}, asks: []}; favs = new Set(); storeCart(); storeFavs(); }   // the next person on this computer starts empty
  drawWho(); drawCart(); drawHearts(); if (shown === "@account") drawAccount(); else if (shown === "@edit") drawEdit();
}

const field = (id, label, more = "", value = "") => `<label class="f" for="${id}"><span>${label}</span><input class="pill" id="${id}" name="${id}" value="${esc(value)}" ${more}></label>`;
const passField = (id, label, auto) => `<label class="f" for="${id}"><span>${label}</span><span class="pw2"><input class="pill" id="${id}" name="${id}" type="password" autocomplete="${auto}" maxlength="200" required${auto === "new-password" ? ` minlength="8"` : ""}><button type="button" data-peekpass="${id}" aria-label="Show the password" aria-pressed="false">${EYE}</button></span></label>`;
const TICK = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.500l4 4 8-9"/></svg>`;
let mode = "in";
function drawAccount() {
  if (me) return drawMine();
  const token = (location.hash.match(/^#reset\/([\w-]+)$/) || [])[1], m = token ? "reset" : mode;
  const T = {in: ["Sign in", "Welcome back."], up: ["Create your account", "It is free and takes less than a minute."], forgot: ["Forgot your password?", "Type your email and we send you a link to set a new one."], reset: ["Set a new password", "Choose a new password for your account."]}[m];
  $("product").innerHTML = `${crumbs(T[0])}<div class="acc"><section class="panel why"><h2>Your ProtoLab account</h2><ul><li>${TICK}Your name and address are ready for the next order</li><li>${TICK}The same cart on your phone and your computer</li><li>${TICK}Save the products you like</li></ul><p>You can also order without an account.</p></section>
  <section class="card"><h1 id="pn" tabindex="-1">${T[0]}</h1><p class="sub">${T[1]}</p><p class="err" id="err" role="alert" hidden></p>
    ${m === "in" || m === "up" ? `<div id="gbox" hidden><div id="gbtn"></div><p class="or"><span>or with email</span></p></div>` : ""}
    <form id="accForm" data-mode="${m}">
      ${m === "up" ? field("name", "Your name", `autocomplete="name" maxlength="80" required`) : ""}
      ${m !== "reset" ? field("email", "Email", `type="email" autocomplete="${m === "up" ? "email" : "username"}" maxlength="254" required`) : ""}
      ${m !== "forgot" ? passField("password", m === "in" ? "Password" : "Password, 8 characters or more", m === "in" ? "current-password" : "new-password") : ""}
      ${m === "in" ? `<button class="link" type="button" data-mode="forgot">Forgot your password?</button>` : ""}
      <button class="pill solid" type="submit">${{in: "Sign in", up: "Create account", forgot: "Send the link", reset: "Save and sign in"}[m]}</button></form>
    <p class="swap">${m === "in" ? `New here? <button class="link" type="button" data-mode="up">Create an account</button>` : `${m === "up" ? "Already have an account? " : ""}<button class="link" type="button" data-mode="in">Go to sign in</button>`}</p></section></div>`;
  ready(m);
}
/* ---------- my account: two closed topics (details, password), then the order history and the favourites, always in view ---------- */
const addrs = () => (me && me.addresses) || [];
const oneLineAddr = a => [a.address, a.city, a.postal].map(s => (s || "").trim()).filter(Boolean).join(", ");
const day = (t, time) => new Date(t * 1000).toLocaleString("en-GB", {day: "numeric", month: "short", year: "numeric", ...(time ? {hour: "numeric", minute: "2-digit", hour12: true} : {})});
let topic = null, editMe = false, editAddr = null, isNew = false, orders = null, openOrder = null, ordersError = "";   // editAddr: an address id, "new" or null
const TOPICS = {
  details: ["Your details", `<circle cx="12" cy="8" r="4"/><path d="M4 21c.6-4.500 3.800-7 8-7s7.400 2.500 8 7"/>`, () => [me.name, me.phone, addrs().length ? plural(addrs().length, "address").replace("addresss", "addresses") : ""].filter(Boolean).join(" · ")],
  password: ["Change password", `<rect x="4.500" y="10.500" width="15" height="10.500" rx="3"/><path d="M8 10.500V7.500a4 4 0 0 1 8 0v3M12 14.500v2.500"/>`, () => me.password ? "Choose a new password" : "Add a password to your Google sign-in"]
};
function drawMine() {
  const step = (good, title, text) => `<li${good ? ` class="good"` : ""}><i>${good ? TICK : "!"}</i><span><b>${title}</b><small>${text}</small></span></li>`;
  $("product").innerHTML = `${crumbs("My Account")}<div class="mine"><div class="hi"><h1 id="pn" tabindex="-1">Hello, ${esc(me.name.split(" ")[0] || "there")}</h1><p>${esc(me.email)}</p><button class="pill" type="button" data-signout>Sign out</button></div>
  ${isNew ? `<div class="ok ready" role="status"><i>${TICK}</i><p><b>Your account is ready.</b> You are registered and signed in as ${esc(me.email)}. Next time, sign in with this email.${me.phone && addrs().length ? "" : ` Now add your phone number and address, so we can deliver to you.`}</p></div>` : ""}
  <ul class="state">${step(true, "Registered", me.since ? `Since ${day(me.since)}` : "Your account is active")}${step(!!me.phone, "Phone number", me.phone ? "Saved" : "Not added yet")}${step(addrs().length > 0, "Delivery address", addrs().length ? "Saved" : "Not added yet")}</ul>
  <div class="topics">${Object.entries(TOPICS).map(([k, [t, icon]]) => `<section class="topic"><h2><button type="button" data-topic="${k}" aria-expanded="false" aria-controls="tb-${k}"><svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg><span>${t}<small id="ts-${k}"></small></span><svg class="chev" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 7l6 6 6-6"/></svg></button></h2><div class="tb" id="tb-${k}" hidden></div></section>`).join("")}</div>
  <section class="always" id="now" aria-labelledby="hn" hidden><h2 id="hn">Current orders</h2><div id="onow" class="hist"></div></section>
  <section class="always" id="asks" aria-labelledby="hq" hidden><h2 id="hq">Your requests</h2><div id="aslist"></div></section>
  <section class="always" id="orders" aria-labelledby="ho"><h2 id="ho">Order history</h2><div id="olist"></div></section>
  <section class="always" aria-labelledby="hf"><h2 id="hf">Your favourites</h2><div class="grid" id="favgrid"></div></section>
  <details class="bye"><summary>Delete my account</summary><p>This removes your details, addresses, order history, cart and favourites from our server. It cannot be undone.</p><p class="err" id="err3" role="alert" hidden></p><form id="delForm">${me.password ? passField("delpass", "Your password", "current-password") : ""}<button class="pill danger" type="submit">Delete my account</button></form></details></div>`;
  fitTopics(); drawOrders(); drawFavs(); if (!orders) loadOrders();
}
/* opens and closes the topics and fills only the open one */
function fitTopics() {
  for (const k in TOPICS) {
    const on = k === topic, box = $("tb-" + k); box.hidden = !on; box.previousElementSibling.firstChild.setAttribute("aria-expanded", on);
    $("ts-" + k).textContent = TOPICS[k][2](); box.innerHTML = on ? BODY[k]() : "";
  }
}
function openTopic(k) { topic = k; editMe = k === "details" && !me.phone; editAddr = k === "details" && !addrs().length ? "new" : null; fitTopics(); }
const addrForm = a => `<form id="addrForm" data-id="${a.id || ""}"><p class="err" id="err4" role="alert" hidden></p>${field("address", "Address", `autocomplete="street-address" maxlength="300" required`, a.address || "")}<div class="two2">${field("city", "City", `autocomplete="address-level2" maxlength="80"`, a.city || "")}${field("postal", "Postal code", `autocomplete="postal-code" inputmode="numeric" maxlength="12"`, a.postal || "")}</div>
  <div class="btns"><button class="pill solid" type="submit">Save address</button>${addrs().length ? `<button class="pill" type="button" data-acancel>Cancel</button>` : ""}</div></form>`;
const BODY = {
  details: () => `<p class="ok" id="saved" role="status" hidden></p><h3>Name and phone</h3>
    ${editMe ? `<p class="err" id="err" role="alert" hidden></p><form id="detForm"><div class="two2">${field("name", "Name", `autocomplete="name" maxlength="80" required`, me.name)}${field("phone", "Phone number", `type="tel" autocomplete="tel" maxlength="30" required`, me.phone)}</div><div class="btns"><button class="pill solid" type="submit">Save details</button>${me.phone ? `<button class="pill" type="button" data-mcancel>Cancel</button>` : ""}</div></form>`
    : `<div class="box"><dl><div><dt>Name</dt><dd>${esc(me.name)}</dd></div><div><dt>Phone number</dt><dd>${esc(me.phone)}</dd></div><div><dt>Email</dt><dd>${esc(me.email)}</dd></div></dl><button class="link" type="button" data-medit>Edit</button></div>`}
    <h3>Delivery addresses</h3><div class="addrs">${addrs().map(a => editAddr === a.id ? `<div class="box edit">${addrForm(a)}</div>` : `<div class="box"><p>${a.main ? `<em class="tag">Main address</em>` : ""}<b>${esc([a.address, a.city].filter(Boolean).join(", "))}</b><small>Postal code: ${esc(a.postal) || "not added"}</small></p>
      <div class="acts"><button class="link" type="button" data-aedit="${a.id}">Edit</button>${a.main ? "" : `<button class="link" type="button" data-amain="${a.id}">Use as main</button>`}<button class="link" type="button" data-adel="${a.id}">Remove</button></div></div>`).join("")}
    ${editAddr === "new" ? `<div class="box edit">${addrForm({})}</div>` : ""}</div>${editAddr === "new" || addrs().length >= 10 ? "" : `<button class="pill plus" type="button" data-anew>+ Add another address</button>`}
    ${me.updated && !editMe && editAddr === null ? `<p class="kept">${TICK}Saved in your account. Last change: ${day(me.updated, true)}</p>` : ""}`,
  password: () => `<p class="sub">${me.password ? "Your other devices will be signed out." : "You sign in with Google. A password lets you use your email too."}</p><p class="err" id="err2" role="alert" hidden></p>
    <form id="passForm" class="slim"><input type="email" value="${esc(me.email)}" autocomplete="username" hidden>${me.password ? passField("old", "Password now", "current-password") : ""}${passField("password", "New password, 8 characters or more", "new-password")}<div class="btns"><button class="pill solid" type="submit">Save password</button></div></form>`
};
/* what the customer asked for: still in the cart, or sent with an order in the last 90 days */
function drawAsks() {
  const sent = (orders || []).filter(o => o.status !== "cancelled" && Date.now() / 1000 - o.date < 90 * 86400).flatMap(o => o.asks.map(a => ({a, s: o.steps?.asks?.[a], no: o.no, date: o.date})));
  const row = (a, [c, t], small, more = "") => `<li>${askPic(a)}<div class="nn">${askName(a)}<small>${small}</small></div><p class="as ${c}">${t}</p>${more}</li>`;
  $("asks").hidden = !sent.length && !cart.asks.length;
  $("aslist").innerHTML = `<ul class="ol asks">${cart.asks.map(a => row(a, ["wait", "In your cart, not sent yet."], "Place the order to send it to us", `<a class="pill" href="#checkout">Checkout</a>`)).join("")}${sent.map(({a, s, no, date}) => {
    const p = byId[s?.item] || asked(a).p, back = p && !isOut(p) && p.stock !== undefined; return row(a, back ? ["yes", `It is in our shop now, ${rs(p.price)}.`] : askSay(s), `Order ${no} · ${day(date)}`, back ? `<button class="pill solid" type="button" data-add="${p.id}">Add to cart</button>` : "");
  }).join("")}</ul>`;
}
const drawOrders = () => { const open = (orders || []).filter(isOpen), old = (orders || []).filter(o => !isOpen(o)); drawAsks(); $("now").hidden = !open.length; $("onow").innerHTML = open.map(orderRow).join(""); $("olist").innerHTML = ordersError ? `<p class="err">${esc(ordersError)}</p><button class="pill" type="button" data-again>Try again</button>` : !orders ? `<p class="sub">Loading your orders...</p>`
  : old.length ? `<div class="hist">${old.map(orderRow).join("")}</div>` : `<p class="sub">${open.length ? "Your order comes here when it is finished." : "You have no orders yet. When you place an order, it is kept here."}</p>`; };

/* an order that is not finished stays in "Current orders", with the steps the shop has done. The staff office changes the status. */
const bankRows = () => [["Bank", SHOP.bank.bank], ["Branch", SHOP.bank.branch], ["Account name", SHOP.bank.name], ["Account number", SHOP.bank.number]];
const LEVEL = {test: 0, new: 0, confirmed: 0, paid: 1, packed: 2}, isOpen = o => o.status in LEVEL;
const LAST = {courier: "Given to the courier", ride: "Picked up by the rider"};      // store pickup has no such step
function track(o) {
  const at = LEVEL[o.status], done = o.steps || {}, bank = bankRows().filter(x => x[1]);
  const list = [["Order placed", o.date], ["Payment confirmed", done.paid], [o.way === "pickup" ? "Ready to collect" : "Package packed", done.packed], ...(LAST[o.way] ? [[LAST[o.way]]] : [])];
  const say = at === 0 && !o.items.length ? ["We check your requests", "We call you with the price first. You do not pay anything now."] : at === 0 ? ["Waiting for your payment", `We check your order and call you first. Then pay by bank transfer and write the order number ${o.no} with it.`]
    : at === 1 ? ["Your payment is confirmed", "We are packing your order now."]
    : o.way === "pickup" ? ["Your package is ready", `You can collect it from ${SHOP.address ? esc(SHOP.address) : "our shop"}.`]
    : o.way === "ride" ? ["Your package is packed", "It is waiting for the PickMe or Uber rider."] : ["Your package is packed", "It is waiting for the courier. You get the tracking number here."];
  return `<div class="trk"><ol>${list.map(([t, d], i) => `<li class="${i <= at ? "good" : i === at + 1 ? "wait" : ""}"${i === at + 1 ? ` aria-current="step"` : ""}><i>${i <= at ? TICK : i + 1}</i><span><b>${t}</b><small>${i <= at && d ? day(d) : i === at + 1 ? "Waiting" : ""}</small></span></li>`).join("")}</ol>
  <p class="ok"><b>${say[0]}.</b> ${say[1]}</p>${at === 0 && bank.length && o.items.length ? `<dl class="sums">${bank.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>` : ""}</div>`;
}

/* order history. The pictures of one order are shown together, like a group of photos in WhatsApp: at most 4, then +N */
const thing = i => byId[i.id] ? pic(byId[i.id]) : `<span class="no">?</span>`;
const mosaic = o => { const l = [...o.items.map(thing), ...o.asks.map(askPic)], n = l.length; return `<span class="mos m${Math.min(4, n)}" aria-hidden="true">${l.slice(0, 4).map((p, i) => `<i>${p}${i === 3 && n > 4 ? `<b>+${n - 3}</b>` : ""}</i>`).join("")}</span>`; };
const STATUS = {test: "Test order", new: "Received", confirmed: "Confirmed", paid: "Paid", sent: "Sent", done: "Done", cancelled: "Cancelled"};
const statusOf = o => o.status === "sent" ? {courier: "Sent by courier", ride: "Picked up by the rider", pickup: "Collected"}[o.way] || "Sent" : STATUS[o.status] || esc(o.status);
const parcel = o => o.status === "sent" && o.steps?.track ? `<small>${o.way === "ride" ? "Rider or vehicle" : "Tracking number"}: <b>${esc(o.steps.track)}</b>${o.steps.by ? ` (${esc(o.steps.by)})` : ""}</small>` : "";
function orderRow(o) {
  const on = o.no === openOrder, n = o.items.length + o.asks.length;
  return `<article class="ord${isOpen(o) ? " open" : ""}"><button type="button" class="oh" data-order="${o.no}" aria-expanded="${on}">${mosaic(o)}<span class="ot"><b>${o.no}</b><small>${day(o.date)} · ${plural(n, "item")}</small>${isOpen(o) ? "" : `<em class="tag">${statusOf(o)}</em>${parcel(o)}`}</span><strong>${orderTotal(o)}</strong><svg class="chev" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 7l6 6 6-6"/></svg></button>${isOpen(o) ? track(o) : ""}${on ? orderBody(o) : ""}</article>`;
}
const orderTotal = o => o.items.length ? rs(o.total) : "To be confirmed";
function orderBody(o) {
  const row = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`, w = WAYS[o.way] || ["Courier"];
  return `<div class="ob"><ul class="ol old">${o.items.map(i => `<li>${thing(i)}<div class="nn">${byId[i.id] ? `<a class="nm" href="#p/${i.id}">${esc(i.name)}</a>` : `<span class="nm">${esc(i.name)}</span>`}<small>${i.q} × ${rs(i.price)}</small></div><b class="lt">${rs(i.price * i.q)}</b></li>`).join("")}${o.asks.map(a => `<li>${askPic(a)}<div class="nn">${askName(a)}<small>${askSay(o.steps?.asks?.[a])[1]}</small></div></li>`).join("")}</ul>
  <dl class="sums">${row("Components price", rs(o.items.reduce((s, i) => s + i.price * i.q, 0)))}${row(o.way === "courier" ? "Courier fee" : w[0], o.way === "courier" ? (!o.items.length ? "To be confirmed" : o.fee ? rs(o.fee) : "Free") : o.way === "ride" ? "Pay the driver" : "Free")}<div class="all"><dt>Total price</dt><dd>${orderTotal(o)}</dd></div></dl>
  <dl class="sums">${row("Ordered on", day(o.date, true))}${row("Name", esc(o.name))}${row("Phone number", esc(o.phone))}${o.way === "pickup" ? "" : row("Address", esc(o.address))}${row("Payment", "Bank transfer")}${row("Package", w[0])}</dl>
  ${isOpen(o) ? `<p class="note">Do you want to change something? Call us on <a href="${$("tel").href}">${esc(SHOP.phone)}</a>.</p></div>` : `<div class="btns"><button class="pill solid" type="button" data-reorder="${o.no}">Reorder</button><button class="pill" type="button" data-editorder="${o.no}">Edit order</button></div><p class="note">Reorder buys the same things again. Edit order makes a new order that you can change first. This order stays as it is.</p></div>`}`;
}
async function loadOrders(quiet) {      // quiet: only look for news
  if (!login) return; const token = login;
  try { const l = (await api("orders", {})).orders; if (token !== login) return; if (quiet && JSON.stringify(l) === JSON.stringify(orders)) return; orders = l; ordersError = ""; }
  catch (e) { if (token !== login) return; if (e.status === 401) return signedOut(false); if (quiet) return; ordersError = e.message; }
  if ($("olist")) { drawOrders(); toOrders(); }
}

const news = () => { if (shown === "@account" && me && orders && !document.hidden) loadOrders(true); };
setInterval(() => { if (orders && orders.some(isOpen)) news(); }, 45e3);
document.addEventListener("visibilitychange", news);

/* "See my order" goes straight to that part of the page */
function toOrders() { if ((wantTopic === "orders" || wantTopic === "now") && orders && $("orders")) { const to = wantTopic === "now" && !$("now").hidden ? "now" : "orders"; wantTopic = null; $(to).scrollIntoView({behavior: "instant"}); } }

/* an old order as something to buy now: today's products and prices */
function again(o) {
  const items = {}, gone = [];
  for (const i of o.items) if (byId[i.id] && !isOut(byId[i.id])) items[i.id] = cap(i.id, i.q); else gone.push(i.name);
  return {items, asks: [...o.asks], gone};
}
/* puts a list in the cart. If other things are in the cart already, the customer decides about them. */
let mergeThen = null;
function toCart({items, asks}, then) {
  const put = keepOld => {
    if (!keepOld) cart = {items: {}, asks: []};
    for (const [id, q] of Object.entries(items)) add(id, q); asks.forEach(ask);
    draft.no = undefined; draft.done = undefined; keepDraft(); save(); then();
  };
  const n = Object.keys(cart.items).length + cart.asks.length;
  if (!n) return put(false);
  mergeThen = put;
  $("policy").innerHTML = `<div class="dt"><h2 id="hpol">Your cart is not empty</h2><p>There ${n === 1 ? "is 1 other item" : `are ${n} other items`} in your cart. What do you want to do?</p><button class="pill solid" type="button" data-merge="">Only this order</button><button class="pill" type="button" data-merge="keep">Add to my cart</button><button class="link" type="button" data-close>Cancel</button></div>`;
  $("policy").showModal();
}
const goTo = hash => { if (location.hash !== hash) history.pushState(null, "", hash); route(); };
const sayGone = l => l.length ? toast(`${l.join(", ")} ${l.length === 1 ? "is" : "are"} not available now`, 6000) : 0;

/* ---------- edit an old order as a new one: #edit/<order number> ---------- */
let edit = null;
try { edit = JSON.parse(sessionStorage.getItem("protolab-edit")); } catch {}
const keepEdit = () => { try { edit ? sessionStorage.setItem("protolab-edit", JSON.stringify(edit)) : sessionStorage.removeItem("protolab-edit"); } catch {} };
const editSum = () => Object.entries(edit.items).reduce((s, [id, q]) => s + (byId[id] ? byId[id].price * q : 0), 0);
function drawEdit() {
  const no = location.hash.slice(6);
  if (!me) { backTo = location.hash; return drawAccount(); }
  if (!edit || edit.no !== no) {
    const o = orders && orders.find(x => x.no === no);
    if (o) { const a = again(o); edit = {no, items: a.items, asks: a.asks}; keepEdit(); sayGone(a.gone); }
    else {
      $("product").innerHTML = `${crumbs("Edit order", `<a href="#account">My Account</a>`)}<div class="co"><section class="card"><h1 id="pn" tabindex="-1">Edit order</h1><p class="sub">${ordersError ? esc(ordersError) : orders ? "We cannot find this order in your account." : "Loading your order..."}</p></section></div>`;
      if (!orders && !ordersError) loadOrders().then(() => { if (shown === "@edit" && me) drawEdit(); });
      return;
    }
  }
  const n = Object.keys(edit.items).length + edit.asks.length;
  $("product").innerHTML = `${crumbs("Edit order", `<a href="#account" data-totopic="orders">My Account</a>`)}<div class="co"><section class="card"><h1 id="pn" tabindex="-1">Edit order</h1><p class="sub">This makes a new order with today's prices. Your old order ${no} stays as it is.</p>
  <ul class="ol">${lines(edit.items, edit.asks, "e")}</ul>${n ? `<dl class="sums"><div class="all"><dt>Components price</dt><dd id="esum">${rs(editSum())}</dd></div></dl>` : `<p class="sub">Nothing is left in this order. Add some components.</p>`}
  <div class="btns wide"><button class="pill" type="button" data-emore>+ Add more components</button>${n ? `<button class="pill solid" type="button" data-echeckout>Continue to checkout</button>` : ""}</div></section></div>`;
}

/* clicks in My Account and Edit order */
async function meDo(act, data, el, done) {
  if (el) el.disabled = true;
  try { me = (await api(act, data)).me; keepLogin(); drawWho(); drawCart(); done(); }
  catch (x) { if (el) el.disabled = false; if (x.status === 401) { signedOut(false); fail("Please sign in again."); } else toast(x.message, 5000); }
}
const told = text => { drawMine(); const e = $("saved"); if (e) { e.innerHTML = `${TICK}<span>${text}</span>`; e.hidden = false; e.scrollIntoView({block: "nearest"}); } };
$("product").addEventListener("click", e => {
  const link = e.target.closest("[data-totopic]"); if (link) { wantTopic = link.dataset.totopic; return; }
  const el = e.target.closest("button"); if (!el) return; const d = el.dataset, find1 = no => orders.find(o => o.no === no);
  const redraw = q => { fitTopics(); const f = q && $("product").querySelector(q); if (f) f.focus(); };
  if (d.topic) { openTopic(topic === d.topic ? null : d.topic); el.scrollIntoView({block: "nearest"}); }
  else if ("medit" in d) { editMe = true; redraw("#name"); }
  else if ("mcancel" in d) { editMe = false; redraw("[data-medit]"); }
  else if ("anew" in d) { editAddr = "new"; redraw("#address"); }
  else if (d.aedit) { editAddr = +d.aedit; redraw("#address"); }
  else if ("acancel" in d) { editAddr = null; redraw("[data-anew]"); }
  else if (d.amain) meDo("address-main", {id: +d.amain}, el, () => told("Your main address is changed."));
  else if (d.adel) { if (el.dataset.sure) meDo("address-remove", {id: +d.adel}, el, () => { editAddr = null; told("The address is removed."); }); else { el.dataset.sure = "1"; el.textContent = "Press again to remove"; } }
  else if ("again" in d) { ordersError = ""; drawOrders(); loadOrders(); }
  else if (d.order) { openOrder = openOrder === d.order ? null : d.order; drawOrders(); const b = $("product").querySelector(`[data-order="${d.order}"]`); b.focus({preventScroll: true}); b.scrollIntoView({block: "nearest"}); }
  else if (d.reorder) { const a = again(find1(d.reorder)); if (!Object.keys(a.items).length && !a.asks.length) return toast("These products are not available now", 5000); draft.way = find1(d.reorder).way; toCart(a, () => { goTo("#checkout"); sayGone(a.gone); }); }
  else if (d.editorder) { edit = null; goTo("#edit/" + d.editorder); }
  else if (d.eq) { const id = d.id; stepQty(edit.items, id, +d.eq); keepEdit(); drawEdit(); ($("product").querySelector(`[data-id="${id}"][data-eq="${d.eq}"]`) || $("pn")).focus({preventScroll: true}); }
  else if (d.eremove) { delete edit.items[d.eremove]; keepEdit(); drawEdit(); $("pn").focus({preventScroll: true}); }
  else if (d.eunask) { edit.asks.splice(+d.eunask, 1); keepEdit(); drawEdit(); $("pn").focus({preventScroll: true}); }
  else if ("emore" in d) toCart(edit, () => { edit = null; keepEdit(); freshHome(); setCart(true, true); toast("Your order is in the cart. Add more components, then press Checkout", 5000); });
  else if ("echeckout" in d) toCart(edit, () => { edit = null; keepEdit(); goTo("#checkout"); });
});
$("policy").addEventListener("click", e => { const b = e.target.closest("[data-merge]"); if (b) { $("policy").close(); const f = mergeThen; mergeThen = null; f(!!b.dataset.merge); } });
$("product").addEventListener("input", e => { const id = e.target.dataset.ecq, n = Math.round(+e.target.value); if (id && n >= 1) { edit.items[id] = cap(id, n); keepEdit(); $("esum").textContent = rs(editSum()); e.target.closest("li").querySelector(".lt").textContent = rs(byId[id].price * edit.items[id]); } });
$("product").addEventListener("change", e => { const id = e.target.dataset.ecq; if (!id) return; if (+e.target.value > edit.items[id]) toast(onlyText(id)); e.target.value = edit.items[id]; });
function fail(text, box = "err") { const e = $(box); if (e) { e.textContent = text; e.hidden = !text; if (text) e.scrollIntoView({block: "nearest"}); } }

/* what the server can do now: the Google button appears only when it is set up */
async function ready(m) {
  if (!SHOP.accounts) return fail("Customer accounts are not open yet. You can order without one: fill the cart and send it to us.");
  try { server = server || await api("config"); } catch (e) { return fail(e.message); }
  if (m === "forgot" && !server.reset) { fail(`We cannot send emails yet. Call us on ${SHOP.phone} and we will help you.`); $("accForm").hidden = true; }
  if (!server.google || !$("gbox")) return;
  if (!window.google?.accounts) {
    const ok = await new Promise(done => { const s = document.createElement("script"); s.src = "https://accounts.google.com/gsi/client"; s.onload = () => done(true); s.onerror = () => done(false); document.head.append(s); });
    if (!ok) return;
  }
  if (!$("gbox")) return;
  google.accounts.id.initialize({client_id: server.google, callback: async r => { try { enter(await api("google", {credential: r.credential})); } catch (e) { fail(e.message); } }});
  $("gbox").hidden = false; google.accounts.id.renderButton($("gbtn"), {theme: "outline", size: "large", shape: "pill", text: "continue_with", width: Math.min(380, $("gbox").clientWidth)});
}
function enter(d) {
  mode = "in"; signedIn(d); toast(`Welcome, ${me.name.split(" ")[0]}`);
  if (location.hash.startsWith("#reset/")) history.replaceState(null, "", "#account");
  if (backTo) { const to = backTo; backTo = ""; if (isNew) toast("Your account is ready. You are signed in", 5000); if (location.hash === to) route1(); else location.hash = to; return; }
  if (shown === "@account") { drawAccount(); scrollTo({top: 0, behavior: "instant"}); $("pn").focus({preventScroll: true}); }
}
$("product").addEventListener("submit", async e => {
  e.preventDefault(); const f = e.target, v = Object.fromEntries(new FormData(f)), b = f.querySelector("[type=submit]"), box = {passForm: "err2", delForm: "err3", addrForm: "err4"}[f.id] || "err";
  if (b.disabled) return; b.disabled = true; fail("", box);
  try {
    if (f.id === "accForm") {
      const m = f.dataset.mode;
      if (m === "in") enter(await api("login", v));
      else if (m === "up") { const d = await api("signup", v); isNew = true; enter(d); }
      else if (m === "reset") enter(await api("reset", {...v, token: location.hash.slice(7)}));
      else { await api("forgot", v); f.outerHTML = `<p class="ok">If there is an account for ${esc(v.email)}, the link is on its way. Check the spam folder too. It works for 30 minutes.</p>`; }
    } else if (f.id === "detForm") { me = (await api("details", v)).me; keepLogin(); drawWho(); drawCart(); editMe = false; told("Your name and phone number are saved."); }
    else if (f.id === "addrForm") { me = (await api("address", {...v, ...(f.dataset.id ? {id: +f.dataset.id} : {})})).me; keepLogin(); drawCart(); editAddr = null; told("Your address is saved."); }
    else if (f.id === "orderForm") await placeOrder(v);
    else if (f.id === "passForm") { const d = await api("password", v); login = d.token; me = d.me; keepLogin(); topic = null; drawMine(); toast("Your new password is saved", 4000); }
    else if (f.id === "delForm") { await api("delete", {password: v.delpass || ""}); mode = "in"; signedOut(true); toast("Your account is deleted", 4000); }
  } catch (x) { if (x.status === 401 && login) { signedOut(false); fail("Please sign in again."); } else fail(x.message, box); }
  b.disabled = false;
});
document.addEventListener("click", async e => {
  const el = e.target.closest("button"); if (!el) return; const d = el.dataset;
  if (d.fav) { favs.has(d.fav) ? favs.delete(d.fav) : favs.add(d.fav); storeFavs(); syncSoon(); toast(favs.has(d.fav) ? byId[d.fav].name + " saved to your favourites" : "Removed from your favourites"); drawHearts(); }
  else if (d.mode && el.type === "button") { mode = d.mode; if (location.hash.startsWith("#reset/")) history.replaceState(null, "", "#account"); const typed = $("email")?.value; drawAccount(); if (typed && $("email")) $("email").value = typed; $("pn").focus({preventScroll: true}); }
  else if (d.peekpass) { const i = $(d.peekpass), on = i.type === "password"; i.type = on ? "text" : "password"; el.setAttribute("aria-pressed", on); }
  else if ("signout" in d) { el.disabled = true; await sync(); try { await api("logout", {}); } catch {} mode = "in"; signedOut(true); toast("You are signed out"); scrollTo({top: 0}); }
});

/* ---------- checkout: #checkout (check the order), #checkout/details (address, payment, delivery), #checkout/placed ---------- */
/* What the customer typed stays in this browser tab only, so a reload does not lose it. */
let draft = {};
try { draft = JSON.parse(sessionStorage.getItem("protolab-order")) || {}; } catch {}
const keepDraft = () => { try { sessionStorage.setItem("protolab-order", JSON.stringify(draft)); } catch {} };
const isCheckout = () => (shown || "").startsWith("@checkout");
const hasOrder = () => Object.keys(cart.items).length + cart.asks.length > 0;
const WAYS = {
  courier: ["Courier", "We send the package to your address."],
  ride: ["PickMe or Uber", "You pay the ride price to the driver. It is not in this total."],
  pickup: ["Store pickup", "Collect it yourself from our shop."]
};
const way = () => WAYS[draft.way] ? draft.way : "courier";
const fee = (w = way()) => w !== "courier" || !Object.keys(cart.items).length || sum() >= SHOP.freeDelivery ? 0 : SHOP.courier;
const totalText = () => Object.keys(cart.items).length ? rs(sum() + fee()) : "To be confirmed";   // only requests in the cart: no price yet
const feeText = w => w === "courier" ? (!Object.keys(cart.items).length ? "To be confirmed" : fee(w) ? rs(fee(w)) : "Free") : w === "ride" ? "Pay the driver" : "Free";
const val = k => draft[k] ?? (me && me[k]) ?? "";
const hasSaved = () => addrs().length > 0, useSaved = () => hasSaved() && draft.addr !== "new";
const chosen = () => addrs().find(a => String(a.id) === String(draft.addr)) || addrs()[0];
const place = () => oneLineAddr(useSaved() ? chosen() : {address: draft.address, city: draft.city, postal: draft.postal});
function newNumber() {
  const d = new Date(), two = n => String(n).padStart(2, "0");
  return `PL-${two(d.getFullYear() % 100)}${two(d.getMonth() + 1)}${two(d.getDate())}-${1000 + crypto.getRandomValues(new Uint32Array(1))[0] % 9000}`;
}
const steps = n => `<ol class="steps">${["Check order", "Address and payment", "Place order"].map((t, i) => `<li${i === n ? ` aria-current="step"` : i < n ? ` class="done"` : ""}><i>${i < n ? TICK : i + 1}</i><span>${t}</span></li>`).join("")}</ol>`;
const sums = () => `<dl class="sums"><div><dt>Components price</dt><dd>${rs(sum())}</dd></div><div><dt>${way() === "courier" ? "Courier fee" : WAYS[way()][0]}</dt><dd>${feeText(way())}</dd></div>
  ${cart.asks.length ? `<div><dt>${plural(cart.asks.length, "request")}</dt><dd>Price to be confirmed</dd></div>` : ""}<div class="all"><dt>Total price</dt><dd>${totalText()}</dd></div></dl>`;
const trial = SHOP.preview ? `<p class="trial">Test site. Prices are samples. We tell you the real price before you pay.</p>` : "";

function drawCheckout() {
  if (shown === "@checkout/placed" && draft.done) return drawPlaced();
  if (shown === "@checkout" || !hasOrder() || tooMany()) return drawCheck();
  if (!draft.no) { draft.no = newNumber(); keepDraft(); }
  drawDetails();
}
/* the rows of an order that can be changed. k: "" works on the cart, "e" on the order being edited */
const lines = (items, asks, k = "") => `${Object.entries(items).map(([id, q]) => { const p = byId[id]; if (!p) return ""; const n = esc(p.name); return `<li>${cartPic(p)}<div class="nn"><a class="nm" href="#p/${id}">${n}</a><small>${rs(p.price)} each</small>${lineStock(id, q)}</div>
    <div class="qty"><button type="button" data-${k}q="-1" data-id="${id}" aria-label="One less ${n}">−</button><input type="number" min="1" max="9999" value="${q}" data-${k}cq="${id}" aria-label="Quantity of ${n}"><button type="button" data-${k}q="1" data-id="${id}" aria-label="One more ${n}">+</button></div>
    <b class="lt">${rs(p.price * q)}</b><button class="x" type="button" data-${k}remove="${id}" aria-label="Remove ${n}">${X}</button></li>`; }).join("")}
    ${asks.map((a, i) => `<li class="req">${askPic(a)}<div class="nn">${askName(a)}<small>Request, price to be confirmed</small></div><button class="x" type="button" data-${k}unask="${i}" aria-label="Remove request ${esc(a)}">${X}</button></li>`).join("")}`;
function drawCheck() {
  if (!hasOrder()) { $("product").innerHTML = `${crumbs("Checkout")}<div class="co"><section class="card"><h1 id="pn" tabindex="-1">Your cart is empty</h1><p class="sub">Add some components first, then come back to check out.</p><a class="pill solid" href="#top" data-home>Go to the shop</a></section></div>`; return; }
  $("product").innerHTML = `${crumbs("Checkout")}<div class="co">${steps(0)}<section class="card"><h1 id="pn" tabindex="-1">Check your order</h1><p class="sub">${plural(Object.keys(cart.items).length + cart.asks.length, "item")} in your cart. You can still change them here.</p>
  <ul class="ol">${lines(cart.items, cart.asks)}</ul>
  <div id="sums">${sums()}</div><p class="sub" id="left">${leftText()}</p>${tooMany() ? `<p class="err">We do not have enough of the items marked in red. Remove them or lower the quantity, then you can continue.</p>` : `<a class="pill solid big1" href="#checkout/details">Confirm order</a>`}${trial}</section></div>`;
}
const toFree = () => SHOP.courier ? SHOP.freeDelivery - sum() : 0;      // 0 or less: the courier is free
const leftText = () => { const left = toFree(); return way() !== "courier" ? "" : left > 0 ? `Add ${rs(left)} more for free delivery.` : "This order gets free delivery."; };
const facts = () => { const row = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`, none = `<em>Not added yet</em>`;
  return row("Order number", `<b>${draft.no}</b>`) + row("Total price", `<b>${totalText()}</b>`) + row("Name", esc(val("name").trim()) || none) + row("Phone number", esc(val("phone").trim()) || none)
    + row(way() === "pickup" ? "Delivery" : "Address", way() === "pickup" ? "Store pickup" : esc(place()) || none); };
function drawDetails() {
  const opt = (name, value, on, title, text, side = "") => `<label class="opt"><input type="radio" name="${name}" value="${value}"${on ? " checked" : ""}><span><b>${title}</b><small>${text}</small></span>${side ? `<em>${side}</em>` : ""}</label>`;
  $("product").innerHTML = `${crumbs("Address and payment", `<a href="#checkout">Checkout</a>`)}<div class="co">${steps(1)}
  <section class="panel facts" aria-labelledby="pn"><h1 id="pn" tabindex="-1">Your order</h1><dl id="facts">${facts()}</dl></section>
  <form id="orderForm">
  <section class="card"><h2>1. Your address</h2>${me ? `<p class="sub">Signed in as ${esc(me.email)}</p>` : `<p class="sub">Have an account? <button class="link" type="button" data-coin>Sign in</button> and we fill this for you. You can also order without one.</p>`}
    <div class="two2">${field("name", "Name", `autocomplete="name" maxlength="80" required`, val("name"))}${field("phone", "Phone number", `type="tel" autocomplete="tel" maxlength="30" required`, val("phone"))}</div>
    <div id="addrBox">${hasSaved() ? `<div class="opts" role="radiogroup" aria-label="Delivery address">${addrs().map(a => opt("addr", a.id, useSaved() && a === chosen(), a.main ? "Main address" : "Saved address", esc(oneLineAddr(a)))).join("")}${opt("addr", "new", !useSaved(), "Another address", "Send this order to a different place.")}</div>` : ""}
    <div class="two2" id="newAddr">${field("address", "Delivery address", `autocomplete="street-address" maxlength="300"`, draft.address ?? "")}${field("city", "City", `autocomplete="address-level2" maxlength="80"`, draft.city ?? "")}${field("postal", "Postal code", `autocomplete="postal-code" inputmode="numeric" maxlength="12"`, draft.postal ?? "")}</div>
    ${me ? `<label class="tick" id="saveBox"><input type="checkbox" name="save"${hasSaved() ? "" : " checked"}> Save this address to my account</label>` : ""}</div></section>
  <section class="card"><h2>2. Payment</h2><div class="opts">${opt("pay", "bank", true, "Bank transfer", "Send the total price to our bank account.")}</div>
    <dl class="bank" id="bank"></dl>
    <p class="note">Write your order number as the reference. Please pay only after we confirm your order.</p></section>
  <section class="card"><h2>3. How do you want to get the package?</h2><div class="opts" role="radiogroup" aria-label="How to get the package">${Object.entries(WAYS).map(([k, [t, x]]) => opt("way", k, k === way(), t, k === "pickup" && SHOP.address ? `Collect it from ${esc(SHOP.address)}.` : x, feeText(k))).join("")}</div></section>
  <section class="card"><div id="sums">${sums()}</div><p class="err" id="err" role="alert" hidden></p><button class="pill solid big1" type="submit">Place order</button>${trial}</section></form></div>`;
  fitDetails();
}
/* which address boxes are needed, and the numbers that follow the choices */
function fitDetails() {
  const pick = way() === "pickup", typed = !pick && !useSaved();
  $("addrBox").hidden = pick; $("newAddr").hidden = !typed; if ($("saveBox")) $("saveBox").hidden = !typed;
  $("address").required = $("city").required = typed;
  $("facts").innerHTML = facts(); $("sums").innerHTML = sums();
  $("bank").innerHTML = bankRows().map(([k, v]) => `<div><dt>${k}</dt><dd>${v ? esc(v) : "<em>Will be added soon</em>"}</dd></div>`).join("") + `<div><dt>Reference</dt><dd>${draft.no}</dd></div>`;
}
/* The order is on the server now, where the ERP of the shop shows it. */
function drawPlaced() {
  const o = draft.done, row = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`, call = `<a href="${$("tel").href}">${esc(SHOP.phone)}</a>`;
  $("product").innerHTML = `${crumbs("Place order", `<a href="#checkout">Checkout</a>`)}<div class="co">${steps(2)}<section class="card"><h1 id="pn" tabindex="-1">We got your order</h1>
  <p class="ok">We check it and call you on ${esc(o.phone)}. <b>Please pay only after we confirm.</b>${SHOP.preview ? " This is still a test site and the prices are samples, so we tell you the real price first." : ""} Questions? Call us on ${call}.</p>
  <dl class="sums plain">${row("Order number", o.no)}${row("Total price", orderTotal(o))}${row("Name", esc(o.name))}${row("Phone number", esc(o.phone))}${o.way === "pickup" ? "" : row("Address", esc(o.address))}${row("Payment", "Bank transfer")}${row("Package", WAYS[o.way][0])}</dl>
  ${me ? "" : `<p class="note">Please keep the order number. With an account, your orders are also kept in My Account.</p>`}
  <p class="two3">${me ? `<a class="pill" href="#account" data-totopic="now">See my order</a>` : ""}<a class="pill solid" href="#top" data-home>Back to the shop</a></p></section></div>`;
}
$("product").addEventListener("input", e => {
  const t = e.target, id = t.dataset.cq, n = Math.round(+t.value);
  if (id && n >= 1) { cart.items[id] = cap(id, n); keep(); $("sums").innerHTML = sums(); $("left").textContent = leftText(); t.closest("li").querySelector(".lt").textContent = rs(byId[id].price * cart.items[id]); }
  if (!t.closest("#orderForm") || !t.name || t.name === "save" || t.name === "pay") return;
  draft[t.name] = t.value; keepDraft(); fitDetails();
});
$("product").addEventListener("change", e => { const id = e.target.dataset.cq; if (id) { if (+e.target.value > cart.items[id]) toast(onlyText(id)); e.target.value = cart.items[id]; drawCart(false); if (!tooMany() && $("product").querySelector(".bad")) drawCheck(); } });
async function placeOrder(v) {
  if (!hasOrder() || tooMany()) { goTo("#checkout"); return; }
  if (!v.name.trim()) { $("name").focus(); throw new Error("Please write your name."); }
  if (v.phone.replace(/\D/g, "").length < 9) { $("phone").focus(); throw new Error("Please check the phone number. We call you on it about the order."); }
  if ($("address").required && !place()) { $("address").focus(); throw new Error("Please write the delivery address."); }
  if (me && !me.phone) try { me = (await api("details", {name: me.name, phone: v.phone})).me; } catch {}   // the order matters more than saving these
  if (me && v.save && $("address").required) try {
    const had = addrs().map(a => a.id); me = (await api("address", {address: v.address, city: v.city, postal: v.postal})).me;
    draft.addr = addrs().find(a => !had.includes(a.id)).id; delete draft.address; delete draft.city; delete draft.postal;
  } catch {}
  if (!SHOP.accounts) throw new Error(`Online orders are not open yet. Please call us on ${SHOP.phone}.`);
  keepLogin(); drawWho();
  let order;
  try { ({order} = await api(me ? "order" : "guest-order", {no: draft.no, items: Object.entries(cart.items).map(([id, q]) => ({id, name: byId[id].name, price: byId[id].price, q})), asks: cart.asks, fee: fee(), way: way(), name: v.name, phone: v.phone, address: way() === "pickup" ? "" : place()})); }
  catch (x) {
    keepDraft();
    if (x.status === 409) { await getShop(); goTo("#checkout"); drawCheck(); toast(x.message, 8000); return; }   // a price or the stock changed a moment ago
    drawDetails(); throw x.status ? x : new Error(`We cannot reach the shop right now, so your order was not sent. Please try again, or call us on ${SHOP.phone}.`);
  }
  toast("", 0); draft = {done: order}; keepDraft(); orders = orders && [order, ...orders.filter(o => o.no !== order.no)];
  goTo("#checkout/placed"); cart = {items: {}, asks: []}; save();
}
document.addEventListener("click", e => { if (e.target.closest("[data-coin]")) { backTo = "#checkout/details"; mode = "in"; location.hash = "#account"; } });

/* ---------- shared clicks ---------- */
document.addEventListener("click", async e => {
  if (e.target.matches("dialog")) return e.target === quick ? closeQuick() : e.target.close();
  const el = e.target.closest("button"); if (!el) return;
  const d = el.dataset;
  if (d.quick) openQuick(d.quick);
  else if (d.pq) { const v = (Math.round(+$("pq").value) || 1) + +d.pq; if (v > most(shown)) toast(onlyText(shown)); $("pq").value = cap(shown, v); }
  else if (d.addmany) { const n = +$("pq").value, all = add(d.addmany, n); save(); toast(all ? `${n} × ${byId[d.addmany].name} added to cart` : onlyText(d.addmany), cartOpen() && all ? 0 : 2400); if (cartOpen() && cart.items[d.addmany]) flash(d.addmany); }
  else if (d.add) { const all = add(d.add); save(); closeQuick(); toast(all ? byId[d.add].name + " added to cart" : onlyText(d.add), cartOpen() && all ? 0 : 2400); if (cartOpen() && cart.items[d.add]) flash(d.add); }
  else if (d.tab) show({tab: d.tab});
  else if ("ask" in d) { ask(d.ask); save(); toast("Request added to your cart. Place the order to send it to us", 5000); }
  else if (d.bdel) { const y = $("bomBox").scrollTop; bom.splice(+d.bdel, 1); if (bom.length) { drawBom(); $("hr").focus({preventScroll: true}); $("bomBox").scrollTop = y; } else $("bomBox").close(); }
  else if ("closebom" in d) { bom = []; $("result").hidden = true; $("bomText").focus({preventScroll: true}); }
  else if ("openbom" in d) { drawBom(); $("bomBox").showModal(); }
  else if ("morebom" in d) confirmBom(true);
  else if ("confirmbom" in d) confirmBom();
  else if (d.q) {
    const box = el.closest("#cart") || $("product");
    stepQty(cart.items, d.id, +d.q);
    save(); (box.querySelector(`[data-id="${d.id}"][data-q="${d.q}"]`) || (box.id === "cart" ? $("hc") : $("pn"))).focus();
  }
  else if (d.remove) { const h = el.closest("#cart") ? "hc" : "pn"; delete cart.items[d.remove]; save(); $(h).focus(); }
  else if (d.unask) { const h = el.closest("#cart") ? "hc" : "pn"; cart.asks.splice(+d.unask, 1); save(); $(h).focus(); }
  else if ("closecart" in d) setCart(false, true);
  else if (d.go === "openCart") setCart(true, true);
  else if (d.go) $(d.go).click();
  else if (d.policy) { const [t, l] = POLICIES[d.policy]; $("policy").innerHTML = `<div class="dt"><h2 id="hpol">${t}</h2><ul>${l.map(x => `<li>${x}</li>`).join("")}</ul>${SHOP.preview ? "<small>Draft text for the test site.</small>" : ""}<button class="pill solid" type="button" data-close>OK</button></div>`; $("policy").showModal(); }
  else if ("close" in d) { if (el.closest("#detail")) closeQuick(); else el.closest("dialog").close(); }
});

/* ---------- footer ---------- */
const ICON = {
  facebook: ["Facebook", `<path d="M14 8.500h2.500V5H14c-2.500 0-4 1.600-4 4v2H7.500v3.500H10V22h3.500v-7.500h2.700l.6-3.500h-3.300V9.300c0-.5.200-.8.500-.8z" fill="currentColor" stroke="none"/>`],
  instagram: ["Instagram", `<rect x="3.500" y="3.500" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17" cy="7" r=".6" fill="currentColor"/>`],
  youtube: ["YouTube", `<rect x="2" y="5" width="20" height="14" rx="4.500" fill="currentColor" stroke="none"/><path d="M10 9l5 3-5 3z" fill="#17634a" stroke="none"/>`],
  x: ["X", `<path d="M4.500 4h3.800l11.200 16h-3.800zM19 4l-6.300 7M5 20l6.300-7"/>`]
};
const mapLink = SHOP.map ? `<a href="${esc(SHOP.map)}" target="_blank" rel="noopener">Open in Google Maps</a>` : "";
function drawInfo() {      // the numbers of the shop at the top and in the footer
  $("mail").href = "mailto:" + SHOP.email; $("mail").querySelector("span").textContent = SHOP.email;
  $("tel").href = "tel:" + SHOP.phone.replace(/[^\d+]/g, ""); $("tel").querySelector("span").textContent = SHOP.phone;
  $("free").textContent = rs(SHOP.freeDelivery);
  $("contact").innerHTML = `<div class="cols">
  <section><h2>Contact Details</h2><dl><div><dt>Phone</dt><dd><a href="${$("tel").href}">${esc(SHOP.phone)}</a></dd></div><div><dt>Email</dt><dd><a href="${$("mail").href}">${esc(SHOP.email)}</a></dd></div></dl>
    <h3>Business Hours</h3><dl>${SHOP.days.map(([d, h]) => `<div><dt>${d}</dt><dd>${h}</dd></div>`).join("")}</dl>
    <p class="social">${Object.entries(ICON).filter(([k]) => SHOP.social[k] || SHOP.preview).map(([k, [name, d]]) => { const i = `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`; return SHOP.social[k] ? `<a href="${esc(SHOP.social[k])}" target="_blank" rel="noopener" aria-label="${name}">${i}</a>` : `<span title="${name} link not added yet">${i}</span>`; }).join("")}</p></section>
  <section><h2>Store Location</h2><p>${esc(SHOP.address || "Our shop address will be added here soon.")}</p>${mapLink}</section>
  <nav aria-label="Quick links"><h2>Quick Links</h2><a href="#shop">Shop</a><a href="#checkout">Checkout</a><button type="button" data-go="signIn">My Account</button><button type="button" data-policy="privacy">Privacy Policy</button><button type="button" data-policy="returns">Return Policy</button><button type="button" data-policy="terms">Terms and Conditions</button></nav></div>
  <div class="end"><p>© ${new Date().getFullYear()} ProtoLab. All rights reserved.${SHOP.preview ? "<small>Test site. Prices are samples. We confirm the real price before you pay.</small>" : ""}</p>
  ${SHOP.cards ? `<span class="pays"><svg viewBox="0 0 48 30" role="img" aria-label="Visa"><text x="24" y="21" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-style="italic" font-size="16.500" fill="#1a1f71" stroke="none">VISA</text></svg><svg viewBox="0 0 48 30" role="img" aria-label="Mastercard"><g stroke="none"><circle cx="18.500" cy="15" r="9.500" fill="#eb001b"/><circle cx="29.500" cy="15" r="9.500" fill="#f79e1b"/><path d="M24 7.250a9.500 9.500 0 0 1 0 15.500 9.500 9.500 0 0 1 0-15.500z" fill="#ff5f00"/></g></svg></span>` : ""}
  <a class="totop" href="#top" aria-label="Back to top"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 12.500l6-6 6 6"/></svg></a></div>`;
}
drawInfo();

/* ---------- the live products ---------- */
/* Something changed in the ERP: show it, without moving the page or losing what the customer is typing. */
function shopChanged(d, known) {
  const names = Object.fromEntries(PRODUCTS.map(p => [p.id, p.name])), gone = Object.keys(cart.items).filter(id => !d.items.some(i => i.id === id));
  setShop(d, known); closeQuick(); closeSugg();
  gone.forEach(id => delete cart.items[id]); favs = new Set([...favs].filter(id => byId[id]));
  if (edit) { for (const id in edit.items) if (!byId[id]) delete edit.items[id]; keepEdit(); }
  if (gone.length) toast(`${gone.map(id => names[id]).join(", ")} ${gone.length === 1 ? "is" : "are"} not in the shop any more`, 6000);
  matcher = null; if (bom.length) { bom = bom.map(b => ({...b, ids: b.ids.filter(id => byId[id])})).map(b => (b.kind !== "none" && !b.ids.length) || (b.pick && b.pick !== "ask" && !byId[b.pick]) ? {...b, kind: "none", pick: "ask", why: ""} : b); if ($("bomBox").open) { const y = $("bomBox").scrollTop; drawBom(); $("bomBox").scrollTop = y; } }
  drawInfo(); drawCats(); drawPopular(); drawGrid(); storeCart(); drawCart(false); storeFavs();
  const want = inHash();
  if (want !== shown) return route();
  if (catOf(shown)) drawCat(catOf(shown));
  else if (byId[shown]) { const q = $("pq") && $("pq").value; drawProduct(shown); if (q && $("pq")) $("pq").value = cap(shown, +q); }
  else if (shown === "@account" && me) { drawFavs(); drawOrders(); }
  else if (shown === "@edit" && me) drawEdit();
  else if ($("orderForm") && hasOrder() && !tooMany()) fitDetails();   // keeps what the customer typed
  else if (isCheckout()) drawCheckout();
}
let asking = false;
async function getShop() {
  if (!SHOP.accounts || asking) return; asking = true;
  try {
    const r = await fetch(SHOP.accounts + "/shop", {cache: "no-cache", signal: AbortSignal.timeout(30000)}), text = r.ok ? await r.text() : "", d = JSON.parse(text);
    if (!Array.isArray(d.items) || !d.items.length) throw 0;
    const same = text === shopText && PRODUCTS[0].stock !== undefined; shopAt = Date.now(); live = true; shopText = text;
    try { localStorage.setItem("protolab-shop", JSON.stringify({at: shopAt, text})); } catch {}
    if (!same) { shopChanged(d, true); syncSoon(); } else if (shown === "@wait") route();
  } catch {   // no connection: keep selling from the copy, but say nothing about the stock
    const first = !shopAt; shopAt = Date.now(); live = true;
    if (first || PRODUCTS[0].stock !== undefined) shopChanged(shopText ? JSON.parse(shopText) : COPY, false);
  }
  asking = false;
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - shopAt > 6e4) getShop(); });
drawCats(); drawGrid(); storeCart(); drawCart(); drawWho(); route(); sync(); getShop();
})();
