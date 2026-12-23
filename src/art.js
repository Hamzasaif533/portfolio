/* Everything that is drawn by hand for the signpost: the walking man,
   the LED screens, the stickers and the sign faces. Plain canvas 2D, no pictures. */

/* ---------- shapes: one list of points draws both the 3D plate and its printed face ---------- */
export const ngon = (n, r, turn = 0) => Array.from({ length: n }, (_, i) => { const a = turn + i / n * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r]; });
export const rect = (w, h) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
/* grow a counter-clockwise outline evenly by d */
export function grow(pts, d) {
  const n = pts.length, normal = (a, b) => { const x = b[1] - a[1], y = a[0] - b[0], l = Math.hypot(x, y); return [x / l, y / l]; };
  return pts.map((p, i) => {
    const a = normal(pts[(i + n - 1) % n], p), b = normal(p, pts[(i + 1) % n]), k = d / (1 + a[0] * b[0] + a[1] * b[1]);
    return [p[0] + (a[0] + b[0]) * k, p[1] + (a[1] + b[1]) * k];
  });
}
/* works on a canvas and on anything else with the same drawing commands */
export function trace(c, pts, r) {
  const n = pts.length;
  pts.forEach((p, i) => {
    const to = q => { const x = q[0] - p[0], y = q[1] - p[1], l = Math.hypot(x, y), k = Math.min(r, l / 2) / l; return [p[0] + x * k, p[1] + y * k]; };
    const a = to(pts[(i + n - 1) % n]), b = to(pts[(i + 1) % n]);
    i ? c.lineTo(a[0], a[1]) : c.moveTo(a[0], a[1]);
    c.quadraticCurveTo(p[0], p[1], b[0], b[1]);
  });
  c.closePath();
}
export const SANS = 'Inter, "Segoe UI Variable Display", "Segoe UI", system-ui, -apple-system, Helvetica, Arial, sans-serif';
export const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = Math.ceil(w); c.height = Math.ceil(h); return c.getContext("2d"); };
const TAU = Math.PI * 2;
const blob = (x, cx, cy, r) => { x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill(); };

/* ---------- the walking man, cut from straight pieces like a real road sign. He walks right; 1 = half his height ----------
   halo: the sign colour, drawn round the near limbs so they read as separate pieces */
export function man(x, t, { color = "#333333", halo = "#fff", bag = 1, spinner = false } = {}) {
  const s = Math.sin(t), step = (a, b, len) => [a[0] + Math.sin(b) * len, a[1] + Math.cos(b) * len];
  const bar = (w, pts, edge) => { for (const [c, e] of edge ? [[halo, .1], [color, 0]] : [[color, 0]]) { x.strokeStyle = c; x.lineWidth = w + e; x.beginPath(); pts.forEach((q, i) => i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1])); x.stroke(); } };
  x.save(); x.translate(0, .3 - Math.abs(Math.cos(t)) * .05); x.lineCap = "butt"; x.lineJoin = "miter"; x.miterLimit = 3;
  const hip = [0, 0], neck = [.03, -.86], shoulder = [.02, -.74];
  const leg = (k, edge) => { const a = s * k * .56 + .06, b = Math.max(0, Math.cos(t) * k) * 1.05 + .16, knee = step(hip, a, .42); bar(.25, [[0, -.12], knee, step(knee, a - b, .44)], edge); };
  leg(-1);
  // far arm: bent, swings forward
  { const el = step([shoulder[0] + .03, shoulder[1]], .5 - s * .42, .33); bar(.17, [[shoulder[0] + .03, shoulder[1]], el, step(el, 1.75 - s * .3, .29)]); }
  bar(.32, [neck, hip]);
  leg(1, true);
  // near arm (his right one): hangs down a little behind him and holds the bag by its handle
  const el = step(shoulder, -.5 + s * .16, .36), hand = step(el, -.3 + s * .2, .3);
  if (bag > 0) {
    x.save(); x.translate(hand[0], hand[1]); x.rotate(.1 - s * .13); x.scale(bag, bag);
    for (const [c, e] of [[halo, .1], [color, 0]]) { x.strokeStyle = x.fillStyle = c; x.lineWidth = .065 + e; x.strokeRect(-.12, -.01, .24, .17); x.fillRect(-.29 - e / 2, .15 - e / 2, .58 + e, .41 + e); }
    x.restore();
  }
  bar(.18, [[shoulder[0], shoulder[1] - .05], el, hand], true); x.fillStyle = color; blob(x, hand[0], hand[1] + .01, .1);
  if (spinner) { x.strokeStyle = "#8f8f94"; x.lineWidth = .045; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; x.globalAlpha = .25 + .75 * (((i - Math.floor(t * 1.6)) % 8 + 8) % 8) / 7; x.beginPath(); x.moveTo(.1 + Math.cos(a) * .1, -1.14 + Math.sin(a) * .1); x.lineTo(.1 + Math.cos(a) * .21, -1.14 + Math.sin(a) * .21); x.stroke(); } }
  else { x.fillStyle = color; blob(x, .1, -1.14, .19); }
  x.restore();
}

function star(x, n, R, r) { x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i / n * Math.PI - Math.PI / 2, q = i % 2 ? r : R; x.lineTo(Math.cos(a) * q, Math.sin(a) * q); } x.closePath(); }

/* ---------- LED screens: 5×7 letters on a fine round grid ---------- */
const FONT = { 0: "3E5149453E", 1: "00427F4000", 2: "4261514946", 3: "2141454B31", 4: "1814127F10", 5: "2745454539", 6: "3C4A494930", 7: "0171090503", 8: "3649494936", 9: "064949291E", A: "7E1111117E", B: "7F49494936", C: "3E41414122", D: "7F4141221C", E: "7F49494941", F: "7F09090901", G: "3E4149497A", H: "7F0808087F", I: "00417F4100", J: "2040413F01", K: "7F08142241", L: "7F40404040", M: "7F020C027F", N: "7F0408107F", O: "3E4141413E", P: "7F09090906", Q: "3E4151215E", R: "7F09192946", S: "4649494931", T: "01017F0101", U: "3F4040403F", V: "1F2040201F", W: "3F4038403F", X: "6314081463", Y: "0708700807", Z: "6151494543", "-": "0808080808", ":": "0036360000", ".": "0060600000", ",": "0050300000", "'": "0005030000", "!": "00005F0000", "?": "0201510906", "&": "3649552250", "+": "08083E0808", "/": "2010080402" };
export const ledText = s => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
export const ledWidth = s => ledText(s).length * 6;
export const DOTS = 37; const MID = 18;
/* lit(col, row) returns 0…1 for every light; the shader in looks.js draws them */
export function led(table, lit) { for (let r = 0, i = 0; r < DOTS; r++) for (let q = 0; q < DOTS; q++, i++) table[i] = Math.hypot(q - MID, r - MID) < MID - .6 ? Math.min(1, Math.max(0, lit(q, r))) * 255 : 0; }
export const words = (text, x0, y0) => { const s = ledText(text); return (q, r) => {
  const a = Math.floor(q - x0), row = r - y0; if (a < 0 || row < 0 || row > 6 || a % 6 === 5) return 0;
  const g = FONT[s[Math.floor(a / 6)]]; return g ? parseInt(g.substr(a % 6 * 2, 2), 16) >> row & 1 : 0;
}; };
export const sunLed = t => (q, r) => {
  const x = q - MID, y = r - MID, d = Math.hypot(x, y); if (d > 4.3 && d < 6.7) return 1;
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + t * .35, k = 10.4 + Math.sin(t * 2.4) * .7, dx = Math.abs(x - Math.round(Math.cos(a) * k)), dy = Math.abs(y - Math.round(Math.sin(a) * k)); if (dx + dy <= 1) return .95; }
  return 0;
};
export const moonLed = t => (q, r) => {
  const x = q - MID, y = r - MID, d = Math.hypot(x, y); if (d < 9.5 && Math.hypot(x - 4.5, y + 3) > 8) return 1;
  const i = [[25, 11], [28, 19], [22, 16]].findIndex(p => Math.abs(p[0] - q) + Math.abs(p[1] - r) <= (p[0] === 25 ? 1 : 0)); return i < 0 ? 0 : .5 + .5 * Math.sin(t * 2.5 + i * 2);
};
/* real weather: a cloud, with rain, storm, fog or wind under or around it */
const puff = (x, y) => Math.hypot(x + 5, y - 1) < 4.6 || Math.hypot(x - 1, y + 2.5) < 6.2 || Math.hypot(x - 7, y + .6) < 4.4 || (y > 0 && y < 5.6 && Math.abs(x - 1) < 9.5);
const rim = (x, y) => puff(x, y) && !(puff(x - 1, y) && puff(x + 1, y) && puff(x, y - 1) && puff(x, y + 1));
export const cloudLed = (t, under = "") => (q, r) => {
  const x = q - MID + Math.sin(t * .8) * 1.2, y = r - MID + (under ? 5 : 1); if (rim(Math.round(x), y)) return 1; if (puff(Math.round(x), y)) return .16;
  if (under === "rain" && y > 6 && y < 19) { const c = Math.round(x) + 9; return c >= 0 && c < 19 && c % 4 === 1 && ((y + c * 3 - Math.floor(t * 16)) % 7 + 7) % 7 < 3 ? .95 : 0; }
  if (under === "storm" && y > 5 && t % 2.2 < .5 + .2 * Math.sin(t * 40)) return [[2, 6], [1, 7], [1, 8], [0, 9], [3, 9], [2, 9], [1, 9], [2, 10], [1, 11], [1, 12], [0, 13], [0, 14]].some(p => p[0] === Math.round(x) && p[1] === y) ? 1 : 0;
  if (under === "snow" && y > 6 && y < 19) { const c = Math.round(x) + 9; return c >= 0 && c < 19 && c % 5 === 1 && ((y + c * 5 - Math.floor(t * 5)) % 6 + 6) % 6 === 0 ? .95 : 0; }
  return 0;
};
export const windLed = t => (q, r) => { // three gusts that end in a curl
  for (const [y, from, to, k] of [[12, 5, 25, 0], [18, 8, 31, 1.3], [24, 6, 22, 2.4]]) { const run = ((t * 13 + k * 9) % 44) - 6, on = q >= from && q <= to && Math.abs(r - y - Math.round(Math.sin(q * .45 + k) * .8)) < 1; if (on) return q < run && q > run - 24 ? 1 : .14; if (run > to && Math.abs(Math.hypot(q - to, r - y + 3) - 3) < .6 && q >= to) return run - to < 14 ? 1 : .14; }
  return 0;
};
export const fogLed = t => (q, r) => { const i = (r - 10) / 4; return i === Math.floor(i) && i >= 0 && i < 5 && (q + Math.floor(t * (i % 2 ? 4 : -4)) + i * 7 + 400) % 13 < 9 ? .9 : 0; };
export const heartLed = t => (q, r) => { const k = 1 + .12 * Math.sin(t * 9), x = (q - MID) / 9.5 / k, y = -(r - MID - 1) / 9.5 / k; return (x * x + y * y - 1) ** 3 - x * x * y ** 3 < 0 ? 1 : 0; };
export const waveLed = (t, k) => (q, r) => { if (q < 4 || q > 32 || q % 2) return 0; const e = 1 - Math.abs(q - MID) / 17, h = Math.max(0, Math.sin(q * .9 + t * 5) * .5 + Math.sin(q * .37 - t * 7.3) * .5) * e * k; return Math.abs(r - MID) <= h ? 1 : 0; };

/* ---------- stickers: draw anything, get a white die-cut edge with a thin grey line ---------- */
export function sticker(w, h, draw, peel) {
  const px = 170, pad = .1, W = (w + pad * 2) * px, H = (h + pad * 2) * px, art = canvas(W, H), out = canvas(W, H), flat = canvas(W, H);
  art.translate(W / 2, H / 2); art.scale(px, px); art.lineCap = art.lineJoin = "round"; art.textAlign = "center"; art.textBaseline = "middle"; draw(art);
  const ring = (color, r) => {
    flat.globalCompositeOperation = "copy"; flat.drawImage(art.canvas, 0, 0); flat.globalCompositeOperation = "source-in"; flat.fillStyle = color; flat.fillRect(0, 0, W, H);
    for (let i = 0; i < 28; i++) out.drawImage(flat.canvas, Math.cos(i / 28 * TAU) * r, Math.sin(i / 28 * TAU) * r);
    out.drawImage(flat.canvas, 0, 0);
  };
  ring("#b9b9b9", 11.5); ring("#ffffff", 9.5); out.drawImage(art.canvas, 0, 0);
  if (peel) { // a lifted corner, bottom right
    const k = .15 * px, X = W - 5, Y = H - 5;
    out.globalCompositeOperation = "destination-out"; out.beginPath(); out.moveTo(X + 9, Y - k); out.lineTo(X - k, Y + 9); out.lineTo(X + 9, Y + 9); out.fill();
    out.globalCompositeOperation = "source-atop"; out.fillStyle = "#e4e4e4"; out.strokeStyle = "#b9b9b9"; out.lineWidth = 2;
    out.beginPath(); out.moveTo(X, Y - k); out.lineTo(X - k, Y); out.lineTo(X - k * .9, Y - k * .9); out.closePath(); out.fill(); out.stroke();
  }
  return { canvas: out.canvas, w: w + pad * 2, h: h + pad * 2 };
}
const label = (text, size, color, font = `600 ${size * 100}px ${SANS}`) => x => { x.scale(.01, .01); x.font = font; x.fillStyle = color; x.fillText(text, 0, 0); };
const shape = (x, pts, r, fill) => { x.fillStyle = fill; x.beginPath(); trace(x, pts, r); x.fill(); };
export const STICKERS = {
  smile: () => sticker(.9, .5, x => { // a violet label cut like a plus sign, with a lifted end
    shape(x, [[-.42, -.12], [-.2, -.12], [-.2, -.22], [.22, -.22], [.22, -.12], [.44, -.12], [.3, .13], [.22, .13], [.22, .22], [-.2, .22], [-.2, .12], [-.42, .12]], .015, "#9600ff");
    x.fillStyle = "rgba(255,255,255,.35)"; x.beginPath(); x.moveTo(.44, -.12); x.quadraticCurveTo(.3, -.04, .24, .13); x.lineTo(.3, .13); x.fill();
    x.translate(-.02, .01); label("(•‿•)", .19, "#fff")(x);
  }),
  sparkle: () => sticker(.52, .56, x => { for (const [a, b, k] of [[.05, .02, .24], [-.17, -.15, .11], [-.07, .2, .1]]) { x.save(); x.translate(a, b); x.scale(k, k); star(x, 4, 1, .32); x.fillStyle = "#ffd21a"; x.strokeStyle = "#ffd21a"; x.lineWidth = .16; x.stroke(); x.fill(); x.restore(); } }),
  smirk: () => sticker(.7, .36, x => {
    shape(x, [[-.34, -.09], [-.24, -.17], [.2, -.17], [.34, -.02], [.24, .17], [-.26, .17]], .05, "#1ff3ea");
    x.fillStyle = "rgba(255,255,255,.7)"; x.beginPath(); x.moveTo(.34, -.02); x.quadraticCurveTo(.2, .02, .24, .17); x.fill(); x.translate(-.03, 0); label('(¬_¬")', .18, "#1f3a3a")(x);
  }),
  ticket: () => sticker(.56, .32, x => {
    x.fillStyle = "#ffb900"; x.beginPath(); x.roundRect(-.28, -.15, .56, .3, .02); x.fill(); x.globalCompositeOperation = "destination-out"; blob(x, 0, -.16, .05); blob(x, 0, .16, .05); x.globalCompositeOperation = "source-over"; label("TRY.IT", .145, "#333")(x);
  }),
  cheer: () => sticker(.78, .26, label("\\(^o^)/", .24, "#0a6cff", '700 23px "Segoe Print", "Bradley Hand", "Comic Sans MS", cursive')),
  anger: () => sticker(.34, .34, x => { x.strokeStyle = "#ff1f2e"; x.lineWidth = .045; for (let i = 0; i < 4; i++) { x.save(); x.rotate(i * Math.PI / 2 + .2); x.beginPath(); x.moveTo(.045, -.15); x.quadraticCurveTo(.045, -.045, .15, -.045); x.stroke(); x.restore(); } }),
  sprout: () => sticker(.34, .34, x => { x.strokeStyle = x.fillStyle = "#4fc414"; x.lineWidth = .04; x.beginPath(); x.moveTo(0, .15); x.quadraticCurveTo(.02, .05, 0, -.02); x.stroke(); for (const k of [-1, 1]) { x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(k * .05, -.16, k * .16, -.13); x.quadraticCurveTo(k * .15, .02, 0, 0); x.fill(); } }),
  kite: () => sticker(.44, .62, x => { shape(x, [[-.05, -.3], [.21, -.06], [.05, .3], [-.21, .06]], .02, "#9dff1f"); x.scale(.0095, .0095); x.translate(-16, -16); x.strokeStyle = "#1f3a10"; x.lineWidth = 3; x.stroke(new Path2D("M7 6v20M7 16h14M13 6h12l-8 20")); }),
  ghost: () => sticker(.62, .7, x => {
    x.fillStyle = "#ff0a3c"; x.beginPath(); x.arc(0, .06, .27, Math.PI, 0); x.lineTo(.27, .3); for (let i = 0; i < 3; i++) { x.lineTo(.27 - i * .18 - .09, .2); x.lineTo(.27 - (i + 1) * .18, .3); } x.closePath(); x.fill();
    x.beginPath(); x.moveTo(-.24, -.02); x.lineTo(-.16, -.33); x.lineTo(-.02, -.18); x.fill();
    for (const k of [-.1, .12]) { x.fillStyle = "#fff"; x.beginPath(); x.ellipse(k, .06, .085, .1, .2, 0, TAU); x.fill(); x.fillStyle = "#4d0012"; x.beginPath(); x.ellipse(k + .025, .07, .05, .065, .2, 0, TAU); x.fill(); }
  }),
  sun: () => sticker(.62, .62, x => { x.fillStyle = "#f2ff00"; x.save(); x.scale(.31, .31); star(x, 9, 1, .8); x.fill(); x.restore(); x.strokeStyle = "#2b2b00"; x.lineWidth = .045; x.beginPath(); x.arc(0, 0, .085, 0, TAU); x.stroke(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; x.beginPath(); x.moveTo(Math.cos(a) * .14, Math.sin(a) * .14); x.lineTo(Math.cos(a) * .2, Math.sin(a) * .2); x.stroke(); } }),
  mark: () => sticker(.7, .7, x => { x.fillStyle = "#9600ff"; x.beginPath(); x.roundRect(-.34, -.34, .68, .68, .1); x.fill(); x.fillStyle = "#c983ff"; for (let i = 0; i < 9; i++) blob(x, -.26 + i * .065, .24 - (i % 3) * .05, .02); x.scale(.016, .016); x.translate(-16, -17); x.strokeStyle = "#fff"; x.lineWidth = 3.2; x.stroke(new Path2D("M7 6v20M7 16h14M13 6h12l-8 20")); }),
};

/* ---------- faces of the signs. x is scaled so 1 = one world unit, y points down ---------- */
export function arrowFace(x, k, word = "Socials", M = 1) { // k: 0 → 1 while the word leaves, chevrons run through, and it comes back. M = -1: the sign points right (Arabic page)
  const chevron = dx => { x.beginPath(); for (const [a, b] of [[-1.05, 0], [-.76, -.3], [-.46, -.3], [-.74, 0], [-.46, .3], [-.76, .3]]) x.lineTo((a + dx) * M, b); x.closePath(); x.fill(); };
  const put = dx => { chevron(dx); x.save(); x.translate(dx * M, 0); x.scale(.01, .01); x.font = `500 45px ${SANS}`; x.textBaseline = "middle"; x.textAlign = M > 0 ? "left" : "center"; x.fillText(word, M > 0 ? -31 : -42, M > 0 ? 2 : 6); x.restore(); };
  x.fillStyle = "#fff"; if (!k) return put(0);
  const e = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
  if (k < .4) put(-e(k / .35) * 2.9); if (k > .6) put((1 - e((k - .62) / .38)) * 2.9);
  for (let i = 0; i < 4; i++) chevron(3 - (k - .1) / .8 * 7 + i * .44);
}
/* the green Shelf sign: three books that lean over when you look at it (k: 0 → 1) */
export function shelfFace(x, k, word = "Shelf", M = 1, books = 1) {
  x.fillStyle = "#fff"; const tilt = Math.sin(k * Math.PI) * .22;
  if (books) [[-.62, .1, .36], [-.49, .1, .3], [-.36, .1, .34]].forEach(([a, w, h], i) => { x.save(); x.translate((a + w / 2) * M, .19); x.rotate(M * (i === 2 ? .2 + tilt : tilt * (.4 + i * .3))); x.beginPath(); x.roundRect(-w / 2, -h, w, h, .015); x.fill(); x.fillStyle = "#0fa968"; x.fillRect(-w / 2 + .02, -h + .06, w - .04, .025); x.restore(); });
  x.save(); x.scale(.01, .01); x.font = `500 34px ${SANS}`; x.textBaseline = "middle"; x.textAlign = M > 0 ? "left" : "center"; x.fillText(word, M > 0 ? -16 : -26, M > 0 ? 2 : 4); x.restore();
}
