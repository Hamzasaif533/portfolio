/* The shapes the signpost is built from. Every shape is plain lists: p points, q normals, u picture coordinates, ix triangles. */
import { trace } from "./art.js";

const geometry = (p, q, u, ix) => ({ p, q, u, ix });
export const plane = (w, h) => geometry([-w / 2, -h / 2, 0, w / 2, -h / 2, 0, w / 2, h / 2, 0, -w / 2, h / 2, 0], [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], [0, 0, 1, 0, 1, 1, 0, 1], [0, 1, 2, 0, 2, 3]);
export function disk(r, n = 40) {
  const p = [0, 0, 0], q = [0, 0, 1], u = [.5, .5], ix = [];
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); p.push(c * r, s * r, 0); q.push(0, 0, 1); u.push(.5 + c / 2, .5 + s / 2); if (i) ix.push(0, i, i + 1); }
  return geometry(p, q, u, ix);
}
/* upright pipe around the y axis; from/arc draw only part of it, `open` leaves the ends off */
export function pipe(r, h, n = 28, open = false, from = 0, arc = Math.PI * 2) {
  const p = [], q = [], u = [], ix = [];
  for (let i = 0; i <= n; i++) {
    const a = from + i / n * arc, s = Math.sin(a), c = Math.cos(a), o = i * 2;
    p.push(s * r, -h / 2, c * r, s * r, h / 2, c * r); q.push(s, 0, c, s, 0, c); u.push(i / n, 0, i / n, 1); if (i) ix.push(o - 2, o, o - 1, o - 1, o, o + 1);
  }
  if (!open) for (const k of [-1, 1]) {
    const o = p.length / 3; p.push(0, k * h / 2, 0); q.push(0, k, 0); u.push(.5, .5);
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; p.push(Math.sin(a) * r, k * h / 2, Math.cos(a) * r); q.push(0, k, 0); u.push(0, 0); if (i) k > 0 ? ix.push(o, o + i, o + i + 1) : ix.push(o, o + i + 1, o + i); }
  }
  return geometry(p, q, u, ix);
}
/* a rounded outline as a list of points */
export function outline(pts, r) {
  const l = []; let at = [0, 0];
  trace({ moveTo: (x, y) => l.push(at = [x, y]), lineTo: (x, y) => l.push(at = [x, y]), closePath() {}, quadraticCurveTo(cx, cy, x, y) { const [a, b] = at; for (let i = 1; i <= 9; i++) { const t = i / 9, k = 1 - t; l.push([k * k * a + 2 * k * t * cx + t * t * x, k * k * b + 2 * k * t * cy + t * t * y]); } at = [x, y]; } }, pts, r);
  return l;
}
/* only the front of a slab, with u = the point itself, for surfaces that are worked out per pixel */
export function front(pts, r) { const l = outline(pts, r), ix = []; for (let i = 1; i < l.length - 1; i++) ix.push(0, i, i + 1); return geometry(l.flatMap(a => [...a, 0]), l.flatMap(() => [0, 0, 1]), l.flat(), ix); }
/* a flat slab with a rounded outline (the outline must not have dents) */
export function slab(pts, r, depth) {
  const l = outline(pts, r);
  const p = [], q = [], u = [], ix = [], n = l.length, z = depth / 2;
  for (const k of [1, -1]) { const o = p.length / 3; for (const [x, y] of l) { p.push(x, y, z * k); q.push(0, 0, k); u.push(0, 0); } for (let i = 1; i < n - 1; i++) k > 0 ? ix.push(o, o + i, o + i + 1) : ix.push(o, o + i + 1, o + i); }
  for (let i = 0; i < n; i++) { const a = l[i], b = l[(i + 1) % n], d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d < 1e-6) continue; const nx = (b[1] - a[1]) / d, ny = (a[0] - b[0]) / d, o = p.length / 3; p.push(...a, -z, ...b, -z, ...b, z, ...a, z); for (let k = 0; k < 4; k++) { q.push(nx, ny, 0); u.push(0, 0); } ix.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  return geometry(p, q, u, ix);
}
/* smooth line through points, for pipes and the cable */
export class Rope {
  constructor(points) { this.points = points; }
  getPoint(t) {
    const P = this.points, n = P.length - 1, f = Math.min(Math.max(0, t) * n, n - 1e-6), i = Math.floor(f), k = f - i, g = j => P[Math.max(0, Math.min(n, j))], [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
    return [0, 1, 2].map(q => .5 * (2 * b[q] + (c[q] - a[q]) * k + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * k * k + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * k * k * k));
  }
  along(t) { const a = this.getPoint(t - 5e-4), b = this.getPoint(t + 5e-4), d = b.map((v, i) => v - a[i]), l = Math.hypot(...d) || 1; return d.map(v => v / l); }
}
/* a pipe along a rope: the ring is carried from point to point without twisting */
export function hose(rope, n, r, m = 12) {
  const p = [], q = [], u = [], ix = [], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
  let side = null;
  for (let i = 0; i <= n; i++) {
    const c = rope.getPoint(i / n), d = rope.along(i / n); if (!side) side = Math.abs(d[2]) < .9 ? [0, 0, 1] : [1, 0, 0]; const k = dot(side, d); side = unit(side.map((v, j) => v - d[j] * k)); const up = cross(d, side);
    for (let j = 0; j <= m; j++) { const a = j / m * Math.PI * 2, x = Math.cos(a), y = Math.sin(a), N = side.map((v, e) => v * x + up[e] * y); p.push(...c.map((v, e) => v + N[e] * r)); q.push(...N); u.push(0, 0); if (i && j) { const o = i * (m + 1) + j; ix.push(o - m - 2, o, o - 1, o - m - 2, o - m - 1, o); } }
  }
  return geometry(p, q, u, ix);
}
/* ---------- stickers follow what they are stuck on ---------- */
/* a w × h picture, cut into small tiles; bend(x, y) says where each corner goes: [x, y, z, normal x, y, z] */
export function drape(w, h, bend, n = 16) {
  const p = [], q = [], u = [], ix = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const [x, y, z, a, b, c] = bend((i / n - .5) * w, (j / n - .5) * h); p.push(x, y, z); q.push(a, b, c); u.push(i / n, j / n); if (i && j) { const o = j * (n + 1) + i; ix.push(o - n - 2, o - n - 1, o, o - n - 2, o, o - 1); } }
  return geometry(p, q, u, ix);
}
/* round the edge of a slab: flat on the front, bent with radius `round`, down the side (`deep`), and on to the back */
export function overEdge(pts, r, deep, round, lift = .014) {
  const l = outline(pts, r), side = Math.max(0, deep - round * 2), turn = round * Math.PI / 2;
  return (x, y) => {
    let best = 1e9, bx = 0, by = 0, nx = 0, ny = 0, inside = true;
    for (let i = 0; i < l.length; i++) { const [ax, ay] = l[i], [cx, cy] = l[(i + 1) % l.length], ex = cx - ax, ey = cy - ay, L = Math.hypot(ex, ey); if (L < 1e-6) continue; const t = Math.min(1, Math.max(0, ((x - ax) * ex + (y - ay) * ey) / L / L)), qx = ax + ex * t, qy = ay + ey * t, d = Math.hypot(x - qx, y - qy); if ((x - ax) * ey / L - (y - ay) * ex / L > 0) inside = false; if (d < best) { best = d; bx = qx; by = qy; nx = ey / L; ny = -ex / L; } }
    if (best > 1e-5) { const k = (inside ? 1 : -1) / best; nx = (bx - x) * k; ny = (by - y) * k; }
    const d = inside ? -best : best, t = d + round; if (t <= 0) return [x, y, lift, 0, 0, 1];
    const X = x - nx * t, Y = y - ny * t; let out, z, a; // where the bend starts, then how far out and down
    if (t < turn) { a = t / round; out = round * Math.sin(a); z = round * (Math.cos(a) - 1); } else if (t < turn + side) { a = Math.PI / 2; out = round; z = -round - (t - turn); } else { a = Math.min(Math.PI, Math.PI / 2 + (t - turn - side) / round); const more = Math.max(0, t - turn * 2 - side); out = round * Math.sin(a) - more; z = -round - side + round * Math.cos(a); }
    const s = Math.sin(a), c = Math.cos(a); return [X + nx * (out + lift * s), Y + ny * (out + lift * s), z + lift * c, nx * s, ny * s, c];
  };
}
/* on the inside of a lens hood, the side you can see: `at` is the angle of its middle, `z` how far forward it sits */
export const inHood = (R, at, z, turn = 0, lift = .012) => (x, y) => { const X = x * Math.cos(turn) - y * Math.sin(turn), Y = x * Math.sin(turn) + y * Math.cos(turn), a = at - X / R, c = Math.cos(a), s = Math.sin(a); return [c * (R - lift), s * (R - lift), z + Y, -.3, .3, .9]; };
/* ---------- extra shapes measured from the video ---------- */
/* a picture wrapped round the post: w and h in world units, centred on angle `at` */
export const wrap = (r, w, h, at = 0) => pipe(r, h, 20, true, at - w / r / 2, w / r);
/* the white hood round a lens: a shell that is long at the top and runs out at the sides. hoodEdge is its front rim */
const HOOD = [-.32, Math.PI + .5], reach = a => { const t = (a - HOOD[0]) / (HOOD[1] - HOOD[0]); return .62 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, t))), .75); };
export const hoodEdge = (R, n = 26) => Array.from({ length: n + 1 }, (_, i) => { const a = HOOD[0] + i / n * (HOOD[1] - HOOD[0]); return [Math.cos(a) * R, Math.sin(a) * R, reach(a)]; });
export function hood(R, n = 40) {
  const p = [], q = [], u = [], ix = [];
  hoodEdge(R, n).forEach(([x, y, z], i) => { p.push(x, y, 0, x, y, z); q.push(x / R, y / R, 0, x / R, y / R, 0); u.push(0, 0, 0, 0); const o = i * 2; if (i) ix.push(o - 2, o, o - 1, o - 1, o, o + 1); });
  return geometry(p, q, u, ix);
}
/* line drawings for the intro */
export function lines(pairs) {
  const p = [], q = [], u = [], ix = [];
  pairs.forEach(([a, b], i) => { p.push(...a, ...b); q.push(0, 0, 1, 0, 0, 1); u.push(0, 0, 0, 0); ix.push(i * 2, i * 2 + 1); });
  return { ...geometry(p, q, u, ix), line: true };
}
const loop = l => l.map((a, i) => [a, l[(i + 1) % l.length]]);
export function slabLines(pts, r, depth) {
  const g = slab(pts, r, depth), P = g.p, n = P.length / 3, front = [], back = []; // the front face comes first, then the back
  let k = 0; while (k < n && P[k * 3 + 2] > 0) k++;
  for (let i = 0; i < k; i++) { front.push([P[i * 3], P[i * 3 + 1], depth / 2]); back.push([P[i * 3], P[i * 3 + 1], -depth / 2]); }
  return lines([...loop(front), ...loop(back), ...front.filter((_, i) => i % 11 === 5).map(a => [a, [a[0], a[1], -a[2]]])]);
}
export function pipeLines(r, h, bars = 8) {
  const at = (i, n, y) => { const a = i / n * Math.PI * 2; return [Math.sin(a) * r, y, Math.cos(a) * r]; };
  return lines([-1, 1].flatMap(k => loop(Array.from({ length: 24 }, (_, i) => at(i, 24, k * h / 2)))).concat(Array.from({ length: bars }, (_, i) => [at(i, bars, -h / 2), at(i, bars, h / 2)])));
}
export function ropeLines(curve, r, n = 30) {
  const out = []; for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r]]) for (let i = 0; i < n; i++) {
    const at = t => { const c = curve.getPoint(t), d = curve.along(t); return [c[0] - d[1] * dx, c[1] + d[0] * dx, c[2] + dz]; };
    out.push([at(i / n), at((i + 1) / n)]);
  }
  return lines(out);
}
export function hoodLines(R) {
  const e = hoodEdge(R, 20), out = []; e.forEach((b, i) => { if (!i) return; const a = e[i - 1]; for (const k of [0, .33, .66, 1]) out.push([[a[0], a[1], a[2] * k], [b[0], b[1], b[2] * k]]); if (i % 3 === 0) out.push([[b[0], b[1], 0], b]); });
  return lines(out);
}
