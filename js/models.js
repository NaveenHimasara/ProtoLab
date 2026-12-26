/* ProtoLab 3D parts. One unit is 10 mm, Y is up, each part stands on y = 0. Needs three.js (global THREE). */
const MODELS = (() => {
const T3 = THREE, cache = {};
const M = (c, r = .55, m = 0) => cache[c + r + m] ||= new T3.MeshStandardMaterial({color: new T3.Color(c).convertSRGBToLinear(), roughness: r, metalness: m});
const K = {blk: M("#17191c", .5), pin: M("#d8b04a", .3, .9), sil: M("#cfd4d9", .28, .9), wht: M("#f3f4f4", .5), gold: M("#caa03f", .35, .9), blue: M("#1259a8", .5), grn: M("#14703f", .5), dark: M("#24272b", .45)};
const add = (g, geo, m, x, y, z) => { const o = new T3.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
const B = (g, w, h, d, x, y, z, m) => add(g, new T3.BoxGeometry(w, h, d), m, x, y + h / 2, z);
const C = (g, r, h, x, y, z, m, ax = "y", r2 = r, seg = 40) => { const o = add(g, new T3.CylinderGeometry(r2, r, h, seg), m, x, y, z); if (ax === "x") o.rotation.z = -Math.PI / 2; else if (ax === "z") o.rotation.x = Math.PI / 2; else o.position.y += h / 2; return o; };
function shape(w, d, r) {
  const s = new T3.Shape(), a = w / 2, b = d / 2;
  s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.absarc(a - r, -b + r, r, -Math.PI / 2, 0); s.lineTo(a, b - r); s.absarc(a - r, b - r, r, 0, Math.PI / 2);
  s.lineTo(-a + r, b); s.absarc(-a + r, b - r, r, Math.PI / 2, Math.PI); s.lineTo(-a, -b + r); s.absarc(-a + r, -b + r, r, Math.PI, Math.PI * 1.5); return s;
}
/* rounded block with softened edges */
function R(g, w, h, d, x, y, z, m, r = .2, holes = [], bv = Math.min(.06, h / 4)) {
  const s = shape(w - bv * 2, d - bv * 2, Math.max(.01, r - bv));
  holes.forEach(([hx, hz, hr]) => { const p = new T3.Path(); p.absarc(hx, -hz, hr + bv, 0, Math.PI * 2, true); s.holes.push(p); });
  const geo = new T3.ExtrudeGeometry(s, {depth: h - bv * 2, bevelThickness: bv, bevelSize: bv, bevelSegments: 3, curveSegments: 14});
  geo.rotateX(-Math.PI / 2); geo.translate(0, bv, 0);
  return add(g, geo, m, x, y, z);
}
const PT = .16;
function pcb(g, w, d, c, holes = [], y = 0) { const o = R(g, w, PT, d, 0, y, 0, M(c, .42), .12, holes, .015); holes.forEach(([x, z, r]) => add(g, new T3.RingGeometry(r, r + .09, 24).rotateX(-Math.PI / 2), K.gold, x, y + PT + .004, z)); return o; }
/* printed text or drawing on a small plane */
function decal(g, w, h, draw, x, y, z, rot = "top", px = 90) {
  const c = document.createElement("canvas"); c.width = Math.round(w * px); c.height = Math.round(h * px);
  const k = c.getContext("2d"); k.scale(px, px); draw(k, w, h);
  const t = new T3.CanvasTexture(c); t.encoding = T3.sRGBEncoding; t.anisotropy = 8;
  const o = new T3.Mesh(new T3.PlaneGeometry(w, h), new T3.MeshStandardMaterial({map: t, transparent: true, roughness: .6, polygonOffset: true, polygonOffsetFactor: -2}));
  if (rot === "top") o.rotation.x = -Math.PI / 2; else if (rot === "right") o.rotation.y = Math.PI / 2;
  o.position.set(x, y, z); o.receiveShadow = true; g.add(o); return o;
}
const txt = (t, size, col = "#fff", weight = 700) => (k, w, h) => { k.fillStyle = col; k.font = `${weight} ${size}px Arial`; k.textAlign = "center"; k.textBaseline = "middle"; k.fillText(t, w / 2, h / 2); };
const TXT = (g, t, size, x, y, z, col, rot) => decal(g, size * t.length * .75 + .2, size * 1.4, txt(t, size, col), x, y, z, rot);
/* pin rows along x */
function pins(g, n, x, y, z, {down = 0, up = 0, p = .254, body = 1} = {}) {
  if (body) B(g, n * p, .25, .25, x, down ? y - .25 : y, z, K.blk);
  const geo = new T3.BoxGeometry(.064, down + up + .3, .064), im = new T3.InstancedMesh(geo, K.pin, n), m = new T3.Matrix4();
  for (let i = 0; i < n; i++) im.setMatrixAt(i, m.makeTranslation(x + (i - (n - 1) / 2) * p, y + (up - down) / 2, z));
  im.castShadow = true; g.add(im);
}
function socket(g, n, x, y, z, h = .85) {
  B(g, n * .254, h, .25, x, y, z, K.blk);
  decal(g, n * .254, .25, (k) => { for (let i = 0; i < n; i++) { k.fillStyle = "#6b6f74"; k.fillRect(i * .254 + .06, .06, .134, .134); k.fillStyle = "#050505"; k.fillRect(i * .254 + .085, .085, .084, .084); } }, x, y + h + .003, z);
}
const pads = (g, n, x, y, z, p = .254) => decal(g, n * p, .25, k => { for (let i = 0; i < n; i++) { k.fillStyle = "#d9b24c"; k.beginPath(); k.arc((i + .5) * p, .125, .095, 0, 7); k.fill(); k.fillStyle = "#1a1a1a"; k.beginPath(); k.arc((i + .5) * p, .125, .045, 0, 7); k.fill(); } }, x, y + .004, z);
function ic(g, w, d, x, y, z, legs = 0, h = .16, t = "") {
  B(g, w, h, d, x, y + .02, z, K.blk);
  for (let i = 0; i < legs; i++) for (const s of [-1, 1]) B(g, .05, .07, .12, x + (i - (legs - 1) / 2) * w / legs, y, z + s * (d / 2 + .04), K.sil);
  if (t) TXT(g, t, Math.min(.16, w / t.length * 1.2), x, y + h + .025, z, "#aab0b6");
}
const smd = (g, x, y, z, c = "#b99b6b", r = 0) => { const o = B(g, .2, .08, .11, x, y, z, M(c, .6)); o.rotation.y = r; };
const can = (g, r, h, x, y, z) => { C(g, r, h, x, y, z, K.sil); B(g, r * 2.1, .08, r * 2.1, x, y, z, K.blk); add(g, new T3.CircleGeometry(r * .92, 30, 0, Math.PI * .7).rotateX(-Math.PI / 2), K.blk, x, y + h + .004, z); };
const usb = (g, w, h, d, x, y, z) => { R(g, w, h, d, x, y, z, K.sil, .06, [], .02); B(g, .02, h * .6, d * .75, x - w / 2 - .002, y + h * .2, z, K.blk); };
const wire = (g, pts, m, r = .07) => add(g, new T3.TubeGeometry(new T3.CatmullRomCurve3(pts.map(p => new T3.Vector3(...p))), 50, r, 10), m, 0, 0, 0);
const led = (g, x, y, z, c) => B(g, .16, .08, .1, x, y, z, M(c, .3));
const btn = (g, x, y, z) => { B(g, .35, .15, .3, x, y, z, K.sil); C(g, .08, .08, x, y + .15, z, K.wht); };
function term(g, n, x, y, z, m = K.blue, p = .5, face = 1) {
  B(g, n * p, .8, .75, x, y, z, m);
  for (let i = 0; i < n; i++) { const X = x + (i - (n - 1) / 2) * p; C(g, .16, .03, X, y + .79, z, K.sil); B(g, .26, .02, .045, X, y + .815, z, K.dark); B(g, .28, .3, .02, X, y + .12, z + face * .375, K.dark); }
}
const spin = (g, f) => { const s = new T3.Group(); f(s); g.add(s); return s; };

const A = {
uno(g) {
  pcb(g, 6.86, 5.34, "#0b5f86", [[-2, -2.4, .16], [-1.9, 2.4, .16], [3.15, -.9, .16], [3.15, 1.9, .16]]);
  const y = PT; usb(g, 1.6, 1.1, 1.2, -3.1, y, -1.3); R(g, 1.4, 1.1, .9, -2.9, y, 1.9, K.blk, .08); C(g, .32, .06, -3.61, y + .55, 1.9, K.dark, "x");
  socket(g, 10, -.35, y, -2.45); socket(g, 8, 2.15, y, -2.45); socket(g, 8, .05, y, 2.42); socket(g, 6, 2.2, y, 2.42);
  B(g, 3.5, .25, .95, 1.25, y, 1.25, K.blk); B(g, 3.5, .32, .7, 1.25, y + .22, 1.25, K.blk); TXT(g, "ATMEGA328P", .24, 1.25, y + .545, 1.25, "#9aa0a6");
  can(g, .32, .55, -1.55, y, 1.35); can(g, .32, .55, -1.55, y, 2.1); ic(g, .7, .7, -1.35, y, -1, 5); B(g, .9, .3, .38, -1.6, y, .2, K.sil);
  TXT(g, "UNO", .85, .9, y + .006, -.55); TXT(g, "R3", .4, 2.35, y + .006, -.45); pins(g, 3, 2.95, y, .3, {up: .6}); btn(g, -2.6, y, -2.3);
  led(g, -.6, y, -1.5, "#ffb020"); led(g, 2.7, y, -1.3, "#35d07f"); for (let i = 0; i < 6; i++) smd(g, -.6 + i * .35, y, .35, i % 2 ? "#2a2c2f" : "#b99b6b");
},
nano(g) {
  pcb(g, 4.5, 1.8, "#0b5f86", [], .85); const y = .85 + PT; pads(g, 15, .1, y, -.76); pads(g, 15, .1, y, .76); pins(g, 15, .1, .85, -.76, {down: .6}); pins(g, 15, .1, .85, .76, {down: .6});
  usb(g, .75, .4, .78, -2.05, y, 0); const q = ic(g, .7, .7, .2, y, 0, 6, .14); btn(g, 1, y, 0); for (let i = 0; i < 4; i++) led(g, 1.55, y, -.33 + i * .22, ["#ffb020", "#ff5a4a", "#35d07f", "#ffb020"][i]);
  smd(g, -.7, y, .3); smd(g, -.7, y, 0); smd(g, -.7, y, -.3); pins(g, 3, 2.02, y, 0, {up: .35, p: .2, body: 0});
},
esp32(g) {
  pcb(g, 5.15, 2.8, "#1b1d21", [[-2.4, -1.22, .1], [-2.4, 1.22, .1], [2.42, -1.22, .1], [2.42, 1.22, .1]], .85); const y = .85 + PT;
  pads(g, 15, 0, y, -1.24); pads(g, 15, 0, y, 1.24); pins(g, 15, 0, .85, -1.24, {down: .6}); pins(g, 15, 0, .85, 1.24, {down: .6});
  B(g, 2.55, .1, 1.8, 1.25, y, 0, M("#111316", .5)); R(g, 1.75, .24, 1.6, .95, y + .1, 0, K.sil, .08, [], .03); TXT(g, "ESP32", .32, .95, y + .346, -.2, "#3c4248"); TXT(g, "Wi-Fi + BT", .17, .95, y + .346, .25, "#5c636a");
  decal(g, .62, 1.6, k => { k.strokeStyle = "#d9b24c"; k.lineWidth = .09; k.beginPath(); k.moveTo(.1, .1); for (let i = 0; i < 4; i++) { k.lineTo(.5, .1 + i * .36); k.lineTo(.5, .28 + i * .36); k.lineTo(.15, .28 + i * .36); k.lineTo(.15, .46 + i * .36); } k.stroke(); }, 2.18, y + .106, 0);
  usb(g, .6, .3, .8, -2.4, y, 0); ic(g, .5, .5, -1.15, y, .1, 4); btn(g, -1.95, y, -.8); btn(g, -1.95, y, .8); led(g, -.5, y, -.6, "#ff5a4a"); led(g, -.5, y, .6, "#4aa8ff"); smd(g, -1.1, y, -.6); smd(g, -1.1, y, .75);
},
esp8266(g) {
  pcb(g, 4.9, 2.6, "#1b1d21", [[-2.25, -1.1, .1], [-2.25, 1.1, .1], [2.28, -1.1, .1], [2.28, 1.1, .1]], .85); const y = .85 + PT;
  pads(g, 15, 0, y, -1.14); pads(g, 15, 0, y, 1.14); pins(g, 15, 0, .85, -1.14, {down: .6}); pins(g, 15, 0, .85, 1.14, {down: .6});
  B(g, 2.4, .08, 1.6, 1.2, y, 0, M("#0d4f93", .5)); R(g, 1.5, .26, 1.25, 1, y + .08, .06, K.sil, .06, [], .03); TXT(g, "ESP8266", .26, 1, y + .35, .06, "#3c4248");
  decal(g, .5, 1.4, k => { k.strokeStyle = "#e4c266"; k.lineWidth = .08; k.beginPath(); k.moveTo(.1, .1); for (let i = 0; i < 4; i++) { k.lineTo(.42, .1 + i * .32); k.lineTo(.42, .26 + i * .32); k.lineTo(.1, .26 + i * .32); k.lineTo(.1, .42 + i * .32); } k.stroke(); }, 2.1, y + .085, 0);
  usb(g, .6, .3, .8, -2.25, y, 0); ic(g, .55, .4, -1.05, y, 0, 6); btn(g, -1.75, y, -.72); btn(g, -1.75, y, .72); smd(g, -.4, y, .5); smd(g, -.4, y, -.5); smd(g, -.4, y, 0);
},
pico(g) {
  pcb(g, 5.1, 2.1, "#157a45", [[-2.3, -.57, .1], [-2.3, .57, .1], [2.3, -.57, .1], [2.3, .57, .1]], .85); const y = .85 + PT;
  pads(g, 20, 0, y, -.92); pads(g, 20, 0, y, .92); pins(g, 20, 0, .85, -.9, {down: .6}); pins(g, 20, 0, .85, .9, {down: .6});
  usb(g, .6, .28, .8, -2.45, y, 0); ic(g, .72, .72, .2, y, 0, 6, .12, "RP2040"); B(g, .4, .14, .45, -1.05, y, -.25, K.wht); C(g, .13, .05, -1.05, y + .14, -.25, K.wht); led(g, -1.7, y, -.5, "#35d07f"); TXT(g, "PICO", .36, 1.45, y + .006, 0); smd(g, -.5, y, .35); smd(g, -.5, y, 0);
},
hcsr04(g) {
  const s = spin(g, s => { pcb(s, 4.5, 2, "#0f5fae", [[-2.08, -.82, .09], [2.08, -.82, .09], [-2.08, .82, .09], [2.08, .82, .09]]);
    for (const x of [-1.32, 1.32]) { C(s, .82, 1.2, x, PT, 0, K.sil); C(s, .68, .02, x, PT + 1.2, 0, M("#2a2d31", .8)); add(s, new T3.TorusGeometry(.74, .07, 12, 40).rotateX(Math.PI / 2), K.sil, x, PT + 1.2, 0);
      decal(s, 1.3, 1.3, k => { k.beginPath(); k.arc(.65, .65, .64, 0, 7); k.clip(); k.strokeStyle = "#a4abb2"; k.lineWidth = .035; for (let i = -14; i < 15; i++) { k.beginPath(); k.moveTo(i * .1, 0); k.lineTo(i * .1 + 1.3, 1.3); k.moveTo(i * .1 + 1.3, 0); k.lineTo(i * .1, 1.3); k.stroke(); } }, x, PT + 1.215, 0); }
    R(s, 1, .36, .4, 0, PT, -.7, K.sil, .19); TXT(s, "HC-SR04", .19, 0, PT + .006, .35); TXT(s, "T", .22, -.42, PT + .006, -.3); TXT(s, "R", .22, .42, PT + .006, -.3);
    for (let i = 0; i < 4; i++) B(s, .064, .064, .95, (i - 1.5) * .254, PT + .1, 1.2, K.pin); B(s, 1.02, .25, .25, 0, PT, .86, K.blk); });
  s.rotation.x = Math.PI / 2; s.position.set(0, 1.68, -.5);
},
dht22(g) {
  R(g, 1.55, .8, 2.5, 0, 0, 0, K.wht, .1).rotation.x = 0; const s = g.children[0]; s.geometry.rotateX(Math.PI / 2); s.position.set(0, 1.95, 0);
  decal(g, 1.3, 1.9, k => { for (let j = 0; j < 7; j++) for (let i = 0; i < 3; i++) { k.fillStyle = "#5d6469"; k.fillRect(.08 + i * .41, .1 + j * .26, .32, .13); } }, 0, 1.8, .812, "front"); C(g, .11, .03, 0, 2.98, .8, M("#a8aeb3"), "z");
  for (let i = 0; i < 4; i++) B(g, .07, .75, .05, (i - 1.5) * .3, 0, .4, K.sil);
},
pir(g) {
  pcb(g, 3.2, 2.4, "#14703f", [[-1.42, 0, .1], [1.42, 0, .1]], .7); const y = .7 + PT; B(g, 2.35, .3, 2.35, 0, y, 0, K.wht);
  const d = add(g, new T3.IcosahedronGeometry(1.14, 5), new T3.MeshStandardMaterial({color: "#f4f6f6", roughness: .35, flatShading: true}), 0, y + .3, 0); d.scale.y = .95;
  pins(g, 3, 0, .7, 1.05, {down: .5}); for (const x of [-.5, .5]) C(g, .22, .35, x, .35, -.9, M("#e8791c"));
},
/* small components */
led(g, c = "#ff2a1f") { const m = new T3.MeshPhysicalMaterial({color: new T3.Color(c).convertSRGBToLinear(), roughness: .12, transparent: true, opacity: .86, clearcoat: 1, emissive: new T3.Color(c).convertSRGBToLinear(), emissiveIntensity: .25}); C(g, .29, .1, 0, 1.6, 0, m); C(g, .25, .6, 0, 1.7, 0, m); add(g, new T3.SphereGeometry(.25, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), m, 0, 2.3, 0); B(g, .06, 1.9, .06, -.127, 0, 0, K.sil); B(g, .06, 1.7, .06, .127, .2, 0, K.sil); B(g, .16, .25, .06, -.07, 1.85, 0, K.sil); },
res1(g, b = ["#6d3a18", "#111", "#e8791c"]) { const pr = [[0, -.36], [.1, -.35], [.14, -.3], [.14, -.18], [.11, -.12], [.11, .12], [.14, .18], [.14, .3], [.1, .35], [0, .36]].map(p => new T3.Vector2(p[0] * 1.3, p[1] * 1.3)); add(g, new T3.LatheGeometry(pr, 30), M("#d9b98a", .5), 0, .19, 0).rotation.z = Math.PI / 2; b.forEach((c, k) => C(g, .147, .07, -.17 + k * .14, .19, 0, M(c, .4), "x")); C(g, .186, .07, .32, .19, 0, M("#b98a2c", .3, .7), "x"); C(g, .025, 3, 0, .19, 0, K.sil, "x"); },
ecap(g, c = "#123a7a") { C(g, .5, 1.5, 0, .9, 0, M(c, .35)); C(g, .505, .08, 0, 1.02, 0, M(c, .35)); C(g, .42, .01, 0, 2.4, 0, K.sil); const o = add(g, new T3.CylinderGeometry(.506, .506, 1.36, 40, 1, true, -.35, .7), K.wht, 0, 1.68, 0); for (let i = 0; i < 4; i++) decal(g, .2, .09, (k, w, h) => { k.fillStyle = "#17191c"; k.fillRect(0, 0, w, h); }, 0, 1.25 + i * .3, .512, "front"); B(g, .06, .9, .06, -.2, 0, 0, K.sil); B(g, .06, .9, .06, .2, 0, 0, K.sil); },
cer(g) { const d = C(g, .42, .18, 0, 1.3, 0, M("#d9822b", .45), "z"); decal(g, .6, .3, txt("104", .24, "#3a1d05"), 0, 1.3, .1, "front"); B(g, .05, 1, .05, -.2, 0, 0, K.sil); B(g, .05, 1, .05, .2, 0, 0, K.sil); },
to92(g) { const s = new T3.Shape(); s.absarc(0, 0, .25, Math.PI * .8, Math.PI * 2.2); const o = add(g, new T3.ExtrudeGeometry(s, {depth: .48, bevelEnabled: false, curveSegments: 24}).rotateX(-Math.PI / 2), K.blk, 0, 1.4, 0); o.rotation.y = Math.PI; decal(g, .4, .36, (k, w) => { k.fillStyle = "#cfd4d9"; k.font = "700 .13px Arial"; k.textAlign = "center"; k.fillText("BC", w / 2, .15); k.fillText("547", w / 2, .3); }, 0, 1.64, .152, "front"); for (const x of [-.127, 0, .127]) B(g, .05, 1.4, .04, x, 0, 0, K.sil); },
to220(g) { B(g, 1, 1.55, .13, 0, 1.3, -.17, K.sil); C(g, .18, .14, 0, 2.52, -.17, K.dark, "z"); R(g, 1, .9, .42, 0, 1.3, .08, K.blk, .04); decal(g, .9, .6, (k, w) => { k.fillStyle = "#e6e9eb"; k.font = "700 .25px Arial"; k.textAlign = "center"; k.fillText("L7805", w / 2, .28); k.font = ".15px Arial"; k.fillText("5 V 1.5 A", w / 2, .48); }, 0, 1.76, .295, "front"); for (const x of [-.254, 0, .254]) B(g, .09, 1.3, .06, x, 0, .05, K.sil); },
dip(g, t = "NE555") { const n = 4; R(g, n * .254 + .1, .33, .64, 0, .22, 0, K.blk, .03); C(g, .06, .005, -.4, .55, .18, K.dark); TXT(g, t, .2, .04, .556, 0, "#dfe3e6"); for (let i = 0; i < n; i++) for (const z of [-1, 1]) { B(g, .12, .05, .1, (i - 1.5) * .254, .36, z * .35, K.sil); B(g, .11, .4, .04, (i - 1.5) * .254, 0, z * .39, K.sil); } },
dip28(g) { R(g, 3.55, .33, .7, 0, .22, 0, K.blk, .03); TXT(g, "ATMEGA328P", .3, 0, .556, 0, "#dfe3e6"); for (let i = 0; i < 14; i++) for (const z of [-1, 1]) { B(g, .12, .05, .1, (i - 6.5) * .254, .36, z * .38, K.sil); B(g, .11, .4, .04, (i - 6.5) * .254, 0, z * .42, K.sil); } },
diode(g) { C(g, .135, .5, 0, .14, 0, K.blk, "x"); C(g, .138, .09, .15, .14, 0, K.wht, "x"); C(g, .035, 2.6, 0, .14, 0, K.sil, "x"); },
pot(g) { C(g, .85, .7, 0, .5, 0, K.sil); C(g, .85, .1, 0, 1.2, 0, K.gold); C(g, .35, .5, 0, 1.3, 0, K.sil); C(g, .3, 1.1, 0, 1.8, 0, K.sil); B(g, .5, .02, .06, 0, 2.9, 0, K.dark); B(g, 1.3, .1, .7, 0, .5, .8, M("#8a4b22")); for (const x of [-.5, 0, .5]) B(g, .14, .08, .8, x, .5, 1.3, K.sil); },
tact(g, c = "#17191c") { B(g, .6, .3, .6, 0, .2, 0, K.blk); B(g, .58, .04, .58, 0, .5, 0, K.sil); C(g, .17, .35, 0, .52, 0, M(c)); for (const x of [-.31, .31]) for (const z of [-.2, .2]) B(g, .03, .35, .08, x, 0, z, K.sil); },
buzzer(g) { C(g, .6, .9, 0, .4, 0, K.blk); C(g, .12, .01, 0, 1.3, 0, K.dark); TXT(g, "+", .3, -.36, 1.306, 0); for (const x of [-.3, .3]) B(g, .06, .5, .06, x, 0, 0, K.sil); },
seg7(g) { B(g, 1.25, .8, 1.9, 0, .3, 0, K.dark); decal(g, 1.2, 1.85, k => { k.fillStyle = "#101112"; k.fillRect(0, 0, 1.2, 1.85); k.lineWidth = .15; k.lineCap = "round"; const L = [[.38, .28, .85, .28, 1], [.9, .36, .84, .85, 1], [.8, 1, .74, 1.48, 1], [.25, 1.56, .66, 1.56, 1], [.22, 1, .17, 1.48, 0], [.32, .36, .26, .85, 1], [.32, .92, .76, .92, 1]]; L.forEach(([a, b, c, d, on]) => { k.strokeStyle = on ? "#ff3b2f" : "#33272a"; k.beginPath(); k.moveTo(a, b); k.lineTo(c, d); k.stroke(); }); }, 0, 1.104, 0).material.emissiveIntensity = 0; for (let i = 0; i < 5; i++) for (const z of [-.76, .76]) B(g, .06, .35, .06, (i - 2) * .25, 0, z, K.sil); },
soil(g) {
  const w = M("#1c1f22", .45); B(g, 2, PT, 1.8, -2, 0, 0, w); for (const z of [-.62, .62]) { B(g, 4, PT, .55, .9, 0, z, w); const t = add(g, new T3.CylinderGeometry(.389, .389, PT, 3), w, 3, PT / 2, z); t.rotation.y = Math.PI / 2; t.scale.set(.82, 1, 1); decal(g, 3.8, .32, (k, W, H) => { k.fillStyle = "#d9b24c"; k.fillRect(0, 0, W, H); }, .95, PT + .004, z); }
  TXT(g, "SOIL", .42, -1.9, PT + .006, 0); const s = spin(g, s => pins(s, 2, 0, PT, 0, {up: .1})); s.rotation.y = Math.PI / 2; s.position.x = -2.85;
  spin(g, s => { pcb(s, 3.2, 1.4, "#0f5fae", [[-1.4, 0, .11]]); ic(s, .5, .42, .3, PT, 0, 4); B(s, .65, .45, .65, -.55, PT, 0, M("#2b7de0", .4)); C(s, .16, .04, -.55, PT + .45, 0, K.gold); led(s, .85, PT, -.4, "#35d07f"); led(s, .85, PT, .4, "#ff5a4a"); smd(s, .1, PT, .52); smd(s, .1, PT, -.52); const p = spin(s, p => pins(p, 4, 0, PT, 0, {up: .6})); p.rotation.y = Math.PI / 2; p.position.x = 1.4; }).position.set(.2, 0, -2.3);
},
mpu6050(g) {
  pcb(g, 2.1, 1.6, "#0f5fae", [[-.83, -.55, .15], [.83, -.55, .15]], .7); const y = .7 + PT; ic(g, .42, .42, 0, y, -.05, 5, .1); pads(g, 8, 0, y, .62); pins(g, 8, 0, .7, .62, {down: .5}); TXT(g, "GY-521", .19, 0, y + .006, -.6); smd(g, -.6, y, 0); smd(g, -.6, y, .25); smd(g, .6, y, 0); smd(g, .6, y, .25); led(g, .35, y, .3, "#35d07f"); B(g, .35, .15, .2, -.4, y, -.2, K.blk);
},
sg90(g) {
  const m = new T3.MeshPhysicalMaterial({color: new T3.Color("#1f7fe0").convertSRGBToLinear(), roughness: .25, clearcoat: .6}); R(g, 2.28, 2.25, 1.2, 0, 0, 0, m, .1); R(g, 3.22, .25, 1.2, 0, 1.6, 0, m, .08, [[-1.38, 0, .1], [1.38, 0, .1]], .02);
  C(g, .58, .42, .53, 2.25, 0, m); C(g, .28, .42, -.05, 2.25, 0, m); C(g, .23, .3, .53, 2.67, 0, K.wht); R(g, 3, .16, .5, .53, 2.9, 0, K.wht, .25); C(g, .3, .22, .53, 2.86, 0, K.wht); C(g, .12, .03, .53, 3.07, 0, K.sil);
  decal(g, 1.7, 1, (k, w, h) => { k.fillStyle = "#f4f6f8"; k.fillRect(0, 0, w, h); txt("SG90", .46, "#17191c")(k, w, h); }, 0, .85, .605, "front");
  [["#e8791c", -.1], ["#c62828", 0], ["#6d3a18", .1]].forEach(([c, z]) => wire(g, [[-1.1, .3, z * 1.2], [-1.7, .25, z * 1.4], [-2.4, .08, .7 + z], [-2.6, .07, 1.8 + z]], M(c), .06));
},
mg996r(g) {
  const m = M("#1a1c1f", .42); R(g, 4.05, 3.6, 2, 0, 0, 0, m, .12); for (const y of [.95, 2.72]) B(g, 4.07, .03, 2.02, 0, y, 0, M("#050506", .9)); R(g, 5.45, .28, 1.9, 0, 2.75, 0, m, .1, [[-2.4, -.5, .2], [-2.4, .5, .2], [2.4, -.5, .2], [2.4, .5, .2]], .02);
  C(g, .95, .25, 1.02, 3.6, 0, m); C(g, .62, .3, 1.02, 3.85, 0, K.gold); const s = C(g, .29, .45, 1.02, 4.1, 0, K.gold, "y", .29, 25); s.material = new T3.MeshStandardMaterial({color: "#b98a2c", roughness: .3, metalness: .9, flatShading: true}); C(g, .1, .02, 1.02, 4.55, 0, K.blk);
  decal(g, 3.4, 1.35, (k, w, h) => { k.fillStyle = "#c8201f"; k.fillRect(0, 0, w, h); k.fillStyle = "#fff"; k.font = "900 .62px Arial"; k.textAlign = "center"; k.fillText("MG996R", w / 2, .72); k.font = "700 .24px Arial"; k.fillText("METAL GEAR SERVO", w / 2, 1.1); }, 0, 1.83, 1.006, "front");
  [["#e8791c", -.12], ["#c62828", 0], ["#6d3a18", .12]].forEach(([c, z]) => wire(g, [[-2, .5, z], [-2.7, .4, z * 1.3], [-3.3, .1, 1 + z], [-3.3, .09, 2.4 + z]], M(c), .075));
},
wheel(g) {
  const t = M("#1b1c1e", .85), y = M("#f2b90c", .45); const pr = [[2.55, -1.2], [3.1, -1.25], [3.25, -1], [3.25, 1], [3.1, 1.25], [2.55, 1.2]].map(p => new T3.Vector2(...p)); add(g, new T3.LatheGeometry(pr, 60), t, 0, 0, 0).rotation.x = Math.PI / 2;
  for (let i = 0; i < 36; i++) { const o = B(g, .12, .08, 2.1, 0, 0, 0, t), a = i / 36 * Math.PI * 2; o.position.set(Math.cos(a) * 3.26, Math.sin(a) * 3.26, 0); o.rotation.z = a + Math.PI / 2; }
  add(g, new T3.LatheGeometry([[2.3, -1.15], [2.6, -1.15], [2.6, 1.15], [2.3, 1.15], [2.3, -1.15]].map(p => new T3.Vector2(...p)), 60), y, 0, 0, 0).rotation.x = Math.PI / 2;
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, o = R(g, 2, .5, .55, 0, 0, 0, y, .1); o.geometry.rotateX(Math.PI / 2); o.position.set(Math.cos(a) * 1.45, Math.sin(a) * 1.45, .1); o.rotation.z = a; }
  C(g, .6, 1.3, 0, 0, 0, y, "z"); C(g, .16, 1.32, 0, 0, 0, K.dark, "z");
},
motor(g) { /* yellow gear motor, shaft along z at the origin */
  const y = M("#f2b90c", .45); const b = R(g, 3.8, 1.85, 2.2, .7, -.95, 0, y, .25); B(g, 1.2, 1.6, 1.8, 3.1, -.8, 0, y); C(g, .95, 2.2, 4.6, 0, 0, K.sil, "x"); C(g, .3, .3, 5.8, 0, 0, K.wht, "x"); C(g, .27, 3.6, 0, 0, 0, K.wht, "z"); B(g, .25, 1.9, 2.1, 3.9, -.95, 0, M("#e9ecee", .3));
},
tt(g) { spin(g, s => A.wheel(s)).position.set(0, 3.27, 1.9); const m = spin(g, s => A.motor(s)); m.position.set(0, 3.27, -.6); },
nema17(g) {
  const s = spin(g, s => { R(s, 4.23, .8, 4.23, 0, 0, 0, K.sil, .45); R(s, 4.23, 2.4, 4.23, 0, .8, 0, M("#15171a", .4), .5); for (let i = 1; i < 10; i++) B(s, 3.4, .015, 4.25, 0, .8 + i * .24, 0, M("#2e3236")); R(s, 4.23, .8, 4.23, 0, 3.2, 0, K.sil, .45); C(s, 1.1, .2, 0, 4, 0, K.sil); C(s, .25, 2, 0, 4.2, 0, K.sil); for (const x of [-1.55, 1.55]) for (const z of [-1.55, 1.55]) C(s, .15, .01, x, 4, z, K.blk);
    decal(s, 2.4, 1.5, (k, w, h) => { k.fillStyle = "#e6e9eb"; k.fillRect(0, 0, w, h); k.fillStyle = "#17191c"; k.font = "800 .42px Arial"; k.textAlign = "center"; k.fillText("NEMA 17", w / 2, .7); k.font = ".22px Arial"; k.fillText("1.8° / STEP", w / 2, 1.1); }, 0, 2, 2.13, "front"); B(s, .5, .6, 1.5, 2.3, .1, 0, K.wht); });
  ["#17191c", "#1d8f45", "#1f62c9", "#c62828"].forEach((c, i) => wire(g, [[2.5, .4, -.45 + i * .3], [3.4, .3, -.4 + i * .3], [4, .07, .6 + i * .25], [3.9, .07, 2.6 + i * .18]], M(c), .07));
},
l298n(g) {
  pcb(g, 4.3, 4.3, "#b3201c", [[-1.85, -1.85, .16], [1.85, -1.85, .16], [-1.85, 1.85, .16], [1.85, 1.85, .16]]); const y = PT; const h = M("#141619", .45, .3); B(g, 2.3, 2.3, .3, 0, y + .2, -1.15, h); for (let i = 0; i < 8; i++) B(g, .1, 2.3, 1.25, -1.1 + i * .315, y + .2, -1.4, h);
  B(g, 1.95, 1.7, .45, 0, y + .3, -.65, K.blk); for (let i = 0; i < 15; i++) B(g, .06, .35, .06, -.9 + i * .127, y, i % 2 ? -.45 : -.6, K.sil); const a = spin(g, s => term(s, 2, 0, 0, 0)), b = spin(g, s => term(s, 2, 0, 0, 0)); a.rotation.y = -Math.PI / 2; a.position.set(-1.78, y, 0); b.rotation.y = Math.PI / 2; b.position.set(1.78, y, 0);
  term(g, 3, -.55, y, 1.75); can(g, .4, .95, -.6, y, .65); can(g, .32, .8, .45, y, .55); pins(g, 6, 1.05, y, 1.95, {up: .6, p: .2}); led(g, 1.1, y, 1.1, "#ff5a4a");
},
plate(g) {
  const m = new T3.MeshPhysicalMaterial({color: new T3.Color("#bfe6f5").convertSRGBToLinear(), roughness: .08, transparent: true, opacity: .55, clearcoat: 1, side: T3.DoubleSide});
  const hs = []; for (const x of [-6.8, -3.4, 0, 3.4, 6.8]) for (const z of [-3.6, 3.6]) hs.push([x, z, .17]); hs.push([7.4, 0, .5], [-1.5, 0, .5]); const o = R(g, 17.5, .3, 8.6, 0, 0, 0, m, 1.6, hs, .04); o.renderOrder = 2;
},
caster(g) { B(g, 3, .12, 2.2, 0, 3.98, 0, K.sil); for (const x of [-1.1, 1.1]) for (const z of [-.75, .75]) C(g, .16, .9, x, 3.1, z, K.gold, "y", .16, 6); B(g, 3, .14, 2.2, 0, 2.98, 0, K.sil); C(g, .85, .35, 0, 2.65, 0, K.sil); for (const z of [-.55, .55]) B(g, .9, 1.9, .1, -.35, .9, z, K.sil); C(g, 1.25, .75, -.4, 1.25, 0, M("#3a3d41", .7), "z"); C(g, .3, 1.2, -.4, 1.25, 0, K.sil, "z"); },
side(g, s = 1) { const m = spin(g, m => A.motor(m)); m.position.set(0, 3.27, 0); const w = spin(g, w => A.wheel(w)); w.position.set(0, 3.27, 2.55 * s); if (s < 0) w.rotation.y = Math.PI; },
chassis(g) { spin(g, s => A.plate(s)).position.y = 4.23; spin(g, s => A.side(s, 1)).position.set(-5, 0, 3.1); spin(g, s => A.side(s, -1)).position.set(-5, 0, -3.1); spin(g, s => A.caster(s)).position.set(5.8, .1, 0); },
cell(g) {
  const s = spin(g, s => { const m = new T3.MeshPhysicalMaterial({color: new T3.Color("#12936a").convertSRGBToLinear(), roughness: .3, clearcoat: .7}); C(s, .92, 6.1, .1, 0, 0, m, "x"); C(s, .925, .5, -3, 0, 0, M("#0c5f45", .3), "x"); C(s, .87, 6.5, 0, 0, 0, K.sil, "x"); C(s, .926, .28, 2.95, 0, 0, K.wht, "x"); C(s, .42, .16, 3.3, 0, 0, K.sil, "x");
    const c = document.createElement("canvas"); c.width = 1024; c.height = 512; const k = c.getContext("2d"); k.fillStyle = "#fff"; k.font = "900 120px Arial"; k.textAlign = "center"; for (const y of [130, 386]) { k.font = "900 120px Arial"; k.fillText("18650", 440, y); k.font = "700 56px Arial"; k.fillText("Li-ion 3.7 V", 440, y + 68); } const t = new T3.CanvasTexture(c); t.encoding = T3.sRGBEncoding; t.center.set(.5, .5);
    t.rotation = Math.PI / 2; const o = add(s, new T3.CylinderGeometry(.928, .928, 5.4, 48, 1, true), new T3.MeshStandardMaterial({map: t, transparent: true, roughness: .35}), 0, 0, 0); o.rotation.set(-1.9, 0, -Math.PI / 2, "XYZ"); o.castShadow = false; });
  s.position.y = .93;
},
tp4056(g) { pcb(g, 2.8, 1.7, "#0f5fae"); const y = PT; usb(g, .75, .33, .9, -1.2, y, 0); ic(g, .5, .4, .05, y, 0, 4, .15); smd(g, .7, y, .4); smd(g, .7, y, 0, "#2a2c2f"); smd(g, -.45, y, .55); led(g, -.45, y, -.45, "#ff5a4a"); led(g, -.1, y, -.45, "#4aa8ff"); for (const [z, t] of [[-.6, "+"], [.6, "-"]]) { C(g, .17, .02, 1.17, y, z, K.gold); C(g, .08, .025, 1.17, y, z, K.blk); TXT(g, t, .3, .85, y + .006, z); } TXT(g, "TP4056", .16, .15, y + .006, .62); },
buck(g) { pcb(g, 4.3, 2.1, "#0f5fae", [[-1.9, -.8, .15], [1.9, .8, .15]]); const y = PT; can(g, .4, .95, -1.3, y, .25); can(g, .4, .95, 1.45, y, -.2); R(g, 1.2, .65, 1.2, .55, y, .35, M("#33373b", .7), .3); C(g, .36, .08, .55, y + .65, .35, M("#9a5a26", .4, .5)); R(g, 1, .42, .9, -.35, y, .3, K.blk, .05); B(g, 1, .1, .35, -.35, y, -.3, K.sil); B(g, .95, .95, .45, .35, y, -.72, M("#1d6fd6", .4)); C(g, .13, .08, .7, y + .95, -.72, K.gold); for (const [x, z] of [[-1.95, .8], [1.95, -.8]]) C(g, .13, .02, x, y, z, K.gold); },
relay(g) { pcb(g, 5, 3.9, "#14703f", [[-2.25, -1.7, .15], [2.25, -1.7, .15], [-2.25, 1.7, .15], [2.25, 1.7, .15]]); const y = PT; for (const x of [-1.05, 1.05]) { R(g, 1.55, 1.55, 1.9, x, y, -.05, M("#1d6fd6", .35), .06); decal(g, 1.4, 1.7, k => { k.fillStyle = "#fff"; k.textAlign = "center"; k.font = "800 .24px Arial"; k.fillText("RELAY", .7, .45); k.font = ".17px Arial"; k.fillText("COIL 5 VDC", .7, .8); k.fillText("10 A 250 VAC", .7, 1.05); k.fillText("10 A 30 VDC", .7, 1.3); }, x, y + 1.555, -.05); ic(g, .45, .35, x - .4, y, 1.25, 2); led(g, x + .1, y, 1.25, "#ff5a4a"); smd(g, x + .45, y, 1.25); } term(g, 3, -1.02, y, -1.5, M("#1d8f58", .45), .5, -1); term(g, 3, 1.02, y, -1.5, M("#1d8f58", .45), .5, -1); pins(g, 4, 0, y, 1.72, {up: .6}); },
oled(g) { const s = spin(g, s => { pcb(s, 2.73, 2.78, "#123f86", [[-1.16, -1.18, .11], [1.16, -1.18, .11], [-1.16, 1.18, .11], [1.16, 1.18, .11]]); B(s, 2.7, .16, 1.95, 0, PT, .1, M("#07080a", .12)); decal(s, 2.3, 1.2, (k, w, h) => { k.fillStyle = "#020305"; k.fillRect(0, 0, w, h); k.fillStyle = "#8fe0ff"; k.font = "800 .5px Arial"; k.fillText("27.4°C", .15, .6); k.strokeStyle = "#ffd23a"; k.lineWidth = .05; k.beginPath(); [.95, .85, .9, .75, .82, .7, .78, .66].forEach((v, i) => k[i ? "lineTo" : "moveTo"](.15 + i * .28, v + .15)); k.stroke(); }, 0, PT + .165, 0).material.roughness = .15; pads(s, 4, 0, PT, -1.22); for (let i = 0; i < 4; i++) B(s, .064, .064, .75, (i - 1.5) * .254, -.15, -1.5, K.pin); B(s, 1.02, .25, .25, 0, -.25, -1.22, K.blk); }); s.rotation.x = 1.05; s.position.y = 1.25; },
lcd(g) { const s = spin(g, s => { pcb(s, 8, 3.6, "#14703f", [[-3.75, -1.55, .15], [3.75, -1.55, .15], [-3.75, 1.55, .15], [3.75, 1.55, .15]]); R(s, 7.1, .65, 2.45, 0, PT, .05, M("#1a1c1f", .4), .08); decal(s, 6.4, 1.6, (k, w, h) => { k.fillStyle = "#1747d8"; k.fillRect(0, 0, w, h); const L = [" HELLO, MAKER   ", "    PROTOLAB    "]; k.font = "700 .5px Consolas,monospace"; k.textAlign = "center"; k.textBaseline = "middle"; for (let j = 0; j < 2; j++) for (let i = 0; i < 16; i++) { const x = .2 + i * .376, y = .16 + j * .67; k.fillStyle = "#2b5df0"; k.fillRect(x, y, .33, .6); k.fillStyle = "#fff"; k.fillText(L[j][i], x + .165, y + .32); } }, 0, PT + .656, .05).material.roughness = .2; pads(s, 16, -1.2, PT, -1.6); B(s, 4.2, .5, 1.6, -1.2, -.55, -.9, M("#0f3f86")); }); s.rotation.x = 1.05; s.position.y = 1.7; },
pump(g) { R(g, 2.4, 3, 2.4, 0, 0, 0, K.wht, 1); C(g, 1.21, .5, 0, .15, 0, M("#dfe4e7")); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, o = B(g, .22, .5, .05, Math.cos(a) * 1.21, .15, Math.sin(a) * 1.21, K.dark); o.rotation.y = -a + Math.PI / 2; } C(g, .85, .45, 0, 3, 0, K.wht); C(g, .38, 1.3, .3, 3.3, 0, K.wht); C(g, .3, .02, .3, 4.6, 0, K.dark); [["#c62828", -.1], ["#17191c", .15]].forEach(([c, z]) => wire(g, [[-.9, 2.8, z], [-1.8, 2.6, z], [-2.4, .6, .5 + z], [-2.6, .08, 1.9 + z * 2]], M(c), .08)); },
breadboard(g) { R(g, 16.5, .85, 5.5, 0, 0, 0, K.wht, .15); decal(g, 16.3, 5.4, (k, w) => { k.fillStyle = "#d9dee1"; k.fillRect(0, 2.55, w, .3); for (const y of [.2, 4.62]) { k.fillStyle = "#e23b34"; k.fillRect(.3, y, w - .6, .05); k.fillStyle = "#2b62d9"; k.fillRect(.3, y + .62, w - .6, .05); } k.fillStyle = "#41474c"; for (const y of [.36, .62, 4.78, 5.04]) for (let i = 0; i < 59; i++) if (i % 6 !== 5) k.fillRect(.65 + i * .254, y - .02, .1, .1); for (let r = 0; r < 10; r++) for (let i = 0; i < 63; i++) k.fillRect(.18 + i * .254, 1.18 + r * .254 + (r > 4 ? .52 : 0), .1, .1); }, 0, .854, 0, "top", 110); },
jumpers(g) { const cs = ["#17191c", "#f1f2f3", "#8b9299", "#7d3fa8", "#1f62c9", "#1d8f45", "#f0c419", "#e8791c", "#c62828", "#6d3a18"]; cs.forEach((c, i) => { const z = -1.4 + i * .28; const f = x => .75 + Math.sin(x * .62 + .4) * .65; const p = []; for (let x = -6; x <= 6; x += 1.5) p.push([x, f(x), z + Math.sin(x * .3) * .5]); wire(g, p, M(c, .5), .135); const a = p[0], b = p[p.length - 1]; const h = B(g, 1.4, .25, .25, a[0] - .6, a[1] - .125, a[2], K.blk), q = B(g, 1.4, .25, .25, b[0] + .6, b[1] - .125, b[2], K.blk); B(g, .7, .064, .064, a[0] - 1.6, a[1] - .032, a[2], K.pin); }); },
resistors(g) { [["#6d3a18", "#111", "#e8791c"], ["#f0c419", "#7d3fa8", "#c62828"], ["#c62828", "#c62828", "#6d3a18"], ["#1d8f45", "#1f62c9", "#111"], ["#e8791c", "#e8791c", "#6d3a18"]].forEach((b, i) => { const s = spin(g, s => { const pr = [[0, -.36], [.1, -.35], [.14, -.3], [.14, -.18], [.11, -.12], [.11, .12], [.14, .18], [.14, .3], [.1, .35], [0, .36]].map(p => new T3.Vector2(p[0] * 2.6, p[1] * 2.6)); add(s, new T3.LatheGeometry(pr, 30), M("#76c4de", .4), 0, 0, 0).rotation.z = Math.PI / 2; b.forEach((c, k) => C(s, .292, .13, -.35 + k * .28, 0, 0, M(c, .4), "x")); C(s, .372, .13, .62, 0, 0, M("#6d3a18", .4), "x"); C(s, .035, 6.4, 0, 0, 0, K.sil, "x"); }); s.position.set(0, .38, -2 + i); }); for (const x of [-2.9, 2.9]) B(g, .7, .05, 5.2, x, .36, 0, M("#e0912f", .8)); },
iron(g) { const o = M("#e8571c", .45); const s = spin(g, s => { C(s, .55, 1, -8.6, 0, 0, K.sil, "x", .3); C(s, .02, 1.5, -9.5, 0, 0, M("#b8743a", .3, .8), "x", .28); C(s, .34, 5, -5.8, 0, 0, K.sil, "x"); C(s, .62, .7, -3.2, 0, 0, K.sil, "x"); C(s, 1.15, .4, -2.7, 0, 0, K.blk, "x"); C(s, .95, 4, -.6, 0, 0, K.blk, "x", .95); for (let i = 0; i < 8; i++) add(s, new T3.TorusGeometry(.96, .07, 8, 36).rotateY(Math.PI / 2), M("#2c3034", .8), -2.2 + i * .45, 0, 0); C(s, .95, 6, 4.4, 0, 0, o, "x", .75); C(s, .42, .25, 3, .85, 0, K.wht); C(s, .45, 1.2, 7.9, 0, 0, K.blk, "x", .28); }); s.position.y = 1.15; s.rotation.z = -.02; wire(g, [[8.4, 1, 0], [9.6, .7, .2], [10.5, .2, 1.6], [9, .2, 3], [6.5, .2, 3.4]], K.blk, .2); },
meter(g) { const s = spin(g, s => { R(s, 7.2, 3, 13.5, 0, 0, 0, M("#e8571c", .5), .9, [], .25); R(s, 6.2, .3, 12.4, 0, 2.9, 0, M("#1c1f22", .5), .6); decal(s, 5.2, 2.5, (k, w, h) => { k.fillStyle = "#c4d4bd"; k.fillRect(0, 0, w, h); k.fillStyle = "#182019"; k.font = "900 1.75px Consolas,monospace"; k.textAlign = "center"; k.fillText("4.98", w / 2 - .2, 1.85); k.font = "800 .45px Arial"; k.fillText("V", w - .35, 2.2); }, 0, 3.205, -4.1).material.roughness = .15; decal(s, 5.8, 5.8, k => { k.textAlign = "center"; k.textBaseline = "middle"; k.font = "800 .4px Arial"; ["OFF", "V~", "V", "mV", "Ω", "•))", "µA", "mA", "10A"].forEach((t, i) => { const a = -Math.PI / 2 + i / 9 * Math.PI * 2; k.fillStyle = i === 1 ? "#ff8a4a" : "#fff"; k.fillText(t, 2.9 + Math.cos(a) * 2.4, 2.9 + Math.sin(a) * 2.4); }); }, 0, 3.206, .5); C(s, 1.75, .5, 0, 3.2, .5, M("#30353a", .5)); const h = R(s, .7, .45, 3.3, 0, 3.6, .5, M("#454b51", .5), .3); h.rotation.y = -1.4; [["#c62828", 2.1], ["#17191c", 0], ["#8a9097", -2.1]].forEach(([c, x]) => { C(s, .55, .15, x, 3.2, 5, M(c)); C(s, .3, .16, x, 3.2, 5, K.blk); }); }); s.rotation.x = 1.15; s.position.set(0, 6.2, 0); },
/* shop parts added for the front page */
esp32s3(g) {
  const L = 6.1, y = .85 + PT, yel = M("#ffe200", .51), can = M("#b9ab93", .32, .75), sil = M("#d5d2cb", .3, .85);
  yel.emissive.set("#7a6500"); pcb(g, L, 2.75, "#1c1d20", [], .85);
  for (const z of [-1.22, 1.22]) { B(g, 22 * .254, .25, .25, -.1, .6, z, yel); for (let i = 0; i < 22; i++) { const x = -.1 + (i - 10.5) * .254; B(g, .064, .62, .064, x, 0, z, sil); C(g, .085, .05, x, y, z, sil, "y", .05, 14); B(g, .064, .16, .064, x, y, z, sil); } }
  B(g, 2.55, .09, 1.8, 2.35, y, 0, M("#17181a", .6)); R(g, 1.75, .24, 1.58, 1.98, y + .09, 0, can, .07, [], .025);
  TXT(g, "ESP32-S3", .2, 1.95, y + .336, -.42, "#6a604f"); TXT(g, "WROOM-1", .16, 1.95, y + .336, -.12, "#6a604f"); decal(g, .42, .42, k => { k.fillStyle = "#6a604f"; for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) if ((i * 7 + j * 5 + i * j) % 3) k.fillRect(i * .046, j * .046, .044, .044); }, 2.45, y + .336, .4);
  for (let i = 0; i < 14; i++) for (const z of [-.93, .93]) B(g, .06, .05, .12, 1.18 + i * .127, y, z, sil);
  for (const z of [-.55, .55]) { R(g, .78, .33, .9, -2.75, y, z, sil, .14, [], .05); B(g, .06, .19, .62, -3.13, y + .07, z, M("#050505", .9)); B(g, .06, .05, .4, -3.14, y + .14, z, M("#8a8d90", .5)); }
  B(g, .46, .16, .46, -1.45, y, -.4, K.wht); C(g, .16, .012, -1.45, y + .16, -.4, M("#e9e2c4", .3)); ic(g, .42, .42, -1.35, y, .45, 4); ic(g, .5, .36, -.55, y, -.45, 3); ic(g, .34, .3, -.45, y, .1, 2);
  for (const z of [.5, .85]) { B(g, .32, .14, .26, .55 - (z - .5), y, z - .1, sil); C(g, .07, .07, .55 - (z - .5), y + .14, z - .1, K.dark); }
  for (const [x, z, c] of [[-1.95, -.05, "#5b3a26"], [-1.95, .12, "#5b3a26"], [-.95, -.75, "#b99b6b"], [0, -.75, "#5b3a26"], [.2, -.3, "#b99b6b"], [.55, -.6, "#5b3a26"], [-.9, .85, "#2a2c2f"], [-.55, .85, "#2a2c2f"], [-.9, .05, "#b99b6b"], [.6, 0, "#2a2c2f"]]) smd(g, x, y, z, c);
  led(g, .25, y, .25, "#ff5a4a");
},
a4988(g) {
  pcb(g, 2.03, 1.53, "#8f1621", [], .85); const y = .85 + PT; for (const z of [-.63, .63]) { pads(g, 8, 0, y, z); pins(g, 8, 0, .85, z, {down: .6}); }
  ic(g, .55, .55, -.1, y, 0, 5, .12); C(g, .15, .12, .68, y, .02, K.sil); B(g, .2, .02, .04, .68, y + .12, .02, K.dark); for (const z of [-.2, .05, .3]) smd(g, -.75, y, z); smd(g, .4, y, -.3, "#2a2c2f"); smd(g, .4, y, .32, "#2a2c2f");
},
lm8uu(g) {
  const pr = [[.4, 0], [.68, 0], [.75, .06], [.75, .3], [.71, .32], [.71, .42], [.75, .44], [.75, 1.96], [.71, 1.98], [.71, 2.08], [.75, 2.1], [.75, 2.34], [.68, 2.4], [.4, 2.4], [.4, 0]].map(p => new T3.Vector2(...p));
  add(g, new T3.LatheGeometry(pr, 60), M("#c9ced3", .22, .95), 0, 0, 0); C(g, .6, .02, 0, 2.395, 0, M("#2b2d30", .5)); C(g, .4, .03, 0, 2.4, 0, M("#08090a", .9)); add(g, new T3.TorusGeometry(.41, .025, 10, 40).rotateX(Math.PI / 2), K.sil, 0, 2.43, 0);
},
coupler(g) {
  const al = M("#c3c9cf", .3, .85); C(g, .95, .62, 0, 0, 0, al, "y", .95, 60); C(g, .95, .62, 0, 1.88, 0, al, "y", .95, 60); C(g, .7, 1.3, 0, .6, 0, M("#4a4f54", .5, .6));
  for (let i = 0; i < 5; i++) C(g, .95, .15, 0, .72 + i * .235, 0, al, "y", .95, 60); C(g, .4, .02, 0, 2.5, 0, M("#0b0c0d", .9));
  for (const y of [.32, 2.2]) for (const a of [.2, 1.7]) { const o = C(g, .15, .03, Math.sin(a) * .945, y, Math.cos(a) * .945, K.dark, "z"); o.rotation.set(Math.PI / 2, 0, -a); }
},
leadscrew(g) {
  const s = spin(g, s => { C(s, .33, 9, 0, .75, 0, M("#c3c8cd", .25, .95), "x"); const st = M("#8c9298", .3, .9); for (let i = 0; i < 44; i++) { const o = add(s, new T3.TorusGeometry(.345, .045, 8, 28).rotateY(Math.PI / 2 + .12), st, -4.35 + i * .2, .75, 0); } });
  const br = M("#cf9f3a", .3, .85); C(g, 1.1, .35, 1.2, 1.1 - .35, 0, br, "x"); C(g, .55, 1, 1.75, .75, 0, br, "x"); for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; C(g, .16, .37, 1.2, .75 + Math.sin(a) * .8, Math.cos(a) * .8, K.dark, "x"); }
},
batt9v(g) {
  R(g, 2.6, 4.5, 1.7, 0, 0, 0, M("#17191c", .35), .22); R(g, 2.63, 1.5, 1.73, 0, 2.9, 0, M("#e0a020", .3, .5), .22);
  decal(g, 2.2, 1.3, txt("9V", 1.1, "#17191c"), 0, 3.65, .876, "front"); decal(g, 2.2, 1.4, (k, w) => { k.fillStyle = "#fff"; k.textAlign = "center"; k.font = "700 .34px Arial"; k.fillText("ALKALINE", w / 2, .5); k.font = ".24px Arial"; k.fillText("6LR61", w / 2, .95); }, 0, 1.6, .86, "front");
  C(g, .3, .3, -.62, 4.5, 0, K.sil); C(g, .4, .22, .62, 4.5, 0, K.sil, "y", .4, 6); C(g, .27, .01, .62, 4.72, 0, K.dark);
},
header(g) { for (const [n, z] of [[20, -.7], [20, .1], [20, .9]]) { B(g, n * .254, .25, .25, 0, .3, z, K.blk); for (let i = 0; i < n; i++) B(g, .064, 1.15, .064, (i - (n - 1) / 2) * .254, 0, z, K.pin); } },
terminal(g) { term(g, 2, -.7, .35, .4, K.grn, .5); term(g, 3, 1, .35, -.5, K.blue, .5); for (const [x, z] of [[-.95, .4], [-.45, .4], [.5, -.5], [1, -.5], [1.5, -.5]]) B(g, .08, .4, .08, x, 0, z, K.sil); },
};
function make(id, arg) { const g = new T3.Group(); A[id](g, arg); return g; }
const piece = (id, arg, g) => A[id](g, arg);   // single pieces of the chassis, for the live scene

/* soft studio light used for the product shots and the live scene */
function studio(renderer, scene) {
  renderer.outputEncoding = T3.sRGBEncoding; renderer.physicallyCorrectLights = false; renderer.toneMapping = T3.ACESFilmicToneMapping; renderer.toneMappingExposure = .92;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T3.PCFShadowMap;
  const e = new T3.Scene(); e.background = new T3.Color("#56595d"); const p = (w, h, x, y, z, i) => { const o = new T3.Mesh(new T3.PlaneGeometry(w, h), new T3.MeshBasicMaterial({color: new T3.Color(i, i, i), side: T3.DoubleSide})); o.position.set(x, y, z); o.lookAt(0, 0, 0); e.add(o); };
  p(6, 6, 0, 10, 0, 2.4); p(4, 9, -10, 3, 4, 2.6); p(6, 4, 9, 4, 6, 1.6); p(10, 3, 0, 3, -10, 1.6);
  const pm = new T3.PMREMGenerator(renderer); scene.environment = pm.fromScene(e, .03).texture; pm.dispose();
  const s = new T3.DirectionalLight("#fff6ea", 1.7); s.castShadow = true; s.shadow.mapSize.set(2048, 2048); s.shadow.radius = 7; s.shadow.bias = -.0006; s.shadow.normalBias = .03; scene.add(s, s.target); return s;
}
function aim(light, c, r) { light.position.set(c.x - r * .9, c.y + r * 2.4, c.z + r * .9); light.target.position.copy(c); const k = light.shadow.camera; k.left = k.bottom = -r * 1.7; k.right = k.top = r * 1.7; k.near = .1; k.far = r * 7; k.updateProjectionMatrix(); }
return {make, piece, M, R, B, decal, studio, aim, ids: Object.keys(A)};
})();
