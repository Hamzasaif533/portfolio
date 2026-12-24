/* The shelf: walls of posters that roll in and re-sort, the sheet that opens on a film, "pick one for me", and the numbers.
   home.js calls frame() on every picture while the shelf is open. */
import { DOTS, led, ledWidth, words } from "./art.js";
import { play, note } from "./sound.js";

const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const out = t => 1 - Math.pow(1 - clamp(t), 4), inOut = t => { t = clamp(t); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const wait = ms => new Promise(r => setTimeout(r, ms));

/* a round screen of dots, drawn on a normal canvas (the same dots as on the traffic light) */
export function dots(canvas, bytes, color = "160,79,255") {
  const x = canvas.getContext("2d"), W = canvas.width, k = W / DOTS; x.clearRect(0, 0, W, W);
  x.fillStyle = "#1a1029"; x.beginPath(); x.arc(W / 2, W / 2, W / 2, 0, 7); x.fill();
  for (let r = 0, i = 0; r < DOTS; r++) for (let q = 0; q < DOTS; q++, i++) {
    if (Math.hypot(q - 18, r - 18) > 17.2) continue; const v = bytes[i] / 255;
    x.fillStyle = v > .04 ? `rgba(${v > .5 ? "255,255,255" : color},${(.2 + v * .8).toFixed(2)})` : "rgba(160,79,255,.13)"; x.beginPath(); x.arc((q + .5) * k, (r + .5) * k, k * (.3 + v * .12), 0, 7); x.fill();
  }
}

export function makeShelf(root, things, { closeTip = () => {}, words: W = {} } = {}) {
  let clock = 0;
  /* ---------- walls ---------- */
  const walls = $$(".wall", root).map(el => {
    const tiles = $$("button", el).map(b => ({ b, id: b.dataset.id, o: things[b.dataset.id], x: 0, y: 0, x0: 0, y0: 0, x1: 0, y1: 0, at: -9, wait: 0, born: null, gone: false, key: "", fr: null, sx: 1, sy: 1 }));
    const w = { el, tiles, order: tiles.slice(), col: 1, tw: 0, th: 0, lines: +el.dataset.lines, all: false, wide: 0, shape: "poster" };
    tiles.forEach(t => t.b.addEventListener("click", () => { const ids = w.order.map(q => q.id), r = t.b.getBoundingClientRect(); if (w.shape === "frame" && t.o.f) look(t.id, r, ids, t.b); else open(t.id, r, ids, t.b); }));
    w.more = el.nextElementSibling; w.seen = 0; w.more.addEventListener("click", () => { w.all = !w.all; place(w); play("shuffle"); if (!w.all) el.closest(".row").querySelector(".line2").scrollIntoView({ block: "start", behavior: calm ? "instant" : "smooth" }); });
    return w;
  });
  const by = {
    new: () => 0, stars: (a, b) => (b.o.r || 0) - (a.o.r || 0), year: (a, b) => (b.o.y || 0) - (a.o.y || 0), az: (a, b) => a.o.t.localeCompare(b.o.t),
  };
  function place(w, jump) { // where every poster belongs; they travel there one after the other
    const gap = w.gap, room = w.all ? 1e9 : w.lines * w.col, list = w.order.slice(0, room), rows = Math.ceil(list.length / w.col);
    w.order.forEach((t, i) => { const was = t.gone; t.gone = i >= room; t.b.inert = t.gone; if (was && !t.gone) { t.x = t.x0 = t.x1 = i % w.col * (w.tw + gap); t.y = t.y0 = t.y1 = Math.floor(i / w.col) * (w.th + gap); t.born = clock + (i - w.seen) * .012; } if (was !== t.gone) t.flip = jump ? -9 : clock; });
    w.seen = list.length; w.more.hidden = w.order.length <= w.lines * w.col; w.more.textContent = w.all ? W.less : w.more.dataset.all;
    list.forEach((t, i) => { const x = i % w.col * (w.tw + gap), y = Math.floor(i / w.col) * (w.th + gap); if (jump || calm) { t.x = t.x0 = t.x1 = x; t.y = t.y0 = t.y1 = y; t.at = -9; } else if (x !== t.x1 || y !== t.y1) { t.x0 = t.x; t.y0 = t.y; t.x1 = x; t.y1 = y; t.at = clock; t.wait = Math.min(.45, i * .008); } });
    w.el.style.height = Math.max(0, rows * (w.th + gap) - gap) + "px";
  }
  function size() { for (const w of walls) { const W = w.el.clientWidth; if (W && W !== w.wide) { w.wide = W; fit(w); place(w, true); } } }
  function fit(w) { // how big one tile is: posters are tall, frames are wide
      const W = w.wide, wideOnes = w.shape === "frame"; w.lines = wideOnes ? 5 : +w.el.dataset.lines; w.gap = W < 500 ? 12 : W < 900 ? 18 : 24; w.col = (W < 500 ? 3 : W < 760 ? 4 : W < 1300 ? 6 : 8) - (!wideOnes && w.lines > 3 && W >= 500 ? 1 : 0); if (wideOnes) w.col = W < 760 ? 2 : W < 1300 ? 3 : 4;
      w.tw = Math.floor((W - w.gap * (w.col - 1)) / w.col); w.th = Math.round(w.tw * (wideOnes ? 9 / 16 : 1.44)); for (const t of w.tiles) { t.b.style.width = w.tw + "px"; t.b.style.height = w.th + "px"; t.key = ""; }
  }
  const warm = async (w, slow) => { for (const t of w.tiles) if (t.o.f && !t.fr) { if (slow) { await wait(45); if (t.fr) continue; } t.fr = new Image(); t.fr.className = "fr"; t.fr.alt = ""; const fr = t.fr; fr.decoding = "async"; if (!slow) fr.fetchPriority = "high"; fr.onload = () => fr.classList.add("in"); fr.src = t.o.f; t.b.append(t.fr); } };
  async function shape(w, how) { // the same wall, as posters or as frames
    if (w.wish === how || (!w.wish && how === "poster")) return; w.wish = how; play("shuffle"); warm(w);
    if (how === "frame") await Promise.race([Promise.allSettled(w.order.slice(0, 20).map(t => t.fr && t.fr.decode())), wait(450)]); // unpacked first, so that nothing stutters on the way
    if (w.wish !== how || w.shape === how) return; w.shape = how; w.el.classList.toggle("frames", how === "frame"); const tw = w.tw, th = w.th, was = w.order.filter(t => !t.gone); fit(w); place(w);
    if (!calm) was.forEach((t, i) => { if (t.gone) return; t.x0 = t.x + (tw - w.tw) / 2; t.y0 = t.y + (th - w.th) / 2; t.sx = tw / w.tw; t.sy = th / w.th; t.at = clock; t.wait = Math.min(.45, i * .012); }); // they take their new size at once and are only stretched on the way there: nothing has to be drawn again
  }
  function sort(w, how) {
    w.tiles.forEach((t, i) => { t.i = i; }); w.order = w.tiles.slice().sort((a, b) => by[how](a, b) || a.i - b.i);
    // the keyboard follows the new order
    if (document.activeElement && w.el.contains(document.activeElement)) document.activeElement.blur(); w.el.append(...w.order.map(t => t.b)); place(w); play("shuffle");
  }
  for (const w of walls) {
    const forms = $$("[data-shape]", w.el.parentNode); forms.forEach(b => b.addEventListener("click", () => { forms.forEach(q => q.setAttribute("aria-pressed", q === b)); shape(w, b.dataset.shape); }));
    const sorts = $$("[data-sort]", w.el.parentNode); sorts.forEach(b => b.addEventListener("click", () => { sorts.forEach(q => q.setAttribute("aria-pressed", q === b)); sort(w, b.dataset.sort); }));
  }

  /* ---------- the stats: every bar, name and light opens the films behind it ---------- */
  const films = Object.keys(things).filter(id => things[id].k === "film"), set = $(".pack"), stats = $(".stats", root), hint = document.createElement("div"); hint.className = "hint"; hint.setAttribute("aria-hidden", "true");
  function showSet(title, ids) {
    $("h3", set).textContent = title; $("small", set).textContent = `${ids.length} ${ids.length === 1 ? "film" : "films"}`; set.setAttribute("aria-label", title);
    $(".grid2", set).replaceChildren(...ids.map((id, i) => { const b = document.createElement("button"), o = things[id]; b.type = "button"; b.style.setProperty("--i", Math.min(i, 24)); b.setAttribute("aria-label", o.t); if (o.p) { const im = new Image(); im.src = o.p; im.alt = ""; b.append(im); } else b.textContent = o.t; b.addEventListener("click", () => open(id, b.getBoundingClientRect(), ids, b)); return b; }));
    set.showModal(); $("div", set).scrollTop = 0; play("open", { volume: .7 });
  }
  $(".shut", set).addEventListener("click", () => { set.close(); play("close", { volume: .6 }); }); set.addEventListener("click", e => { if (e.target === set) { set.close(); play("close", { volume: .6 }); } });
  let come; if (stats) {
    root.append(hint);
    const lists = $(".lists", stats); let kind = $("[data-kind]", lists).dataset.kind, how = "0";
    const showList = () => { $$("[data-kind]", lists).forEach(b => b.setAttribute("aria-pressed", b.dataset.kind === kind)); $$(".kind", lists).forEach(k => { k.hidden = k.dataset.of !== kind || k.dataset.how !== how; }); };
    stats.addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
      if (d.films) showSet(d.ftitle, d.films.split(",").map(i => films[i])); else if (d.film) open(films[d.film], $("img", b) ? $("img", b).getBoundingClientRect() : null, [films[d.film]]);
      else if (d.kind) { kind = d.kind; showList(); play("notch", { pitch: -3 }); } else if (d.list) { kind = d.list; showList(); lists.scrollIntoView({ block: "center", behavior: calm ? "instant" : "smooth" }); play("notch"); }
      else if (d.seg) { const box = b.closest(".st"); $$("[data-seg]", box).forEach(q => q.setAttribute("aria-pressed", q === b)); if (box === lists) { how = d.seg; showList(); } else $$(".view2", box).forEach((v, i) => { v.hidden = i !== +d.seg; }); play("notch", { pitch: -5 + d.seg * 2 }); }
    });
    // a bar says what it is when you point at it
    const tell = e => { const b = e.target.closest && e.target.closest("[data-tip]"); if (!b || !stats.contains(b)) return hint.classList.remove("on"); const q = $("i", b).getBoundingClientRect(); hint.textContent = b.dataset.tip; hint.style.left = Math.max(70, Math.min(innerWidth - 70, q.x + q.width / 2)) + "px"; hint.style.top = q.y - 10 + "px"; hint.classList.add("on"); };
    stats.addEventListener("pointerover", tell); stats.addEventListener("focusin", tell); stats.addEventListener("pointerleave", () => hint.classList.remove("on")); stats.addEventListener("focusout", () => hint.classList.remove("on")); addEventListener("scroll", () => hint.classList.remove("on"), { passive: true });
    come = new IntersectionObserver(l => l.forEach(e => { if (e.isIntersecting) e.target.classList.add("on"); }), { rootMargin: "0px 0px -12% 0px" }); $$(".st", stats).forEach(q => come.observe(q));
  }

  /* ---------- pick one for me: a light runs over the posters, slows down, and stops ---------- */
  let picking = false;
  for (const b of $$(".pick", root)) b.addEventListener("click", async () => {
    if (picking) return; const w = walls.find(q => q.el.parentNode.contains(b)), seen = w.tiles.filter(t => { const r = t.b.getBoundingClientRect(); return r.top > 30 && r.bottom < innerHeight - 10; }), from = seen.length > 5 ? seen : w.tiles.slice(0, w.col * 2);
    picking = true; w.el.classList.add("picking"); let last = null, t = null; const n = calm ? 1 : 24;
    for (let i = 0; i < n; i++) {
      do t = from[Math.floor(Math.random() * from.length)]; while (t === last && from.length > 1);
      if (last) last.b.classList.remove("on"); t.b.classList.add("on"); last = t; play(i === n - 1 ? "copied" : "tick", { volume: 1.6, pitch: i === n - 1 ? 0 : i * .5 - 6 }); await wait(calm ? 0 : 45 + 300 * Math.pow(i / n, 3.2));
    }
    await wait(calm ? 0 : 420); w.el.classList.remove("picking"); t.b.classList.remove("on"); picking = false; if (!root.hidden) open(t.id, t.b.getBoundingClientRect(), w.order.map(q => q.id), t.b);
  });

  /* ---------- the sheet: one film, game or book ---------- */
  const sheet = $(".sheet"), cover = $(".cover", sheet), art = $("img", cover), back = $(".still2", sheet), say = $(".about2", sheet); let list = [], now = "", source = null, busy = false;
  const line = (cls, text) => { const e = document.createElement(cls === "name" ? "h3" : "p"); e.className = cls; e.textContent = text; e.dir = "auto"; return e; };
  function fill(id) {
    const o = things[id]; now = id; art.src = o.p || ""; art.alt = ""; cover.classList.toggle("none", !o.p); $("span", cover).textContent = o.p ? "" : o.t;
    if (o.P && o.P !== o.p) { const im = new Image(); im.onload = () => { if (now === id) art.src = o.P; }; im.src = o.P; } // the sharper copy comes a moment later
    back.replaceChildren(); sheet.classList.toggle("wide", !!o.f); if (o.f) { const im = new Image(); im.alt = ""; im.src = o.f; back.append(im); if (o.F && o.F !== o.f) { const big = new Image(); big.onload = () => { if (now === id) im.src = o.F; }; big.src = o.F; } }
    const bits = [line("name", o.t)], sub = [o.by, o.y].filter(Boolean).join(", "); if (sub) bits.push(line("by", sub));
    if (o.r) { const p = line("stars", ""); p.setAttribute("aria-label", `${o.r} out of 5`); p.innerHTML = Array.from({ length: 5 }, (_, i) => { const v = clamp(o.r - i); return `<i class="${v >= 1 ? "full" : v ? "half" : ""}" style="--i:${i}">★</i>`; }).join("") + (o.l ? `<i class="full heart" style="--i:5">♥</i>` : ""); bits.push(p); }
    const facts = [o.d && `Watched ${o.d}`, o.now && (o.k === "book" ? "Reading it now" : "Playing it now"), o.k === "next" && "On my watchlist", o.a && `${o.a} on Letterboxd`, o.g, o.m && `${Math.floor(o.m / 60) ? Math.floor(o.m / 60) + "h " : ""}${o.m % 60}min`].filter(Boolean); for (const f of facts) bits.push(line("fact", f));
    if (o.n) bits.push(line("note", o.n));
    if (o.u) { const a = document.createElement("a"); a.href = o.u; a.target = "_blank"; a.rel = "noopener"; a.textContent = "Letterboxd ↗"; bits.push(a); }
    bits.forEach((e, i) => e.style.setProperty("--n", i)); say.replaceChildren(...bits); sheet.setAttribute("aria-label", o.t);
    for (const b of $$(".step", sheet)) b.hidden = list.length < 2;
  }
  const flight = (from, to) => { const s = Math.max(from.width / to.width, .05); return `translate(${from.x + from.width / 2 - to.x - to.width / 2}px,${from.y + from.height / 2 - to.y - to.height / 2}px) scale(${s})`; };
  function open(id, from, among, el) {
    if (!things[id] || sheet.open) return; closeTip(); list = among && among.length ? among : Object.keys(things).filter(k => things[k].k === things[id].k); source = el || null; fill(id); sheet.classList.remove("leaving"); sheet.showModal(); tilt = [0, 0]; lean(); play("open", { volume: .7 });
    if (calm) return; const to = cover.getBoundingClientRect(); if (el) el.classList.add("away");
    if (from && from.width) cover.animate([{ transform: `${flight(from, to)} rotateY(-8deg)`, offset: 0 }, { transform: `translate(0,-14px) scale(1.03) rotateY(10deg)`, offset: .72 }, { transform: "none", offset: 1 }], { duration: 620, easing: "cubic-bezier(.3,.7,.2,1)" });
    else cover.animate([{ transform: "translateY(60px) rotateX(-30deg)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 520, easing: "cubic-bezier(.16,1,.3,1)" });
  }
  async function shut() {
    if (!sheet.open || busy) return; busy = true; play("close", { volume: .6 }); const home = walls.flatMap(w => w.tiles).find(t => t.id === now && !t.gone && source && source.closest(".wall") === t.b.parentNode), el = home ? home.b : source, b = el && el.isConnected ? rectOf(el) : null, seen = b && b.width && b.bottom > 0 && b.top < innerHeight; if (source && el !== source) source.classList.remove("away"); if (home) home.b.classList.add("away");
    if (!calm) { sheet.classList.add("leaving"); const to = cover.getBoundingClientRect(); await cover.animate([{ transform: "none", opacity: 1 }, seen ? { transform: flight(b, to), opacity: 1 } : { transform: "translateY(50px) scale(.9)", opacity: 0 }], { duration: seen ? 400 : 220, easing: "cubic-bezier(.5,0,.2,1)", fill: "forwards" }).finished.catch(() => {}); }
    sheet.close(); cover.getAnimations().forEach(a => a.cancel()); if (el) el.classList.remove("away"); if (source) { source.classList.remove("away"); } busy = false;
  }
  /* a picture in a bent row is made of slices: its place is the box round them */
  function rectOf(el) { const parts = $$("i,canvas", el).filter(e => e.style.visibility !== "hidden").map(e => e.getBoundingClientRect()); if (!parts.length) return el.getBoundingClientRect(); const x = Math.min(...parts.map(r => r.left)), y = Math.min(...parts.map(r => r.top)), X = Math.max(...parts.map(r => r.right)), Y = Math.max(...parts.map(r => r.bottom)); return new DOMRect(x, y, X - x, Y - y); }
  /* a button that answers when a mouse goes down on it, and when a finger lifts off it */
  const quick = (b, go) => { let done = false; b.addEventListener("pointerdown", e => { if (e.pointerType === "mouse" && !e.button) { done = true; go(); } }); b.addEventListener("click", () => { if (!done) go(); done = false; }); };
  let tone = 5; async function step(d) {
    if (busy || list.length < 2) return; const i = (list.indexOf(now) + d + list.length) % list.length; play("notch", { pitch: note(tone += d), pan: d * .2 });
    if (calm) return fill(list[i]); busy = true; await cover.animate([{ transform: "none", opacity: 1 }, { transform: `translateX(${-d * 90}px) rotateY(${d * 55}deg) scale(.86)`, opacity: 0 }], { duration: 150, easing: "ease-in" }).finished.catch(() => {});
    if (source) source.classList.remove("away"); fill(list[i]); busy = false; cover.animate([{ transform: `translateX(${d * 110}px) rotateY(${-d * 60}deg) scale(.86)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 460, easing: "cubic-bezier(.16,1,.3,1)" });
  }
  sheet.addEventListener("cancel", e => { e.preventDefault(); shut(); });
  sheet.addEventListener("keydown", e => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); step(e.key === "ArrowRight" ? 1 : -1); } });
  quick($(".next2", sheet), () => step(1)); quick($(".prev2", sheet), () => step(-1)); $(".shut", sheet).addEventListener("click", shut);
  let down = null, swiped = false; sheet.addEventListener("pointerdown", e => { down = [e.clientX, e.clientY]; swiped = false; });
  sheet.addEventListener("pointerup", e => { if (!down) return; const dx = e.clientX - down[0], dy = e.clientY - down[1]; down = null; if (e.pointerType !== "mouse" && Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4) { swiped = true; step(dx < 0 ? 1 : -1); } });
  sheet.addEventListener("click", e => { if (!swiped && e.target === sheet) shut(); swiped = false; });
  sheet.addEventListener("close", () => { if (source) source.classList.remove("away"); cover.getAnimations().forEach(a => a.cancel()); });
  let tilt = [0, 0]; const lean = () => { cover.style.setProperty("--rx", `${tilt[1]}deg`); cover.style.setProperty("--ry", `${tilt[0]}deg`); };
  sheet.addEventListener("pointermove", e => { if (calm || e.pointerType !== "mouse") return; const r = cover.getBoundingClientRect(); tilt = [clamp((e.clientX - r.x - r.width / 2) / 420, -1, 1) * 13, clamp((r.y + r.height / 2 - e.clientY) / 420, -1, 1) * 11]; lean(); });

  /* ---------- the frames, big, one after the other ---------- */
  const cine = $(".cine"), shot = $(".shot", cine); let reel = [], seat = 0, from = null, leaving = false;
  const near = id => { const o = things[id]; if (o && o.f) for (const src of [o.f, o.F]) if (src) new Image().src = src; };
  function project(d) {
    const id = reel[seat], o = things[id], pic = document.createElement("div"), im = new Image(); pic.className = "pic"; im.alt = `A frame from ${o.t}`; im.src = o.f; pic.append(im);
    if (o.F && o.F !== o.f) { const big = new Image(); big.onload = () => { im.src = o.F; }; big.src = o.F; } // the sharp one comes a moment later
    for (const old of [...shot.children]) { if (calm || !d || old.dataset.out) old.remove(); else { old.dataset.out = 1; old.animate([{ transform: "none", opacity: 1 }, { transform: `translateX(${-d * 34}%) rotateY(${d * 42}deg) scale(.88)`, opacity: 0 }], { duration: 300, easing: "cubic-bezier(.4,0,.7,.4)", fill: "forwards" }).onfinish = () => old.remove(); } }
    shot.append(pic); if (d && !calm) pic.animate([{ transform: `translateX(${d * 46}%) rotateY(${-d * 48}deg) scale(.86)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 560, easing: "cubic-bezier(.16,1,.3,1)" });
    $("h3", cine).textContent = o.t; $("p", cine).textContent = [[o.by, o.y].filter(Boolean).join(", "), o.r ? "★".repeat(Math.floor(o.r)) + (o.r % 1 ? "½" : "") : ""].filter(Boolean).join("  ·  "); $("small", cine).textContent = `${seat + 1} / ${reel.length}`; cine.setAttribute("aria-label", `${o.t}, frame ${seat + 1} of ${reel.length}`);
    for (const k of [1, 2, -1]) near(reel[(seat + k + reel.length) % reel.length]);
  }
  function look(id, rect, among, el) {
    if (cine.open || !things[id]) return; if (!things[id].f) return open(id, rect, among, el); closeTip(); reel = (among || films).filter(k => things[k] && things[k].f); seat = Math.max(0, reel.indexOf(id)); from = el || null; leaving = false; cine.classList.remove("leaving"); for (const b of $$(".step", cine)) b.hidden = reel.length < 2;
    project(0); cine.showModal(); cine.focus({ preventScroll: true }); play("open", { volume: .7 }); if (calm || !rect || !rect.width) return; if (el) el.classList.add("away");
    shot.animate([{ transform: `${flight(rect, shot.getBoundingClientRect())} rotateY(-6deg)` }, { transform: "none" }], { duration: 560, easing: "cubic-bezier(.2,.9,.2,1)" });
  }
  function turn(d) { if (!cine.open || leaving || reel.length < 2) return; seat = (seat + d + reel.length) % reel.length; if (from) from.classList.remove("away"); play("notch", { pitch: note(tone += d), pan: d * .2 }); project(d); }
  async function dark(quiet) {
    if (!cine.open || leaving) return; leaving = true; if (!quiet) play("close", { volume: .6 }); if (from) from.classList.remove("away"); const wall = from && walls.find(w => w.el === from.parentNode), t = wall && wall.tiles.find(q => q.id === reel[seat] && !q.gone), home = t ? t.b : from && from.dataset.id === reel[seat] ? from : null, b = home && home.isConnected ? rectOf(home) : null, seen = b && b.width && b.bottom > 0 && b.top < innerHeight;
    if (!calm && !quiet) { cine.classList.add("leaving"); if (seen) home.classList.add("away"); await shot.animate([{ transform: "none", opacity: 1 }, seen ? { transform: flight(b, shot.getBoundingClientRect()), opacity: 1 } : { transform: "translateY(40px) scale(.92)", opacity: 0 }], { duration: seen ? 380 : 220, easing: "cubic-bezier(.5,0,.2,1)", fill: "forwards" }).finished.catch(() => {}); }
    if (home) home.classList.remove("away"); if (cine.open) cine.close(); if (t && !quiet) t.b.focus({ preventScroll: true });
  }
  quick($(".next3", cine), () => turn(1)); quick($(".prev3", cine), () => turn(-1)); $(".shut", cine).addEventListener("click", () => dark());
  $(".tellme", cine).addEventListener("click", async () => { const id = reel[seat], el = from, ids = reel; await dark(true); open(id, null, ids, el); });
  cine.addEventListener("cancel", e => { e.preventDefault(); dark(); }); cine.addEventListener("close", () => { leaving = false; if (from) from.classList.remove("away"); shot.getAnimations().forEach(a => a.cancel()); shot.replaceChildren(); });
  cine.addEventListener("keydown", e => { const k = e.key.toLowerCase(), d = k === "arrowright" || k === "arrowdown" || k === "d" || (k === " " && e.target === cine) ? 1 : k === "arrowleft" || k === "arrowup" || k === "a" ? -1 : 0; if (d && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); turn(d); } });
  let touch = null, slid = false; cine.addEventListener("pointerdown", e => { touch = [e.clientX, e.clientY]; slid = false; });
  cine.addEventListener("pointerup", e => { if (!touch || e.pointerType === "mouse") return; const dx = e.clientX - touch[0], dy = e.clientY - touch[1]; touch = null; if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3) { slid = true; turn(dx < 0 ? 1 : -1); } else if (dy > 80 && dy > Math.abs(dx) * 1.5) { slid = true; dark(); } });
  cine.addEventListener("click", e => { if (slid) { slid = false; return; } if (e.target.closest(".shot")) turn(e.clientX < innerWidth / 3 ? -1 : 1); else if (e.target === cine) dark(); }); // like the old site: the left third goes back

  /* ---------- the numbers: lights that count up ---------- */
  const lamps = $$(".lamps canvas", root).map(c => ({ c, n: +c.dataset.n, unit: c.dataset.unit || "", bytes: new Uint8Array(DOTS * DOTS), at: null, said: -1 }));
  function count(l, i) {
    const r = l.c.getBoundingClientRect(); if (!r.width) return; if (l.at == null) { if (r.top > innerHeight * .92 || r.bottom < 0) return; l.at = clock + i * .14; } if (l.done) return;
    const k = calm ? 1 : clamp((clock - l.at) / 1.5), v = Math.round(l.n * out(k)); if (v === l.said) { if (k >= 1) l.done = true; return; } l.said = v;
    const t = v + l.unit, draw = words(t, 19 - ledWidth(t) / 2, 15); led(l.bytes, (q, y) => { const ring = Math.hypot(q - 18, y - 18); return ring > 15.6 && ring < 17 ? ((Math.atan2(q - 18, 18 - y) / Math.PI / 2 + 1) % 1 <= k ? .45 : 0) : draw(q, y); }); dots(l.c, l.bytes);
  }

  return {
    size, open, look, warm: () => Promise.all(walls.map(w => warm(w, true))), // one by one, while nobody is waiting for them
    shut, rectOf, sheet, walls,
    fresh() { for (const w of walls) for (const t of w.tiles) { t.born = null; t.key = ""; } for (const l of lamps) { l.at = null; l.done = false; l.said = -1; } $$(".st", root).forEach(q => { q.classList.remove("on"); if (come) { come.unobserve(q); come.observe(q); } }); },
    frame(time) {
      clock = time; const H = innerHeight;
      for (const w of walls) {
        const box = w.el.getBoundingClientRect(); if (!w.tw || !box.width || box.bottom < -200 || box.top > H + 200) continue;
        for (const t of w.tiles) {
          const m = clamp((clock - t.at - t.wait) / .75), e = inOut(m); t.x = mix(t.x0, t.x1, e); t.y = mix(t.y0, t.y1, e); const kx = mix(t.sx, 1, e), ky = mix(t.sy, 1, e), mid = box.top + t.y + w.th / 2; if (m >= 1) t.sx = t.sy = 1;
          if (mid < -w.th * 1.2 || mid > H + w.th * 1.2) { if (t.key !== "off") { t.key = "off"; t.b.style.visibility = "hidden"; } continue; }
          if (t.born == null) t.born = clock + (t.x / w.wide) * .22; // a new line unrolls from left to right
          const flat = calm || w.shape === "frame", k = flat ? 1 : out((clock - t.born) / .75), low = flat ? 0 : clamp((mid - (H - w.th * .75)) / (w.th * 1.25)), top = flat ? 0 : clamp((w.th * .25 - mid) / (w.th * 1.25)), lift = Math.sin(m * Math.PI) * (t.at > 0 ? 1 : 0), gone = t.flip == null ? 0 : clamp((clock - t.flip) / .35), here = t.gone ? 1 - gone : t.flip == null ? 1 : gone;
          const a = -(1 - k) * 65 - low * 58 + top * 58, z = -(1 - k) * 160 - (low * low + top * top) * w.th * .7, key = `${t.x.toFixed(1)},${t.y.toFixed(1)},${a.toFixed(1)},${z.toFixed(1)},${lift.toFixed(2)},${here.toFixed(2)},${kx.toFixed(3)}`;
          if (key === t.key) continue; t.key = key; const s = t.b.style; s.visibility = here < .02 ? "hidden" : ""; s.opacity = here * Math.min(1, k * 2.5); s.zIndex = lift > .01 ? 2 : ""; s.transform = `translate3d(${t.x.toFixed(1)}px,${(t.y + (1 - k) * 46).toFixed(1)}px,0) perspective(800px) translateZ(${(z + lift * 60).toFixed(1)}px) rotateX(${a.toFixed(1)}deg) rotateZ(${(lift * ((t.x1 - t.x0) > 0 ? 5 : -5)).toFixed(1)}deg) scale(${((.6 + .4 * here) * kx).toFixed(3)},${((.6 + .4 * here) * ky).toFixed(3)})`;
        }
      }
      lamps.forEach(count);
    },
  };
}
