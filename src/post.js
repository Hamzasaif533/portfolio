/* The small signpost on the inner pages: the smiley on top, and the walking man while the first page loads. */
import { man, ngon, trace } from "./art.js";
import { faceLife, smiley } from "./face.js";
const doc = document.documentElement, calm = matchMedia("(prefers-reduced-motion: reduce)").matches, boot = document.querySelector(".boot-man"), c = document.querySelector(".cat canvas"), x = c && c.getContext("2d");
if (boot && doc.classList.contains("booting")) {
  const b = boot.getContext("2d"), step = ms => { if (!boot.isConnected) return; b.setTransform(1, 0, 0, 1, 0, 0); b.clearRect(0, 0, 440, 440); b.setTransform(150, 0, 0, 150, 220, 220); man(b, ms / 1000 * 7, { color: "#d9d9dd", halo: "#fff", spinner: true, bag: 0 }); if (!calm) requestAnimationFrame(step); }; requestAnimationFrame(step);
}
if (c) {
  const hour = new Date().getHours(), face = faceLife(calm); face.late = hour >= 23 || hour < 5; let last = 0;
  addEventListener("pointermove", e => { const r = c.getBoundingClientRect(), dx = e.clientX - r.x - r.width / 2, dy = e.clientY - r.y - r.height / 2, l = Math.hypot(dx, dy) || 1, k = Math.min(1, l / 160); face.look = [dx / l * k, dy / l * k]; face.stir(); }, { passive: true });
  c.parentNode.addEventListener("pointerenter", () => { face.near = 1; }); c.parentNode.addEventListener("pointerleave", () => { face.near = 0; }); c.parentNode.addEventListener("click", () => face.poke());
  const pts = ngon(3, 1.5, -Math.PI / 2), draw = ms => {
    requestAnimationFrame(draw); if (ms - last < 30) return; const dt = Math.min(.05, (ms - last) / 1000); last = ms; if (document.hidden || !face.step(dt)) return;
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, 264, 232); x.setTransform(74, 0, 0, 74, 132, 146);
    for (const [col, w] of [["#c4c4c8", .36], ["#fff", .32]]) { x.beginPath(); trace(x, pts, .36); x.lineJoin = "round"; x.lineWidth = w; x.strokeStyle = col; x.stroke(); }
    x.save(); x.beginPath(); trace(x, pts, .36); x.fillStyle = "#dedee0"; x.fill(); x.clip(); x.translate(0, .1); x.scale(.84, .84); smiley(x, face.pose); x.restore();
  };
  requestAnimationFrame(draw);
}
