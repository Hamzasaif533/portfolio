/* Two surfaces that are worked out per pixel instead of being painted on a canvas: the smiley and the LED screens. */
import { FRAG } from "./gl.js";

/* ---------- the smiley ----------
   Two steps. "shape" draws a small picture of how far every point is from the eyes and the mouth. "face" reads that picture as a height
   map: a round dish pressed into the plate, with the eyes and the mouth standing up out of it, a little higher than the plate itself.
   The view ray walks down into it, so everything really shifts when the sign moves, and the parts throw a shadow away from the upper left.
   (All in one step it looked the same, but took a laptop five seconds to get ready.) y points down, depth is positive below the plate. */
FRAG.shape = `#version 300 es
precision highp float; in vec2 u; out vec4 o; uniform vec4 eyeL, eyeR, mouth, lids, lips, mood; uniform float tilt;
float arc(vec2 p, float w, float y0, float h, float r){ // a round-ended piece of a circle: ends at (±w, y0), middle at y0 + h
  float a = max(abs(h), .004), R0 = (w * w + a * a) / (2. * a); p = vec2(abs(p.x), (p.y - y0) * (h < 0. ? -1. : 1.) + R0 - a); vec2 e = vec2(w, R0 - a);
  return (e.y * p.x > e.x * p.y ? length(p - e) : abs(length(p) - R0)) - r; }
float star(vec2 p, float r){ const vec2 a = vec2(.809017, -.587785), b = vec2(-.809017, -.587785); p.y = -p.y; p.x = abs(p.x); p -= 2. * max(dot(a, p), 0.) * a; p -= 2. * max(dot(b, p), 0.) * b; p.x = abs(p.x); p.y -= r; vec2 q = .48 * vec2(.587785, .809017) - vec2(0., 1.); float h = clamp(dot(p, q) / dot(q, q), 0., r); return length(p - q * h) * sign(p.y * q.x - p.x * q.y); }
float peep(vec2 p, vec4 at, float lid, float c){
  p = (p - at.xy) / at.zw; float d;
  if (mood.x > .5) { float r = length(p), a = r / .0125 - atan(p.y, p.x) + mood.w * 6.; d = max(abs(mod(a, 6.28318) - 3.14159) * .0125 - .019, r - .16); }
  else if (mood.y > .5) d = star(p, .17);
  else if (lid > .16) { vec2 r = vec2(.083 + (1. - lid) * .014, .148 * lid); float a = length(p / r), b = length(p / (r * r)); d = a < .01 ? -r.y : a * (a - 1.) / b; }
  else d = arc(p, .1, -.3 * c, .65 * c, .028);
  return d * min(at.z, at.w);
}
float grin(vec2 p){
  p = (p - mouth.xy) / mouth.zw; if (mood.x > .5) return max(abs(p.y - .1 - sin(p.x * 35. + mood.w * 8.) * .035) * .72, abs(p.x) - .25) - .032;
  return arc(p, lips.x, 0., lips.y * .5, .042);
}
void main(){ vec2 p = (u * 2. - 1.) * .8; float c = cos(tilt), s = sin(tilt); p = vec2(c * p.x + s * p.y, c * p.y - s * p.x); float e = min(peep(p, eyeL, lids.x, lids.z), peep(p, eyeR, lids.y, lids.w)); o = vec4(vec2(min(e, grin(p)), e) * 2. + .5, 0., 1.); }`;
FRAG.face = `
uniform sampler2D art; uniform vec4 mood;
const float R = .74, DISH = .1, RISE = .17, K = .8874, TOP = DISH + .02 - RISE; const vec3 SUN = vec3(-.46, -.5, .734);
float star(vec2 p, float r){ const vec2 a = vec2(.809017, -.587785), b = vec2(-.809017, -.587785); p.y = -p.y; p.x = abs(p.x); p -= 2. * max(dot(a, p), 0.) * a; p -= 2. * max(dot(b, p), 0.) * b; p.x = abs(p.x); p.y -= r; vec2 q = .48 * vec2(.587785, .809017) - vec2(0., 1.); float h = clamp(dot(p, q) / dot(q, q), 0., r); return length(p - q * h) * sign(p.y * q.x - p.x * q.y); }
vec2 parts(vec2 p){ return textureLod(art, p / 1.6 + .5, 0.).rg * .5 - .25; }
float depth(vec2 p){ // steep sides, a round top
  float r = length(p), s = parts(p).r, t = 1. - clamp(-s / .05, 0., 1.);
  return r > R ? 0. : DISH * smoothstep(R, R - .06, r) + .014 * (1. - r * r) - RISE * (.62 * smoothstep(-.004, .012, -s) + .38 * sqrt(1. - t * t)); }
void over(inout vec3 c, vec3 k, float d, float e){ c = mix(c, k, smoothstep(e, -e, d)); }
void main(){
  vec2 f = vec2(u.x, -(u.y + .1335)) / K; vec3 v = normalize(eye), c = vec3(.871, .871, .878), g = normalize(n); vec2 dir = vec2(v.x, -v.y) / max(v.z, .25), ax = dFdx(f), ay = dFdy(f); float px = length(ax) + 1e-4;
  if (length(f) < R + .03) {
    vec3 sum = vec3(0.), shine = normalize(SUN + normalize(vec3(v.x, -v.y, v.z))); float took = 0.;
    for (int k = 0; k < 4; k++) { // near an edge the pixel is looked at four times, so edges stay smooth; elsewhere once is enough
      vec2 at = k == 0 ? vec2(.125, .375) : k == 1 ? vec2(-.375, .125) : k == 2 ? vec2(.375, -.125) : vec2(-.125, -.375), from = f + ax * at.x + ay * at.y, p = from; float h = TOP, st = (DISH + .02 - TOP) / 16., near = 9.;
      for (int i = 0; i < 17; i++) { p = from - dir * h; near = min(near, min(abs(parts(p).r), abs(length(p) - R))); if (depth(p) <= h) break; h += st; }
      float lo = h - st, hi = h; for (int i = 0; i < 5; i++) { h = (lo + hi) * .5; p = from - dir * h; if (depth(p) <= h) hi = h; else lo = h; }
      vec3 a = vec3(.871, .871, .878);
      if (length(p) < R) {
        const float e = .0125; float z = depth(p); vec2 s = parts(p);
        vec3 N = normalize(vec3(depth(p + vec2(e, 0.)) - depth(p - vec2(e, 0.)), depth(p + vec2(0., e)) - depth(p - vec2(0., e)), 2. * e)); float l = dot(N, SUN), wall = 1. - smoothstep(.72, .97, N.z);
        if (s.r < .004) a = (mood.y > .5 && s.g < .012 ? vec3(.93, .12, .3) : vec3(.60, .60, .62)) * mix(.72, 1.22, smoothstep(-.1, .95, l)) + .22 * pow(max(dot(N, shine), 0.), 30.);
        else {
          a = mix(vec3(.915, .915, .925), vec3(.80, .80, .815) * mix(.86, 1.2, smoothstep(.0, .8, l)), wall) * mix(.93, 1., smoothstep(0., .07, s.r)); // a soft dark rim round each part
          float dark = 0.; for (int i = 1; i <= 8; i++) { float t = float(i) * (h - TOP) / 8.; dark = max(dark, (h - t) - depth(p + SUN.xy / SUN.z * t)); } // something between here and the light
          a *= mix(vec3(1.), vec3(.85, .85, .87), smoothstep(.002, .03, dark));
        }
      }
      sum += a; took += 1.; if (near > max(px * 1.5, .012)) break;
    }
    c = sum / took;
  }
  { float r = length(f); if (r > R) c = mix(c, vec3(1.), smoothstep(R + .035, R + .02, r) * step(R + .004, r) * .9); }
  if (mood.x > .5) for (int i = 0; i < 4; i++) { float a = mood.w * 4. + float(i) * 1.5708; vec2 q = f - vec2(cos(a) * .56, -.7 + sin(a) * .12); over(c, vec3(.55, .55, .58), star(q, .085) - .02, px); over(c, vec3(1.), star(q, .085) + .004, px); }
  if (mood.z > .5) for (int i = 0; i < 2; i++) { float k = fract(mood.w * .3 + float(i) * .5), z = .05 + k * .045; vec2 q = (f - vec2(.56 + k * .1, -.62 - k * .34)) / z; float d = min(max(abs(abs(q.y) - 1.), abs(q.x) - 1.), max(abs(q.x + q.y) * .7071, abs(q.y) - 1.)) - .28; c = mix(c, vec3(.55, .55, .58), smoothstep(px / z, -px / z, d) * sin(k * 3.14159)); }
  o = vec4(rule(c * mix(vec3(.9, .885, .9), vec3(1.), lit(g))), 1.);
}`;

/* what the smiley is doing right now → the numbers the shader needs */
const R = .74, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k;
export function faceNumbers(p) { // p: the pose from face.js
  const on = (a, b) => { const x = clamp(a / R + p.turn[0] * .3, -.9, .9), y = clamp(b / R + p.turn[1] * .24, -.9, .9); return [x * R, y * R, Math.sqrt(1 - x * x * .85), Math.sqrt(1 - y * y * .5)]; };
  const eye = s => { const joy = Math.max(p.joy, s > 0 ? p.wink : 0); return [p.lid * (1 - joy), joy > .5 ? -.13 : .085]; }, [a, ca] = eye(-1), [b, cb] = eye(1), glad = Math.max(p.joy, p.glow, p.party);
  return { eyeL: on(-.235, -.135), eyeR: on(.235, -.135), mouth: on(0, .165), lids: [a, b, ca, cb], lips: [mix(.335, .36, glad) * (1 - p.sleep * .45), mix(.25, .3, glad) * (1 - p.sleep * .6), 0, 0], mood: [+p.dizzy, +p.party, 0, p.dizzy ? p.t % 1000 : 0], tilt: [p.tilt] };
}

export const faceMood = p => (gl, u) => gl.uniform4f(u("mood"), p.dizzy, p.party, p.dizzy ? 0 : p.sleep, p.t % 1000);

/* ---------- LED screens: a table of 37 × 37 lights, drawn as round dots whose colours split a little towards the rim ---------- */
FRAG.led = `
uniform sampler2D art; float dot2(vec2 p, vec2 c, float r, float w){ return smoothstep(r + w, r - w, length(p - c)); }
void main(){
  vec2 q = vec2(u.x, 1. - u.y), p = q * 37., cell = floor(p), k = q * 2.; float w = clamp(fwidth(p.x) * .6, .02, .5), t = clamp((length(k - mix(vec2(.86, .8), vec2(1.), .5)) - .5) * 2., 0., 1.);
  vec3 c = t < .8 ? mix(vec3(.102, .051, .18), vec3(.141, .071, .247), t / .8) : mix(vec3(.141, .071, .247), vec3(.29, .137, .518), (t - .8) * 5.);
  if (length(cell - 18.) < 17.4) c = mix(c, vec3(.588, .47, .824), .13 * dot2(p, cell + .5, .26, w));
  float v[3]; for (int i = 0; i < 3; i++) { ivec2 a = ivec2(int(cell.x) + i - 1, 36 - int(cell.y)); v[i] = a.x < 0 || a.x > 36 || a.y < 0 || a.y > 36 ? 0. : texelFetch(art, a, 0).r; }
  for (int i = 0; i < 3; i++) if (v[i] > .04) { vec2 m = cell + vec2(float(i) - .5, .5); float d = .3 + abs(m.x - 18.5) / 18. * .35; c += v[i] * .75 * (vec3(.118, .49, 1.) * dot2(p, m - vec2(d, 0.), .42, w) + vec3(1., .353, .122) * dot2(p, m + vec2(d, 0.), .42, w)); }
  c = min(c, 1.); for (int i = 0; i < 3; i++) c = mix(c, vec3(.953, .933, 1.), v[i] * dot2(p, cell + vec2(float(i) - .5, .5), .4, w));
  vec2 g = k - vec2(1.3, .42); g = vec2(.969 * g.x + .247 * g.y, .969 * g.y - .247 * g.x) / vec2(.2, .15); c = mix(c, vec3(.812, .788, .847), .55 * smoothstep(1.06, .94, length(g)));
  o = vec4(rule(c), 1.);
}`;
