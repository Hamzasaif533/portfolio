/* Search on the home page: Ctrl+K, "/" or the magnifier. The list (search.json) is loaded when it is first opened. */
(() => {
  const root = document.currentScript.dataset.root || "", box = document.querySelector(".palette"), input = box.querySelector("input"), list = box.querySelector("ul");
  const plain = s => String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f\u064b-\u0652]/g, ""), order = ["page", "project", "post", "design", "movie", "game", "book"];
  let all = null, hits = [], at = 0;
  const show = async () => { if (box.open || document.querySelector("dialog[open]")) return; input.value = ""; box.showModal(); if (!all) try { all = await (await fetch(root + "search.json")).json(); } catch (_) { all = []; } draw(); };
  const rank = (it, q) => { if (!q) return order.includes(it.k) ? 1 : 0; const t = plain(it.t); return t.startsWith(q) ? 5 : t.includes(" " + q) ? 4 : t.includes(q) ? 3 : plain(`${it.k} ${it.d || ""}`).includes(q) ? 2 : 0; };
  const place = it => { const i = order.indexOf(it.k); return i < 0 ? 99 : i; };
  function draw() {
    const q = plain(input.value.trim()); at = 0;
    hits = (all || []).map(it => [it, rank(it, q)]).filter(h => h[1]).sort((a, b) => b[1] - a[1] || place(a[0]) - place(b[0])).slice(0, 40).map(h => h[0]);
    list.replaceChildren(...hits.map((it, i) => { const li = document.createElement("li"), a = document.createElement("span"), b = document.createElement("span"); li.role = "option"; li.id = "o" + i; a.dir = "auto"; a.textContent = it.t; b.textContent = it.k; li.append(a, b); li.addEventListener("click", () => open(i)); return li; }));
    if (!hits.length) { const li = document.createElement("li"); li.textContent = all ? "Nothing found" : "…"; list.append(li); } mark(0);
  }
  function mark(i) { if (!hits.length) return input.removeAttribute("aria-activedescendant"); at = (i + hits.length) % hits.length; [...list.children].forEach((li, k) => li.setAttribute("aria-selected", k === at)); list.children[at].scrollIntoView({ block: "nearest" }); input.setAttribute("aria-activedescendant", "o" + at); }
  function open(i) { const it = hits[i]; if (!it) return; box.close(); if (/^https?:/.test(it.u)) window.open(it.u, "_blank", "noopener"); else location.href = /^mailto:/.test(it.u) ? it.u : root + it.u; }
  input.addEventListener("input", draw);
  input.addEventListener("keydown", e => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); mark(at + (e.key === "ArrowDown" ? 1 : -1)); } else if (e.key === "Enter") { e.preventDefault(); open(at); } });
  box.addEventListener("click", e => { if (e.target === box) box.close(); });
  for (const b of document.querySelectorAll(".find")) b.addEventListener("click", show);
  addEventListener("keydown", e => { if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") || (e.key === "/" && !/INPUT|TEXTAREA/.test(document.activeElement.tagName))) { e.preventDefault(); show(); } });
})();
