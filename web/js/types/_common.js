// 題型共用工具。題目資料中 {t, s:1, r} 是經文片段（由建置程式從原文檔取出），{t} 是編者文字。
export function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") e.className = v; else if (k === "on") for (const [ev, f] of Object.entries(v)) e.addEventListener(ev, f);
    else if (v !== null && v !== undefined && v !== false) e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c !== null && c !== undefined) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
}
export function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
// 選項或片段的文字：經文加引號與出處
export function txt(o, withRef = true) {
  if (!o.s) return el("span", {}, o.t);
  return el("span", { class: "opt-scr" }, "「" + o.t + "」", withRef && o.r ? el("span", { class: "opt-ref" }, "（" + o.r + "）") : null);
}
// 題目引用的經文：固定樣式區塊
export function scripture(o) {
  return el("div", { class: "scripture", role: "note", "aria-label": "經文" }, "「" + o.t + "」", o.r ? el("span", { class: "ref" }, "馬太福音 " + o.r) : null);
}
// 四選一（正解在資料中固定第一個，這裡打亂）
export function choice(box, item, done) {
  if (item.show) box.append(scripture(item.show));
  const opts = shuffle(item.opts.map((o, i) => ({ o, ok: i === 0 })));
  const btns = opts.map((x, k) => el("button", { class: "btn", type: "button", on: { click: () => pick(k) } }, txt(x.o, false)));
  function pick(k) {
    btns.forEach((b, i) => { b.disabled = true; if (opts[i].ok) b.classList.add("ok"); });
    if (!opts[k].ok) btns[k].classList.add("bad");
    done({ correct: opts[k].ok, answer: item.opts[0], given: opts[k].o });
  }
  box.append(...btns);
  return { lock() { btns.forEach(b => (b.disabled = true)); } };
}
