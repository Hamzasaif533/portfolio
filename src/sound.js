/* Small sounds, made on the spot with the Web Audio API (no sound files). Quiet and wooden: a soft tap for every sign you
   touch, coming from the side it is on. The speaker button remembers your choice. */
let on = true, ctx = null, out = null, hiss = null; try { const s = localStorage.getItem("sound"); if (s) on = s === "on"; } catch (_) {}
/* The audio engine is started while the page loads, so that the first sound is not late. Browsers keep it silent until the first
   click or key; from that moment it is already warm and stays warm. */
function build() {
  if (ctx) return; ctx = new AudioContext({ latencyHint: "interactive" }); out = ctx.createGain(); out.connect(ctx.destination); // straight to the speakers: a compressor would hold every sound back for 6 ms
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
  hover: (o, t, v, p) => tap(o, t, 960 * 2 ** (p / 12), .036 * v, .05),
  knock: (o, t, v, p) => { const f = 445 * 2 ** (p / 12); tone(o, t, f, f * .97, .075, .034 * v, "triangle"); tone(o, t, f * .5, f * .47, .08, .006 * v); air(o, t, "bandpass", [1500, 1100], .02, .02 * v, .001, .8); },
  whirl: (o, t) => { tap(o, t, 390, .04, .06); air(o, t, "bandpass", [420, 1000, 1500, 800, 280], 1.1, .042, .16, 2); },
  notch: (o, t, v, p) => tap(o, t, 1054 * 2 ** (p / 12), .06 * v, .062),
  // every sound starts with its loudest moment, so that it is heard the instant you press
  press: (o, t, v, p) => tap(o, t, 640 * 2 ** (p / 12), .04 * v, .045),
  open: (o, t, v, p) => { const k = 2 ** (p / 12); tap(o, t, 560 * k, .05 * v, .06); air(o, t, "bandpass", [420, 900, 1200, 700], .7, .034 * v, .035, 1.6); tone(o, t, 187 * k, 375 * k, .55, .012 * v, "sine", .03); },
  close: (o, t, v, p) => { const k = 2 ** (p / 12); tap(o, t, 440 * k, .045 * v, .06); air(o, t, "bandpass", [1100, 900, 500, 260], .5, .03 * v, .025, 1.6); tone(o, t, 340 * k, 170 * k, .42, .011 * v, "sine", .02); },
  // the intro: footsteps, a pen, pulling a box open, letting go, the colours coming up, stickers
  step: (o, t, v, p) => { tone(o, t, 150 * 2 ** (p / 12), 82, .07, .05 * v); air(o, t, "lowpass", [900, 260], .045, .05 * v, .002, .7); },
  zip: (o, t) => { air(o, t, "bandpass", [500, 1500, 3200], .34, .04, .22, 2); tone(o, t, 260, 760, .3, .012, "sine", .1); },
  pen: (o, t, v, p) => { const f = 2300 * 2 ** (p / 12); air(o, t, "bandpass", [f, f * 1.35, f * .9], .3 * v + .12, .016, .03, 3.2); air(o, t, "highpass", [5200, 6400], .22 * v + .1, .005, .02, .7); },
  pull: (o, t, v, p) => { const f = 300 * 2 ** (p / 12); tone(o, t, f, f * 2, .62, .011, "sine", .05); tone(o, t, f * 1.5, f * 3, .62, .005, "sine", .08); },
  colour: (o, t) => { [196, 293.7, 392, 493.9, 659.3].forEach((f, i) => tone(o, t + i * .045, f, f * 1.002, 1.7 - i * .12, .017 - i * .002, "sine", .1)); air(o, t, "bandpass", [600, 2600, 1400], .9, .02, .16, 1.1); },
  pop: (o, t, v, p) => { const f = 620 * 2 ** (p / 12); tone(o, t, f * .7, f * 1.25, .07, .04 * v, "sine", .003); air(o, t, "bandpass", [f * 3, f * 2], .014, .02 * v, .001, 1); },
  land: (o, t) => { tone(o, t, 190, 92, .13, .042); tone(o, t, 445, 420, .05, .016, "triangle"); air(o, t, "lowpass", [900, 300], .05, .03, .002); },
  tick: (o, t, v, p) => { const f = 2100 * 2 ** (p / 12); tone(o, t, f, f * .94, .016, .016 * v, "triangle", .001); air(o, t, "bandpass", [f * 1.7, f * 1.4], .009, .02 * v, .001, 1.2); }, // one line of the ruler
  shuffle: (o, t) => { for (let i = 0; i < 9; i++) { const q = t + i * .042 + (i % 3) * .008, f = 760 + i * 46; tone(o, q, f, f * .95, .03, .011, "triangle"); air(o, q, "bandpass", [1900 + i * 120, 1500], .018, .016, .001, .9); } }, // posters changing places
  toggle: (o, t) => { tap(o, t, 703, .04); tap(o, t + .075, 1054, .04); },
  copied: (o, t) => { tap(o, t, 1054, .045); tap(o, t + .07, 1408, .045, .07); },
};
/* a row of notes that always sound good together: note(0), note(1), … climbs, and turns back at the top */
export const note = (n, top = 12, low = -12) => { const m = ((n % (2 * top)) + 2 * top) % (2 * top), k = m > top ? 2 * top - m : m; return Math.floor(k / 5) * 12 + [0, 2, 4, 7, 9][k % 5] + low; };
/* these never sound the same twice in a row: each one takes a note close to the one before */
const WANDER = { press: 1, hover: 1, open: 1, close: 1 }; let at = 2;
const wander = () => { at += [1, 1, 2, -1, -2][Math.floor(Math.random() * 5)]; return note(at, 6, -5); };
export function play(kind, { pan = 0, pitch = WANDER[kind] ? wander() : 0, volume = 1, delay = 0 } = {}) { soon(() => KINDS[kind](place(pan), ctx.currentTime + delay, volume, pitch)); }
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
export const isLive = () => ready(); // live: the browser lets the page make sounds
/* the first click on the start button: go on as soon as the speakers are awake */
export const begin = async v => { on = v; try { localStorage.setItem("sound", v ? "on" : "off"); } catch (_) {} if (!v) return; wake(); await Promise.race([ctx.resume(), new Promise(r => setTimeout(r, 2500))]).catch(() => {}); };
export function setOn(v) { on = v; try { localStorage.setItem("sound", v ? "on" : "off"); } catch (_) {} if (v) play("toggle"); else { release(); if (ctx) ctx.suspend(); } }
