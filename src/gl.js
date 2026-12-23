/* A very small WebGL renderer, made for the signpost and nothing else.
   Parts are built as a tree of nodes. bake() then melts everything that never moves on its own into a few big meshes,
   one set per joint (a node that moves), so a frame is a handful of draw calls instead of one per screw. */

const vec = (x, y, z) => ({ x, y, z, set(a, b, c) { this.x = a; this.y = b; this.z = c; }, setScalar(s) { this.x = this.y = this.z = s; } });
export class Node {
  constructor(joint = false, order = "XYZ") { this.position = vec(0, 0, 0); this.rotation = vec(0, 0, 0); this.scale = vec(1, 1, 1); this.order = order; this.joint = joint; this.children = []; this.parent = null; this.visible = true; this.userData = {}; this.world = new Float32Array(16); this.part = null; }
  add(n) { n.parent = this; this.children.push(n); return n; }
  traverse(f) { f(this); for (const c of this.children) c.traverse(f); }
  local(m) {
    const { x, y, z } = this.rotation, a = Math.cos(x), b = Math.sin(x), c = Math.cos(y), d = Math.sin(y), e = Math.cos(z), f = Math.sin(z), S = this.scale, P = this.position;
    if (this.order === "ZXY") { m[0] = c * e - d * f * b; m[4] = -a * f; m[8] = d * e + c * f * b; m[1] = c * f + d * e * b; m[5] = a * e; m[9] = d * f - c * e * b; m[2] = -a * d; m[6] = b; m[10] = a * c; }
    else { m[0] = c * e; m[4] = -c * f; m[8] = d; m[1] = a * f + b * e * d; m[5] = a * e - b * f * d; m[9] = -b * c; m[2] = b * f - a * e * d; m[6] = b * e + a * f * d; m[10] = a * c; }
    for (let i = 0; i < 3; i++) { m[i] *= S.x; m[4 + i] *= S.y; m[8 + i] *= S.z; } m[3] = m[7] = m[11] = 0; m[12] = P.x; m[13] = P.y; m[14] = P.z; m[15] = 1; return m;
  }
  update(parent) { this.local(L); if (parent) mul(this.world, parent, L); else this.world.set(L); for (const c of this.children) c.update(this.world); }
}
const L = new Float32Array(16);
function mul(o, a, b) { for (let c = 0; c < 16; c += 4) for (let r = 0; r < 4; r++) o[c + r] = a[r] * b[c] + a[4 + r] * b[c + 1] + a[8 + r] * b[c + 2] + a[12 + r] * b[c + 3]; }
export const apply = (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];

export const hex = h => h.slice(1).match(h.length === 4 ? /./g : /../g).map(x => parseInt(x.length === 1 ? x + x : x, 16) / 255);

/* ---------- shaders ---------- */
const VERT = `#version 300 es
layout(location=0) in vec3 position; layout(location=1) in vec3 normal; layout(location=2) in vec4 color; layout(location=3) in vec2 uv;
uniform mat4 world; uniform vec4 lens; uniform vec2 range; out vec3 n; out vec4 col; out vec2 u; out vec3 eye;
void main(){ vec4 w = world * vec4(position, 1.); float d = range.x - w.z; n = mat3(world) * normal; col = color; u = uv;
  eye = vec3(dot(vec3(-w.xy, d), world[0].xyz), dot(vec3(-w.xy, d), world[1].xyz), dot(vec3(-w.xy, d), world[2].xyz)); // towards the camera, as the part itself sees it
  gl_Position = vec4(w.x * lens.x - lens.z * d, w.y * lens.y - lens.w * d, d - range.y, d); }`; // depth: near is 2 / d away from the far end, enough for one post
const HEAD = `#version 300 es
precision highp float; in vec3 n; in vec4 col; in vec2 u; in vec3 eye; out vec4 o; uniform float gray, pale;
float lit(vec3 n){ return smoothstep(.2, .23, dot(normalize(n), vec3(-.4222, .3016, .8545))); }
vec3 rule(vec3 c){ float y = dot(c, vec3(.3, .59, .11)); return mix(mix(c, vec3(mix(y, 1., .42)), gray), vec3(1.), pale); }
`;
const PLAIN = `#version 300 es
out vec2 u; void main(){ u = vec2(gl_VertexID == 1 ? 2. : 0., gl_VertexID == 2 ? 2. : 0.); gl_Position = vec4(u * 2. - 1., 0., 1.); }`; // one big triangle, for drawing into a small picture
export const FRAG = {
  // flat colour with one hard shadow step
  paint: "uniform vec4 dye; void main(){ vec3 c = mix(col.rgb, dye.rgb, dye.a); o = vec4(rule(c * mix(mix(vec3(.9, .885, .9), vec3(1.), lit(n)), vec3(1.), col.a)), 1.); }",
  print: "uniform sampler2D art; void main(){ vec4 c = texture(art, u); o = vec4(rule(c.rgb * mix(mix(vec3(.86, .845, .87), vec3(1.), lit(n)), vec3(1.), col.a)), c.a); }",
  stencil: "uniform sampler2D art; uniform vec4 dye; void main(){ o = vec4(dye.rgb, texture(art, u).a); }",
  solid: "uniform vec4 dye; void main(){ o = vec4(dye.rgb * dye.a, dye.a); }",
};

export function renderer(canvas) {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, stencil: false });
  if (!gl) throw new Error("no WebGL");
  const progs = {}, batches = []; let ratio = 1, ordered = null;
  const program = name => {
    if (progs[name]) return progs[name];
    const p = gl.createProgram(), add = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); return s; };
    const own = FRAG[name][0] === "#", a = add(gl.VERTEX_SHADER, own ? PLAIN : VERT), b = add(gl.FRAGMENT_SHADER, own ? FRAG[name] : HEAD + FRAG[name]); gl.linkProgram(p);
    const at = {}; return progs[name] = { p, check() { if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ": " + gl.getProgramInfoLog(p) + gl.getShaderInfoLog(a) + gl.getShaderInfoLog(b)); }, u: k => k in at ? at[k] : at[k] = gl.getUniformLocation(p, k) };
  };
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.clearColor(0, 0, 0, 0); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const aniso = gl.getExtension("EXT_texture_filter_anisotropic");

  /* textures: from a canvas (with smaller copies for far away) or from a small table of bytes */
  function upload(t) {
    t.dirty = false; const first = !t.id; if (first) t.id = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t.id);
    if (t.bytes) { gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); if (first) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, t.w, t.h, 0, gl.RED, gl.UNSIGNED_BYTE, t.bytes); else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, t.w, t.h, gl.RED, gl.UNSIGNED_BYTE, t.bytes); }
    else if (first) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, t.canvas); else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, t.canvas);
    if (first) {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, t.bytes ? gl.NEAREST : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, t.bytes ? gl.NEAREST : gl.LINEAR_MIPMAP_LINEAR);
      if (aniso && !t.bytes) gl.texParameteri(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    }
    if (!t.bytes) gl.generateMipmap(gl.TEXTURE_2D); if (t.once) t.canvas = null;
  }

  /* a small picture the graphics chip draws itself: numbers go in, and it is redrawn only when they change */
  const deep = gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float");
  function sketch(name, size) {
    const t = { id: gl.createTexture(), dirty: false }, to = gl.createFramebuffer(), P = program(name), none = gl.createVertexArray(), was = {};
    gl.bindTexture(gl.TEXTURE_2D, t.id); for (const k of ["MIN_FILTER", "MAG_FILTER"]) gl.texParameteri(gl.TEXTURE_2D, gl["TEXTURE_" + k], gl.LINEAR); for (const k of "ST") gl.texParameteri(gl.TEXTURE_2D, gl["TEXTURE_WRAP_" + k], gl.CLAMP_TO_EDGE);
    const make = fine => { gl.texImage2D(gl.TEXTURE_2D, 0, fine ? gl.RG16F : gl.RG8, size, size, 0, gl.RG, fine ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, to); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.id, 0); return gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; };
    if (!deep || !make(true)) make(false); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    t.draw = numbers => {
      let same = true; for (const k in numbers) { const a = numbers[k], b = was[k]; if (!b || a.some((x, i) => Math.abs(x - b[i]) > 4e-4)) { was[k] = a; same = false; } } if (same) return;
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); cull = -1; last = null;
      gl.bindFramebuffer(gl.FRAMEBUFFER, to); gl.viewport(0, 0, size, size); gl.useProgram(P.p); for (const k in numbers) if (numbers[k].length === 4) gl.uniform4fv(P.u(k), numbers[k]); else gl.uniform1fv(P.u(k), numbers[k]);
      gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.enable(gl.DEPTH_TEST);
    };
    return t;
  }

  /* one buffer for a finished list of parts */
  function batch(parts, joint) {
    const first = parts[0], line = !!first.geo.line; let nv = 0, ni = 0; for (const q of parts) { nv += q.geo.p.length / 3; ni += q.geo.ix.length; }
    const buf = new ArrayBuffer(nv * 28), f = new Float32Array(buf), b = new Int8Array(buf), c = new Uint8Array(buf), pos = new Float32Array(nv * 3), ix = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let v = 0, k = 0;
    for (const { geo, at, mat } of parts) {
      const base = v, tint = mat.color || [1, 1, 1], s = Math.hypot(at[0], at[1], at[2]) || 1;
      for (let i = 0; i < geo.p.length / 3; i++, v++) {
        const [x, y, z] = apply(at, geo.p[i * 3], geo.p[i * 3 + 1], geo.p[i * 3 + 2]), a = geo.q ? geo.q[i * 3] : 0, d = geo.q ? geo.q[i * 3 + 1] : 0, e = geo.q ? geo.q[i * 3 + 2] : 1; pos[v * 3] = f[v * 7] = x; pos[v * 3 + 1] = f[v * 7 + 1] = y; pos[v * 3 + 2] = f[v * 7 + 2] = z;
        for (let r = 0; r < 3; r++) { b[v * 28 + 12 + r] = Math.round((at[r] * a + at[4 + r] * d + at[8 + r] * e) / s * 127); c[v * 28 + 16 + r] = Math.round(tint[r] * 255); }
        c[v * 28 + 19] = Math.round((mat.flat || 0) * 255); f[v * 7 + 5] = geo.u ? geo.u[i * 2] : 0; f[v * 7 + 6] = geo.u ? geo.u[i * 2 + 1] : 0;
      }
      for (const i of geo.ix) ix[k++] = base + i;
    }
    let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < pos.length; i++) { lo[i % 3] = Math.min(lo[i % 3], pos[i]); hi[i % 3] = Math.max(hi[i % 3], pos[i]); }
    const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);
    for (const [i, n, type, norm, off] of [[0, 3, gl.FLOAT, false, 0], [1, 3, gl.BYTE, true, 12], [2, 4, gl.UNSIGNED_BYTE, true, 16], [3, 2, gl.FLOAT, false, 20]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, type, norm, 28, off); }
    gl.bindVertexArray(null);
    batches.push({ joint, node: first.node, mat: first.mat, layer: first.layer, order: first.order || 0, vao, vb, ib, n: ni, type: ix instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, line, solid: first.layer === 0 && !line ? { pos, ix } : null, mid: lo.map((q, i) => (q + hi[i]) / 2), size: Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2, z: 0 });
  }
  /* node.part = { geo, mat, layer, order } → batches */
  function bake(root) {
    const ids = new Map(), id = o => ids.has(o) ? ids.get(o) : (ids.set(o, ids.size), ids.size - 1);
    const walk = (node, joint, at, groups) => {
      if (node.joint) { joint = node; at = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); groups = new Map(); } else { const m = new Float32Array(16); mul(m, at, node.local(new Float32Array(16))); at = m; }
      if (node.part) { const { geo, mat, layer, order } = node.part, own = mat.map || mat.dye || mat.set, key = [layer, mat.kind, mat.side || 0, id(mat.ink), own ? id(node) : "", !!geo.line].join(); if (!groups.has(key)) groups.set(key, []); groups.get(key).push({ geo, mat, layer, order, at, node }); node.part = null; }
      for (const c of node.children) walk(c, joint, at, groups);
      if (node.joint) for (const g of groups.values()) batch(g, node);
    };
    walk(root, null, null, null);
    const keep = n => { n.children = n.children.filter(keep); return n.joint || n.children.length > 0; }; keep(root); // only what moves stays in the tree
    ordered = null; for (const b of batches) program(b.mat.kind); for (const p of Object.values(progs)) p.check();
  }

  const cam = { px: 1, py: 1, ox: 0, oy: 0, dist: 1 };
  let last = null, cull = -1;
  function draw(b, kind, extra) {
    const m = b.mat, P = program(kind); if (last !== P) { last = P; gl.useProgram(P.p); gl.uniform4f(P.u("lens"), cam.px, cam.py, cam.ox, cam.oy); gl.uniform2f(P.u("range"), cam.dist, 2); }
    const side = extra && !extra.wire ? 2 : m.side || 0; if (side !== cull) { cull = side; if (side === 2) gl.disable(gl.CULL_FACE); else { gl.enable(gl.CULL_FACE); gl.cullFace(side ? gl.FRONT : gl.BACK); } }
    gl.uniformMatrix4fv(P.u("world"), false, b.joint.world);
    if (extra) gl.uniform4f(P.u("dye"), ...extra.color);
    else {
      gl.uniform1f(P.u("gray"), m.ink.gray.value); gl.uniform1f(P.u("pale"), m.ink.pale.value);
      if (kind === "paint" || kind === "stencil") { const d = m.dye; gl.uniform4f(P.u("dye"), d ? d[0] : 0, d ? d[1] : 0, d ? d[2] : 0, d ? 1 : 0); }
      if (m.map) { if (m.map.dirty) upload(m.map); else gl.bindTexture(gl.TEXTURE_2D, m.map.id); }
      if (m.set) m.set(gl, P.u);
    }
    gl.bindVertexArray(b.vao); gl.drawElements(b.line ? gl.LINES : gl.TRIANGLES, b.n, b.type, 0);
  }
  const seen = b => { for (let n = b.node; n; n = n.parent) if (!n.visible) return false; for (let n = b.joint; n; n = n.parent) if (!n.visible) return false; return true; };
  return {
    gl, cam, batches, bake, sketch,
    size(w, h, r) { ratio = r; const W = Math.floor(w * r), H = Math.floor(h * r); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; } gl.viewport(0, 0, W, H); },
    clear() { gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); },
    clip(x, y, w, h) { if (x == null) gl.disable(gl.SCISSOR_TEST); else { gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.round(x * ratio), Math.round(y * ratio), Math.round(w * ratio), Math.round(h * ratio)); } },
    /* everything in colour */
    render() {
      last = null; cull = -1;
      if (!ordered) ordered = [batches.filter(b => !b.line && !b.mat.see), batches.filter(b => !b.line && b.mat.see)];
      gl.disable(gl.BLEND); gl.depthMask(true); for (const b of ordered[0]) if (seen(b)) draw(b, b.mat.kind);
      const soft = ordered[1]; for (const b of soft) { const w = b.joint.world, [x, y, z] = b.mid; b.z = w[2] * x + w[6] * y + w[10] * z + w[14]; }
      soft.sort((a, b) => a.order - b.order || a.z - b.z); gl.enable(gl.BLEND); gl.depthMask(false); for (const b of soft) if (seen(b)) draw(b, b.mat.kind); gl.depthMask(true);
    },
    /* the intro: white shapes that hide what is behind them, then the blue lines */
    blank() { last = null; cull = -1; gl.disable(gl.BLEND); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 2); for (const b of batches) if (b.layer === 0 && !b.line && seen(b)) draw(b, "solid", { color: [1, 1, 1, 1] }); gl.disable(gl.POLYGON_OFFSET_FILL); },
    wires(color, a) { last = null; cull = -1; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); for (const b of batches) if (b.line && seen(b)) draw(b, "solid", { color: [...color, a], wire: true }); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); },
    dropLines() { for (let i = batches.length; i--;) if (batches[i].line) { const b = batches[i]; gl.deleteVertexArray(b.vao); gl.deleteBuffer(b.vb); gl.deleteBuffer(b.ib); batches.splice(i, 1); } ordered = null; },
    /* the part under a point (nx, ny: -1…1), nearest first */
    pick(root, nx, ny) {
      const D = [(nx + cam.ox) / cam.px, (ny + cam.oy) / cam.py, -1]; let best = null, near = 1e9;
      for (const b of batches) {
        if (!b.solid || !seen(b)) continue; let top = b.joint; while (top.parent && top !== root) top = top.parent; if (top !== root) continue;
        // the ray in the part's own space (joints only turn, move and scale evenly)
        const w = b.joint.world, s2 = w[0] * w[0] + w[1] * w[1] + w[2] * w[2], q = [-w[12], -w[13], cam.dist - w[14]], O = [0, 1, 2].map(i => (w[i * 4] * q[0] + w[i * 4 + 1] * q[1] + w[i * 4 + 2] * q[2]) / s2), R = [0, 1, 2].map(i => (w[i * 4] * D[0] + w[i * 4 + 1] * D[1] + w[i * 4 + 2] * D[2]) / s2);
        const e = b.mid.map((v, i) => v - O[i]), rr = R[0] * R[0] + R[1] * R[1] + R[2] * R[2], k = (e[0] * R[0] + e[1] * R[1] + e[2] * R[2]) / rr; if (Math.hypot(e[0] - R[0] * k, e[1] - R[1] * k, e[2] - R[2] * k) > b.size) continue;
        const { pos: p, ix } = b.solid;
        for (let i = 0; i < ix.length; i += 3) {
          const a = ix[i] * 3, c = ix[i + 1] * 3, d = ix[i + 2] * 3, ax = p[c] - p[a], ay = p[c + 1] - p[a + 1], az = p[c + 2] - p[a + 2], bx = p[d] - p[a], by = p[d + 1] - p[a + 1], bz = p[d + 2] - p[a + 2];
          const hx = R[1] * bz - R[2] * by, hy = R[2] * bx - R[0] * bz, hz = R[0] * by - R[1] * bx, det = ax * hx + ay * hy + az * hz; if (det > -1e-9 && det < 1e-9) continue;
          const tx = O[0] - p[a], ty = O[1] - p[a + 1], tz = O[2] - p[a + 2], u = (tx * hx + ty * hy + tz * hz) / det; if (u < 0 || u > 1) continue;
          const gx = ty * az - tz * ay, gy = tz * ax - tx * az, gz = tx * ay - ty * ax, v = (R[0] * gx + R[1] * gy + R[2] * gz) / det; if (v < 0 || u + v > 1) continue;
          const t = (bx * gx + by * gy + bz * gz) / det; if (t > 0 && t < near) { near = t; best = { joint: b.joint, y: O[1] + R[1] * t }; }
        }
      }
      return best;
    },
  };
}
