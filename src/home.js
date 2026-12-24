/* The signpost home page.
   One 3D scene (post, signs, suitcase, books) behind normal web text. Three views: home, projects (#projects) and shelf (#shelf). */
import { Node, renderer, hex, apply } from "./gl.js";
import { faceNumbers, faceMood } from "./looks.js";
import { play, squeeze, release, panAt, music, isOn, setOn, isLive, begin } from "./sound.js";
import { faceLife } from "./face.js";
import { makeShelf, dots } from "./shelf.js";
import { plane, disk, pipe, slab, front, hose, Rope, wrap, drape, overEdge, inHood, hood, hoodEdge, hoodLines, slabLines, pipeLines, ropeLines } from "./kit.js";
import { ngon, rect, grow, trace, canvas, man, DOTS, led, ledWidth, words, sunLed, moonLed, waveLed, cloudLed, windLed, fogLed, heartLed, STICKERS, SANS, arrowFace, shelfFace } from "./art.js";

const doc = document.documentElement, $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, mouse = matchMedia("(hover: hover)").matches;

const stacked = matchMedia("(max-width: 819px), (max-aspect-ratio: 1/1)"); // phones and upright tablets: post on top, text under it
const DATA = JSON.parse($("#data").textContent);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => mix(a, b, 1 - Math.exp(-k * dt));
const inOut = t => { t = clamp(t); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const out = t => 1 - Math.pow(1 - clamp(t), 4);
const back = t => { t = clamp(t); return 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2); };

const soundBtn = $(".sound"), sayOn = () => { soundBtn.setAttribute("aria-pressed", isOn()); soundBtn.title = isOn() ? "Sound on" : "Sound off"; };
soundBtn.addEventListener("click", () => { setOn(!isOn()); sayOn(); }); sayOn();

/* ==========================================================
   Scene
   ========================================================== */
const stage = $("#stage");
let gl;
try { gl = renderer(stage); }
catch (e) { doc.classList.remove("gl", "intro", "wait"); throw e; } // the page still works as plain text and links
stage.addEventListener("webglcontextlost", e => e.preventDefault()); stage.addEventListener("webglcontextrestored", () => location.reload());
const scene = new Node(true), rig = scene.add(new Node(true, "ZXY"));
const CAM = 17.7, YAW = -.4, PITCH = -.26, ROLL = -.062, ARMYAW = .8, AVYAW = .2, smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const intro = { on: !calm && !location.hash && doc.classList.contains("intro"), t: 0 }, END = 8.2;


/* flat colour with one hard shadow step. `ink.gray` is the hover rule's dial, `ink.pale` fades a part into the white page */
const PALE = { value: 0 }, dial = (pale = PALE) => ({ gray: { value: 0 }, pale });
const BACK = 1, BOTH = 2;
const paint = (color, { ink = dial(), flat = 0, side = 0 } = {}) => ({ kind: "paint", color: hex(color), ink, flat: +flat, side }); // plain colour
const print = (map, { ink = dial(), flat = 1 } = {}) => ({ kind: "print", map, ink, flat: +flat, see: true }); // a picture
const LINE = "#bdbdc1", EDGE = .013;
/* layer 0: solid parts, 1: outlines and pictures, 2: the blue line drawing of the intro, which is thrown away afterwards */
const mesh = (geo, mat, parent, at = [0, 0, 0], layer = 0, order = 0, joint = false) => { const m = parent.add(new Node(joint)); m.position.set(...at); m.part = { geo, mat, layer, order }; return m; };
const tex = (c, once = true) => ({ canvas: c, dirty: true, once }); // once: painted one time, so the canvas can go afterwards
const group = (parent, at = [0, 0, 0], joint = false) => { const g = parent.add(new Node(joint)); g.position.set(...at); return g; };
const wire = { kind: "solid", color: [1, 1, 1], ink: dial() };
const sketch = (geo, parent, at) => { if (intro.on) mesh(geo(), wire, parent, at, 2); };
function tube(r, len, color, parent, at, turn = [0, 0, 0], opt = {}) {
  const g = group(parent, at); g.rotation.set(...turn);
  mesh(pipe(r, len), paint(color, opt), g);
  mesh(pipe(r + EDGE, len + EDGE * 2), paint(LINE, { ink: opt.ink, side: BACK, flat: true }), g, [0, 0, 0], 1);
  sketch(() => pipeLines(r, len, opt.bars || 6), g); return g;
}
function bent(points, r, color, parent, ink) { // a pipe that follows a line
  const c = new Rope(points), n = points.length * 5;
  mesh(hose(c, n, r), paint(color, { ink }), parent); mesh(hose(c, n, r + EDGE), paint(LINE, { ink, side: BACK, flat: true }), parent, [0, 0, 0], 1);
  sketch(() => ropeLines(c, r, n), parent);
}
function plate(pts, r, depth, color, parent, ink, at = [0, 0, 0], line = true) {
  mesh(slab(pts, r, depth), paint(color, { ink }), parent, at); if (!line) return;
  mesh(slab(grow(pts, EDGE), r + EDGE, depth + EDGE * 2), paint(LINE, { ink, side: BACK, flat: true }), parent, at, 1);
  sketch(() => slabLines(pts, r, depth), parent, at);
}
const tag = (o, sign, more) => o.traverse(q => { q.userData.sign = q.userData.sign || sign; Object.assign(q.userData, more); });
/* a road sign: thick white plate, printed face, blank back */
function sign(name, pts, r, at, rim, depth, print2D, pale) {
  const g = group(rig, [0, 0, 0], true), body = group(g, at, true), ink = dial(pale);
  const edge = grow(pts, rim); plate(edge, r + rim, depth, "#ffffff", body, ink);
  if (!print2D) return { name, g, body, ink, stickers: [], at, z: depth / 2, pts: edge, r: r + rim, depth };
  const w = 2 * Math.max(...edge.map(p => Math.abs(p[0]))), h = 2 * Math.max(...edge.map(p => Math.abs(p[1]))), px = 200, x = canvas(w * px, h * px), map = tex(x.canvas, false);
  const draw = () => {
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, x.canvas.width, x.canvas.height);
    x.setTransform(px, 0, 0, px, x.canvas.width / 2, x.canvas.height / 2); x.save();
    const line = pts.map(p => [p[0], -p[1]]); x.beginPath(); trace(x, line, r); x.clip(); print2D(x); x.restore();
    x.beginPath(); trace(x, line, r); x.strokeStyle = "rgba(60,60,70,.22)"; x.lineWidth = .012; x.stroke(); map.dirty = true;
  };
  mesh(plane(w, h), print(map, { ink }), body, [0, 0, depth / 2 + .004], 1, 1);
  draw(); return { name, g, body, ink, draw, stickers: [], at, z: depth / 2, pts: edge, r: r + rim, depth };
}
/* a sticker follows the surface under it: over the edge of a sign and down its side, or round a hood */
function stick(s, kind, x, y, turn, size, surface, z = s.z) {
  const a = STICKERS[kind](), c = Math.cos(turn), n = Math.sin(turn), [X, Y, Z] = surface(x, y);
  const geo = drape(a.w * size, a.h * size, (p, q) => { const o = surface(x + p * c - q * n, y + p * n + q * c); o[0] -= X; o[1] -= Y; o[2] -= Z; return o; });
  s.stickers.push(mesh(geo, print(tex(a.canvas), { ink: s.ink, flat: 0 }), s.body, [X, Y, Z + z], 1, 5, true));
}
/* the same, wrapped round the post */
function stickRound(kind, y, angle, size = 1, turn = 0) {
  const a = STICKERS[kind](), W = a.w * size, H = a.h * size, big = Math.max(W, H) * (turn ? 1.2 : 1), x = canvas(big * 220, big * 220);
  x.translate(big * 110, big * 110); x.rotate(turn); x.drawImage(a.canvas, -W * 110, -H * 110, W * 220, H * 220);
  POST.stickers.push(mesh(wrap(R + .008, big, big, angle), print(tex(x.canvas), { ink: POST.ink }), rig, [0, y, 0], 1, 5));
}

/* ---------- post: y = 0 is the middle of the yellow sign ---------- */
const R = .35, POST = { name: "post", body: rig, ink: dial(), stickers: [] }, onPost = { ink: POST.ink }, UP = 1.33, LOW = -2.95;
tube(R, 16, "#ffffff", rig, [0, 0, 0], [0, 0, 0], { ...onPost, bars: 10 });
const band = (y, h, draw, w = 512) => { const x = canvas(w, Math.round(w * h / (R * Math.PI * 2))); draw(x, x.canvas.width, x.canvas.height); mesh(pipe(R + .003, h, 40, true, -Math.PI), print(tex(x.canvas), onPost), rig, [0, y, 0], 1, 1); };
const shade = (y, h, dome) => band(y, h, (x, w, H) => { // the shadow a sign throws on the post, with the light coming in under it
  x.fillStyle = "#c3c3c5"; x.fillRect(0, 0, w, H); x.globalCompositeOperation = "destination-out"; x.beginPath(); x.ellipse(w * .47, H, w * .17, H * dome, 0, 0, 7); x.fill();
});
shade(1.82, .95, .72); shade(-1.75, .5, .55); shade(-.98, .3, 0);
band(-2.42, 1.75, (x, w, H) => { // black and yellow stripes
  x.beginPath(); x.moveTo(0, H * .3); x.bezierCurveTo(w * .3, H * .3, w * .5, H * .2, w, H * -.1); x.lineTo(w, H); x.lineTo(0, H); x.clip();
  x.fillStyle = "#ffb000"; x.fillRect(0, 0, w, H); x.fillStyle = "#1c1407"; const s = H / 6.2;
  for (let i = -4; i < 14; i++) { x.beginPath(); x.moveTo(0, i * s); x.lineTo(w, i * s - s * 6); x.lineTo(w, i * s - s * 5.5); x.lineTo(0, i * s + s * .5); x.fill(); }
});
const collar = y => { tube(R + .05, .26, "#ffffff", rig, [0, y, 0], [0, 0, 0], { ...onPost, bars: 12 }); for (const k of [-1, 1]) plate(rect(.12, .32), .03, .2, "#ffffff", rig, POST.ink, [k * (R + .06), y, 0]); };
collar(UP); collar(LOW);

/* ---------- signs ---------- */
const face = faceLife(calm), S = {}, HALF = Math.PI / 2;
S.avatar = sign("avatar", ngon(3, 1.72, HALF), .42, [0, 2.82, .5], .075, .2);
mesh(front(grow(ngon(3, 1.72, HALF), .007), .427), paint("#d2d2d5", { ink: S.avatar.ink, flat: 1 }), S.avatar.body, [0, 0, .103], 1); const looks = gl.sketch("shape", 320); mesh(front(ngon(3, 1.72, HALF), .42), { kind: "face", ink: S.avatar.ink, map: looks, set: faceMood(face.pose) }, S.avatar.body, [0, 0, .106], 1);
for (const [x, y, turn] of [[0, -.95, 0], [-.83, .46, 1.047], [.83, .46, -1.047]]) { const g = group(S.avatar.body, [x, y, 0]); g.rotation.z = turn; plate(rect(.56, .16), .03, .28, "#ffffff", g, S.avatar.ink); }

let slide = 0, lean = 0; const ARM = 4.15, W = DATA.words;
S.social = sign("social", [[-1.5, 0], [-1.06, -.41], [1.42, -.41], [1.42, .41], [-1.06, .41]], .09, [-2.58, .4, 0], .075, .12, x => { x.fillStyle = "#0a7dff"; x.fillRect(-3, -2, 6, 4); arrowFace(x, slide, W.social); }); S.social.body.scale.setScalar(.9);
tube(.062, ARM, "#ffffff", S.social.g, [-ARM / 2, UP, 0], [0, 0, HALF], { ink: S.social.ink });
for (const x of [-3.3, -1.75]) { tube(.05, .55, "#ffffff", S.social.g, [x, UP - .27, 0], [0, 0, 0], { ink: S.social.ink }); tube(.1, .15, "#ffffff", S.social.g, [x, UP, 0], [0, 0, HALF], { ink: S.social.ink }); }

let booksIn = 1; const SHELF = { value: 0 }; // its own paleness: this sign keeps its colour longer when you come back from the shelf
/* the green sign to the shelf, clamped to the striped part of the post */
S.shelf = sign("shelf", [[-1.02, 0], [-.74, -.3], [.8, -.3], [.8, .3], [-.74, .3]], .07, [-1.5, -2.42, .1], .07, .12, x => { x.fillStyle = "#0fa968"; x.fillRect(-3, -2, 6, 4); shelfFace(x, lean, W.shelf, 1, booksIn); }, SHELF); S.shelf.g.rotation.y = .52;
for (const y of [-2.28, -2.56]) tube(.035, 1.2, "#ffffff", S.shelf.g, [-.8, y, -.02], [0, 0, HALF], { ink: S.shelf.ink });

let stride = 1.25, bagInHand = 1; const WORK = { value: 0 }, AMBER = "#ffb900", HEX = [0, -.12, .5];
S.work = sign("work", ngon(6, 1.02), .14, HEX, .075, .14, x => {
  x.fillStyle = AMBER; x.fillRect(-2, -2, 4, 4); x.save(); x.rotate(.52); x.fillStyle = "#dd9b00"; for (let i = -4; i < 5; i++) x.fillRect(i * .27 - .055, -.83, .12, 1.66); x.restore();
  x.beginPath(); trace(x, ngon(6, .96), .14); x.lineWidth = .13; x.strokeStyle = AMBER; x.stroke();
  x.translate(-.02, .04); x.scale(.6, .6); man(x, stride, { bag: bagInHand, color: "#3b3935", halo: AMBER });
}, WORK);
S.plate = sign("work", rect(1.98, .39), .05, [0, -1.45, .5], .085, .14, x => { x.fillStyle = AMBER; x.fillRect(-2, -1, 4, 2); x.scale(.01, .01); x.fillStyle = "#3b3935"; x.textAlign = "center"; x.textBaseline = "middle"; x.font = `500 27px ${SANS}`; x.fillText(W.work, 0, 2); }, WORK);
S.plate.ink.gray = S.work.ink.gray;

/* the traffic light, on a pipe that leaves the upper collar and comes back to the lower one */
{ const g = group(rig, [0, 0, 0], true), body = group(g, [1.98, -.7, .28], true), ink = dial(); body.scale.setScalar(.9); S.light = { name: "light", g, body, ink, stickers: [], z: .36, draw() {} }; }
const lightInk = S.light.ink, PURPLE = "#a04fff";
{ const x = 1.98, c = .42, pts = [[R, UP]], arc = (cx, cy, a) => { for (let i = 0; i <= 6; i++) { const t = a - i / 6 * HALF; pts.push([cx + Math.cos(t) * c, cy + Math.sin(t) * c]); } };
  pts.push([.9, UP]); arc(x - c, UP - c, HALF); pts.push([x, 0], [x, -2]); arc(x - c, LOW + c, 0); pts.push([.9, LOW], [R, LOW]);
  bent(pts.map(p => [p[0], p[1], 0]), .068, "#ffffff", S.light.g, lightInk);
  tube(.075, .16, "#ffffff", S.light.g, [1.5, LOW - .1, 0], [0, 0, 0], { ink: lightInk });
  bent([[1.5, LOW - .15, 0], [1.42, LOW - .5, .05], [1.12, LOW - .78, .1], [.7, LOW - .68, .16], [.25, LOW - .36, .3]].map(p => [p[0], p[1], p[2]]), .045, "#7a3bd6", S.light.g, lightInk);
  tube(.06, .1, "#ffffff", S.light.g, [.24, LOW - .35, .3], [HALF, 0, .6], { ink: lightInk }); }
plate(rect(1.36, 3.76), .3, .3, "#ffffff", S.light.body, lightInk, [.02, -.02, -.14]); plate(rect(1.27, 3.67), .26, .5, PURPLE, S.light.body, lightInk);
const lenses = [["time", 1.17], ["sky", 0], ["film", -1.17]].map(([id, y]) => {
  const g = group(S.light.body, [-.03, y + .02, 0]), map = { bytes: new Uint8Array(DOTS * DOTS), w: DOTS, h: DOTS, dirty: true }, o = { ink: lightInk };
  plate(rect(1.13, 1.12), .2, .1, "#ffffff", g, lightInk, [.03, -.03, .27], false); plate(rect(1.12, 1.11), .2, .12, PURPLE, g, lightInk, [0, 0, .28], false);
  for (const a of [-.44, .44]) for (const b of [-.43, .43]) { mesh(disk(.036, 16), paint("#ffffff", { ...o, flat: true }), g, [a, b, .345]); const cut = mesh(plane(.05, .01), paint("#8a6fc0", { ...o, flat: true }), g, [a, b, .348]); cut.rotation.z = a * 3 + b; }
  mesh(pipe(.5, .1, 40, true), paint("#5a2ba6", { ...o, side: BOTH }), g, [0, 0, .36]).rotation.x = HALF;
  mesh(disk(.5), { kind: "led", map, ...o }, g, [0, 0, .35], 1);
  mesh(hood(.53), paint("#ffffff", { ...o, side: BOTH, flat: true }), g, [0, 0, .33]); // the hood is lit from everywhere, only its edges are drawn
  mesh(hose(new Rope(hoodEdge(.53)), 90, .009, 6), paint(LINE, { ...o, flat: true }), g, [0, 0, .33], 1); sketch(() => hoodLines(.53), g, [0, 0, .33]);
  return { id, map, flash: 0 };
});

const edgeOf = s => overEdge(s.pts, s.r, s.depth, .045);
stick(S.avatar, "smile", -.23, .93, -.42, .74, edgeOf(S.avatar)); stick(S.social, "sparkle", -1.02, -.26, .1, .72, edgeOf(S.social));
stick(S.work, "smirk", -.62, .4, -.2, .72, edgeOf(S.work)); stick(S.work, "ticket", .7, -.18, -.62, .78, edgeOf(S.work));
/* on the traffic light: one leaf folds round the right side of the body, one mark sits inside the curved hood of the middle light */
stick(S.light, "sprout", .6, -.585, -.35, .86, overEdge(rect(1.27, 3.67), .26, .355, .1, .018), .352);
stick(S.light, "anger", 0, 0, 0, .84, inHood(.53, 2.45, .27, .3), .33); { const m = S.light.stickers[1]; m.position.x -= .03; m.position.y += .02; }
stickRound("cheer", 1.0, -.12, .82, -.05); stickRound("kite", -2.02, .15, .9, .1); stickRound("ghost", -3.62, -.25, .86, -.06); stickRound("sun", -4.12, .5, .84);
stickRound("mark", 4.5, .1, .9, .14); stickRound("smirk", 5.1, -.4, .9, .3); stickRound("sun", 3.4, 2.7, .9); stickRound("smile", -.9, 3.2, .8, .4);
tag(S.avatar.g, "avatar"); tag(S.social.g, "social"); tag(S.shelf.g, "shelf"); tag(S.work.g, "work"); tag(S.plate.g, "work"); tag(S.light.g, "light");
const SIGNS = [S.avatar, S.social, S.work, S.light, S.shelf, POST], shades = SIGNS;

/* ---------- suitcase ---------- */
const bag = group(scene, [0, 0, 0], true), bagTurn = group(bag, [0, 0, 0], true), bagMats = [];
{ const g = bagTurn, skin = (dark, pale, m) => { m.dye = hex(dark); bagMats.push([m.dye, hex(dark), hex(pale)]); return m; };
  const own = { ink: dial({ value: 0 }) }, body = () => skin("#2f2f2f", "#e3e3e5", paint("#fff", { ...own, flat: .45 })), strap = () => skin("#4b4b4b", "#c9c9cb", paint("#fff", { ...own, flat: .45 })), W = 2.05, H = 1.36, D = .78;
  mesh(slab(rect(W, H), .32, D), body(), g);
  const c = canvas(512, 340); c.scale(512 / W, 512 / W); c.translate(W / 2, H / 2); c.fillStyle = "#fff"; // a leaf shape in every corner
  for (const a of [-1, 1]) for (const b of [-1, 1]) { c.save(); c.scale(a, b); c.beginPath(); c.moveTo(.98, .28); c.quadraticCurveTo(1, .64, .62, .64); c.quadraticCurveTo(.66, .34, .98, .28); c.fill(); c.restore(); }
  const map = tex(c.canvas, false);
  for (const k of [1, -1]) { const m = Object.assign(strap(), { kind: "stencil", map, see: true }), p = mesh(plane(W, H), m, g, [0, 0, k * (D / 2 + .004)], 1); p.rotation.y = k > 0 ? 0 : Math.PI; }
  for (const X of [-.44, .44]) mesh(slab(rect(.21, H + .02), .02, D + .03), strap(), g, [X, 0, 0]);
  const top = H / 2, loop = [[-.42, top - .1], [-.42, top + .16], [-.36, top + .27], [-.24, top + .32], [0, top + .32], [.24, top + .32], [.36, top + .27], [.42, top + .16], [.42, top - .1]];
  mesh(hose(new Rope(loop.map(p => [...p, 0])), 60, .085), body(), g); bag.visible = false; }
/* ---------- three books: films, games, books. The one you are looking at steps out and takes its colour ---------- */
const pile = group(scene, [0, 0, 0], true), pileTurn = group(pile, [0, 0, 0], true), books = [["#a04fff", .4, 1.5, -.43], ["#0a7dff", .34, 1.3, -.04], ["#0fa968", .44, 1.42, .37]].map(([color, w, h, x], i) => {
  const g = group(pileTurn, [x, -.72, 0], true), own = { ink: dial({ value: 0 }), flat: .3 }, D = 1.06, T = .05, cover = hex(color), trim = [1, 1, 1], leaf = [1, 1, 1];
  const part = (pw, ph, r, d, dye, at) => mesh(slab(rect(pw, ph), r, d), Object.assign(paint("#fff", own), { dye }), g, [at[0], at[1] + h / 2, at[2]]);
  for (const k of [-1, 1]) part(T, h, .02, D, cover, [k * (w - T) / 2, 0, 0]); part(w, h, .035, T * 1.6, cover, [0, 0, D / 2 - T * .5]); part(w - T * 2, h - .1, .01, D - .1, leaf, [0, 0, -.01]);
  for (const [y, t] of [[h * .33, .05], [h * .26, .025], [-h * .34, .08]]) part(w + .012, t, .008, T * 1.6 + .014, trim, [0, y, D / 2 - T * .5]);
  return { g, x, up: 0, full: hex(color), pale: hex(["#dcdcdf", "#c9c9cd", "#e4e4e6"][i]), cover, trim, leaf };
});
pile.visible = false;
gl.bake(scene); // from here on only the joints move
const HAND = [-.19, -.23, .2], RACK = [-.42, -.02, .12]; // where the man holds it, on the yellow sign; where the books stand on the green one

/* ==========================================================
   Layout and picking
   ========================================================== */
let vw = 1, vh = 1, small = false, dist = CAM, unit = 1, homeAt = [0, 0];
let sharp = Math.min(devicePixelRatio, 2), drawn = ""; const svh = $(".svh"); // svh: as tall as the window with the address bar showing
function measure() {
  vw = innerWidth; vh = innerHeight; small = stacked.matches; gl.size(vw, vh, sharp); stage.style.width = vw + "px"; stage.style.height = vh + "px"; drawn = ""; // as big on the page as it is drawn: any other size stretches the post and moves it away from the finger
  const H = 2 * Math.tan(14 * Math.PI / 180), room = (small && svh.offsetHeight || vh) * (vw < 820 ? .56 : .6); // room: the part of the window the post gets when it stands on top (--post in home.css)
  dist = small ? vh / (H * Math.min(vw / 7.7, room / 7.5)) : Math.max(CAM, 12.6 / (H * vw / vh));
  unit = vh / (H * dist); // pixels per world unit at the post
  homeAt = small ? [.72, (vh * .5 - room * .5) / unit - .9] : [vw * .252 / unit, -.23];
  Object.assign(gl.cam, { px: 2 / H * vh / vw, py: 2 / H, dist });
}
const eye = [0, 0]; // the camera looks straight at the post, then the whole picture is moved to where the post stands
const toScreen = (n, x = 0, y = 0, z = 0) => { const [a, b, c] = apply(n.world, x, y, z), C = gl.cam, d = C.dist - c; return [(a * C.px / d - C.ox + 1) / 2 * vw, (1 - b * C.py / d + C.oy) / 2 * vh]; };
const toWorld = (x, y, z) => { const k = (dist - z) / dist / unit; return [(x - vw / 2 - eye[0] * unit) * k, (vh / 2 - eye[1] * unit - y) * k, z]; };
function pick(x, y) {
  const h = gl.pick(rig, x / vw * 2 - 1, 1 - y / vh * 2); if (!h) return null; const sign = h.joint.userData.sign; if (!sign) return null;
  const eye = sign !== "light" || h.joint !== S.light.body ? null : h.y > .605 ? "time" : h.y > -.565 ? "sky" : "film"; return { sign, eye, lens: eye };
}

/* ==========================================================
   Hover, cards, clicks
   ========================================================== */
const bagSpot = $(".bag-spot"); bagSpot.addEventListener("click", () => go("")); // sits over the suitcase, which is drawn on top of the page
const ptr = { x: innerWidth / 2, y: innerHeight / 2, vx: 0, vy: 0, over: false, stale: false, touch: !mouse, seen: 0 }, tip = $(".tip");
let hot = null, lens = "time", open = null, closeAt = Infinity, letGoAt = Infinity;
const cards = Object.fromEntries($$(".card").map(c => [c.dataset.card, c]));
const warm = () => doc.classList.add("warm"); // the pictures on the cards are fetched once the page has settled
function show(id) {
  closeAt = Infinity; if (open === id) return;
  if (open) cards[open].classList.remove("on"); open = id;
  music(DATA.song, id === "film"); if (id) { warm(); place(); cards[id].classList.add("on"); if (id === "social") spinCards(); if (id === "sky") lenses[1].shown = null; }
}
/* a panel closes almost at once, unless the pointer is on its way from the sign to the panel */
const hide = (ms = 70) => { closeAt = Math.min(closeAt, performance.now() + ms); };
function onTheWay() {
  if (!open || ptr.touch) return false; const b = cards[open].getBoundingClientRect(), [sx, sy] = toScreen((S[open] || S.light).body), m = 14;
  return ptr.x > Math.min(b.left, sx - 70) - m && ptr.x < Math.max(b.right, sx + 70) + m && ptr.y > Math.min(b.top, sy) - m && ptr.y < Math.max(b.bottom, sy) + m;
}
function place() { // keep the open card next to its sign
  if (!open) return; const c = cards[open], w = c.offsetWidth, h = c.offsetHeight;
  const put = (x, y, tail) => { c.style.translate = `${x}px ${y}px`; c.style.setProperty("--tail", `${tail}px`); };
  if (small) { const [x, y] = open === "social" || open === "shelf" ? toScreen(S[open].body, 0, -.5, 0) : toScreen(S.light.body, 0, -1.95, 0), l = clamp(x - w / 2, 12, vw - w - 12); put(l, Math.min(y + 12, vh - h - 12), clamp(x - l, 40, w - 40)); }
  else if (open === "social") { const [x, y] = toScreen(S.social.body, .72, -.52, 0), l = clamp(x - w * .8, 12, vw - w - 12); put(l, clamp(y + 18, 12, vh - h - 12), clamp(x - l, 40, w - 40)); }
  else if (open === "shelf") { const [x, y] = toScreen(S.shelf.body, .1, .42, 0), l = clamp(x - w * .75, 12, vw - w - 12); put(l, clamp(y - h - 16, 12, vh - h - 12), clamp(x - l, 40, w - 40)); }
  else if (open === "time") { const [x, y] = toScreen(S.light.body, .1, 1.95, 0), l = clamp(x - w * .85, 12, vw - w - 12); put(l, Math.max(12, y - h - 14), clamp(x - l, 40, w - 40)); }
  else { const [x, y] = toScreen(S.light.body, -.72, open === "sky" ? 0 : -1.2, .3), t = clamp(y - h * .28, 12, vh - h - 12); put(x - w - 16, t, y - t); }
}
/* where the camera leans while a sign is used: [turn, tilt, closer] */
const LEAN = { avatar: [-.02, .05, .02], social: [.07, .012, .022], shelf: [.05, -.03, .022], light: [-.075, 0, .02], work: [0, 0, .028] }, leaning = { a: 0, b: 0, c: 0, va: 0, vb: 0, vc: 0 };
function setHot(d) {
  const name = d && d.sign;
  if (d && d.sign === "light") lens = d.lens || lens;
  if (name !== hot) {
    hot = name || null; stage.style.cursor = hot ? "pointer" : ""; letGoAt = Infinity;
    if (hot && hot !== "bag") { push(hot, clamp(ptr.vx / 900, -1, 1) || .3, clamp(ptr.vy / 900, -1, 1)); }
    if (hot && hot !== "bag") play("hover", { pan: panAt(toScreen(S[hot].body)[0]), volume: ptr.vx || ptr.vy ? .6 + clamp(Math.hypot(ptr.vx, ptr.vy) / 2200) * .4 : .6 });
    if (hot === "social" && !slide) slide = .001; if (hot === "shelf" && !lean) lean = .001;
    tip.textContent = hot === "work" ? W.explore : hot === "bag" ? W.back : ""; tip.classList.toggle("on", !!tip.textContent && !ptr.touch);
  }
  if (hot === "social" || hot === "shelf") show(hot); else if (hot === "light") show(lens); else hide(ptr.touch ? 0 : 70);
}
/* signs hang on springs: they rock when the pointer brushes them, when you tap them, and a little in the wind */
const springs = Object.fromEntries(["avatar", "social", "work", "light", "shelf"].map(k => [k, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }]));
function push(name, x, y, k = 1) { const s = springs[name]; if (!s || calm) return; s.vy += x * 1.3 * k; s.vx += (y * .9 + (name === "social" ? .9 : 0)) * k; s.vz -= x * .5 * k; }
addEventListener("pointermove", e => {
  const now = performance.now(), dt = Math.max(8, now - ptr.seen), fresh = now - ptr.seen < 120, dx = e.clientX - ptr.x, dy = e.clientY - ptr.y; ptr.seen = now;
  ptr.vx = fresh ? mix(ptr.vx, dx / dt * 1000, .5) : 0; ptr.vy = fresh ? mix(ptr.vy, dy / dt * 1000, .5) : 0;
  ptr.x = e.clientX; ptr.y = e.clientY; ptr.touch = e.pointerType === "touch"; tip.style.translate = `${Math.min(e.clientX + 16, vw - 130)}px ${e.clientY + 18}px`;
  ptr.over = e.target === stage; ptr.bag = e.target === bagSpot; ptr.stale = !ptr.touch; if (Math.abs(dx) + Math.abs(dy) > 1) face.stir();
  ptr.card = !!(e.target.closest && e.target.closest(".card.on")); if (ptr.card) closeAt = Infinity;
}, { passive: true });
document.addEventListener("pointerleave", () => { ptr.over = false; ptr.stale = true; });
for (const c of Object.values(cards)) c.addEventListener("pointerleave", e => { if (e.pointerType !== "touch") hide(); });

/* the smiley: one tap nudges it, three quick taps send the sign round the post */
let taps = [];
function tapFace(x, y) {
  taps = taps.filter(t => clock - t < .8); taps.push(clock);
  const [ax, ay] = toScreen(S.avatar.body), kx = clamp((x - ax) / unit, -1, 1) ;
  const to = kx < 0 ? -1 : 1; if (to !== turnTo) { turnTo = to; taps = [clock]; } // the sign gives way on the side you press, and quick taps wind it up
  if (!calm) { nudge.v += to * 4.6; tapAt = clock; }
  face.poke(); const third = taps.length >= 3; play("knock", { pan: kx * .3, pitch: [0, 0, 0, 2.5, 3.3][taps.length] ?? 3.3, volume: .8 + taps.length * .1 }); if (third) { taps = []; whirl(to); }
}
/* hidden: press the three lights from top to bottom */
let code = 0, partyTill = 0, partyAt = -9; const ORDER = ["time", "sky", "film"];
function pressLight(id, x) {
  const l = lenses.find(q => q.id === id); if (!l) return; l.flash = 1; push("light", .5, .5, 1.4); code = id === ORDER[code] ? code + 1 : id === ORDER[0] ? 1 : 0; play("notch", { pan: panAt(x), pitch: [-12, -7, -5, 0][code] });
  if (code === 3) { code = 0; party(); }
}
function party() {
  partyAt = clock; partyTill = clock + 7; show(null); hot = null; [-12, -8, -5, 0, 4].forEach((q, i) => play("notch", { pitch: q, delay: i * .09, pan: (i - 2) * .15 })); $(".say").textContent = W.party;
  const box = $(".confetti"), colors = ["#0a7dff", "#ffb900", "#a04fff", "#0fa968", "#ff0a3c", "#1ff3ea"], [px, py] = toScreen(S.work.body);
  if (!calm) for (let i = 0; i < 90; i++) { const e = document.createElement("i"), a = Math.random() * Math.PI * 2, d = 120 + Math.random() * vh * .55; e.style.cssText = `left:${px}px;top:${py}px;background:${colors[i % 6]};--x:${Math.cos(a) * d}px;--y:${Math.sin(a) * d - vh * .2}px;--r:${Math.random() * 1400 - 700}deg;animation-delay:${Math.random() * .25}s;${i % 3 ? "" : "border-radius:50%;"}`; box.append(e); setTimeout(() => e.remove(), 3600); }
}
function press(name, x, y, d = {}) {
  if (name === "avatar") tapFace(x, y); else if (name === "work" || name === "shelf") go(name); else if (name === "light") pressLight(d.eye, x);
  else push(name, .8, .4, 1.4);
}
/* leaving for another page: push into the sign, then go */
function leave(href) { location.href = href; }
let finger = ""; addEventListener("pointerdown", e => { finger = e.pointerType; }, { capture: true, passive: true }); // older Safari does not say in a click what made it
let pushed = 0;
stage.addEventListener("pointerdown", e => { // with a mouse the smiley and the lights answer the moment you press
  if (e.pointerType !== "mouse" || e.button || intro.on || loading) return; const d = pick(e.clientX, e.clientY); if (d && (d.sign === "avatar" || d.sign === "light")) { pushed = e.timeStamp; press(d.sign, e.clientX, e.clientY, d); }
});
/* every other button ticks as it goes down */
addEventListener("pointerdown", e => { if (e.pointerType !== "mouse" || e.button || !e.target.closest || e.target.closest(".strip, .gate, .sound")) return; if (e.target.closest("button, a, .bag-spot, .palette li")) play("press", { pan: panAt(e.clientX) }); }, { passive: true });
stage.addEventListener("click", e => {
  if (intro.on || loading) return; ptr.touch = (e.pointerType || finger) === "touch"; ptr.x = e.clientX; ptr.y = e.clientY; const d = pick(e.clientX, e.clientY);
  if (ptr.touch) { if (d && !pages[d.sign]) { setHot(d); letGoAt = d.sign === "avatar" ? clock + 2.4 : Infinity; } else if (!d) setHot(null); }
  if (d && !(pushed && (d.sign === "avatar" || d.sign === "light"))) press(d.sign, e.clientX, e.clientY, d); pushed = 0;
});
stage.addEventListener("pointerdown", () => { if (pages[hot] && !intro.on) play("press", { pan: panAt(ptr.x) }), squeeze(panAt(toScreen(S[hot].body)[0])); }); for (const k of ["pointerup", "pointercancel", "blur"]) addEventListener(k, release);
// a finger anywhere else on the page closes the open card
addEventListener("pointerdown", e => {
  if (e.pointerType === "mouse" || intro.on || !(open || hot) || e.target === stage || e.target === bagSpot || (e.target.closest && e.target.closest(".card, [data-sign]"))) return;
  ptr.touch = e.pointerType === "touch"; setHot(null); closeAt = Math.min(closeAt, performance.now());
});
for (const b of $$("[data-sign]")) { // the same signs for the keyboard and screen readers
  const at = () => { const q = S[b.dataset.sign]; [ptr.x, ptr.y] = toScreen(q.body); ptr.vx = ptr.vy = 0; };
  b.addEventListener("focus", () => { if (b.matches(":focus-visible")) { at(); setHot({ sign: b.dataset.sign, lens: b.dataset.lens }); } });
  b.addEventListener("blur", () => { hot = null; hide(300); });
  b.addEventListener("click", () => { const n = b.dataset.sign; if (n === "avatar") whirl(1); else if (pages[n]) go(n); if (b.dataset.lens) show(b.dataset.lens); if (n === "social") { show("social"); $("button", cards.social).focus(); } });
}
addEventListener("keydown", e => { if (e.key === "Escape" && !$("dialog[open]")) { if (open) { show(null); hot = null; } else if (where) go(""); } });

/* the sign winds up, goes once around the post the way it was pushed (to: 1 right, -1 left), and comes back dizzy */
let spinAt = -9, dizzyTill = 0;
const nudge = { a: 0, v: 0 }, turnBy = { a: 0, v: 0, go: spinAt }; let turnTo = 1, tapAt = -9; // how far a tap has pushed the sign round the post, and how much of a full turn is still to go
function whirl(to = 1) { if (clock - spinAt < 1) return; turnTo = to; spinAt = clock; dizzyTill = clock + 3.4; play("whirl"); }
function turnSign(dt) { // measured frame by frame: a tap swings it 9° and it is back after .3 s; the spin waits a moment, then eases into one full turn
  if (calm) return 0; const st = clock - spinAt; if (st > .08 && turnBy.go !== spinAt) { turnBy.go = spinAt; turnBy.a = nudge.a - turnTo * Math.PI * 2; turnBy.v = nudge.v; nudge.a = nudge.v = 0; taps = []; }
  const hold = clock - tapAt < .39 && turnBy.go !== spinAt ? turnTo * .32 * Math.max(0, taps.length - 1) : 0;
  for (let i = 0; i < 2; i++) { nudge.a -= hold; spring(nudge, "a", "v", 188, 17.6, dt / 2); nudge.a += hold; spring(turnBy, "a", "v", 110, 21, dt / 2); }
  return nudge.a + turnBy.a;
}

/* ---------- socials: a looping row of cards you can drag ---------- */
const deck = $$(".deck > *"), pill = $(".pill"), pillText = $(".pill b"), ruler = $(".ruler"); let at = 0, aim = 0, dragging = false, deckRun = 0, shown = -1;
const pillSay = t => { const k = t.search(/[/@]/) + 1; pillText.replaceChildren(Object.assign(document.createElement("span"), { textContent: t.slice(0, k) }), t.slice(k)); pill.style.setProperty("--w", Math.ceil(pillText.scrollWidth) + "px"); };
/* scroll fast and the pill opens into a ruler: lines run past, every icon has its own mark, and the one in the middle lights up. Slow down and the icons slide back beside the name */
const STEP = 96, LINES = 12, marks = Array.from({ length: 37 }, () => ruler.appendChild(document.createElement("i"))), icons = deck.map(c => { const e = document.createElement("span"); e.append($(".pi", c).firstElementChild.cloneNode(true)); return ruler.appendChild(e); });
let dialed = 0, lastLine = 0, lastCard = 0, lineAt = 0, userAt = -9;
function drawRuler(dt, n) {
  const on = pill.classList.contains("dial") ? 1 : 0; dialed = calm ? on : damp(dialed, on, on ? 11 : 8, dt); if (Math.abs(dialed - on) < .002) dialed = on;
  const left = -(pill.offsetWidth / 2 - 29), gap = STEP / LINES;
  marks.forEach((m, i) => { const line = Math.round(at * LINES) + i - 18, x = (line - at * LINES) * gap, a = Math.abs(x), icon = Math.abs(line / LINES - Math.round(line / LINES)) * STEP; const o = icon < 21 || a > 124 ? 0 : (.03 + .29 * (1 - clamp(a / 112))) * dialed; m.style.opacity = o.toFixed(3); if (o > .001) m.style.transform = `translateX(${x.toFixed(2)}px) scaleY(${(1 + .47 * (1 - clamp(a / 112))).toFixed(3)})`; });
  icons.forEach((e, i) => { const d = around(i - at, n), a = Math.abs(d), near = clamp(1 - a), rest = clamp(1.5 - a * 2.2); e.style.opacity = mix(rest, .06 + .84 * smooth(near * 1.25 - .1), dialed).toFixed(3); e.style.transform = `translateX(${mix(left, d * STEP, dialed).toFixed(2)}px) scale(${mix(.62 * (.7 + .3 * rest), .74 + .26 * near, dialed).toFixed(3)})`; });
}
/* a tick for every line that passes and a deeper note for every card; only when you turn it, not when it turns by itself */
function rulerSound(now) {
  const line = Math.floor(at * LINES), card = Math.round(at), yours = dragging || clock - userAt < 2.2;
  if (card !== lastCard) { if (yours) play("notch", { pitch: -5 + clamp(Math.abs(pace) * .35, 0, 5), volume: .75, pan: panAt(toScreen(S.social.body)[0]) }); lastCard = card; lastLine = line; lineAt = now; }
  else if (line !== lastLine) { if (yours && now - lineAt > 26) { play("tick", { pitch: clamp(Math.abs(pace) * .5, 0, 7), volume: .8, pan: panAt(toScreen(S.social.body)[0]) }); lineAt = now; } lastLine = line; }
}
const around = (d, n) => ((d + n / 2) % n + n) % n - n / 2;
function spinCards() { if (!deckRun) deckRun = requestAnimationFrame(deckFrame); }
/* the row has weight: a push of the wheel or a throw sends it off, it slows down by itself and always stops on a card */
let pace = 0, deckT = 0, nextTurn = 0, pushedAt = -9, aim0 = 0;
function deckFrame(ms) {
  const n = deck.length, dt = clamp((ms - deckT) / 1000 || .016, .001, dragging ? .034 : .1), old = at; deckT = ms;
  if (open === "social" && !calm && !dragging && !ptr.card && !cards.social.contains(document.activeElement) && !ptr.touch) { if (!nextTurn) nextTurn = clock + 1.9; if (clock > nextTurn) { aim = Math.round(aim) + 1; nextTurn = clock + 1.9; } } else nextTurn = 0;
  if (!dragging && ms - pushedAt > 120 && aim !== Math.round(aim)) aim = Math.abs(aim - aim0) < .5 ? Math.round(aim0) + Math.sign(aim - aim0) : Math.round(aim); // the smallest push still turns one card
  if (calm) at = Math.round(aim); else if (dragging) { for (let i = 0; i < 2; i++) { pace += ((aim - at) * 900 - pace * 55) * dt / 2; at += pace * dt / 2; } } else { pace = damp(pace, (aim - at) * 4.6, 18, dt); at += pace * dt; }
  const fast = Math.abs(pace); if (!dragging) pill.classList.toggle("dial", fast > 5 || (fast > 2 && pill.classList.contains("dial")));
  const v = (at - old) / dt / 60, pull = clamp(Math.abs(v) * .5, 0, .06);
  deck.forEach((c, i) => { const d = around(i - at, n), a = Math.abs(d); c.style.transform = `translateX(${d * (a > 1 ? 30 : 34)}%) scale(${(1 - Math.min(a, 2) * .1) * (1 + pull)},${(1 - Math.min(a, 2) * .1) * (1 - pull)})`; c.style.zIndex = 10 - Math.round(a * 4); c.style.filter = `brightness(${(1 - Math.min(a, 1) * .6).toFixed(3)})${Math.abs(v) > .02 && a < 1.2 ? ` blur(${Math.min(2.5, Math.abs(v) * 22).toFixed(1)}px)` : ""}`; c.style.opacity = a > 1.9 ? 0 : 1; });
  drawRuler(dt, n); rulerSound(ms);
  const i = ((Math.round(at) % n) + n) % n;
  if (i !== shown) { shown = i; deck.forEach((c, k) => { c.inert = k !== i; }); pillSay(deck[i].dataset.show); }
  deckRun = open === "social" || Math.abs(aim - at) > .001 || fast > .01 || dialed > 0 && dialed < 1 ? requestAnimationFrame(deckFrame) : 0;
}
{ const box = $(".deck"); let x0 = 0, a0 = 0, moved = 0, speed = 0, movedAt = 0, lastX = 0;
  box.addEventListener("pointerdown", e => { if (e.button) return; dragging = true; userAt = clock; x0 = lastX = e.clientX; a0 = aim = at; moved = speed = 0; movedAt = e.timeStamp; spinCards(); });
  addEventListener("pointermove", e => { if (!dragging) return; const t = Math.max(1, e.timeStamp - movedAt); speed = mix(speed, (e.clientX - lastX) / t * 1000, .5); lastX = e.clientX; movedAt = e.timeStamp; moved = Math.max(moved, Math.abs(e.clientX - x0)); aim = a0 - (e.clientX - x0) / 230; if (moved > 4) pill.classList.add("dial"); });
  const stop = e => { if (!dragging) return; dragging = false; userAt = clock; const v = e.timeStamp - movedAt < 80 ? -speed / 230 : 0; aim = Math.round(at + clamp(v * .3, -8, 8) + (moved > 30 ? clamp((x0 - e.clientX) / 600, -.4, .4) : 0)); aim0 = aim; if (e.pointerType !== "touch" && (!e.target.closest || !e.target.closest(".card"))) hide(250); };
  addEventListener("pointerup", stop); addEventListener("pointercancel", stop);
  box.addEventListener("click", e => { if (moved > 5) e.preventDefault(); }, true); box.addEventListener("dragstart", e => e.preventDefault());
  // wheel or trackpad, in any direction: the harder you scroll the further it runs, and the page behind stays where it is
  cards.social.addEventListener("wheel", e => {
    e.preventDefault(); if (e.ctrlKey || dragging) return; const d = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * (e.deltaMode ? 33 : 1), now = performance.now();
    if (now - pushedAt > 120) aim0 = aim = Math.round(aim); pushedAt = now; userAt = clock; aim = clamp(aim + d / 110, at - 9, at + 9); spinCards();
  }, { passive: false });
  const turnCard = d => { aim = aim0 = Math.round(aim) + d; userAt = clock; spinCards(); };
  cards.social.addEventListener("keydown", e => { if (/^Arrow(Left|Right)$/.test(e.key)) { e.preventDefault(); turnCard(e.key === "ArrowLeft" ? -1 : 1); } });
  let back; pill.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(deck[shown].dataset.copy); } catch (_) { return; }
    pill.classList.add("done"); play("copied"); clearTimeout(back); back = setTimeout(() => pill.classList.remove("done"), 1500);
  });
}

/* ---------- clock and sky ---------- */
const P = DATA.place, sky = { temp: null, feels: null, rise: 6, set: 18, night: false, code: 0, wind: 0, wet: null, hours: null };
const clockParts = new Intl.DateTimeFormat("en-GB", { timeZone: P.tz, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
let second = 0, timeNow = null; const localTime = () => { const at = Math.floor(Date.now() / 1000); if (at === second) return timeNow; second = at; const p = Object.fromEntries(clockParts.formatToParts(new Date()).map(q => [q.type, +q.value])); return timeNow = [p.hour, p.minute, p.second]; };
let late = false; // the smiley gets sleepy between 23:00 and 5:00 there
function tellTime() {
  const [h, m, s] = localTime(), f = h + m / 60; sky.night = f < sky.rise || f > sky.set;
  $(".h-hand").style.rotate = `${f * 30}deg`; $(".m-hand").style.rotate = `${(m + s / 60) * 6}deg`; $(".s-hand").style.rotate = `${s * 6}deg`;
  const here = new Date(), diff = Math.round((f * 60 - here.getHours() * 60 - here.getMinutes()) / 30) / 2, d = around(diff, 24);
  const two = n => String(n).padStart(2, "0"), hhmm = q => `${two(Math.floor(q))}:${two(Math.floor(q % 1 * 60))}`;
  $(".offset").textContent = d ? `${d > 0 ? "+" : "−"}${Math.abs(d)}h` : ""; $(".digits").textContent = `${two(h)}:${two(m)}`; $(".where").textContent = P.city || "my city";
  $(".date").textContent = new Date().toLocaleDateString("en-GB", { timeZone: P.tz, weekday: "long", day: "numeric", month: "long" }); $(".diff").textContent = d ? `${Math.abs(d)} ${Math.abs(d) === 1 ? "hour" : "hours"} ${d > 0 ? "ahead of" : "behind"} you` : "Same time as you";
  // the weather panel
  const now = sky.night ? W.down : W.up; $(".temp").textContent = sky.temp == null ? "" : `${sky.temp}°`; $(".now").textContent = sky.temp == null ? now : W.sky[skyNow()]; $(".feels").textContent = sky.feels == null ? "" : `${W.feels} ${sky.feels}°`;
  $(".rise").textContent = hhmm(sky.rise); $(".set").textContent = hhmm(sky.set); $(".air").textContent = sky.temp == null ? "" : `${W.wind} ${Math.round(sky.wind)} km/h  ·  ${W.wet} ${sky.wet}%`; $(".hours").hidden = !sky.hours; if (sky.hours && sky.from !== h) nextHours(h);
  // the sun follows a hill: the horizon is crossed at sunrise and sunset
  const mid = (sky.rise + sky.set) / 2, half = (sky.set - sky.rise) / 2, y = q => 24 - 12 * Math.cos((q - mid) / 24 * Math.PI * 2) + 12 * Math.cos(half / 24 * Math.PI * 2);
  $(".arc path").setAttribute("d", Array.from({ length: 49 }, (_, i) => `${i ? "L" : "M"}${(i / 48 * 200).toFixed(1)} ${y(i / 2).toFixed(1)}`).join(""));
  const dot = $(".arc circle"); dot.setAttribute("cx", f / 24 * 200); late = h >= 23 || h < 5; dot.setAttribute("cy", y(f));
}
/* the next hours as one line, with a small picture and the temperature under every second hour */
function nextHours(h) {
  sky.from = h; const list = sky.hours.slice(h, h + 13), lo = Math.min(...list.map(q => q[0])), hi = Math.max(...list.map(q => q[0])), pt = list.map(([t], i) => [10 + i * 280 / 12, 50 - (hi === lo ? .5 : (t - lo) / (hi - lo)) * 38]);
  const line = pt.map(([x, y], i) => { if (!i) return `M${x} ${y}`; const [a, b] = pt[i - 1], m = (a + x) / 2; return `C${m} ${b} ${m} ${y} ${x} ${y}`; }).join(""); $(".hours .line").setAttribute("d", line); $(".hours .area").setAttribute("d", `${line}V62H${pt[0][0]}Z`);
  const c = $(".hours circle"); c.setAttribute("cx", pt[0][0]); c.setAttribute("cy", pt[0][1]);
  $(".hours ol").replaceChildren(...list.filter((_, i) => i % 3 === 0).map(([t], i) => { const li = document.createElement("li"), b = document.createElement("b"), q = document.createElement("small"); b.textContent = `${Math.round(t)}°`; q.textContent = i ? `${String((h + i * 3) % 24).padStart(2, "0")}:00` : "Now"; li.append(b, q); return li; }));
}
/* the weather outside right now, as one word. A preview address like ?sky=rain shows any of them */
const forced = new URLSearchParams(location.search).get("sky");
const skyNow = () => { const c = sky.code; if (forced) return forced in W.sky ? forced : "clear"; return c >= 95 ? "storm" : (c >= 71 && c <= 77) || c === 85 || c === 86 ? "snow" : c >= 51 ? "rain" : c === 45 || c === 48 ? "fog" : sky.wind >= 28 ? "wind" : c >= 2 ? "cloud" : "clear"; };
tellTime(); setInterval(tellTime, 1000);
const askSky = () => fetch(`https://api.open-meteo.com/v1/forecast?latitude=${P.lat}&longitude=${P.lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m&hourly=temperature_2m,weather_code&daily=sunrise,sunset&forecast_days=2&timezone=${encodeURIComponent(P.tz)}`)
  .then(r => r.json()).then(j => { sky.code = j.current.weather_code || 0; sky.wind = j.current.wind_speed_10m || 0; sky.wet = Math.round(j.current.relative_humidity_2m); sky.hours = j.hourly.temperature_2m.map((t, i) => [t, j.hourly.weather_code[i]]); sky.from = -1; const hr = s => +s.slice(11, 13) + +s.slice(14, 16) / 60; Object.assign(sky, { temp: Math.round(j.current.temperature_2m), feels: Math.round(j.current.apparent_temperature), rise: hr(j.daily.sunrise[0]), set: hr(j.daily.sunset[0]) }); tellTime(); }).catch(() => {});
if (P.city && P.lat != null && P.lon != null) { askSky(); setInterval(() => { if (!document.hidden) askSky(); }, 9e5); }

function screens(t) {
  const past = Math.min(.1, t - ledAt); if (past <= 0) return; ledAt = t; // the third light moves on every picture, the others when they change
  const wake = i => intro.on ? clamp((intro.t - 3.9 - i * .25) * 3) : 1, dimmed = (f, k) => (q, r) => f(q, r) * k;
  const [h, m] = localTime(), two = n => String(n).padStart(2, "0"), film = DATA.film ? `${DATA.film.title} - ${DATA.film.by}` : DATA.name, len = ledWidth(film) + 37, loop = len / 15 + 5, ft = t % loop;
  const time = words(two(h), 4, 15), mins = words(two(m), 22, 15), colon = Math.floor(t) % 2 ? () => 0 : (q, r) => q === 18 && (r === 17 || r === 19) ? 1 : 0;
  const w = skyNow(), fun = clock < partyTill, look = w === "clear" ? (sky.night && forced !== "clear" ? moonLed(t) : sunLed(t)) : w === "wind" ? windLed(t) : w === "fog" ? fogLed(t) : cloudLed(t, w === "cloud" ? "" : w);
  if (fun) { for (const [i, l] of lenses.entries()) led(l.map.bytes, i === 1 ? heartLed(t) : words(ledWidth(W.hi) > 36 ? W.hi : W.hi, 19 - ledWidth(W.hi) / 2, 15)); for (const l of lenses) { l.map.dirty = true; l.shown = null; } return; }
  const lit = f => (i => { const k = lenses[i].flash; return k > .03 ? (q, r) => Math.max(f(q, r), k * (1 - Math.hypot(q - 18, r - 18) / 26)) : f; });
  // each light is only drawn again when it shows something new
  const fresh = [`${h}:${m}:${Math.floor(t) % 2}:${wake(0) < 1 ? t : 1}:${lenses[0].flash > .03 ? t : 0}`, `${look.length}${w}:${Math.floor(t * 30)}:${lenses[1].flash > .03 ? t : 0}`, t], due = lenses.map((l, i) => l.shown !== fresh[i] && (l.shown = fresh[i], true));
  if (due[0]) led(lenses[0].map.bytes, lit(dimmed((q, r) => Math.max(time(q, r), mins(q, r), colon(q, r)), wake(0)))(0));
  if (due[1]) led(lenses[1].map.bytes, lit(dimmed(look, wake(1)))(1));
  wave = open === "film" ? Math.min(11, wave + past * 14) : Math.max(3, wave - past * 14);
  // the text slides between two dots: the light of a letter moves over from one dot to the next, so it never jumps
  const gone = ft * 15, whole = Math.floor(gone), part = gone - whole, text = open === "film" || ft > len / 15 ? null : words(film, 37 - whole, 15), glide = text && ((q, r) => { if (r < 14 || r > 23) return 0; const a = text(q, r), b = text(q + 1, r); return a + (b - a) * part; });
  led(lenses[2].map.bytes, lit(dimmed(glide || waveLed(t, wave), wake(2)))(2));
  if (due[1] && open === "sky") dots(lamp, lenses[1].map.bytes);
  for (const [i, l] of lenses.entries()) { if (due[i]) l.map.dirty = true; l.flash = l.flash > .03 ? l.flash * Math.exp(-past * 4.5) : 0; }
}
let wave = 3, ledAt = -1; const lamp = $(".lamp");

/* ==========================================================
   Loading: every picture is here before anything starts, so nothing pops in later. The man runs until then.
   ========================================================== */
const pct = $(".pct"), kept = []; let loading = true, loaded = 0, jumpTo = 0; // kept: holding on to the pictures keeps them ready to paint
async function loadAll() {
  const list = new Set(); for (const im of $$(".card img, .ban img")) list.add(im.getAttribute("src")); for (const r of rows) for (const t of r.tiles) list.add(t.src); for (const o of Object.values(DATA.things || {})) if (o.p) list.add(o.p); list.delete(""); list.delete(null);
  const all = [...list], jobs = [document.fonts.load("400 16px Inter"), document.fonts.load("500 16px Inter"), ...all.map((src, i) => { const im = (window.PICS && PICS.get(src)) || Object.assign(new Image(), { src }); kept.push(im); return i < 40 ? im.decode() : im.complete ? 0 : new Promise(r => { im.onload = im.onerror = r; }); })]; // the first ones are also unpacked, so they paint at once
  let n = 0; for (const j of jobs) Promise.resolve(j).catch(() => {}).then(() => { loaded = ++n / jobs.length; });
  await Promise.race([Promise.allSettled(jobs), new Promise(r => setTimeout(r, 9000))]); // a very slow line: start with what is here, the rest follows
  for (const r of rows) { r.seen = true; for (const t of r.tiles) for (const c of t.cut || []) if (!t.film) c.e.style.backgroundImage = `url("${t.src}")`; else c.e.style.backgroundImage = `url("${t.src}")`; } for (const im of $$(".wall img")) im.loading = "eager";
  doc.classList.add("warm"); await new Promise(r => requestAnimationFrame(() => r()));
  performance.mark("all-here"); if (intro.on && !jumpTo && !isLive()) await startGate();
  loading = false; viewAt = clock; doc.classList.remove("wait"); if (jumpTo) intro.t = jumpTo; if (page === pages.shelf) shelf.fresh(); if (openFirst) setTimeout(() => shelf.open(openFirst), 700);
  setTimeout(finishIntro, 12000); setTimeout(() => { for (const c of clips) if (!c.v) c.v = clip(c.t.film); for (const im of $$(".stats img")) im.loading = "eager"; }, intro.on ? 7000 : 1200); // the clips are last
}
/* a browser only lets a page make sounds after a click, so the intro waits for one; without an answer it starts in silence */
let gateOpen = false; const gate = $(".gate");
const startGate = () => new Promise(done => {
  gateOpen = true; gate.hidden = false; pct.hidden = true; doc.classList.add("gated"); const end = async v => { if (!gateOpen) return; gateOpen = false; removeEventListener("keydown", key); gate.classList.add("off"); if (v != null) { await begin(v); sayOn(); if (v) play("open"); } doc.classList.remove("gated"); setTimeout(() => { gate.hidden = true; }, 300); done(); };
  const key = e => { if ((e.key === "Enter" || e.key === " ") && !e.target.closest("button")) end(true); }; addEventListener("keydown", key);
  $(".begin").addEventListener("click", () => end(true)); $(".hush").addEventListener("click", () => end(false)); setTimeout(() => end(null), 12000);
});
/* what the intro sounds like: [second, sound, options] */
const SCORE = [[1.2, "zip"], [1.7, "pen", { pitch: -4, pan: .1 }], [1.98, "pen", { pitch: 1, pan: .25, volume: .7 }], [2.22, "pen", { pitch: -2, pan: -.1 }], [2.5, "pen", { pitch: 3, pan: .2, volume: .6 }], [2.74, "pen", { pitch: 0, pan: 0 }],
  [3.0, "press", { pan: .2, volume: 1.3 }], [3.02, "pull", { pitch: 0, pan: .2 }], [3.3, "press", { pan: 0, volume: 1.3 }], [3.32, "pull", { pitch: 4, pan: 0 }], [3.65, "press", { pan: -.3, volume: 1.3 }], [3.67, "pull", { pitch: 7, pan: -.3 }],
  [3.8, "notch", { pitch: -8, pan: .2, volume: .8 }], [4.0, "notch", { pitch: -5, volume: .8 }], [4.15, "notch", { pitch: -1, pan: -.3, volume: .8 }], [4.85, "colour"],
  ...[0, 2, 4, 7, 9, 12, 14, 16].map((pitch, i) => [5.0 + i * .062, "pop", { pitch, pan: (i % 2 ? .2 : -.2), volume: .75 }]), [5.5, "whirl"], [6.8, "land"]];
let cue = 0, foot = 0; function introSound() {
  if (!isLive()) { while (cue < SCORE.length && SCORE[cue][0] <= intro.t) cue++; return; }
  if (intro.t < 1.2) { const f = Math.floor(clock * 7 / Math.PI); if (f !== foot) { foot = f; play("step", { pitch: f % 2 ? 2 : 0, pan: f % 2 ? .06 : -.06, volume: .8 }); } }
  while (cue < SCORE.length && SCORE[cue][0] <= intro.t) { const [at, kind, o] = SCORE[cue++]; if (intro.t - at < .12) play(kind, o); } // after a skip only what comes next is heard
}
let shownPct = 0, warmed = 0; function drawLoader(dt) { // the running man, with how much is here
  const t = intro.t, gone = intro.on ? clamp((t - 1.25) / .3) : loading ? 0 : 1; if (gone >= 1) { loader.style.opacity = pct.style.opacity = 0; return; }
  loader.style.opacity = 1 - gone; const d = Math.min(devicePixelRatio, 2), W = Math.round(300 * d); if (loader.height !== W) loader.width = loader.height = W;
  lx.setTransform(1, 0, 0, 1, 0, 0); lx.clearRect(0, 0, W, W); lx.setTransform(110 * d, 0, 0, 110 * d, W / 2, W / 2); man(lx, clock * 7, { color: "#e3e3e6", halo: "#fff", spinner: true, bag: 0 });
  loader.style.transform = `translate(${vw / 2 - 150}px,${vh / 2 - 150}px) scale(${vh * .14 / 253 * (1 - inOut(gone) * .8)})`;
  shownPct = Math.max(shownPct, damp(shownPct, loaded * 100, 9, dt)); pct.textContent = `${Math.round(loaded === 1 && shownPct > 98 ? 100 : shownPct)}%`; pct.style.opacity = 1 - gone; pct.style.translate = `-50% ${(vh * .115).toFixed(0)}px`;
}

/* ==========================================================
   Intro: the cursors draw the post
   ========================================================== */
const loader = $(".loader"), lx = loader.getContext("2d"), BLUE = hex("#35b4ea");
/* selection boxes stay where they are drawn while the post turns inside them: [x, y, right, bottom] as parts of the window */
const BOXES = [[.38, .095, .627, .41, 3.3, 4.0, -.1, -.12], [.572, .44, .69, .985, 3.0, 3.8, .3, -.1], [.205, .445, .323, .67, 3.65, 4.15, -.16, .12, .115]].map(([l, t, r, b, from, to, dx, dy, drag = 0]) => {
  const el = document.createElement("div"); el.className = "sel"; el.innerHTML = '<i></i><i></i><i></i><i></i><b></b><svg viewBox="0 0 20 20"><path class="arrow" d="M2 2l6 16 2.6-7L18 8z"/><path class="cross" d="M10 1v18M1 10h18"/></svg>'; $(".draw").append(el);
  return { l, t, r, b, from, to, dx, dy, drag, el, tag: $("b", el), cur: $("svg", el) };
});
function finishIntro() { if (!intro.on) return; intro.on = false; doc.classList.remove("intro"); $(".draw").hidden = true; loader.style.opacity = pct.style.opacity = 0; PALE.value = WORK.value = 0; gl.dropLines(); try { sessionStorage.setItem("post", "1"); sessionStorage.setItem("booted", "1"); } catch (_) {} }
if (!intro.on) { doc.classList.remove("intro"); doc.classList.add("wait"); }
const skip = () => { if (gateOpen) return; if (intro.on && loading) { jumpTo = Math.max(jumpTo, 5.3); return; } if (intro.on && intro.t < 5.3) { intro.t = 5.3; } };
$(".skip").addEventListener("click", () => { if (gateOpen) $(".hush").click(); else if (intro.on && loading) jumpTo = 7.2; else if (intro.on) intro.t = Math.max(intro.t, 7.2); });
$(".again").addEventListener("click", () => { try { sessionStorage.removeItem("post"); } catch (_) {} location.reload(); });
addEventListener("pointerdown", e => { if (!e.target.closest || !e.target.closest(".skip")) skip(); }); addEventListener("keydown", skip); addEventListener("wheel", skip, { passive: true });

function drawIntro() {
  const t = intro.t;
  const ink = clamp((t - 1.6) / .35) * .75 * (1 - clamp((t - 5) / .25)); gl.clip(); gl.clear();
  if (t > 5.25) { for (const b of BOXES) b.el.classList.remove("on"); PALE.value = WORK.value = SHELF.value = 0; gl.render(); if (t > 5.75) doc.classList.remove("intro"); return; }
  // white shapes hide what is behind them, the blue lines go on top; near the end the colours come up through the white
  const up = clamp((t - 4.85) / .35); 
  if (up > 0) { PALE.value = WORK.value = SHELF.value = 1 - up; gl.render(); PALE.value = WORK.value = SHELF.value = 0; }
  else gl.blank();
  gl.wires(BLUE, ink);
  for (const b of BOXES) {
    const near = inOut((t - b.from + .9) / .9), g = inOut((t - b.from) / (b.to - b.from)), wide = small ? 1.9 : 1, tall = small ? .46 : 1, Y = v => small ? .29 + (v - .53) * tall : v, X = v => ((v - .5) * wide + .5) * vw;
    b.el.classList.toggle("on", near > 0 && t < 4.95); b.el.classList.toggle("drag", g > 0); if (near <= 0) continue;
    const x0 = X(b.l + b.drag * inOut((t - 4.2) / .65)), y0 = Y(b.t) * vh, w = Math.max(1, (X(b.r) - X(b.l)) * g), h = Math.max(1, (b.b - b.t) * tall * vh * g);
    b.el.style.transform = `translate(${x0}px,${y0}px)`; b.el.style.width = w + "px"; b.el.style.height = h + "px"; b.tag.textContent = `${Math.round(w)} × ${Math.round(h)}`;
    b.cur.style.transform = `translate(${b.dx * vw * (1 - near)}px,${b.dy * vh * (1 - near)}px)`;
    if (g > 0) { gl.clip(x0, vh - y0 - h, w, h); gl.clear(); gl.render(); }
  }
  gl.clip();
}

/* ==========================================================
   Home <-> projects
   ========================================================== */
let view = 0, viewFrom = 0, viewTo = 0, viewAt = -9, popAt = -9, swap = 0; const homeEl = $(".home"), TRIP = 1.05; let where = "", page = null, trip = "work"; // where: "" at home, or the page that is open; trip: the last page, it says which sign the camera flies through
let homeScroll = 0, hand = null;
function go(to, push = true, name = "") {
  const thing = to === "shelf" && DATA.things && DATA.things[name] ? name : "";
  if (to === where) { if (thing) shelf.open(thing); else if (to && name) toRow(name); return; }
  for (const d of $$("dialog[open]")) d.close(); if (loading) openFirst = ""; // an open picture belongs to the page you are leaving
  const jump = to && where, target = pages[to] || null; finishIntro(); show(null); hot = null; letGoAt = Infinity; getSelection().removeAllRanges(); hand = null; tip.classList.remove("on"); clearTimeout(swap); release(); play(to ? "open" : "close"); if (!to) play("land", { delay: .98 });
  viewFrom = view; viewTo = to ? 1 : 0; viewAt = clock; if (to) { if (!where) homeScroll = scrollY; trip = to; } else popAt = clock + .72; where = to;
  if (push) history.pushState(null, "", to ? target.hash + (name ? "/" + name : "") : location.pathname);
  doc.classList.add("moving"); doc.classList.toggle("at-work", !!to);
  const land = () => { page = target; homeEl.hidden = !!to; for (const p of Object.values(pages)) p.el.hidden = p !== page; scrollTo({ top: to ? 0 : homeScroll, behavior: "instant" }); if (to) { page.row = -1; if (to === "shelf") { shelf.fresh(); if (!name) showTab(0); } sizeRows(); if (thing) setTimeout(() => { if (where === "shelf") shelf.open(thing); }, 650); else if (name) toRow(name, true); } void doc.offsetWidth; doc.classList.remove("moving"); (to ? $("h2", page.el) : $("h1")).focus({ preventScroll: true }); };
  calm || jump ? land() : swap = setTimeout(land, to ? 330 : 200);
}
/* the shelf shows one part at a time */
const OLD = { "last-watched": "films", "every-film": "films", movies: "films", favourites: "films", "up-next": "watchlist", "in-numbers": "stats" };
function showTab(i) { const p = pages.shelf; p.tab = i; p.rows.forEach((r, k) => { r.el.hidden = k !== i; }); }
function setTab(i, quiet) {
  const p = pages.shelf; if (i < 0 || i === p.tab) return; const to = i > p.tab ? 1 : -1; showTab(i); const r = p.rows[i]; r.el.style.setProperty("--from", `${to * 46}px`); r.el.classList.remove("swap"); void r.el.offsetWidth; r.el.classList.add("swap"); r.at = clock; r.drawn = null;
  shelf.fresh(); sizeRows(); if (scrollY > 60) scrollTo({ top: 0, behavior: "instant" }); if (!quiet) play("notch", { pitch: [-12, -8, -5, 0, 4][i] ?? 0, pan: .2 }); if (where === "shelf") history.replaceState(history.state, "", `#shelf/${r.el.id.slice(2)}`);
}
const toRow = (name, now) => { if (page === pages.shelf) return setTab(page.rows.findIndex(q => q.el.id === "r-" + (OLD[name] || name)), now); const r = page && page.rows.find(q => q.el.id === "r-" + name); if (r) scrollTo({ top: r === page.rows[0] ? 0 : r.el.getBoundingClientRect().top + scrollY - vh * .12, behavior: now || calm ? "instant" : "smooth" }); };
const hashParts = () => { let h = location.hash; try { h = decodeURIComponent(h); } catch (_) {} return h.split("/"); }, fromHash = () => (Object.entries(pages).find(([, p]) => p.hash === hashParts()[0]) || [""])[0];
addEventListener("popstate", () => go(fromHash(), false, hashParts()[1] || ""));
for (const b of $$(".back")) b.addEventListener("click", () => go(""));
const plain = e => !(e.ctrlKey || e.metaKey || e.shiftKey || e.altKey);
for (const a of $$('a[href$="#projects"]')) a.addEventListener("click", e => { if (plain(e)) { e.preventDefault(); go("work"); } });
for (const a of $$('a[href*="#shelf"]')) a.addEventListener("click", e => { if (plain(e)) { e.preventDefault(); go("shelf", true, decodeURIComponent(a.hash).split("/")[1] || ""); } });

/* ---------- project strips: pictures cut into slices so they can bend round a cylinder ---------- */
const SLICE = 24, GAP = 16, rows = $$(".row").map(el => {
  const strip = $(".strip", el), tiles = !strip ? [] : $$("button", strip).map(b => {
    const im = $("img", b), src = im.getAttribute("src"), ratio = im.getAttribute("width") / im.getAttribute("height"), film = b.dataset.video; im.remove(); b.setAttribute("aria-label", im.alt); return { b, src, ratio, film };
  });
  return { el, strip, tiles, x: 0, v: 0, flow: 0, wait: 0, round: 1, spare: 0, drawn: null, seen: false };
});
const pages = Object.fromEntries([["work", "#projects"], ["shelf", "#shelf"]].map(([k, hash]) => { const el = $(hash); return [k, { el, hash, rows: rows.filter(r => el.contains(r.el)), index: $$(".index a", el), dot: $(".index i", el), row: -1, tab: k === "shelf" ? 0 : null }]; }));
/* where a point m of the unrolled strip ends up on screen */
function bendX(r, m) { const a = (m - r.flat) / r.bend; if (a <= 0) return m; const X = r.flat + r.bend * Math.sin(a), z = r.bend * (1 - Math.cos(a)), c = r.mid; return c + (X - c) * 1300 / (1300 + z); }
function sizeRows() {
  if (page === pages.shelf) shelf.size();
  if (page) for (const r of page.rows) {
    if (!r.strip || r.el.hidden) continue; const h = r.strip.clientHeight, s = SLICE, first = !r.w; r.w = r.strip.clientWidth; r.in = -parseFloat(getComputedStyle(r.strip).marginLeft) || 0; if (first) r.x = r.in; // in: where the text starts; the pictures start there too, but run on to the edge of the window
    const W0 = r.w - r.in; r.flat = r.in + W0 * (small ? .55 : .36); r.bend = W0 * (small ? .8 : 1.02); r.mid = r.in + W0 * .4; r.curl = Math.max(110, r.in * 2.1);
    r.edge = r.w; while (bendX(r, r.edge) < r.w && r.edge < r.w * 1.9) r.edge += 4; // this much strip fills the window up to its right edge
    for (const t of r.tiles) if (t.copy) t.b.remove(); r.tiles = r.tiles.filter(t => !t.copy);
    let x = 0; const lay = (t, first) => {
      const n = Math.max(2, Math.round(clamp(h * t.ratio, 96, Math.min(h * 1.75, r.w * .86)) / s)); t.w = n * s; t.x = x; x += t.w + GAP; t.off = null;
      const iw = Math.max(t.w, h * t.ratio), ih = iw / t.ratio; t.iw = iw; t.ih = ih; t.h = h;
      t.b.replaceChildren(); t.cut = Array.from({ length: n }, (_, i) => {
        const e = document.createElement(t.film ? "canvas" : "i"), more = i < n - 1 ? 3 : 0, from = (iw - t.w) / 2 + i * s, top = (ih - h) / 2;
        e.style.cssText = `visibility:hidden;width:${s + more}px;transform-origin:${s / 2}px 50%;height:${h}px;background-size:${iw}px ${ih}px;background-position:${-from}px ${-top}px;${i ? "" : "border-radius:var(--r) 0 0 var(--r);"}${i === n - 1 ? "border-radius:0 var(--r) var(--r) 0;" : ""}`;
        if (t.film) { e.width = s + more; e.height = Math.round(h); }
        if (r.seen) e.style.backgroundImage = `url("${t.src}")`; t.b.append(e); return { e, x: i * s, w: s, from, top, wide: s + more };
      });
    };
    // an endless row: the pictures repeat until they fill the window with one to spare, so one can move from the end to the front unseen
    const own = r.tiles.slice(); own.forEach(lay); r.spare = Math.max(...own.map(t => t.w)) + GAP + 60;
    while (x < r.edge + r.spare) for (const t of own) { const b = t.b.cloneNode(false); b.tabIndex = -1; b.setAttribute("aria-hidden", "true"); r.strip.append(b); const c = { ...t, b, copy: t }; bind(r, c); r.tiles.push(c); lay(c); }
    r.round = x; r.drawn = null;
  }
  mark();
}
/* a clip plays inside its bent tile: every slice is a small canvas that shows its part of the video */
const clips = rows.flatMap(r => r.tiles.filter(t => t.film).map(t => ({ r, t, v: null, last: -1 })));
const clip = src => { const v = Object.assign(document.createElement("video"), { src, muted: true, loop: true, playsInline: true, preload: "auto" }); v.setAttribute("playsinline", ""); return v; };
function playClips(on) {
  for (const c of clips) {
    const box = on && page.rows.includes(c.r) ? c.r.strip.getBoundingClientRect() : null, shown = box && box.bottom > 0 && box.top < vh ? c.r.tiles.filter(t => (t === c.t || t.copy === c.t) && t.off != null) : [];
    if (!shown.length || calm) { if (c.v && !c.v.paused) c.v.pause(); continue; }
    if (!c.v) c.v = clip(c.t.film);
    if (c.v.paused) c.v.play().catch(() => {}); if (c.v.readyState < 2 || c.v.currentTime === c.last && shown.length === c.shown) continue; c.last = c.v.currentTime; c.shown = shown.length;
    const q = c.v.videoWidth / c.t.iw;
    for (const t of shown) for (const k of t.cut) if (k.e.style.visibility !== "hidden") k.e.getContext("2d").drawImage(c.v, k.from * q, k.top * q, k.wide * q, t.h * q, 0, 0, k.e.width, k.e.height);
  }
}
const eager = new IntersectionObserver(list => { for (const e of list) if (e.isIntersecting) {
  const r = rows.find(q => q.strip === e.target); r.seen = true; eager.unobserve(e.target);
  for (const t of r.tiles) for (const c of t.cut || []) c.e.style.backgroundImage = `url("${t.src}")`;
} }, { rootMargin: "400px" });
rows.forEach(r => r.strip && eager.observe(r.strip));
let pull = null, openFirst = "";
const shelf = makeShelf(pages.shelf.el, DATA.things || {}, { words: W, closeTip: () => tip.classList.remove("on") });
const loop = (v, n) => ((v % n) + n) % n;
function layRow(r, enter) {
  const X0 = r.flat, BEND = r.bend, go = Math.round(r.x * 4) / 4, key = go + "," + enter + "," + r.eye; if (r.drawn === key) return; r.drawn = key;
  // every slice carries its own perspective (seen from the middle of the window): a shared 3D scene left hairlines between slices
  const cx = r.mid - SLICE / 2, cy = r.eye, look = `translate(${cx}px,${cy}px) perspective(1300px) translate(${-cx}px,${-cy}px) `;
  for (const t of r.tiles) {
    const off = loop(t.x + go + r.spare, r.round) - r.spare + enter; if (off > r.edge + 30 || off < -t.w - 60) { if (t.off !== null) { t.off = null; for (const c of t.cut) c.e.style.visibility = "hidden"; } continue; } // out of sight: leave it alone
    t.off = off;
    for (const c of t.cut) {
      const m = c.x + c.w / 2 + off, a = (m - X0) / BEND;
      const l = Math.min(1.5, (r.in + 6 - m) / r.curl); // past the text on the left they roll away too
      if (l > 0) c.e.style.transform = look + `translate3d(${r.in + 6 - r.curl * Math.sin(l) - c.w / 2}px,0,${-r.curl * (1 - Math.cos(l))}px) rotateY(${-l}rad)`;
      else if (a <= 0) c.e.style.transform = `translate3d(${c.x + off}px,0,0)`;
      else c.e.style.transform = look + `translate3d(${X0 + BEND * Math.sin(Math.min(a, 1.7)) - c.w / 2}px,0,${-BEND * (1 - Math.cos(Math.min(a, 1.7)))}px) rotateY(${Math.min(a, 1.7)}rad)`;
      c.e.style.visibility = a > 1.5 || l > 1.45 ? "hidden" : "";
    }
  }
}
const nearest = (r, x) => r.x + loop(x - r.x + r.round / 2, r.round) - r.round / 2; // the shortest way round to a place in the loop
function bind(r, t) { t.b.addEventListener("click", () => { if (r.el.dataset.page) leave(r.el.dataset.page); else if (t.b.dataset.id) shelf.open(t.b.dataset.id, shelf.rectOf(t.b), r.tiles.filter(q => !q.copy).map(q => q.b.dataset.id), t.b); else lightbox(r, t); }); }
for (const r of rows) {
  if (!r.strip) continue; r.strip.addEventListener("pointerdown", e => { if (e.button) return; pull = { r, x: e.clientX, last: e.clientX, from: r.x, moved: 0 }; r.v = 0; });
  r.strip.addEventListener("click", e => { if (r.moved > 6) { e.preventDefault(); e.stopPropagation(); } }, true);
  r.strip.addEventListener("wheel", e => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { e.preventDefault(); r.x -= e.deltaX; r.goal = null; r.v = 0; r.wait = clock + .6; } }, { passive: false });
  r.strip.addEventListener("pointerenter", e => { r.over = e.pointerType === "mouse"; }); r.strip.addEventListener("pointerleave", () => { r.over = false; });
  r.tiles.forEach(t => { bind(r, t); t.b.addEventListener("focus", () => { if (t.b.matches(":focus-visible")) { r.goal = nearest(r, r.in - t.x); r.v = 0; r.strip.scrollLeft = 0; } }); });
  r.strip.addEventListener("scroll", () => { r.strip.scrollLeft = 0; });
}
addEventListener("pointermove", e => { if (!pull) return; const { r } = pull, x = pull.from + (e.clientX - pull.x); r.goal = null; pull.moved = Math.max(pull.moved, Math.abs(e.clientX - pull.x)); r.v = (e.clientX - pull.last) * 60; pull.last = e.clientX; r.x = x; r.strip.classList.add("pulling"); });
const letGo = () => { if (!pull) return; pull.r.moved = pull.moved; pull.r.strip.classList.remove("pulling"); pull = null; };
addEventListener("pointerup", letGo); addEventListener("pointercancel", letGo);
const big = $(".light");
function lightbox(r, t) { const im = $("img", big); im.src = t.b.dataset.full || t.src; im.alt = t.b.getAttribute("aria-label"); $("p", big).textContent = im.alt; const a = $("a", big), l = r.el.dataset.link; a.hidden = !l; if (l) { a.href = l; a.textContent = r.el.dataset.linkText; } big.showModal(); }
big.addEventListener("click", e => { if (!e.target.closest("a")) big.close(); });

function mark() {
  if (!page) return; const { rows, index, dot, row } = page; let best = page.tab ?? 0; if (page.tab == null) rows.forEach((r, i) => { if (r.el.getBoundingClientRect().top < vh * .42) best = i; });
  if (page.tab == null && scrollY > 40 && innerHeight + scrollY >= doc.scrollHeight - 4) best = rows.length - 1;
  if (best === row && dot.style.translate) return; if (page.tab == null && row >= 0 && best !== row && clock - viewAt > 1.4) play("notch", { pitch: [0, -3, -5, -7, -10, -12, -15, -17, -19, -22, -24][best] ?? -24, pan: .2 }); page.row = best; index.forEach((a, i) => i === best ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current"));
  dot.style.translate = `0 ${index[best].offsetTop + index[best].offsetHeight / 2}px`;
}
for (const p of [pages.work]) p.index.forEach((a, i) => a.addEventListener("click", e => { e.preventDefault(); scrollTo({ top: p.rows[i].el.getBoundingClientRect().top + scrollY - vh * .12, behavior: calm ? "instant" : "smooth" }); }));
let sv = 0, lastY = 0; addEventListener("scroll", () => { mark(); if (small && (open || hot)) { hot = null; show(null); } }, { passive: true });

/* ==========================================================
   Text selection with round handles
   ========================================================== */
if (mouse) {
  const [a, b] = $$(".grip"); let raf = 0;
  const follow = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => {
    const s = getSelection(), on = s.rangeCount && !s.isCollapsed && $("main").contains(s.anchorNode), q = on ? [...s.getRangeAt(0).getClientRects()].filter(r => r.width > .5) : [];
    for (const g of [a, b]) g.classList.toggle("on", q.length > 0); if (!q.length) return;
    const f = q[0], l = q[q.length - 1], set = (g, x, r) => { g.style.height = r.height + "px"; g.style.translate = `${x}px ${r.top + scrollY}px`; }; set(a, f.left, f); set(b, l.right, l);
  }); };
  document.addEventListener("selectionchange", follow); addEventListener("resize", follow);
}

/* ==========================================================
   Every frame
   ========================================================== */
const checker = $(".check"); let before = performance.now(), clock = 0, turn = [0, 0], nextBlink = 3, bagSpin = 0, slow = 0, smear = 0, gust = 0, shownBlur = 0;
/* one spring step: pulls s[k] to 0 */
const spring = (s, k, v, pull, drag, dt) => { s[v] += (-pull * s[k] - drag * s[v]) * dt; s[k] += s[v] * dt; };
/* fast moves are smeared, like in a film */
function blurPage(speed, dt) {
  smear = damp(smear, calm ? 0 : clamp((speed - 260) / 420, 0, 5), 22, dt); const b = smear < .35 ? 0 : Math.round(smear * 4) / 4;
  if (b !== shownBlur) { shownBlur = b; stage.style.filter = b ? `blur(${b}px)` : ""; homeEl.style.filter = b && !small ? `blur(${b}px)` : ""; }
}
function frame(ms) {
  requestAnimationFrame(frame); if (document.hidden) return;
  const raw = (ms - before) / 1000, dt = Math.min(.05, Math.max(.001, raw)); before = ms;
  // a device that can't keep up gets a slightly softer picture instead of a slow one
  slow = raw > .024 && raw < .2 ? slow + 1 : Math.max(0, slow - .5); if (slow > 50 && sharp > 1 && !intro.on) { slow = 0; sharp = Math.max(1, sharp - .35); measure(); } clock += dt; if (intro.on) { intro.t = loading ? Math.min(1, intro.t + dt) : intro.t + dt; introSound(); if (intro.t > END) finishIntro(); } drawLoader(dt); if (loading) { if (!intro.on) viewAt = clock; if (warmed++ > 1) return; } // two pictures are drawn unseen, so that the first real one is quick; after that the line is left to the downloads
  view = calm ? viewTo : mix(viewFrom, viewTo, clamp((clock - viewAt) / TRIP));

  // where the post stands
  turn = [damp(turn[0], calm ? 0 : ptr.x / vw * 2 - 1, 4, dt), damp(turn[1], calm ? 0 : ptr.y / vh * 2 - 1, 4, dt)];
  { const [a, b, c] = LEAN[calm || view > .01 ? "" : hot] || LEAN[calm || view > .01 ? "" : open === "social" || open === "shelf" ? open : open ? "light" : ""] || [0, 0, 0]; for (const [k, v, g] of [["a", "va", a], ["b", "vb", b], ["c", "vc", c]]) { leaning[k] -= g; spring(leaning, k, v, 60, 12.5, dt); leaning[k] += g; } }
  let x = homeAt[0], y = homeAt[1], yaw = YAW + leaning.a + turn[0] * .03 + (calm ? 0 : Math.sin(clock * .55) * .012), pitch = PITCH + leaning.b + turn[1] * .015, roll = ROLL + (calm ? 0 : Math.sin(clock * .8) * .0035), size = 1, arm = ARMYAW;
  if (intro.on) {
    const t = intro.t, k = inOut((t - 5.75) / 1), spin = clamp((t - 5.35) / 1.5), e = spin < .5 ? 4 * spin ** 3 : 1 - (2 - 2 * spin) ** 3 / 2, flat = -Math.PI * .98 * (1 - smooth((t - 1.7) / 2.75));
    x = mix(.04, x, k); y = mix(y - .95, y, k); size = small ? 1 : mix(.6, 1, out((t - 1.6) / 3.4)); pitch *= k; roll *= k;
    yaw = flat + (yaw + Math.PI * 2) * e; arm = mix(-1.55 * (1 - smooth((t - 1.8) / .9)) - flat, arm, clamp(e * 1.2));
  }
  const near = small ? 0 : 1, leave = viewTo ? view : 0, home = viewTo ? 0 : view; // leave: 0 → 1 on the way out, home: 1 → 0 on the way back
  size *= 1 + .16 * inOut(leave / .4);
  size *= 1 + leaning.c; if (!small) { const st2 = checker.style; st2.setProperty("--ly", `${(-9 - leaning.a * 60 - turn[0] * 1.2).toFixed(2)}deg`); st2.setProperty("--lx", `${(5 + leaning.b * 50 + turn[1] * .8).toFixed(2)}deg`); }
  rig.scale.setScalar(size); eye[0] = x; eye[1] = y; const speed = (doc.classList.contains("moving") ? 1500 : 0) + (intro.on && intro.t > 5.4 && intro.t < 6.7 ? 1700 * Math.sin((intro.t - 5.4) / 1.3 * Math.PI) : 0); blurPage(speed, dt); gl.cam.ox = -2 * x * unit / vw; gl.cam.oy = -2 * y * unit / vh; rig.position.set(0, 0, 0); rig.rotation.set(pitch, yaw, roll); rig.visible = viewTo ? view < .36 : view < .97;
  if (!intro.on) { PALE.value = viewTo ? clamp((view - .06) / .26) : clamp((home - .5) / .3); WORK.value = SHELF.value = PALE.value; if (!viewTo) (trip === "work" ? WORK : SHELF).value = clamp((home - .82) / .14); }
  { const k0 = viewTo ? 0 : inOut(home / .92), k = trip === "work" ? k0 : 0, q = k0 - k; S.shelf.body.scale.setScalar(1 + q * 3.4); S.shelf.body.position.set(S.shelf.at[0] + q * 1.5 * near, S.shelf.at[1] + q * 2.3, S.shelf.at[2] + q * 2.6); S.work.body.scale.setScalar(1 + k * 3.1); S.work.body.position.set(HEX[0] + k * .3 * near, HEX[1] - k * .1, HEX[2] + k * 2.4); }
  S.social.g.rotation.y = arm; S.shelf.g.rotation.y = .52 * arm / ARMYAW;
  { // springs, wind, party
    const w = skyNow() === "wind" ? 1 : clamp(sky.wind / 45, .12, .8); gust = damp(gust, Math.max(0, Math.sin(clock * .31) * Math.sin(clock * .73 + 1)) * w, 1.5, dt);
    for (const [n, q] of Object.entries(springs)) { for (let i = 0; i < 2; i++) { spring(q, "x", "vx", 90, 4.2, dt / 2); spring(q, "y", "vy", 130, 5.2, dt / 2); spring(q, "z", "vz", 120, 5, dt / 2); }
      const b = S[n].body, breeze = calm ? 0 : Math.sin(clock * 1.7 + n.length) * gust * (n === "social" ? .09 : .025), pt = clock - partyAt, late2 = ["avatar", "social", "work", "light", "shelf"].indexOf(n) * .16, spin = !calm && pt < 3 ? Math.PI * 2 * inOut((pt - late2) / 1.3) : 0;
      if (n === "work") S.plate.g.rotation.y = spin; if (n !== "avatar" && n !== "social" && n !== "shelf") S[n].g.rotation.y = spin; else if (n === "shelf" || n === "social") S[n].g.rotation.y += spin;
      b.rotation.set(clamp(q.x, -.5, .5) + breeze, clamp(q.y, -.6, .6), clamp(q.z, -.3, .3)); }
  }
  S.avatar.g.rotation.y = AVYAW * (arm / ARMYAW) + turnSign(dt);
  scene.update();
  const lift = small && !doc.classList.contains("at-work") ? Math.min(scrollY, vh * 1.2) : 0; stage.style.transform = lift ? `translateY(${-lift}px)` : ""; { const o = small && view === 1 && scrollY > 24 ? "0" : ""; if (stage.style.opacity !== o) stage.style.opacity = o; }

  // pointer: only look for a sign when something moved
  { const now = performance.now(); if (now > closeAt && !dragging) { if (onTheWay() && now < closeAt + 420) ; else { show(null); closeAt = Infinity; } } }
  if (clock > letGoAt) { letGoAt = Infinity; setHot(null); }
  if (ptr.stale && !intro.on && !ptr.touch && !dragging && !ptr.card) { ptr.stale = false; if (view < .02 || view > .98) setHot(view > .5 ? (ptr.bag ? { sign: "bag" } : null) : ptr.over ? pick(ptr.x, ptr.y + lift) : null); }
  const focus = hot && hot !== "bag" ? hot : open === "social" || open === "shelf" ? open : open ? "light" : null;
  for (const s of shades) s.ink.gray.value = damp(s.ink.gray.value, focus && s.name !== focus && view < .02 ? 1 : 0, focus ? 11 : 15, dt);

  // avatar
  { const [ax, ay] = toScreen(S.avatar.body), dx = ptr.x - ax, dy = ptr.y - ay, l = Math.hypot(dx, dy) || 1, k = Math.min(1, l / 170); face.look = [dx / l * k, dy / l * k]; }
  face.near = focus === "avatar" ? 1 : 0; face.late = late || forced === "late"; face.dizzy = clock < dizzyTill && clock - spinAt > .3; face.party = clock < partyTill;
  face.step(dt);

  // socials word, walking man, screens
  if (slide) { slide += dt / .95; if (slide >= 1) slide = 0; S.social.draw(); }
  if (lean) { lean += dt / .7; if (lean >= 1) lean = 0; S.shelf.draw(); }
  const walking = focus === "work" && !calm, held = view > .015 && trip === "work" ? 0 : 1, stand = view > .015 && trip === "shelf" ? 0 : 1; if (stand !== booksIn) { booksIn = stand; S.shelf.draw(); }
  if (walking || held !== bagInHand) { if (walking) stride += dt * 7; bagInHand = held; S.work.draw(); }
  if (view < .9 && (!calm || clock < .5 || Math.floor(clock) !== Math.floor(clock - dt))) screens(clock);
  for (const s of SIGNS) s.stickers.forEach((m, i) => { const k = intro.on ? s === S.avatar || s === S.light ? 1 : back((intro.t - 4.95 - i * .06) / .35) : s === S.work && trip === "work" ? view > .01 && viewTo === 1 ? 1 : back((clock - popAt - i * .12) / .4) : 1; if (s === POST) m.visible = k > .3; else m.scale.setScalar(Math.max(.0001, k)); });

  // suitcase: from his hand to the right column
  const mine = trip === "work", thing = mine ? bag : pile, turned = mine ? bagTurn : pileTurn; bag.visible = mine && view > .015; pile.visible = !mine && view > .015;
  if (thing.visible) {
    const v = view, e = viewTo ? inOut((v - .05) / .72) : inOut(v / .8), grown = viewTo ? back((v - .02) / .75) : e, rest = small ? [vw - 64, 66] : [vw * .8605, vh * .305], from0 = mine ? S.work.body : S.shelf.body;
    const [px, py] = toScreen(from0, ...(mine ? HAND : RACK)); if (viewTo && !hand) hand = [px, py]; const from = viewTo ? hand : [px, py];
    thing.position.set(...toWorld(mix(from[0], rest[0], e), mix(from[1], rest[1], e) - (viewTo ? Math.sin(e * Math.PI) * vh * .03 : 0), 4));
    const full = (small ? 84 : Math.min(vw * .19, vh * .36)) / unit * (dist - 4) / dist / 2.05, inHand = from0.scale.x * rig.scale.x * (dist - 4) / dist * (mine ? .223 : .24);
    thing.scale.setScalar(Math.max(.01, mix(inHand, full * (mine ? 1 : 1.12), grown)));
    sv = damp(sv, dt ? (scrollY - lastY) / dt : 0, 6, dt); bagSpin += clamp(sv * .0045, -9, 9) * dt * (mine ? 1 : .5);
    if (Math.abs(sv) < 60) bagSpin = damp(bagSpin, Math.round(bagSpin / Math.PI / (mine ? 1 : 2)) * Math.PI * (mine ? 1 : 2), 4, dt); // settles facing you
    const side = hot === "bag" ? mine ? 1 : .5 : 0; turned.rotation.y = damp(turned.rotation.y, bagSpin + side, 12, dt); thing.rotation.set((mine ? .14 : .2) * e, (mine ? .24 : -.52) * e + (1 - e) * (viewTo ? mine ? -4.6 : -5.6 : -Math.PI * 2), (mine ? -.05 : 0) * e + Math.sin(e * Math.PI) * .22);
    const k = clamp(v * 1.5 - .4);
    if (mine) { for (const [c, dark, pale] of bagMats) for (let i = 0; i < 3; i++) c[i] = mix(dark[i], pale[i], k); }
    else books.forEach((b, i) => {
      const mineNow = page && page.row >= 0 && (page.rows[page.row].el.dataset.book === "all" || +(page.rows[page.row].el.dataset.book || 0) === i) ? 1 : 0; b.up = calm ? mineNow : damp(b.up, viewTo ? mineNow : 0, 7, dt); const c = Math.max(1 - k, b.up);
      for (let j = 0; j < 3; j++) { b.cover[j] = mix(b.pale[j], b.full[j], c); b.leaf[j] = .97; }
      b.g.position.set(b.x, -.72 + b.up * .2, b.up * .2); b.g.rotation.z = (i === 2 ? -.13 * (1 - b.up) : 0) - clamp(sv * .00012, -.2, .2) * (.5 + i * .35); // they sway while you scroll, the last one leans on the others
    });
    thing.update(scene.world);
  } else { bagSpin = bagTurn.rotation.y = pileTurn.rotation.y = 0; }
  lastY = scrollY;

  // strips
  const shown = page && !page.el.hidden, busy = shown && !!$("dialog[open]");
  if (shown) page.rows.forEach((r, i) => {
    if (!r.strip || r.el.hidden || !r.tiles[0].cut) return; const box = r.strip.getBoundingClientRect(); if (box.bottom < -90 || box.top > vh + 90) return; r.eye = Math.round(vh / 2 - box.top - box.height / 2);
    const held = pull && pull.r === r, drift = calm || busy || held || r.over || r.goal != null || clock < r.wait || r.strip.contains(document.activeElement) ? 0 : -16; r.flow = damp(r.flow, drift, 3, dt); // rows wander on by themselves until you touch or point at one
    if (r.goal != null) { r.x = calm ? r.goal : damp(r.x, r.goal, 8, dt); if (Math.abs(r.x - r.goal) < .5) r.goal = null; }
    else if (!held) { r.x += (r.v + r.flow) * dt; r.v = damp(r.v, 0, 2.6, dt); if (Math.abs(r.v) < 3) r.v = 0; }
    layRow(r, calm ? 0 : Math.round((1 - out((clock - Math.max(viewAt + .42 + i * .1, r.at || -9)) / .85)) * r.w * 1.05 * 10) / 10);
  });
  playClips(shown); if (shown && page === pages.shelf && !loading) shelf.frame(clock);
  if (open) place();
  // on the projects page only the suitcase is left: no new picture while it stands still
  const still = view === 1 && !intro.on ? [trip, turned.rotation.y.toFixed(3), sv.toFixed(0), ...books.map(b => b.up.toFixed(3)), vw, vh, sharp].join() : ""; if (still && still === drawn) return; drawn = still;
  if (intro.on && intro.t < END) { drawIntro(); looks.draw(faceNumbers(face.pose)); }
  else if (!small || lift < vh || view > 0) { gl.clear(); if (rig.visible) looks.draw(faceNumbers(face.pose)); gl.render(); } // clear first: drawing anything before it makes the browser wipe the canvas twice
}
addEventListener("resize", () => { const old = vw; measure(); if (page && (vw !== old || !small)) sizeRows(); }); // a phone that hides its address bar only changes the height: the rows can stay
measure();
doc.classList.add("ready");
for (const p of Object.values(pages)) p.el.hidden = true; showTab(0);
if (fromHash()) { where = trip = fromHash(); page = pages[where]; viewFrom = viewTo = view = 1; doc.classList.add("at-work"); homeEl.hidden = true; page.el.hidden = false; sizeRows(); const name = hashParts()[1] || ""; if (DATA.things && DATA.things[name]) openFirst = name; else if (name) toRow(name, true); }
loadAll();
requestAnimationFrame(frame);
/* the signs are printed again once the font is here */
document.fonts.load("500 20px Inter").then(() => { for (const q of [S.social, S.plate, S.shelf]) q.draw(); }).catch(() => {});
