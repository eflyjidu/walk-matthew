// 題型模組：match 配對題——點左欄再點右欄（右欄為經文片段）。
import { el, shuffle, txt } from "./_common.js";
import { play } from "../sound.js";
export default {
  render(box, item, done) {
    const L = item.pairs.map((p, i) => ({ i, o: p.l })), R = shuffle(item.pairs.map((p, i) => ({ i, o: p.r })));
    const link = {}; let cur = null;
    const lb = L.map(x => el("button", { class: "btn", type: "button", on: { click: () => { play("tap"); cur = x.i; draw(); } } }, txt(x.o)));
    const rb = R.map(x => el("button", { class: "btn", type: "button", on: { click: () => { play("tap"); setR(x.i); } } }, txt(x.o, false)));
    const ok = el("button", { class: "btn primary okbtn", type: "button", disabled: true, on: { click: submit } }, "確定");
    function setR(ri) {
      if (cur === null) return;
      for (const k in link) if (link[k] === ri) delete link[k];
      link[cur] = ri; cur = L.find(x => !(x.i in link))?.i ?? null; draw();
    }
    function draw() {
      lb.forEach((b, k) => { b.className = "btn" + (k in link ? " pair-" + k : "") + (cur === k ? " picked" : ""); });
      rb.forEach((b, k) => { const owner = Object.keys(link).find(a => link[a] === R[k].i); b.className = "btn" + (owner !== undefined ? " pair-" + owner : ""); });
      ok.disabled = Object.keys(link).length !== L.length;
    }
    function submit() {
      const correct = L.every(x => link[x.i] === x.i);
      lb.forEach((b, k) => { b.disabled = true; b.classList.add(link[k] === k ? "ok" : "bad"); });
      rb.forEach(b => (b.disabled = true)); ok.remove();
      done({ correct, answer: { t: item.pairs.map(p => p.l.t + " → " + p.r.t).join("；") }, given: { t: L.map(x => x.o.t + " → " + item.pairs[link[x.i]].r.t).join("；") } });
    }
    const grid = el("div", { class: "match" });
    L.forEach((_, k) => grid.append(lb[k], rb[k]));
    box.append(el("p", { class: "small" }, "先點左邊，再點右邊配成一對。"), grid, ok);
    cur = 0; draw();
    return { lock() { lb.concat(rb).forEach(b => (b.disabled = true)); ok.disabled = true; } };
  },
};
