/* The smiley on the triangle sign. faceLife() gives it a calm mind: it follows the pointer, blinks, looks around now and then, smiles a little
   wider when you come near, squints happily for a moment when you press it, and dozes off at night when nobody moves.
   On the home page looks.js builds this pose in 3D; smiley() is the flat drawing for the small menu sign. */
const TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, mix = (a, b, k) => a + (b - a) * k, R = .74;
const pose = () => ({ turn: [0, 0], eye: [0, 0], tilt: 0, lid: 1, wink: 0, joy: 0, glow: 0, dizzy: 0, party: 0, sleep: 0, t: 0 });

export function smiley(x, p) {
  x.save(); x.lineCap = x.lineJoin = "round"; x.translate(0, -.03); x.scale(.88, .88);
  // a grey dish pressed into the plate; the eyes and the mouth stand up out of it, so each has a shadow and a light edge
  x.beginPath(); x.arc(0, 0, R, 0, TAU); x.fillStyle = "#b9b9be"; x.fill(); x.save(); x.clip(); x.fillStyle = "#e6e6e9"; x.beginPath(); x.arc(.045, .06, R, 0, TAU); x.fill(); x.restore();
  const on = (a, b) => { const u = clamp(a / R + p.turn[0] * .3, -.9, .9), v = clamp(b / R + p.turn[1] * .24, -.9, .9); return [u * R, v * R, Math.sqrt(1 - u * u * .85), Math.sqrt(1 - v * v * .5)]; };
  for (const [dx, dy, color] of [[.05, .055, "#cbcbd0"], [0, 0, "#b4b4b9"], [.012, .014, "#8f8f95"]]) {
    x.save(); x.translate(dx, dy); x.rotate(p.tilt); x.strokeStyle = x.fillStyle = color;
    for (const s of [-1, 1]) {
      const [ex, ey, kx, ky] = on(s * .235, -.135), joy = Math.max(p.joy, s > 0 ? p.wink : 0), lid = p.lid * (1 - joy); x.save(); x.translate(ex, ey); x.scale(kx, ky);
      if (lid > .16) { x.beginPath(); x.ellipse(0, 0, .083, .148 * lid, 0, 0, TAU); x.fill(); } else { const c = joy > .5 ? -.13 : .085; x.lineWidth = .06; x.beginPath(); x.moveTo(-.1, -c * .3); x.quadraticCurveTo(0, c, .1, -c * .3); x.stroke(); }
      x.restore();
    }
    const [mx, my, kx, ky] = on(0, .165), w = mix(.335, .36, p.glow) * (1 - p.sleep * .45); x.translate(mx, my); x.scale(kx, ky); x.lineWidth = .08; x.beginPath(); x.moveTo(-w, 0); x.quadraticCurveTo(0, mix(.25, .3, p.glow) * (1 - p.sleep * .6), w, 0); x.stroke(); x.restore();
  }
  x.restore();
}

export function faceLife(calm = false) {
  const p = pose(), v = {}, rnd = (a, b) => a + Math.random() * (b - a);
  const spring = (o, k, goal, pull, drag, dt, id = k) => { v[id] = (v[id] || 0) + ((goal - o[k]) * pull - (v[id] || 0) * drag) * dt; o[k] += v[id] * dt; };
  let t = 0, blinkAt = 2, whimAt = 6, winked = -9, glance = null, glanceEnd = 0, glad = 0, lastMove = 0, open = 1, shown = "";
  return {
    pose: p, look: [0, 0], near: 0, late: false, dizzy: false, party: false,
    poke() { glad = t + .55; lastMove = t; },
    stir() { lastMove = t; },
    /* true when the picture changed enough to draw it again */
    step(dt) {
      t += dt; p.t = t; const awake = !this.late || this.near > .5 || t < glad || t - lastMove < 18, idle = t - lastMove > 4; p.dizzy = +this.dizzy; p.party = +this.party; p.sleep = awake ? 0 : 1;
      if (calm) { p.turn = this.look.map(q => q * .5); p.joy = t < glad ? 1 : 0; p.lid = awake ? 1 : 0; }
      else {
        if (idle && awake && t > whimAt) { if (Math.random() < .85) { glance = [rnd(-.9, .9), rnd(-.5, .5)]; glanceEnd = t + rnd(1.2, 2.6); } else winked = t; whimAt = t + rnd(4, 8); }
        if (t > glanceEnd || !idle) glance = null; const goal = !awake ? [.1, .5] : glance || this.look;
        // both springs are damped enough not to wobble
        spring(p.turn, 0, clamp(goal[0], -1, 1) * .85, 60, 14.5, dt, "tx"); spring(p.turn, 1, clamp(goal[1], -1, 1) * .8, 60, 14.5, dt, "ty"); spring(p, "tilt", goal[0] * .035 + (awake ? 0 : .1), 50, 14, dt);
        if (t > blinkAt + .16) blinkAt = t + (Math.random() < .12 ? .1 : rnd(2.4, 6)); const b = (t - blinkAt) / .16, shut = b > 0 && b < 1 ? Math.pow(Math.sin(b * Math.PI), .5) : 0, k = (t - winked) / .5;
        open = mix(open, awake ? 1 : 0, 1 - Math.exp(-7 * dt)); p.lid = open * (1 - shut); p.wink = k > 0 && k < 1 ? Math.min(1, Math.sin(k * Math.PI) * 1.8) : 0;
        p.joy = mix(p.joy, t < glad ? 1 : 0, 1 - Math.exp(-16 * dt)); p.glow = mix(p.glow, this.near || t < glad ? 1 : 0, 1 - Math.exp(-8 * dt));
      }
      const now = [p.turn[0], p.turn[1], p.tilt * 2, p.lid, p.wink, p.joy, p.glow].map(q => Math.round(q * 90)).join() + p.sleep; if (now === shown) return false; shown = now; return true;
    },
  };
}
