/* Small sounds, made on the spot with the Web Audio API (no sound files). Quiet and wooden: a soft tap for every sign you
   touch, coming from the side it is on. On by default for a mouse, off for touch; the speaker button remembers your choice. */
const mouse = matchMedia("(hover: hover) and (pointer: fine)").matches;
let on = mouse, ctx = null, out = null, hiss = null; try { const s = localStorage.getItem("sound"); if (s) on = s === "on"; } catch (_) {}
/* The audio engine is started while the page loads, so that the first sound is not late. Browsers keep it silent until the first
   click or key; from that moment it is already warm and stays warm. */
function build() {
  if (ctx) return; ctx = new AudioContext({ latencyHint: "interactive" }); out = ctx.createDynamicsCompressor(); out.threshold.value = -14; out.connect(ctx.destination);
  hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = hiss.getChannelData(0); let a = 7; for (let i = 0; i < d.length; i++) { a = a * 16807 % 2147483647; d[i] = a / 1073741823 - 1; }
  const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = hiss; s.loop = true; g.gain.value = .00002; s.connect(g).connect(ctx.destination); s.start(); // far too quiet to hear: it keeps the speakers from falling asleep between two sounds
}
const wake = () => { if (!on || document.hidden) return; build(); if (ctx.state !== "running") ctx.resume().catch(() => {}); };
for (const k of ["pointerdown", "pointerup", "touchend", "keydown", "click"]) addEventListener(k, wake, { capture: true, passive: true });
document.addEventListener("visibilitychange", () => { if (!ctx) return; if (document.hidden) ctx.suspend(); else wake(); });
if (on) try { wake(); } catch (_) {}
const awake = () => navigator.userActivation ? navigator.userActivation.hasBeenActive : !!ctx, live = () => ctx && ctx.state === "running", ready = () => on && !document.hidden && live();
/* play now; right after the first click the engine needs a moment, so the sound waits for it instead of getting lost */
let queued = 0; function soon(go) { if (ready()) return go(); if (!on || document.hidden || !awake()) return; wake(); const t = performance.now(), me = ++queued; ctx.resume().then(() => { if (me === queued && performance.now() - t < 700) go(); }).catch(() => {}); } // only the newest one is played
const place = pan => { const p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(out); return p; };
function tone(to, t, f0, f1, len, vol, type = "sine", rise = .002) {
  const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + rise); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(to); o.start(t); o.stop(t + len + .02);
}
function air(to, t, type, freqs, len, vol, peak = .01, q = 1) { // filtered noise that swells and fades; freqs: where the filter travels
  const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = hiss; s.loop = true; b.type = type; b.Q.value = q;
  freqs.forEach((f, i) => i ? b.frequency.exponentialRampToValueAtTime(f, t + len * i / (freqs.length - 1)) : b.frequency.setValueAtTime(f, t));
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + peak); g.gain.exponentialRampToValueAtTime(.0001, t + len); s.connect(b).connect(g).connect(to); s.start(t, t % .5); s.stop(t + len + .02); return { s, g };
}
const tap = (to, t, f, vol, len = .05) => { tone(to, t, f, f * .96, len, vol); tone(to, t, f * .415, f * .4, len * 1.5, vol * .3); air(to, t, "bandpass", [f * 2.6, f * 2], .012, vol * .5, .001); };
const KINDS = {
  hover: (o, t, v) => tap(o, t, 960, .036 * v, .05),
  knock: (o, t, v, p) => { const f = 445 * 2 ** (p / 12); tone(o, t, f, f * .97, .075, .034 * v, "triangle"); tone(o, t, f * .5, f * .47, .08, .006 * v); air(o, t, "bandpass", [1500, 1100], .02, .02 * v, .001, .8); },
  whirl: (o, t) => air(o, t, "bandpass", [300, 900, 1500, 800, 280], 1.15, .04, .42, 2.2),
  notch: (o, t, v, p) => tap(o, t, 1054 * 2 ** (p / 12), .06 * v, .062),
  open: (o, t) => { air(o, t, "bandpass", [260, 700, 1100, 700], .85, .03, .3, 1.8); tone(o, t, 187, 375, .7, .01, "sine", .25); },
  close: (o, t) => { air(o, t, "bandpass", [900, 1100, 600, 260], .66, .028, .16, 1.8); tone(o, t, 360, 180, .55, .009, "sine", .12); },
  land: (o, t) => { tone(o, t, 190, 92, .13, .042); tone(o, t, 445, 420, .05, .016, "triangle"); air(o, t, "lowpass", [900, 300], .05, .03, .002); },
  tick: (o, t, v, p) => { const f = 2100 * 2 ** (p / 12); tone(o, t, f, f * .94, .016, .016 * v, "triangle", .001); air(o, t, "bandpass", [f * 1.7, f * 1.4], .009, .02 * v, .001, 1.2); }, // one line of the ruler
  shuffle: (o, t) => { for (let i = 0; i < 9; i++) { const q = t + i * .042 + (i % 3) * .008, f = 760 + i * 46; tone(o, q, f, f * .95, .03, .011, "triangle"); air(o, q, "bandpass", [1900 + i * 120, 1500], .018, .016, .001, .9); } }, // posters changing places
  toggle: (o, t) => { tap(o, t, 703, .04); tap(o, t + .075, 1054, .04); },
  copied: (o, t) => { tap(o, t, 1054, .045); tap(o, t + .07, 1408, .045, .07); },
};
export function play(kind, { pan = 0, pitch = 0, volume = 1, delay = 0 } = {}) { soon(() => KINDS[kind](place(pan), ctx.currentTime + delay + .002, volume, pitch)); }
/* a low strain while a sign is held down */
let held = null;
export function squeeze(pan) { if (!ready() || held) return; const t = ctx.currentTime, o = place(pan); held = air(o, t, "lowpass", [150, 420, 300], 1.4, .05, .07, .7); tone(o, t, 70, 150, 1.1, .03, "sine", .05); }
export function release() { if (!held) return; const t = ctx.currentTime; held.g.gain.cancelScheduledValues(t); held.g.gain.setTargetAtTime(0, t, .025); held.s.stop(t + .15); held = null; }
export const panAt = x => .45 * Math.max(-1, Math.min(1, x / innerWidth * 2 - 1));

/* a song for the last light: fades in while you are on it, fades out when you leave */
let song = null, want = 0, fade = 0;
export function music(src, playing) {
  if (!src) return; playing = playing && ready(); if (!song && !playing) return; if (!song) { song = Object.assign(new Audio(src), { loop: true, volume: 0 }); } if (want === +playing) return; want = +playing;
  if (playing) song.play().catch(() => {}); clearInterval(fade); fade = setInterval(() => { const v = song.volume + (want ? .15 / 28 : -.15 / 19); song.volume = Math.min(.15, Math.max(0, v)); if (want ? v >= .15 : v <= 0) { clearInterval(fade); if (!want) song.pause(); } }, 16);
}
export const isOn = () => on;
export function setOn(v) { on = v; try { localStorage.setItem("sound", v ? "on" : "off"); } catch (_) {} if (v) play("toggle"); else { release(); if (ctx) ctx.suspend(); } }
