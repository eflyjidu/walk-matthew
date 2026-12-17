// 與主同行・馬太福音　路由與畫面（第 1 期：首頁、闖關地圖、階段、關卡、結算）
// 本檔不含經文；經文只在 data/*.json（建置程式由原文檔取出，D-002）。
import { el, txt } from "./types/_common.js";
import { levelInfo, passCount, load, save } from "./store.js";
import * as G from "./game.js";
import story_pick from "./types/story_pick.js";
import order from "./types/order.js";
import cloze from "./types/cloze.js";
import maxim from "./types/maxim.js";
import number from "./types/number.js";
import who_said from "./types/who_said.js";
import who_to from "./types/who_to.js";
import said_what from "./types/said_what.js";
import word from "./types/word.js";
import match from "./types/match.js";

const TYPES = { story_pick, order, cloze, maxim, number, who_said, who_to, said_what, word, match };
const TYPE_NAME = { "1": "故事四選一", "2": "哪個先記載", "3": "挖空選詞", "4": "排順序", "5": "金句接龍", "6": "數字題",
  "7a": "誰說的", "7b": "對誰說", "7c": "說了什麼", "9": "經文理解", "10": "配對" };
const OPEN_STAGES = 1;   // 第 1 期只開放第 1 階段
const app = document.getElementById("app");
let INDEX = null; const STAGES = {};

async function getJSON(u) { const r = await fetch(u, { cache: "no-cache" }); if (!r.ok) throw new Error(u + " " + r.status); return r.json(); }
async function stage(n) { return STAGES[n] || (STAGES[n] = await getJSON(`data/stage${n}.json`)); }
function stars(k) { return el("span", { class: "stars", "aria-label": `${k} 顆星` }, ...[1, 2, 3].map(i => el("span", { class: i <= k ? "" : "off" }, "★"))); }
function badge() { document.getElementById("passBadge").textContent = `通關 ×${passCount()}`; }
function view(...kids) { app.replaceChildren(...kids.filter(k => k !== null && k !== undefined)); window.scrollTo(0, 0); badge(); }
function link(href, cls, ...kids) { return el("a", { href, class: cls }, ...kids); }
function unlocked(n) { if (n > OPEN_STAGES) return false; for (let k = 1; k < n; k++) if (!G.stageDone(INDEX.stages[k - 1])) return false; return true; }

// 首頁
function home() {
  view(
    el("h1", {}, "與主同行・馬太福音"),
    el("p", { class: "sub" }, "跟著馬太福音的故事，一關一關讀、一關一關答。"),
    el("div", { class: "card" },
      el("p", {}, "每關 5 題，答對 4 題就過關。答錯不扣分；遇到不會的題目，可以用「通關」免答。"),
      el("p", { class: "small" }, "第一次玩有 3 次通關；一局全靠自己答對，就多送 1 次（最多 9 次）。")),
    link("#/map", "btn primary", "開始闖關"),
    el("p", { class: "small center" }, "自由行、帶領者模式、錯題本、收藏將在之後的版本開放。"));
}

// 闖關地圖
function map() {
  view(el("h1", {}, "闖關地圖"), el("p", { class: "sub" }, "七個階段依序開放；同一階段裡的關可以隨意選。"),
    ...INDEX.stages.map(s => {
      const open = unlocked(s.n);
      const body = [el("span", { class: "num", style: `background:${s.color}` }, s.n),
        el("span", {}, el("b", {}, s.name), el("br"), el("span", { class: "small" }, `第 ${s.chapters[0]}–${s.chapters[1]} 章・${s.levels.length} 關`
          + (s.n > OPEN_STAGES ? "・之後開放" : open ? "" : "・完成前一階段後開放")))];
      return open ? link(`#/s/${s.n}`, "card stage", ...body) : el("div", { class: "card stage locked" }, ...body);
    }));
}

// 階段：各關與關卡星
async function stagePage(n) {
  if (!unlocked(n)) return map();
  const s = INDEX.stages[n - 1];
  view(el("h1", {}, `第 ${n} 階段・${s.name}`), el("p", { class: "sub" }, `完成這個階段可得稱號「${s.title}」`),
    el("ul", { class: "levels" }, ...s.levels.map(l =>
      el("li", { class: "card" }, link(`#/p/${l.id.slice(1)}`, "", el("span", {}, el("b", {}, `第 ${l.n} 關・${l.title}`), el("br"),
        el("span", { class: "small" }, `馬太福音 ${l.range}`)), stars(levelInfo(l.id).best))))),
    link("#/map", "btn ghost", "回闖關地圖"));
}

// 關卡入口：先讀經文（簡單版）
async function levelPage(pid) {
  const n = Number(pid.slice(0, 2));
  if (!unlocked(n)) return map();
  const st = await stage(n); const lv = st.levels.find(l => l.id === "p" + pid);
  if (!lv) return map();
  if (!load("settings").showVerses) return play(G.newRound(lv), st);   // D-067：不先列經文時直接答題
  const verses = el("div", { class: "scripture verses" }, ...lv.verses.map(([c, v, t]) => el("p", {}, el("sup", {}, `${c}:${v}`), t)));
  view(el("p", { class: "small" }, `第 ${n} 階段・${st.name}`), el("h1", {}, `第 ${lv.n} 關・${lv.title}`),
    el("p", { class: "sub" }, `馬太福音 ${lv.range}`, lv.exam ? `（出題範圍 ${lv.exam}）` : ""),
    el("div", { class: "card" }, el("details", { open: true }, el("summary", {}, "先讀經文"), verses)),
    el("button", { class: "btn primary", type: "button", on: { click: () => play(G.newRound(lv), st) } }, "讀好了，開始答題"),
    link(`#/s/${n}`, "btn ghost", "回關卡列表"));
}

// 答題
function play(round, st) {
  const q = round.qs[round.i]; const n = round.qs.length;
  const box = el("div", {}); const fb = el("div", {}); const actions = el("div", {});
  let handle = null, answered = false;
  function done({ correct, answer }, viaPass = false) {
    if (answered) return; answered = true;
    round.results[round.i] = viaPass ? "pass" : correct ? "ok" : "bad";
    handle?.lock?.();
    const cls = viaPass || correct ? "ok" : "bad";
    fb.replaceChildren(el("div", { class: "feedback " + cls },
      el("div", { class: "label" }, viaPass ? "已使用通關（算答對）" : correct ? "答對了！" : "答錯了"),
      !correct || viaPass ? el("div", {}, "正確答案：", txt(answer, false)) : null,
      q.note ? el("p", { class: "note" }, el("b", {}, "說明"), q.note) : null,
      el("div", { class: "small" }, "出處：馬太福音 " + q.ref)));
    actions.replaceChildren(el("button", { class: "btn primary", type: "button", on: { click: next } }, round.i + 1 < n ? "下一題" : "看結果"));
    badge();
  }
  function next() { round.i += 1; if (round.i < n) play(round, st); else result(round, st); }
  const passBtn = el("button", { class: "btn passbtn", type: "button", disabled: passCount() <= 0,
    on: { click: () => { if (!answered && G.usePass(round)) done({ correct: true, answer: firstAnswer(q) }, true); } } }, `用通關免答（剩 ${passCount()} 次）`);
  actions.append(passBtn);
  view(el("div", { class: "meta" }, el("span", {}, `${round.level.title}・第 ${round.i + 1} / ${n} 題`), el("span", { class: "tag" }, TYPE_NAME[q.type] || "")),
    el("p", { class: "q", "data-id": q.id }, q.q), box, fb, actions);
  handle = TYPES[q.kind].render(box, q, r => done(r));
}
function firstAnswer(q) {
  if (q.opts) return q.opts[0];
  if (q.seq) return { t: q.seq.map((s, i) => (i + 1) + ". " + s.t).join("　") };
  return { t: q.pairs.map(p => p.l.t + " → " + p.r.t).join("；") };
}

// 結算
function result(round, st) {
  const r = G.finish(round);
  const lv = round.level; const s = INDEX.stages[st.stage - 1];
  const done = G.stageDone(s);
  view(el("h1", { class: "center" }, r.passed ? "過關！" : "再試一次"),
    el("div", { class: "big" }, stars(r.stars)),
    el("p", { class: "center" }, `答對 ${r.correct} / ${r.n} 題`, round.usedPass ? "（含通關）" : ""),
    r.stars === 3 ? el("p", { class: "center" }, "第一次就滿分！（金句書籤卡將在之後的版本加入）") : null,
    r.gained ? el("p", { class: "center" }, "全靠自己答對，通關 +1 次") : null,
    !r.passed ? el("p", { class: "center small" }, `答對 ${r.n - 1} 題以上就能過關。可以先再讀一次經文。`) : null,
    done ? el("div", { class: "card center" }, `第 ${s.n} 階段全部過關，得到稱號「${s.title}」！（徽章與稱號頁將在之後的版本加入）`) : null,
    el("p", { class: "center small" }, `這一關最好成績：`, stars(r.best)),
    el("div", { class: "row" },
      el("button", { class: "btn", type: "button", on: { click: () => levelPage(lv.id.slice(1)) } }, "再玩一次"),
      link(`#/s/${st.stage}`, "btn primary", "回關卡列表")));
}

// 設定（D-067）
function settings() {
  const st = load("settings");
  const box = el("input", { type: "checkbox", id: "showVerses", checked: st.showVerses,
    on: { change: e => { const o = load("settings"); o.showVerses = e.target.checked; save("settings", o); } } });
  view(el("h1", {}, "設定"),
    el("label", { class: "card setting", for: "showVerses" }, box,
      el("span", {}, el("b", {}, "進入關卡時先列出該關經文"), el("br"),
        el("span", { class: "small" }, "關掉後，點選關卡就直接開始答題，不先顯示經文。"))),
    el("button", { class: "btn ghost", type: "button", on: { click: () => history.back() } }, "返回"));
}

async function route() {
  try {
    if (!INDEX) INDEX = await getJSON("data/index.json");
    const h = location.hash.replace(/^#\/?/, "");
    let m;
    if (h === "map") return map();
    if (h === "settings") return settings();
    if ((m = h.match(/^s\/(\d)$/))) return stagePage(Number(m[1]));
    if ((m = h.match(/^p\/(\d\d-\d\d)$/))) return levelPage(m[1]);
    return home();
  } catch (e) {
    view(el("div", { class: "card" }, "載入失敗，請重新整理頁面。", el("div", { class: "small" }, String(e))));
  }
}
window.addEventListener("hashchange", route);
load("progress"); route();
