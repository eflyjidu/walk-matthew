// 與主同行・馬太福音　路由與畫面（首頁、闖關地圖、階段、關卡、結算、自由行、錯題本、設定、關於；帶領者模式在 leader.js；收藏與獎勵在 rewards.js）
// 本檔不含經文；經文只在 data/*.json（建置程式由原文檔取出，D-002）。
import { el, txt, scripture } from "./types/_common.js";
import { levelInfo, passCount, load, save, wrongIds, removeWrong } from "./store.js";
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
import { leaderSetup, stopTimer } from "./leader.js";
import * as R from "./rewards.js";
import * as Snd from "./sound.js";
import { track, FEEDBACK_URL, REPO_URL } from "./site.js";
import * as PWA from "./pwa.js";
import { VERSION } from "./version.js";
import * as U from "./ui.js";
import { opening } from "./opening.js";

const TYPES = { story_pick, order, cloze, maxim, number, who_said, who_to, said_what, word, match };
const TYPE_NAME = { "1": "故事四選一", "2": "哪個先記載", "3": "挖空選詞", "4": "排順序", "5": "金句接龍", "6": "數字題",
  "7a": "誰說的", "7b": "對誰說", "7c": "說了什麼", "9": "經文理解", "10": "配對" };
const SCOPE_NAME = { passage: "一關", stage: "一個階段", book: "全書", wrong: "錯題本" };
const app = document.getElementById("app");
let INDEX = null; const STAGES = {};
let lastFree = { scope: "stage", stage: 1, level: "p01-01", n: 5 };

async function getJSON(u) { const r = await fetch(u, { cache: "no-cache" }); if (!r.ok) throw new Error(u + " " + r.status); return r.json(); }
async function stage(n) { return STAGES[n] || (STAGES[n] = await getJSON(`data/stage${n}.json`)); }
async function allStages() { return Promise.all(INDEX.stages.map(s => stage(s.n))); }
// 星星：手繪水彩素材（BE，D-083）；未得的是細線空心星
function stars(k) { return el("span", { class: "stars", role: "img", "aria-label": `${k} 顆星` }, ...[1, 2, 3].map(i => el("span", { class: i <= k ? "" : "off" }))); }
let livePass = null;   // 答題中這一局還剩的通關次數（D-100 續：頁首跟著減少）；不在答題時為 null
function badge() {
  document.getElementById("passBadge").textContent = `通關 ${livePass ?? passCount()}`;   // D-100：按鈕，點了到設定
}
// 頁首：個人／帶領者切換、安裝鈕（D-082，仿聖經學習遊戲 matthew 的頁首）
function nav() {
  const lead = /^#\/?leader/.test(location.hash);
  for (const [id, on] of [["modeSelf", !lead], ["modeLead", lead]]) {
    const a = document.getElementById(id); if (!a) continue;
    if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  }
  const ins = document.getElementById("navInstall");
  if (ins) ins.hidden = !PWA.SW_ON || PWA.installed();   // D-097：裝好就不出現（背景下載不必讓使用者知道）
}
function link(href, cls, ...kids) { return el("a", { href, class: cls }, ...kids); }
// 各階段主色（D-068；顏色暫定，第 3 期依畫面設計規範定稿）
function theme(n) {
  const root = document.documentElement;
  const c = n ? INDEX.stages[n - 1].color : null;
  if (c) { root.style.setProperty("--accent", c); root.style.setProperty("--bar", c); root.dataset.stage = n; }
  else { root.style.removeProperty("--accent"); root.style.removeProperty("--bar"); delete root.dataset.stage; }
}
function view(n, ...kids) {
  theme(n); document.documentElement.classList.remove("athome");
  app.replaceChildren(...kids.filter(k => k !== null && k !== undefined)); window.scrollTo(0, 0); badge(); nav();
}
// 結算等短頁：整頁內容放在一張紙片上（D-120）
function viewSheet(n, ...kids) { view(n, el("div", { class: "sheet" }, ...kids.filter(k => k !== null && k !== undefined))); }
function applySettings() { document.documentElement.classList.toggle("noanim", !load("settings").anim); }
// 圖片（第 3 期；D-068、D-073 A 水彩紙本）：大圖邊緣暈開到紙上、縮圖是暈開的圓；「AI 示意圖」只在關於頁與 LICENSE 說明（D-092，取代規範 v0.6 1.4 的每張圖標示）
function hero(id, alt, cls = "") {
  // D-096：大圖取不到（離線且尚未存）時改用已預存的縮圖，畫面不會出現破圖
  return el("figure", { class: "hero " + cls }, el("img", { src: `img/full/${id}.webp`, alt, decoding: "async",
    on: { error: e => { const i = e.target; if (!i.dataset.fb) { i.dataset.fb = "1"; i.src = `img/thumb/${id}.webp`; } } } }));
}
// 段落圖＋內容（BF2）：桌機左邊整張 4:3 圖、右邊內容；手機圖在上（2:1，偏上裁切保住人臉）
function split(pic, ...kids) {
  return el("div", { class: "split" }, pic, el("div", { class: "splitmain" }, ...kids.filter(k => k !== null && k !== undefined)));
}
function dot(id, alt, cls = "") { return el("img", { class: "dot " + cls, src: `img/thumb/${id}.webp`, alt, loading: "lazy", decoding: "async" }); }
function lvAlt(n, l) { return `第 ${n} 階段第 ${l.n} 關「${l.title}」示意圖`; }
// 依序解鎖（D-021）：前面每個階段的每一關都至少 ★
function unlocked(n) { for (let k = 1; k < n; k++) if (!G.stageDone(INDEX.stages[k - 1])) return false; return true; }

// 頁首名稱旁的小字：目前的遊戲模式（D-085；使用者指出原本一律寫「讀經闖關」與實際模式不符）
function setMode(t) { const m = document.querySelector(".brand small"); if (m) m.textContent = t || ""; }
// 作答中的「放棄」（D-085；D-086 仿聖經學習遊戲 matthew：先出現底線字「放棄」，按了變成「放棄這一局？ 放棄｜繼續」）
function giveUp(go) {
  const box = el("span", { class: "giveup" });
  const ask = () => box.replaceChildren(el("span", { class: "gq" }, "放棄這一局？"),
    el("button", { class: "glink bad", type: "button", on: { click: go } }, "放棄"),
    el("button", { class: "glink", type: "button", on: { click: idle } }, "繼續"));
  function idle() { box.replaceChildren(el("button", { class: "glink", type: "button", on: { click: ask } }, "放棄")); }
  idle();
  return box;
}

function medalDot(s, done) {
  return el("span", { class: "wmedal" + (done ? " got" : ""), style: `--mc:${s.color}` }, el("img", { src: `img/thumb/${s.cover}.webp`, alt: "", loading: "lazy", decoding: "async" }));
}
// 首頁（D-113）：和開場同一片晨光牧場——隸書片名、主打句；下方莎草紙上四張一樣大的卡片（闖關、自由行、錯題本、收藏；D-116 拿掉「開始闖關」大按鈕）與七個階段連成的路
function hcard(href, pic, img, title, desc, chip) {
  return el("a", { href, class: "hc" }, el("img", { class: "hpic", src: `img/thumb/${img}.webp`, alt: "", decoding: "async" }),
    el("b", { class: "lishu" }, el("img", { src: `img/open/h-${pic}.webp`, alt: title })), el("p", {}, desc), el("span", { class: "chip" }, chip));
}
function home() {
  const nw = wrongIds().length;
  const cur = INDEX.stages.find(s => unlocked(s.n) && !G.stageDone(s)) || INDEX.stages[6];
  view(null,
    el("section", { class: "homehero" },
      el("h1", { class: "title" }, el("img", { src: "img/open/title.webp", alt: "與主同行・馬太福音", width: 1072, height: 312 })),
      el("img", { class: "htag", src: "img/open/tag.webp", alt: "跟著主的腳步，走過馬太福音。", width: 1319, height: 140 })),
    el("div", { class: "homebody" },
      el("p", { class: "how" }, el("span", {}, "每關 5 題，答對 4 題就過關，"), el("span", {}, "答錯不扣分。")),
      el("div", { class: "hcs" },
        hcard("#/map", "play", "p01-09", "闖關", "照順序一關一關玩", `第 ${cur.n} 階段・${G.stageCleared(cur)}／${cur.levels.length}`),
        hcard("#/free", "free", "cover-6", "自由行", "不必解鎖，隨意選", "5／8／10 題"),
        hcard("#/wrong", "wrong", "p02-01", "錯題本", "答錯的，再練一次", `${nw} 題`),
        hcard("#/collection", "coll", "p04-11", "收藏", "書籤卡和證書", `書籤卡 ${R.cardCount()}／108`)),
      el("section", { class: "trip" }, el("h2", { class: "lishu" }, el("img", { src: "img/open/h-trip.webp", alt: "我的旅程" })),
        el("ol", { class: "road" }, ...INDEX.stages.map(s => {
          const got = G.stageCleared(s), done = G.stageDone(s), n = s.levels.length;
          return el("li", { class: done ? "done" : s === cur ? "now" : "far" }, el("a", { href: unlocked(s.n) ? `#/s/${s.n}` : "#/map" },
            el("img", { src: `img/thumb/${s.cover}.webp`, alt: "", loading: "lazy", decoding: "async" }), el("b", {}, s.name),
            el("span", {}, done ? "已完成" : got ? `已過 ${got}／${n} 關` : `${n} 關`)));
        })),
        el("p", { class: "small" }, "進度只存在這台裝置的瀏覽器。"))));
  document.documentElement.classList.add("athome");
}

// 闖關地圖（D-082：多欄格子，花環徽章＋手繪編號圈；已開放／未開放／已完成標示照 D-076）
function map() {
  view(null, el("h1", {}, "闖關地圖"), el("p", { class: "sub" }, "七個階段依序開放：上一個階段每一關都過關，就開放下一個階段。同一階段裡的關可以隨意選。"),
    el("div", { class: "stagegrid" }, ...INDEX.stages.map(s => {
      const open = unlocked(s.n), done = G.stageDone(s), got = G.stageCleared(s);
      const body = [medalDot(s, done),
        el("span", { class: "grow" },
          el("span", { class: "sname" }, el("span", { class: "ring", "aria-hidden": "true" }, s.n), el("b", {}, s.name)),
          el("span", { class: "small" }, `第 ${s.chapters[0]}–${s.chapters[1]} 章・${s.levels.length} 關` + (open ? `・已過關 ${got} 關` : "")),
          el("span", { class: "gaterow" }, el("span", { class: "meter", "aria-hidden": "true" }, el("span", { style: `width:${Math.round(got / s.levels.length * 100)}%;background:${s.color}` })),
            el("span", { class: "gate " + (done ? "done" : open ? "open" : "shut"), style: open ? `--gc:${s.color}` : null }, done ? "已完成" : open ? "已開放" : "未開放")),
          done ? el("span", { class: "small titled" }, `稱號「${s.title}」`) : open ? null : el("span", { class: "small" }, "完成前一階段後開放"))];
      return open ? link(`#/s/${s.n}`, "stage", ...body) : el("div", { class: "stage locked", "aria-disabled": "true", style: `--mc:${s.color}` }, ...body);
    })),
    link("#/", "btn ghost cap", "回首頁"));
}

// 階段頁（D-085：比照首頁——封面暈開、花環徽章＋明體階段名、進度；各關是紙片卡格子：段落圖小圓、手繪編號圈、關名、經文範圍、星星）
async function stagePage(n) {
  if (!unlocked(n)) return map();
  const s = INDEX.stages[n - 1]; const got = G.stageCleared(s), done = G.stageDone(s);
  view(n, split(hero(s.cover, `第 ${n} 階段「${s.name}」封面示意圖`, "short cover"),
    el("div", { class: "stagetop" }, medalDot(s, done),
      el("div", {}, el("p", { class: "kicker" }, `第 ${n} 階段・第 ${s.chapters[0]}–${s.chapters[1]} 章・${s.levels.length} 關`),
        el("h1", { class: "title stagehead" }, s.name),
        el("p", { class: "sub" }, done ? `已完成，得到稱號「${s.title}」` : `完成這個階段可得稱號「${s.title}」`),
        el("span", { class: "gaterow" }, el("span", { class: "meter", "aria-hidden": "true" }, el("span", { style: `width:${Math.round(got / s.levels.length * 100)}%;background:${s.color}` })),
          el("span", { class: "small" }, `已過關 ${got}／${s.levels.length}`))))),
    el("ul", { class: "levels lvgrid" }, ...s.levels.map(l => {
      const best = levelInfo(l.id).best;
      return el("li", { class: best ? "cleared" : "" }, link(`#/p/${l.id.slice(1)}`, "lvcard", el("span", { class: "rule", "aria-hidden": "true" }),
        dot(l.id, lvAlt(n, l), "sm"),
        el("span", { class: "grow" }, el("span", { class: "sname" }, el("span", { class: "ring", "aria-hidden": "true" }, l.n), el("b", {}, l.title)),
          el("span", { class: "small" }, `馬太福音 ${l.range}`)),
        stars(best)));
    })),
    U.actionRow(link("#/", "btn", "回首頁"), link("#/map", "btn primary", "回闖關地圖")));
}

// 關卡入口：先讀經文（簡單版）
async function levelPage(pid) {
  const n = Number(pid.slice(0, 2));
  if (!INDEX.stages[n - 1] || !unlocked(n)) return map();
  const st = await stage(n); const lv = st.levels.find(l => l.id === "p" + pid);
  if (!lv) return map();
  if (!load("settings").showVerses) return startLevel(lv, n);   // D-067：不先列經文時直接答題
  const verses = el("div", { class: "scripture verses" }, ...lv.verses.map(([c, v, t]) => el("p", {}, el("sup", {}, `${c}:${v}`), t)));
  view(n, split(hero(lv.id, lvAlt(n, lv), "short"), el("p", { class: "kicker" }, `第 ${n} 階段・${st.name}`), el("h1", {}, `第 ${lv.n} 關・${lv.title}`),
    el("p", { class: "sub" }, `馬太福音 ${lv.range}`, lv.exam ? `（出題範圍 ${lv.exam}）` : ""),
    el("div", { class: "card" }, el("details", { open: true }, el("summary", {}, "先讀經文"), verses)),
    U.actionRow(link(`#/s/${n}`, "btn", "回關卡列表"), el("button", { class: "btn primary", type: "button", on: { click: () => startLevel(lv, n) } }, "讀好了，開始答題"))));
}

function startLevel(lv, n) { track("play/level"); play(G.newRound(lv, n)); }

// 答題（闖關與自由行共用）
function play(round) {
  livePass = round.passLeft;
  const q = round.qs[round.i]; const n = round.qs.length;
  const box = el("div", { class: "answers", "data-type": q.type }); const fb = el("div", {}); const actions = el("div", {});
  const free = round.mode === "free";
  const multi = free && round.opt.scope !== "passage";   // 混出多關時，答題前不顯示關名（關名常是題型 1 的答案，D-052）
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
      el("div", { class: "small" }, (multi ? `出自第 ${q._sn} 階段第 ${q._ln} 關「${q._lt}」・` : "") + "出處：馬太福音 " + q.ref)));
    Snd.play(viaPass ? "pass" : correct ? "ok" : "bad");
    if (correct && !viaPass) cheer(box);
    actions.replaceChildren(el("button", { class: "btn primary nextbtn", type: "button", on: { click: next } }, round.i + 1 < n ? "下一題" : "看結果"));
  }
  function next() { round.i += 1; if (round.i < n) play(round); else (free ? freeResult : result)(round); }
  const passBtn = round.passLeft > 0 || round.usedPass ? el("button", { class: "btn passbtn", type: "button", disabled: round.passLeft <= 0,
    on: { click: () => { if (!answered && G.usePass(round)) { livePass = round.passLeft; badge(); done({ correct: true, answer: firstAnswer(q) }, true); } } } }, "用通關免答", el("span", { class: "pleft" }, `剩 ${round.passLeft}`)) : null;   // D-102：膠囊按鈕
  if (passBtn) actions.append(passBtn);
  const where = free ? (multi ? `自由行・${round.opt.label}` : `自由行・${q._lt}`) : round.level.title;
  const sn = free ? (multi && round.opt.scope !== "stage" ? q._sn : round.opt.stage || q._sn) : round.stageN;
  // 混出多關時用階段封面（段落圖會透露是哪個故事）
  const pic = multi ? hero(INDEX.stages[q._sn - 1].cover, `第 ${q._sn} 階段封面示意圖`, "short") : hero(q._lid, lvAlt(q._sn, { n: q._ln, title: q._lt }), "short");
  const back = free ? (round.opt.scope === "wrong" ? "#/wrong" : "#/free") : `#/s/${round.stageN}`;
  view(sn, split(pic,
    el("div", { class: "meta" }, el("span", {}, `${where}・第 ${round.i + 1} / ${n} 題`),
      el("span", { class: "metar" }, el("span", { class: "tag" }, TYPE_NAME[q.type] || ""), giveUp(() => { location.hash = back; if (location.hash === back) route(); }))),
    el("div", { class: "dots", "aria-hidden": "true" }, ...round.qs.map((_, k) => el("span", { class: k < round.i ? (round.results[k] === "bad" ? "bad" : "ok") : k === round.i ? "cur" : "" }))),
    el("p", { class: "q", "data-id": q.id }, q.q), box, fb, actions));
  setMode(free ? (round.opt.scope === "wrong" ? "錯題本練習" : "自由行") : "闖關");
  handle = TYPES[q.kind].render(box, q, r => done(r));
}
function firstAnswer(q) {
  if (q.opts) return q.opts[0];
  if (q.seq) return { t: q.seq.map((s, i) => (i + 1) + ". " + s.t).join("　") };
  return { t: q.pairs.map(p => p.l.t + " → " + p.r.t).join("；") };
}
// 答對的小動畫（設定可關，D-068）
function cheer(box) {
  if (!load("settings").anim) return;
  const b = box.querySelector(".btn.ok"); if (b) b.classList.add("pop");
  const s = el("span", { class: "spark", "aria-hidden": "true" }, "✓");
  box.append(s); setTimeout(() => s.remove(), 900);
}
function burst() {
  if (!load("settings").anim) return null;
  return el("div", { class: "burst", "aria-hidden": "true" }, ...Array.from({ length: 14 }, (_, i) => el("i", { style: `--a:${i * 360 / 14}deg;--d:${(i % 3) * 60}ms` })));
}

// 結算（闖關）
function result(round) {
  livePass = null;
  const r = G.finish(round); track("finish/level");
  Snd.play(!r.passed ? "retry" : r.perfect ? "perfect" : "clear");
  const lv = round.level; const s = INDEX.stages[round.stageN - 1];
  const done = G.stageDone(s);
  const nextOpen = done && s.n < 7 && unlocked(s.n + 1);
  viewSheet(s.n, el("div", { class: "resulthead" }, r.passed ? burst() : null, el("h1", { class: "center" }, r.passed ? "過關！" : "再試一次")),
    el("div", { class: "seal" }, dot(lv.id, lvAlt(s.n, lv), "lg")),
    el("div", { class: "big" + (r.passed ? " rise" : "") }, stars(r.stars)),
    el("p", { class: "center" }, `答對 ${r.correct} / ${r.n} 題`, round.usedPass ? "（含通關）" : ""),
    ...R.resultRewards(ctx(), round, r),
    !r.passed ? el("p", { class: "center small" }, `答對 ${r.n - 1} 題以上就能過關。可以先再讀一次經文。`) : null,
    r.added ? el("p", { class: "center small" }, `答錯的 ${r.added} 題已放進錯題本。`) : null,
    nextOpen ? el("p", { class: "center" }, `第 ${s.n + 1} 階段「${INDEX.stages[s.n].name}」已開放。`) : null,
    el("p", { class: "center small" }, `這一關最好成績：`, stars(r.best)),
    el("div", { class: "actrow" },
      el("button", { class: "btn", type: "button", on: { click: () => levelPage(lv.id.slice(1)) } }, "再玩一次"),
      link(nextOpen ? `#/s/${s.n + 1}` : `#/s/${s.n}`, "btn primary", nextOpen ? "前往下一階段" : "回關卡列表")));
}

// 自由行（D-021、D-024）：範圍任選、題數 5／8／10，只有通關獎勵
// 自由行（D-085：比照帶領者設定頁——明體大標、紙片卡、膠囊選項、花環徽章選階段；開始與回首頁同一列）
async function freePage() {
  const f = { ...lastFree };
  const nw = wrongIds().length;
  const body = el("div", {});
  function draw() {
    const st = INDEX.stages[f.stage - 1];
    body.replaceChildren(el("div", { class: "ldgrid one" },
      U.box("範圍", f.scope === "book" || f.scope === "wrong" ? "#7A4E2D" : st.color, null,
        U.pills("scope", [["passage", "一關"], ["stage", "一個階段"], ["book", "全書"], ["wrong", "錯題本"]], f.scope, v => { f.scope = v; draw(); }),
        f.scope === "passage" || f.scope === "stage" ? U.stagePicker("freeStage", INDEX.stages, f.stage, k => { f.stage = k; f.level = INDEX.stages[k - 1].levels[0].id; draw(); }) : null,
        f.scope === "passage" ? U.levelPicker("freeLevel", st, f.level, id => { f.level = id; draw(); }) : null,
        f.scope === "book" ? el("p", { class: "small" }, "全書 1–28 章，從 108 關一起抽題。") : null,
        f.scope === "wrong" ? el("p", { class: "small" }, nw ? `錯題本有 ${nw} 題。練習答錯過的題目；答對（未用通關）就從錯題本移出。` : "錯題本目前是空的：答錯的題目會自動放進來。") : null),
      U.box("題數", INDEX.stages[1].color, "不先顯示經文、不計關卡星。", U.pills("n", G.FREE_COUNTS.map(k => [k, `${k} 題`]), f.n, v => { f.n = Number(v); draw(); })),
      ),
      passCount() ? el("p", { class: "passnote" }, el("img", { src: "img/ui/star-full.webp", alt: "", width: 20, height: 20 }), `每一局可用通關 ${passCount()} 次（遇到不會的題目可免答）`) : null,
      U.actionRow(link("#/", "btn", "回首頁"), el("button", { class: "btn primary", type: "button", disabled: f.scope === "wrong" && !nw, on: { click: () => startFree(f) } }, "開始")));
  }
  view(null, el("h1", { class: "title" }, "自由行"), el("p", { class: "sub" }, "所有階段都開放，不必先解鎖：任選一關、一個階段、全書，或練習錯題本。"), body);
  draw();
}
async function startFree(f) {
  lastFree = { ...f };
  let pool = [], label = SCOPE_NAME[f.scope], st = null;
  if (f.scope === "passage") {
    const S = await stage(f.stage); const lv = S.levels.find(l => l.id === f.level) || S.levels[0];
    pool = G.tag(lv, f.stage); label = lv.title; st = f.stage;
  } else if (f.scope === "stage") {
    const S = await stage(f.stage); pool = S.levels.flatMap(l => G.tag(l, f.stage)); label = `第 ${f.stage} 階段・${S.name}`; st = f.stage;
  } else {
    const all = await allStages();
    pool = all.flatMap(S => S.levels.flatMap(l => G.tag(l, S.stage)));
    if (f.scope === "wrong") { const ids = new Set(wrongIds()); pool = pool.filter(w => ids.has(w.id)); }
  }
  if (!pool.length) return freePage();
  track("play/free-" + f.scope);
  play(G.newFreeRound(pool, { scope: f.scope, n: f.n, label, stage: st }));
}
function freeResult(round) {
  livePass = null;
  const r = G.finishFree(round); R.markToday(); track("finish/free-" + round.opt.scope); Snd.play(r.perfect ? "perfect" : "clear");
  viewSheet(round.opt.stage, el("div", { class: "resulthead" }, r.perfect ? burst() : null, el("h1", { class: "center" }, r.perfect ? "全部答對！" : "完成")),
    el("p", { class: "center big2" + (r.perfect ? " rise" : "") }, `答對 ${r.correct} / ${r.n} 題`),
    el("p", { class: "center small" }, `自由行・${round.opt.label}`, round.usedPass ? "（含通關）" : ""),
    r.added ? el("p", { class: "center small" }, `答錯的 ${r.added} 題已放進錯題本。`) : null,
    r.removed ? el("p", { class: "center small" }, `答對的 ${r.removed} 題已從錯題本移出。`) : null,
    el("div", { class: "actrow" },
      el("button", { class: "btn", type: "button", on: { click: () => startFree(lastFree) } }, "再來一局"),
      link("#/free", "btn primary", "回自由行")));
}

// 錯題本（D-024）：只用來複習，不影響關卡星
async function wrongPage() {
  const ids = wrongIds();
  if (!ids.length) {
    return view(null, el("h1", {}, "錯題本"), el("div", { class: "card" }, "目前沒有錯題。闖關或自由行答錯的題目會自動放進來。"), link("#/", "btn ghost cap", "回首頁"));
  }
  const all = await allStages();
  const set = new Set(ids); const groups = [];
  for (const S of all) for (const l of S.levels) {
    const its = l.items.filter(w => set.has(w.id));
    if (its.length) groups.push({ S, l, its });
  }
  let armed = false;
  const clearBtn = el("button", { class: "btn ghost danger cap", type: "button", on: { click: () => {
    if (!armed) { armed = true; clearBtn.textContent = "確定要清空錯題本？再按一次清空"; return; }
    removeWrong(ids); wrongPage();
  } } }, "清空錯題本");
  view(null, el("h1", {}, `錯題本（${ids.length} 題）`),
    el("p", { class: "sub" }, "這裡的題目只用來複習，不影響關卡星。在自由行選「錯題本」練習時答對，就會移出。"),
    el("button", { class: "btn primary cap", type: "button", on: { click: () => startFree({ ...lastFree, scope: "wrong", n: Math.min(lastFree.n, 10) }) } }, "練習錯題"),
    ...groups.map(({ S, l, its }) => el("section", { class: "card wronglv" },
      el("h2", {}, `第 ${S.stage} 階段・第 ${l.n} 關・${l.title}`),
      ...its.map(w => el("div", { class: "wrongitem", "data-id": w.id },
        el("p", { class: "wq" }, w.q),
        w.show ? el("div", { class: "scripture small-scr" }, "「" + w.show.t + "」", w.show.r ? el("span", { class: "ref" }, "馬太福音 " + w.show.r) : null) : null,
        el("p", {}, el("span", { class: "small" }, "正確答案："), txt(firstAnswer(w), false)),
        w.note ? el("p", { class: "note" }, el("b", {}, "說明"), w.note) : null,
        el("div", { class: "small rowline" }, el("span", {}, "出處：馬太福音 " + w.ref),
          el("button", { class: "linkbtn", type: "button", on: { click: () => { removeWrong([w.id]); wrongPage(); } } }, "移出錯題本")))))),
    clearBtn, link("#/", "btn ghost cap", "回首頁"));
}

// 重畫同一頁但停在原來的位置（D-103：設定頁點選項後不跳回最上面）
function stay(draw) { const y = window.scrollY; draw(); window.scrollTo(0, y); }
// 設定（D-067、D-068）
function settings() {
  const st = load("settings");
  function toggle(key, label, hint) {
    const box = el("input", { type: "checkbox", id: key, checked: st[key],
      on: { change: e => { const o = load("settings"); o[key] = e.target.checked; save("settings", o); applySettings(); } } });
    return el("label", { class: "card setting", for: key }, box, el("span", {}, el("b", {}, label), el("br"), el("span", { class: "small" }, hint)));
  }
  view(null, el("h1", {}, "設定"),
    toggle("showVerses", "進入關卡時先列出該關經文", "關掉後，點選關卡就直接開始答題，不先顯示經文。"),
    toggle("anim", "答對與過關的小動畫", "關掉後，畫面不會有跳動或彩色小點。"),
    toggle("sound", "音效", "答對、答錯、過關、得到書籤卡與徽章時的短音效。關掉後完全不出聲。"),
    // D-101：音量、通關改用膠囊選項（同自由行），不再是方形框
    el("div", { class: "card setting choose vol" }, el("b", {}, "音量"),
      U.pills("vol", [[1, "小"], [2, "中"], [3, "大"]], st.vol, v => { const o = load("settings"); o.vol = Number(v); save("settings", o); Snd.play("clear"); stay(settings); })),  // D-094：點選時本來就會播一聲
    el("div", { class: "card setting choose", id: "passSet" }, el("b", { class: "passhead" }, el("img", { src: "img/ui/star-full.webp", alt: "" }), "通關"),
      el("p", { class: "small" }, "遇到不會的題目，可以按「★ 用通關免答」，這一題直接算答對。設 0 次就是不用通關；用了通關的那一局，不會得到三顆星和金句書籤卡。"),
      el("span", { class: "small" }, "每一局開始時有幾次："),
      U.pills("pass", [0, 1, 2, 3].map(v => [v, `${v} 次`]),
        passCount(), v => { const o = load("settings"); o.pass = Number(v); save("settings", o); Snd.play("tap"); stay(settings); })),   // D-100、D-101
    // D-099：拿掉「離線使用與安裝」（離線不必設定；安裝在頁首「安裝」鈕）
    el("a", { class: "btn ghost cap", href: backTo }, "返回"));
}

// 離線使用與安裝（架構提案 §8；D-079：不設下載按鈕，安裝到主畫面後自動存齊全部大圖）
function allImageNames() { return [...INDEX.stages.map(s => s.cover), ...INDEX.stages.flatMap(s => s.levels.map(l => l.id))]; }
// 安裝方式：可直接安裝 → 按鈕；iPhone → 說明；其他 → 瀏覽器選單說明；已安裝 → null
function installPart(redraw) {
  if (!PWA.SW_ON || PWA.installed()) return null;
  const edgeHow = () => el("p", { class: "small", id: "installHow" }, "Microsoft Edge：請按右上角的「…」，選「應用程式」→「將此網站安裝為應用程式」；也可以按網址列右邊的安裝圖示。");
  if (PWA.canPrompt()) {
    const btn = el("button", { class: "btn primary cap", type: "button", id: "installBtn", on: { click: async () => { if (await PWA.promptInstall()) track("app/install"); if (redraw) redraw(); } } }, "安裝成 App");
    return PWA.isEdge() ? el("div", {}, btn, edgeHow()) : btn;   // D-104：Edge 按鈕沒反應時，照選單路徑也能裝
  }
  if (PWA.isIOS()) return el("p", { class: "small", id: "installHow" }, "iPhone、iPad：請用 Safari 打開本頁，按下方「分享」按鈕（方框加向上箭頭），再選「加入主畫面」。");
  // D-104：Edge 不一定會跳出安裝視窗，給 Edge 自己的選單路徑
  if (PWA.isEdge()) return edgeHow();
  return el("p", { class: "small", id: "installHow" }, "請按瀏覽器右上角的選單（⋮），選「安裝應用程式」或「加到主畫面」。");
}
// 首頁的安裝卡（沒安裝時顯示；已安裝且正在下載時顯示進度）
function homeInstall() {
  if (!PWA.SW_ON) return null;
  const box = el("div", { class: "card install", id: "homeInstall" });
  async function draw() {
    if (PWA.installed()) { box.replaceChildren(el("p", { class: "small" }, "已安裝成 App。")); return; }   // D-097：不顯示下載進度
    box.hidden = false;
    box.replaceChildren(el("p", {}, el("b", {}, "安裝成 App"), el("br"),
      el("span", { class: "small" }, "像 App 一樣從電腦或手機的桌面打開，沒有網路也能玩。")), installPart(draw));
  }
  draw(); PWA.onChange(() => { if (box.isConnected) draw(); });
  return box;
}

// 安裝頁 #/install（D-082：頁首「安裝」鈕；取代 D-079 的首頁安裝卡）
function installPage() {
  view(null, el("h1", {}, "安裝成 App"), homeInstall() || el("p", { class: "small" }, "這個瀏覽器不支援安裝。"), link("#/", "btn ghost cap", "回首頁"));
}

// 關於（上線管理規範 v1.1 第 7 節；架構提案 §5）
function about() {
  const sec = (title, ...kids) => el("section", { class: "card about" }, el("h2", {}, title), ...kids);
  const p = (...k) => el("p", {}, ...k);
  view(null, el("h1", {}, "關於"),
    sec("這個遊戲", p("「與主同行・馬太福音」跟著馬太福音的故事，分成 7 個階段、108 關，一關一關讀經、一關一關答題。答錯不扣分，人人都能得分；適合不熟章節的弟兄姊妹、長輩、主日學，也可以由帶領者投影給小組一起玩。")),
    sec("意見回饋", p("發現錯字、說明不妥、操作問題，或有任何建議，歡迎填寫意見回饋表單（約 2 分鐘，免登入，題目皆選填）。"),
      FEEDBACK_URL ? el("a", { class: "btn primary cap", id: "feedback", href: FEEDBACK_URL, target: "_blank", rel: "noopener" }, "填寫意見回饋表單") : el("p", { class: "small", id: "feedback" }, "意見回饋表單準備中。")),
    sec("經文", p("經文採用和合本（繁體，公版），取自 scrollmapper/bible_databases（固定版本 59b18c5）。畫面上的經文一律由程式依章節從原文檔取出，不改動字句；題目引用時略去括號內的譯註。經文以引號加出處的固定樣式顯示，和題目、說明等編者文字分開。")),
    sec("題目與說明", p("關名、題目、選項、一句白話說明與答後說明由編者撰寫（以 AI 協助起草），經程式核對與兩輪獨立 AI 審核。這些文字不是權威解經，僅供參考，請以聖經原文為準。")),
    sec("插圖", p("插圖為 AI 示意圖：由 AI 繪圖工具依編者撰寫的描述繪製，再由編者對照經文檢查。只是幫助想像的示意，不代表歷史上的真實樣貌。")),
    sec("使用統計", p("本網站以 GoatCounter 做匿名使用統計：網頁開啟次數，以及闖關、自由行、帶領者模式開始與完成，得到書籤卡、徽章、證書，下載圖片、列印證書等功能被使用的次數。不使用 cookie，不記錄個人身分、分數或作答內容。離線遊玩時不會回報。")),
    sec("隱私", p("遊戲沒有帳號。進度、星星、錯題本、收藏和設定只存在您自己的瀏覽器裡，不會上傳。換手機、換瀏覽器或清除瀏覽器資料時，這些紀錄會消失。")),
    sec("離線使用", p("打開過一次以後，遊戲會存在這台裝置上，沒有網路也能玩。")),
    sec("來源與授權",
      p("程式以 MIT 授權公開於 GitHub（", el("a", { href: REPO_URL, target: "_blank", rel: "noopener" }, "github.com/eflyjidu/walk-matthew"), "）；其餘各部分依下列各自的授權，詳見 repo 中的 LICENSE 檔："),
      el("ul", {},
        el("li", {}, "經文：和合本，公版（Public Domain）；原文檔取自 scrollmapper/bible_databases（MIT 授權）。"),
        el("li", {}, "題目、說明與關名：CC BY 4.0（引用請註明出處「與主同行・馬太福音」）。"),
        el("li", {}, "插圖：AI 示意圖，CC BY 4.0。"),
        el("li", {}, "音效與開場音樂：由程式合成，樂曲為自編。"),
        el("li", {}, "字型：Noto Serif TC（SIL Open Font License 1.1），由 Google Fonts 載入；離線時改用裝置內建的字型。"),
        el("li", {}, "開場畫面的隸書字：教育部隸書（中華民國教育部，創用 CC 姓名標示-禁止改作 3.0 臺灣），只用來把字畫成圖片。"))),
    el("p", { class: "small center" }, `版本 ${VERSION}`),
    link("#/", "btn ghost cap", "回首頁"));
}

const ctx = () => ({ el, txt, scripture, hero, split, view, INDEX, stage, allStages, TYPES, TYPE_NAME, firstAnswer, giveUp });
let backTo = "#/";   // 設定頁的「返回」：回到進設定前的畫面（試玩頁內 history.back() 可能無效）
async function route() {
  livePass = null;
  stopTimer(); document.documentElement.classList.remove("leader");
  if (!/^#\/?settings$/.test(location.hash)) backTo = location.hash || "#/";
  try {
    if (!INDEX) { INDEX = await getJSON("data/index.json"); PWA.setImageNames(allImageNames());
      opening(INDEX.stages.map(s => s.levels.map(l => ({ id: l.id, len: l.ml }))), PWA.entered); }
    const h = location.hash.replace(/^#\/?/, "");
    let m;
    setMode({ "": "讀經闖關", map: "闖關", free: "自由行", wrong: "錯題本", leader: "帶領者模式", collection: "收藏", cert: "收藏", settings: "設定", about: "關於", install: "安裝" }[h]
      ?? (/^(s|p)\//.test(h) ? "闖關" : /^(card|sample)\//.test(h) ? "收藏" : "讀經闖關"));
    if (h === "map") return map();
    if (h === "settings") return settings();
    if (h === "about") return about();
    if (h === "install") return installPage();
    if (h === "free") return freePage();
    if (h === "wrong") return wrongPage();
    if (h === "leader") return leaderSetup(ctx());
    if (h === "collection") return R.collectionPage(ctx());
    if (h === "cert") return R.certPage(ctx());
    if ((m = h.match(/^card\/(\d\d-\d\d)$/))) return R.cardPage(ctx(), m[1]);
    if (h === "sample/card") return R.cardPage(ctx(), "01-09", true);
    if (h === "sample/cert") return R.certPage(ctx(), true);
    if ((m = h.match(/^s\/(\d)$/))) return stagePage(Number(m[1]));
    if ((m = h.match(/^p\/(\d\d-\d\d)$/))) return levelPage(m[1]);
    return home();
  } catch (e) {
    document.documentElement.classList.remove("opening");   // 載入失敗時不要卡在開場
    view(null, el("div", { class: "card" }, "載入失敗，請重新整理頁面。", el("div", { class: "small" }, String(e))));
  }
}
window.addEventListener("hashchange", route);
// 答題中網址不變；點到與目前網址相同的連結（如「回自由行」）時也要重新顯示畫面
document.addEventListener("click", e => {
  const a = e.target.closest && e.target.closest('a[href^="#"]');
  if (a && a.getAttribute("href") === (location.hash || "#/")) { e.preventDefault(); route(); }
});
load("progress"); applySettings(); PWA.init(); PWA.onChange(nav); route();
