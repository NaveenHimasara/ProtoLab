/* The robot car at the top of the page. Built from the same models as the product pictures. */
(() => {
const stage = document.getElementById("stage"), canvas = document.getElementById("scene"), tags = document.getElementById("tags"), btn = document.getElementById("toggle");
let R; try { R = new THREE.WebGLRenderer({canvas, antialias: true, alpha: true}); } catch { return; }   // the still picture stays
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const scene = new THREE.Scene(), sun = MODELS.studio(R, scene), cam = new THREE.PerspectiveCamera(24, 1, 1, 400), car = new THREE.Group(); scene.add(car);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({color: "#5a1a00", opacity: .34})); floor.receiveShadow = true; scene.add(floor);

/* id, place on the car, where it moves when apart, turn, label anchor, label text */
const P = [
  ["plate", [0, 4.23, 0], [0, 1.6, 0], 0],
  ["side", [-5, 0, 3.1], [-1.5, 0, 4.6], 0, 1],
  ["side", [-5, 0, -3.1], [-1.5, 0, -4.6], 0, -1],
  ["caster", [5.8, .1, 0], [2.2, 0, 0], 0],
  ["l298n", [-5.6, 4.55, 0], [-2.4, 7.6, 0], Math.PI / 2],
  ["uno", [.6, 4.75, 0], [0, 6.2, 0], 0],
  ["cell", [.4, 2.3, 1.05], [1.4, -2.3, 7.2], 0],
  ["cell", [.4, 2.3, -1.05], [1.4, -2.3, 7.2], 0],
  ["sg90", [6.3, 4.53, 0], [3.2, 4.1, 0], 0],
  ["hcsr04", [7, 7.62, 0], [4.4, 8.1, 0], Math.PI / 2]
].map(([id, home, off, ry, arg]) => { const g = new THREE.Group(), m = new THREE.Group(); MODELS.piece(id, arg, m); g.add(m); g.rotation.y = ry; car.add(g); return {id, g, home: new THREE.Vector3(...home), off: new THREE.Vector3(...off)}; });
const LABELS = [["chassis", "Chassis", 0, [6.5, .4, 4.2]], ["l298n", "Motor driver", 4, [0, 4, 0]], ["uno", "Uno R3", 5, [0, 3.2, 0]], ["cell", "Battery", 6, [6.6, .2, 0]], ["sg90", "Servo", 8, [1, 4.6, 0]], ["hcsr04", "Distance sensor", 9, [0, 4.2, 0]]];
const els = LABELS.map(([id, name]) => { const p = PRODUCTS.find(p => p.id === id), b = document.createElement("button"); b.type = "button"; b.dataset.open = id; b.innerHTML = `${name}<span>Rs ${p.price.toLocaleString("en-US")}</span>`; tags.append(b); return b; });

let k = calm ? 1 : 0, goal = 1, yaw = -.62, tilt = .4, vy = 0, W = 0, H = 0, raf = 0, t0 = 0, seen = true;
const v = new THREE.Vector3(), ease = x => x < .5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
function size() {
  W = stage.clientWidth; H = stage.clientHeight; R.setPixelRatio(Math.min(devicePixelRatio, 2)); R.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); ask();
}
function draw() {
  P.forEach((p, i) => { const e = ease(Math.min(1, Math.max(0, k * 1.35 - i * .035))); p.g.position.copy(p.home).addScaledVector(p.off, e); });
  car.rotation.y = yaw; car.updateMatrixWorld(true);
  const e = ease(k), small = W < 700, mid = 4.6 + e * 3.3, need = 13.5 + e * 3.6, wide = 12.5 + e * 3.5;
  const f = Math.tan(cam.fov * Math.PI / 360), d = Math.max(need / f * .82, wide / (f * cam.aspect));
  cam.position.set(0, mid + Math.sin(tilt) * d, Math.cos(tilt) * d); cam.lookAt(0, mid - (small ? .4 : 1.1), 0);
  MODELS.aim(sun, v.set(0, 5, 0), 17); R.render(scene, cam);
  const on = k > .85 && goal === 1; tags.classList.toggle("off", !on);
  if (on) {
    const boxes = LABELS.map(([, , i, a], n) => { P[i].g.updateMatrixWorld(); v.set(...a).applyMatrix4(car.matrixWorld.clone().multiply(new THREE.Matrix4().makeTranslation(...P[i].g.position.toArray()))).project(cam); const w = els[n].offsetWidth, h = els[n].offsetHeight; return {n, w, h, x: Math.min(W - w - 10, Math.max(10, (v.x + 1) / 2 * W - w / 2)), y: Math.min(H - h - 84, Math.max(8, (1 - v.y) / 2 * H - h / 2))}; }).sort((a, b) => a.y - b.y);
    for (let r = 0; r < 4; r++) for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const a = boxes[i], b = boxes[j]; if (a.x < b.x + b.w + 6 && b.x < a.x + a.w + 6) { const o = a.y + a.h + 6 - b.y; if (o > 0 && o < a.h * 2) { a.y = Math.max(8, a.y - o / 2); b.y += o / 2; } } }
    boxes.forEach(b => els[b.n].style.transform = `translate(${b.x.toFixed(1)}px,${b.y.toFixed(1)}px)`);
  }
}
/* draws only while something moves */
function ask() { if (!raf && seen) { t0 = 0; raf = requestAnimationFrame(tick); } }
function tick(t) {
  const dt = Math.min(.05, t0 ? (t - t0) / 1000 : .016); t0 = t; raf = 0;
  if (k !== goal) { const s = calm ? 1 : dt / 1.3; k = goal > k ? Math.min(goal, k + s) : Math.max(goal, k - s); }
  if (!drag) { yaw += vy; vy *= .93; if (Math.abs(vy) < .0004) vy = 0; }
  draw(); if ((k !== goal || vy || drag) && seen) raf = requestAnimationFrame(tick);
}
let drag = null;
canvas.addEventListener("pointerdown", e => { drag = [e.clientX, e.clientY]; vy = 0; canvas.setPointerCapture(e.pointerId); ask(); });
canvas.addEventListener("pointermove", e => { if (!drag) return; const dx = e.clientX - drag[0], dy = e.clientY - drag[1]; vy = dx * .008; yaw += vy; if (e.pointerType === "mouse") tilt = Math.min(1.1, Math.max(.08, tilt + dy * .005)); drag = [e.clientX, e.clientY]; });
for (const n of ["pointerup", "pointercancel"]) canvas.addEventListener(n, () => { drag = null; ask(); });
btn.addEventListener("click", () => { goal = goal ? 0 : 1; btn.textContent = goal ? "Put it together" : "Take it apart"; ask(); });
new IntersectionObserver(e => { seen = e[0].isIntersecting; if (seen) ask(); else { cancelAnimationFrame(raf); raf = 0; } }).observe(stage);
new ResizeObserver(size).observe(stage);
size(); draw(); stage.classList.add("live"); btn.hidden = false; tags.classList.add("off");
goal = calm ? 1 : 0; if (!calm) setTimeout(() => { if (btn.textContent === "Put it together") { goal = 1; ask(); } }, 700);
document.fonts?.ready.then(ask);
})();
