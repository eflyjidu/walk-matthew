// 帶領者模式（規格 v1.4 第 5.3 節；D-016、D-021、D-027、D-070；畫面比照個人模式 D-084）：同一台投影裝置，各組輪流作答。
// 範圍與題數同自由行；組數 1～6；每組輪到時才計時（預設 30 秒，可關）；通關由帶領者決定是否開啟。
// 不影響玩家自己的關卡星、通關次數與錯題本。本檔不含經文。
import * as G from "./game.js";
import { play } from "./sound.js";
import { track } from "./site.js";

let timer = null;
export function stopTimer() { if (timer) { clearInterval(timer); timer = null; } }
const SECS = [15, 30, 45, 60];
let S = { scope: "stage", stage: 1, level: "p01-01", n: 5, groups: 2, timed: true, secs: 30, pass: false };

// 設定頁（D-084：比照個人模式首頁——明體大標、紙片卡＋手繪筆觸、圓角膠囊選項、花環徽章選階段）
export function leaderSetup(C) {
  const { el, view, INDEX } = C;
  const body = el("div", {});
  const set = (k, v) => { S[k] = v; draw(); };
  const conv = (k, v) => typeof S[k] === "number" ? Number(v) : v === "true" ? true : v === "false" ? false : v;
  // 一組膠囊選項（label 包 radio，鍵盤與讀屏照常可用）
  function pills(name, items, cls = "") {
    return el("div", { class: "pills " + cls, role: "radiogroup" }, ...items.map(([value, label]) => {
      const checked = String(S[name]) === String(value);
      return el("label", { class: "pill" + (checked ? " on" : "") },
        el("input", { type: "radio", name: "ld-" + name, value, checked, on: { change: () => set(name, conv(name, value)) } }), label);
    }));
  }
  function box(title, color, hint, ...kids) {
    return el("section", { class: "ldcard", style: `--cc:${color}` }, el("span", { class: "rule", "aria-hidden": "true" }),
      el("h2", {}, title), hint ? el("p", { class: "small" }, hint) : null, ...kids);
  }
  function draw() {
    const st = INDEX.stages[S.stage - 1];
    const timeVal = S.timed ? S.secs : 0;
    body.replaceChildren(el("div", { class: "ldgrid" },
      box("範圍", st.color, null,
        pills("scope", [["passage", "一關"], ["stage", "一個階段"], ["book", "全書"]]),
        S.scope === "book" ? el("p", { class: "small" }, "全書 1–28 章，從 108 關一起抽題。") : el("div", { class: "ldstages", role: "radiogroup", "aria-label": "選擇階段" },
          ...INDEX.stages.map(s => el("label", { class: "ldstage" + (s.n === S.stage ? " on" : ""), style: `--mc:${s.color}` },
            el("input", { type: "radio", name: "ld-stage", value: s.n, checked: s.n === S.stage, on: { change: () => { S.stage = s.n; S.level = s.levels[0].id; draw(); } } }),
            el("span", { class: "wmedal got" }, el("img", { src: `img/thumb/${s.cover}.webp`, alt: "", loading: "lazy", decoding: "async" })),
            el("span", {}, s.name)))),
        S.scope === "passage" ? el("select", { class: "sel", id: "ldLevel", "aria-label": "選擇關", on: { change: e => { S.level = e.target.value; } } },
          ...st.levels.map(l => el("option", { value: l.id, selected: l.id === S.level }, `第 ${l.n} 關・${l.title}`))) : null),
      box("題數", INDEX.stages[1].color, "全部組一起答同一題。", pills("n", G.FREE_COUNTS.map(k => [k, `${k} 題`]))),
      box("組數", INDEX.stages[2].color, "各組輪流在同一個畫面作答。", pills("groups", [1, 2, 3, 4, 5, 6].map(k => [k, `${k} 組`]), "wrap6")),
      box("計時", INDEX.stages[4].color, "只在輪到的那一組作答時計時；時間到算未作答。",
        el("div", { class: "pills", role: "radiogroup" }, ...[[0, "不計時"], ...SECS.map(k => [k, `${k} 秒`])].map(([v, label]) =>
          el("label", { class: "pill" + (timeVal === v ? " on" : "") },
            el("input", { type: "radio", name: "ld-time", value: v, checked: timeVal === v, on: { change: () => { S.timed = v > 0; if (v) S.secs = v; draw(); } } }), label)))),
      box("通關", INDEX.stages[6].color, "開啟時每組整場可免答一題，不影響個人的通關次數。", pills("pass", [["false", "不開啟"], ["true", "開啟・每組 1 次"]]))),
      el("p", { class: "small" }, "答完畫面就遮住，別組看不到；全部作答後一起公布。每題換一組先答。這裡的成績不會算進個人的關卡星、通關次數與錯題本。"),
      el("button", { class: "btn primary ldstart", type: "button", on: { click: () => start(C) } }, "開始"));
  }
  view(null, el("h1", { class: "title" }, "帶領者模式"), el("p", { class: "sub" }, "投影給小組或主日學一起玩：選好範圍和組數，就可以開始。"), body, el("a", { href: "#/", class: "btn ghost" }, "回首頁"));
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

// 計分板：每組一張紙片（手繪編號圈＋分數）；輪到的組上緣筆觸、框線用主色
function board(C, game, cur = -1) {
  const { el } = C;
  return el("div", { class: "board", "aria-label": "各組分數" }, ...game.groups.map((g, k) =>
    el("div", { class: "chip" + (k === cur ? " cur" : "") }, el("span", { class: "rule", "aria-hidden": "true" }),
      el("span", { class: "ring", "aria-hidden": "true" }, k + 1), el("b", {}, g.name),
      el("span", { class: "pts" }, `${g.score}`, el("small", {}, " 分")),
      g.pass ? el("span", { class: "small" }, `通關 ${g.pass}`) : null)));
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
      el("p", { class: "q", "data-id": q.id }, q.q), box, el("div", { class: "ldbtns" }, ...buttons.filter(Boolean)));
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
      el("td", { class: "mark" }, el("img", { src: ok ? "img/ui/check.webp" : "img/ui/cross.webp", alt: ok ? "答對" : "答錯", width: 28, height: 28 }), ok ? " 1 分" : ""));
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
  const best = game.groups.filter(g => g.score === top);
  const color = C.INDEX.stages[(game.stage || 1) - 1].color;
  view(game.stage, el("div", { class: "resulthead" }, el("h1", { class: "title center" }, "總分")),
    top > 0 ? el("div", { class: "ldwin" }, ...best.map(g => el("div", { class: "winner", style: `--mc:${color}` },
      el("span", { class: "wmedal got" }, el("span", { class: "wnum" }, g.name.replace(/\D/g, ""))), el("b", {}, g.name), el("span", {}, `${g.score} 分`)))) : null,
    el("p", { class: "center big2" }, game.groups.length > 1 ? (top > 0 ? `最高分：${best.map(g => g.name).join("、")}（${top} 分）` : "大家一起再接再厲！") : `答對 ${top} / ${game.qs.length} 題`),
    el("ol", { class: "totals" }, ...sorted.map(g => el("li", { class: g.score === top && top > 0 ? "top" : "" }, el("b", {}, g.name), `　${g.score} 分`))),
    el("p", { class: "center small" }, `帶領者・${game.label}・共 ${game.qs.length} 題`),
    el("div", { class: "row" },
      el("button", { class: "btn", type: "button", on: { click: () => start(C) } }, "再來一場"),
      el("button", { class: "btn primary", type: "button", on: { click: () => leaderSetup(C) } }, "回設定")));
  document.documentElement.classList.add("leader");
}
