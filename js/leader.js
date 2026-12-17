// 帶領者模式（規格 v1.3 第 5.3 節；D-016、D-021、D-027）：同一台投影裝置，各組輪流作答。
// 範圍與題數同自由行；組數 1～6；每組輪到時才計時（預設 30 秒，可關）；通關由帶領者決定是否開啟。
// 不影響玩家自己的關卡星、通關次數與錯題本。本檔不含經文。
import * as G from "./game.js";
import { play } from "./sound.js";
import { track } from "./site.js";

let timer = null;
export function stopTimer() { if (timer) { clearInterval(timer); timer = null; } }
const SECS = [15, 30, 45, 60];
let S = { scope: "stage", stage: 1, level: "p01-01", n: 5, groups: 2, timed: true, secs: 30, pass: false };

export function leaderSetup(C) {
  const { el, view, INDEX } = C;
  const body = el("div", {});
  const set = (k, v) => { S[k] = v; draw(); };
  function radio(name, value, label, hint) {
    const checked = String(S[name]) === String(value);
    return el("label", { class: "btn opt-radio" + (checked ? " picked" : "") },
      el("input", { type: "radio", name: "ld-" + name, value, checked, on: { change: () => set(name, typeof S[name] === "number" ? Number(value) : value === "true" ? true : value === "false" ? false : value) } }),
      el("span", {}, el("b", {}, label), hint ? el("span", { class: "small" }, "　" + hint) : null));
  }
  function draw() {
    const st = INDEX.stages[S.stage - 1];
    body.replaceChildren(...[
      el("h2", {}, "範圍"),
      radio("scope", "passage", "一關"), radio("scope", "stage", "一個階段"), radio("scope", "book", "全書", "1–28 章"),
      S.scope !== "book" ? el("div", { class: "card" },
        el("select", { class: "sel", id: "ldStage", "aria-label": "選擇階段", on: { change: e => { S.stage = Number(e.target.value); S.level = INDEX.stages[S.stage - 1].levels[0].id; draw(); } } },
          ...INDEX.stages.map(s => el("option", { value: s.n, selected: s.n === S.stage }, `第 ${s.n} 階段・${s.name}`))),
        S.scope === "passage" ? el("select", { class: "sel", id: "ldLevel", "aria-label": "選擇關", on: { change: e => { S.level = e.target.value; } } },
          ...st.levels.map(l => el("option", { value: l.id, selected: l.id === S.level }, `第 ${l.n} 關・${l.title}`))) : null) : null,
      el("h2", {}, "題數"), el("div", { class: "row" }, ...G.FREE_COUNTS.map(k => radio("n", k, `${k} 題`))),
      el("h2", {}, "組數"), el("div", { class: "row wrap6" }, ...[1, 2, 3, 4, 5, 6].map(k => radio("groups", k, `${k}`))),
      el("h2", {}, "計時"),
      el("div", { class: "row" }, radio("timed", "true", "計時"), radio("timed", "false", "不計時")),
      S.timed ? el("div", { class: "row" }, ...SECS.map(k => radio("secs", k, `${k} 秒`))) : null,
      el("h2", {}, "通關"),
      el("div", { class: "row" }, radio("pass", "false", "不開啟"), radio("pass", "true", "開啟", "每組 1 次")),
      el("p", { class: "small" }, "各組輪流在同一個畫面作答，答完畫面就遮住，別組看不到；全部作答後一起公布。每題換一組先答。這裡的成績不會算進個人的關卡星、通關次數與錯題本。"),
      el("button", { class: "btn primary", type: "button", on: { click: () => start(C) } }, "開始")].filter(Boolean));
  }
  view(null, el("h1", {}, "帶領者模式"), el("p", { class: "sub" }, "適合投影給小組或主日學一起玩。"), body, el("a", { href: "#/", class: "btn ghost" }, "回首頁"));
  draw();
}

async function start(C) {
  let pool, label, st = null;
  if (S.scope === "book") {
    const all = await C.allStages(); pool = all.flatMap(X => X.levels.flatMap(l => G.tag(l, X.stage))); label = "全書";
  } else {
    const X = await C.stage(S.stage); st = S.stage;
    if (S.scope === "passage") { const lv = X.levels.find(l => l.id === S.level) || X.levels[0]; pool = G.tag(lv, S.stage); label = lv.title; }
    else { pool = X.levels.flatMap(l => G.tag(l, S.stage)); label = `第 ${S.stage} 階段・${X.name}`; }
  }
  const round = G.newFreeRound(pool, { scope: S.scope, n: S.n, label, stage: st });
  track("play/leader");
  const game = { opt: { ...S }, label, stage: st, qs: round.qs, i: 0,
    groups: Array.from({ length: S.groups }, (_, k) => ({ name: `第 ${k + 1} 組`, score: 0, pass: S.pass ? 1 : 0 })) };
  question(C, game);
}

function board(C, game, cur = -1) {
  const { el } = C;
  return el("div", { class: "board", "aria-label": "各組分數" }, ...game.groups.map((g, k) =>
    el("span", { class: "chip" + (k === cur ? " cur" : "") }, el("b", {}, g.name), ` ${g.score} 分`, g.pass ? el("span", { class: "small" }, `・通關 ${g.pass}`) : null)));
}

function question(C, game) {
  const n = game.qs.length, G_ = game.groups.length;
  const order = Array.from({ length: G_ }, (_, k) => (game.i + k) % G_);   // 每題換一組先答
  const ans = Array(G_).fill(null);
  let t = 0;
  turn();
  function turn() {
    stopTimer();
    const { el, view, TYPES, TYPE_NAME } = C;
    const g = order[t], q = game.qs[game.i];
    const box = el("div", { class: "answers", "data-type": q.type });
    const clock = el("span", { class: "clock", "aria-live": "polite" });
    const multi = game.opt.scope !== "passage";
    let left = game.opt.secs;
    const record = r => { stopTimer(); ans[g] = r; t += 1; if (t < G_) play(r.timeout ? "timeup" : "submit"); else if (r.timeout) play("timeup"); if (t < G_) turn(); else reveal(C, game, ans); };
    const buttons = [
      el("button", { class: "btn ghost", type: "button", on: { click: () => record({ how: "none" }) } }, "這組不作答"),
      game.opt.pass ? el("button", { class: "btn passbtn", type: "button", disabled: game.groups[g].pass <= 0,
        on: { click: () => { game.groups[g].pass -= 1; record({ how: "pass" }); } } }, `用通關（剩 ${game.groups[g].pass} 次）`) : null,
      el("button", { class: "btn ghost", type: "button", on: { click: () => { for (let k = t; k < G_; k++) ans[order[k]] = ans[order[k]] || { how: "none" }; t = G_; stopTimer(); reveal(C, game, ans); } } }, "直接公布答案"),
    ];
    const pic = multi ? C.hero(C.INDEX.stages[q._sn - 1].cover, `第 ${q._sn} 階段封面示意圖`, "short") : C.hero(q._lid, `第 ${q._sn} 階段第 ${q._ln} 關「${q._lt}」示意圖`, "short");
    view(game.stage || q._sn, pic, el("div", { class: "meta" }, el("span", {}, `帶領者・${game.label}・第 ${game.i + 1} / ${n} 題`), el("span", { class: "tag" }, TYPE_NAME[q.type] || "")),
      board(C, game, g),
      el("div", { class: "turn" }, el("span", {}, `輪到 `, el("b", {}, game.groups[g].name), G_ > 1 ? `（${t + 1}/${G_}）` : ""), game.opt.timed ? clock : null),
      !multi ? null : el("p", { class: "small" }, `出自第 ${q._sn} 階段`),
      el("p", { class: "q", "data-id": q.id }, q.q), box, el("div", { class: "row wrap" }, ...buttons.filter(Boolean)));
    document.documentElement.classList.add("leader");
    // 作答後立刻清掉畫面上的對錯標示，下一組看到的是乾淨的題目（答案要等公布）
    TYPES[q.kind].render(box, q, r => { box.replaceChildren(); record({ how: "ans", correct: r.correct, given: r.given }); });
    if (game.opt.timed) {
      clock.textContent = `${left} 秒`;
      timer = setInterval(() => {
        left -= 1; clock.textContent = `${left} 秒`; clock.classList.toggle("low", left <= 5); if (left > 0 && left <= 5) play("tick");
        if (left <= 0) record({ how: "none", timeout: true });
      }, 1000);
    }
  }
}

function reveal(C, game, ans) {
  stopTimer(); play("reveal", 0.15);
  const { el, view, txt, firstAnswer } = C;
  const q = game.qs[game.i], n = game.qs.length;
  ans.forEach((a, k) => { if (a && (a.how === "pass" || (a.how === "ans" && a.correct))) game.groups[k].score += 1; });   // 每題每組只記一次
  const rows = game.groups.map((g, k) => {
    const a = ans[k] || { how: "none" }, ok = a.how === "pass" || (a.how === "ans" && a.correct);
    return el("tr", { class: ok ? "ok" : "bad" }, el("td", {}, g.name),
      el("td", {}, a.how === "pass" ? "用通關" : a.how === "ans" ? txt(a.given, false) : a.timeout ? "時間到，未作答" : "未作答"),
      el("td", { class: "mark" }, ok ? "✓ 1 分" : "✗"));
  });
  const last = game.i + 1 >= n;
  view(game.stage || q._sn, el("div", { class: "meta" }, el("span", {}, `帶領者・${game.label}・第 ${game.i + 1} / ${n} 題・公布答案`)),
    el("p", { class: "q" }, q.q), q.show ? C.scripture(q.show) : null,
    el("div", { class: "feedback ok" }, el("div", { class: "label" }, "正確答案"), txt(firstAnswer(q), false),
      q.note ? el("p", { class: "note" }, el("b", {}, "說明"), q.note) : null,
      el("div", { class: "small" }, `出自第 ${q._sn} 階段第 ${q._ln} 關「${q._lt}」・出處：馬太福音 ${q.ref}`)),
    el("table", { class: "ldtable" }, el("thead", {}, el("tr", {}, el("th", {}, "組"), el("th", {}, "作答"), el("th", {}, "得分"))), el("tbody", {}, ...rows)),
    board(C, game),
    el("button", { class: "btn primary", type: "button", on: { click: () => { if (last) final(C, game); else { game.i += 1; question(C, game); } } } }, last ? "看總分" : "下一題"));
  document.documentElement.classList.add("leader");
}

function final(C, game) {
  play("final");
  track("finish/leader");
  const { el, view } = C;
  const top = Math.max(...game.groups.map(g => g.score));
  const sorted = game.groups.slice().sort((a, b) => b.score - a.score);
  const best = game.groups.filter(g => g.score === top).map(g => g.name).join("、");
  view(game.stage, el("div", { class: "resulthead" }, el("h1", { class: "center" }, "總分")),
    game.groups.length > 1 ? el("p", { class: "center big2" }, top > 0 ? `最高分：${best}（${top} 分）` : "大家一起再接再厲！") : el("p", { class: "center big2" }, `答對 ${top} / ${game.qs.length} 題`),
    el("ol", { class: "card totals" }, ...sorted.map(g => el("li", {}, el("b", {}, g.name), `　${g.score} 分`))),
    el("p", { class: "center small" }, `帶領者・${game.label}・共 ${game.qs.length} 題`),
    el("div", { class: "row" },
      el("button", { class: "btn", type: "button", on: { click: () => start(C) } }, "再來一場"),
      el("button", { class: "btn primary", type: "button", on: { click: () => leaderSetup(C) } }, "回設定")));
  document.documentElement.classList.add("leader");
}
