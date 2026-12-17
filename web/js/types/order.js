// 題型模組：order——題型 2 哪個先發生（二選一）、題型 4 三張排順序（點選依序，不用拖拉）。
import { el, shuffle, choice } from "./_common.js";
import { play } from "../sound.js";
export default {
  render(box, item, done) {
    if (item.type === "2") return choice(box, item, done);
    const cards = shuffle(item.seq.map(s => s.t));
    const picked = [];
    const ok = el("button", { class: "btn primary okbtn", type: "button", disabled: true, on: { click: submit } }, "確定");
    const btns = cards.map(name => el("button", { class: "btn", type: "button", on: { click: () => { play("tap"); tap(name); } } }, name));
    function draw() {
      btns.forEach((b, i) => {
        const k = picked.indexOf(cards[i]);
        b.replaceChildren(...(k >= 0 ? [el("span", { class: "seqnum" }, k + 1)] : []), cards[i]);
        b.classList.toggle("picked", k >= 0);
      });
      ok.disabled = picked.length !== cards.length;
    }
    function tap(name) { const k = picked.indexOf(name); if (k >= 0) picked.splice(k); else picked.push(name); draw(); }
    function submit() {
      const right = item.seq.map(s => s.t);
      const correct = right.every((n, i) => picked[i] === n);
      btns.forEach((b, i) => { b.disabled = true; b.classList.add(picked.indexOf(cards[i]) === right.indexOf(cards[i]) ? "ok" : "bad"); });
      ok.remove();
      done({ correct, answer: { t: right.map((n, i) => (i + 1) + ". " + n).join("　") }, given: { t: picked.map((n, i) => (i + 1) + ". " + n).join("　") } });
    }
    box.append(el("p", { class: "small" }, "依記載先後，點第一個、第二個、第三個（再點一次可取消）。"), ...btns, ok);
    return { lock() { btns.forEach(b => (b.disabled = true)); ok.disabled = true; } };
  },
};
