// 獎勵（第 4 期；規格 7.3、D-022、D-028）：金句書籤卡、階段徽章與旅程稱號、完成證書、讀經足跡、收藏頁。
// 本檔不含經文：書籤卡的金句與出處來自 data/stageN.json 的 maxim（建置程式由原文檔取出，D-002）。
import { el } from "./types/_common.js";
import { load, save } from "./store.js";
import * as G from "./game.js";
import { play } from "./sound.js";
import { track } from "./site.js";

const GAME = "與主同行・馬太福音";
export const FINAL_TITLE = "同行到底";
const INK = "#3A2A1C", MUTED = "#6E5B45", PAPER = "#F6EEDF", LINE = "#E2D3BC", HOME = "#7A4E2D";
const SERIF = '"Noto Serif TC", "Source Han Serif TC", "Songti TC", "PMingLiU", serif';

// ---------- 日期與讀經足跡 ----------
function pad(n) { return String(n).padStart(2, "0"); }
export function dayStr(d = new Date()) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
export function markToday() {
  const f = load("footprint"); const t = dayStr();
  if (!Array.isArray(f.days)) f.days = [];
  if (!f.days.includes(t)) { f.days.push(t); f.days.sort(); save("footprint", f); }
}
function days() { const f = load("footprint"); return Array.isArray(f.days) ? f.days : []; }

// ---------- 取得獎勵 ----------
function rw() {
  const r = load("rewards");
  if (!r.cards || typeof r.cards !== "object") r.cards = {};
  if (!r.badges || typeof r.badges !== "object") r.badges = {};
  if (!r.cert || typeof r.cert !== "object") r.cert = { name: "", date: "", done: "" };
  return r;
}
export function hasCard(id) { return id in rw().cards; }
export function cardCount() { return Object.keys(rw().cards).length; }
export function badgeCount() { return Object.keys(rw().badges).length; }
/** 首次 ★★★ 給書籤卡；回傳是否新得到。 */
export function awardCard(id) {
  const r = rw(); if (id in r.cards) return false;
  r.cards[id] = dayStr(); save("rewards", r); return true;
}
/** 階段全部過關給徽章與稱號；7 個都有時記下證書取得日。回傳 {badge, cert} 是否新得到。 */
export function awardBadge(n) {
  const r = rw(); const out = { badge: false, cert: false };
  if (!(n in r.badges)) { r.badges[n] = dayStr(); out.badge = true; }
  if (Object.keys(r.badges).length >= 7 && !r.cert.done) { r.cert.done = dayStr(); out.cert = true; }
  save("rewards", r); return out;
}
/** 補登（第 4 期以前已得到 ★★★ 或已完成的階段；或存檔被重設過）：只補、不扣。 */
export function sync(INDEX) {
  const r = rw(); const lv = load("progress").levels || {}; let ch = false;
  for (const [id, info] of Object.entries(lv)) if ((info?.best || 0) >= 3 && !(id in r.cards)) { r.cards[id] = ""; ch = true; }
  for (const s of INDEX.stages) if (G.stageDone(s) && !(s.n in r.badges)) { r.badges[s.n] = ""; ch = true; }
  if (Object.keys(r.badges).length >= 7 && !r.cert.done) { r.cert.done = dayStr(); ch = true; }
  if (ch) save("rewards", r);
}
export function certDone() { return !!rw().cert.done; }

// ---------- 金句書籤卡（canvas 產生 PNG；720×1280） ----------
function loadImg(src) {
  return new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error(src)); i.src = src; });
}
async function fontReady(sample) {
  try { await Promise.race([document.fonts.load(`700 40px ${SERIF}`, sample), new Promise(r => setTimeout(r, 1500))]); } catch (e) { /* 用系統明體 */ }
}
function grain(ctx, w, h) {
  const t = document.createElement("canvas"); t.width = t.height = 96;
  const g = t.getContext("2d"); const d = g.createImageData(96, 96);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < d.data.length; i += 4) { d.data[i] = 115; d.data[i + 1] = 90; d.data[i + 2] = 50; d.data[i + 3] = Math.floor(rnd() * 22); }
  g.putImageData(d, 0, 0);
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = ctx.createPattern(t, "repeat"); ctx.fillRect(0, 0, w, h);
}
// 依字斷行；句首不放標點（標點留在上一行行尾）
const NOHEAD = "，。、；：！？』」）";
function wrap(ctx, text, maxW) {
  const lines = []; let cur = "";
  for (const ch of text) {
    if (ctx.measureText(cur + ch).width > maxW && cur && !NOHEAD.includes(ch)) { lines.push(cur); cur = ch; }
    else cur += ch;
  }
  if (cur) lines.push(cur);
  return lines;
}
/** 畫書籤卡，回傳 canvas。lv：關卡資料（含 maxim {t, r}）；st：階段（index 裡的那筆）。 */
export async function drawCard(lv, st) {
  const W = 720, H = 1280, M = 60;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d");
  grain(x, W, H);
  // 段落圖：上方 4:3，四邊暈開到紙上
  try {
    const img = await loadImg(`img/full/${lv.image || lv.id}.webp`);
    const o = document.createElement("canvas"); o.width = W; o.height = 540; const ox = o.getContext("2d");
    ox.drawImage(img, 0, 0, W, 540);
    ox.globalCompositeOperation = "destination-in";
    let g = ox.createLinearGradient(0, 0, 0, 540); g.addColorStop(0, "rgba(0,0,0,1)"); g.addColorStop(.62, "rgba(0,0,0,1)"); g.addColorStop(1, "rgba(0,0,0,0)");
    ox.fillStyle = g; ox.fillRect(0, 0, W, 540);
    g = ox.createLinearGradient(0, 0, W, 0); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(.07, "rgba(0,0,0,1)"); g.addColorStop(.93, "rgba(0,0,0,1)"); g.addColorStop(1, "rgba(0,0,0,0)");
    ox.fillStyle = g; ox.fillRect(0, 0, W, 540);
    x.drawImage(o, 0, 0);
    x.font = "20px system-ui, sans-serif"; x.textAlign = "right"; x.textBaseline = "top";
    x.fillStyle = "rgba(40,30,20,.45)"; const lw = x.measureText("AI 示意圖").width + 16; x.fillRect(W - 28 - lw, 20, lw, 30);
    x.fillStyle = "#fff"; x.fillText("AI 示意圖", W - 36, 25);
  } catch (e) { /* 圖載入失敗時只有紙底 */ }
  const m = lv.maxim; const quote = "「" + m.t + "」";
  await fontReady(quote + GAME);
  x.textAlign = "center"; x.textBaseline = "alphabetic"; x.fillStyle = INK;
  let size = 44, lines;
  for (; size >= 32; size -= 2) { x.font = `700 ${size}px ${SERIF}`; lines = wrap(x, quote, W - M * 2); if (lines.length <= 6) break; }
  const lh = Math.round(size * 1.62);
  // 金句＋出處＋關名整塊放在圖下緣與底線之間的正中
  const block = lines.length * lh + 62 + 46 + 46;
  let y = Math.round(540 + (H - 112 - 540 - block) / 2) - Math.round(lh * .25);
  for (const ln of lines) { y += lh; x.fillText(ln, W / 2, y); }
  y += 62; x.font = `500 28px ${SERIF}`; x.fillStyle = MUTED; x.fillText("馬太福音 " + m.r, W / 2, y);
  // 階段主色細線＋關名
  y += 46; x.strokeStyle = st.color; x.lineWidth = 3; x.lineCap = "round";
  x.beginPath(); x.moveTo(W / 2 - 46, y); x.quadraticCurveTo(W / 2, y - 6, W / 2 + 46, y); x.stroke();
  x.font = "24px system-ui, sans-serif"; x.fillStyle = MUTED; x.fillText(`第 ${st.n} 階段・第 ${lv.n} 關　${lv.title}`, W / 2, y + 46);
  // 底部：遊戲名
  x.strokeStyle = LINE; x.lineWidth = 1.5; x.beginPath(); x.moveTo(M, H - 112); x.lineTo(W - M, H - 112); x.stroke();
  x.font = `700 34px ${SERIF}`; x.fillStyle = HOME; x.fillText(GAME, W / 2, H - 58);
  return c;
}
function safeName(s) { return s.replace(/[^\p{L}\p{N} ._-]+/gu, " ").replace(/\s+/g, " ").trim(); }

// ---------- 畫面 ----------
function medal(s, got, size = "") {
  return el("span", { class: "medal " + size + (got ? "" : " off"), style: `--mc:${s.color}` },
    el("img", { src: `img/thumb/${s.cover}.webp`, alt: "", loading: "lazy", decoding: "async" }),
    el("span", { class: "mnum" }, s.n));
}
function section(title, sub, ...kids) { return el("section", { class: "coll" }, el("h2", {}, title, sub ? el("span", { class: "small" }, "　" + sub) : null), ...kids); }

/** 收藏頁 #/collection */
export async function collectionPage(c) {
  const { view, INDEX, allStages } = c;
  sync(INDEX);
  const r = rw(); const all = await allStages();
  const cards = all.map((S, k) => {
    const s = INDEX.stages[k];
    return el("div", { class: "cardrow" }, el("p", { class: "small kick", style: `color:${s.color}` }, `第 ${s.n} 階段・${s.name}`),
      el("div", { class: "cardgrid" }, ...S.levels.map(l => (l.id in r.cards)
        ? el("a", { href: `#/card/${l.id.slice(1)}`, class: "bm got", title: l.title, "aria-label": `書籤卡：第 ${l.n} 關・${l.title}` },
            el("img", { src: `img/thumb/${l.image || l.id}.webp`, alt: "", loading: "lazy", decoding: "async" }), el("span", {}, l.n))
        : el("span", { class: "bm", title: `第 ${l.n} 關（尚未取得）`, "aria-label": `第 ${l.n} 關：尚未取得` }, el("span", {}, l.n)))));
  });
  const titles = INDEX.stages.filter(s => s.n in r.badges).map(s => s.title);
  view(null, el("h1", {}, "收藏"),
    el("p", { class: "sub" }, "闖關得到的書籤卡、徽章、稱號與證書都在這裡。進度存在這台裝置的瀏覽器裡。"),
    el("div", { class: "actrow" }, el("a", { href: "#/sample/card", class: "btn" }, "看書籤卡範例"), el("a", { href: "#/sample/cert", class: "btn" }, "看證書範例")),
    section("金句書籤卡", `${Object.keys(r.cards).length}／108`,
      el("p", { class: "small" }, "第一次玩某一關就全部答對（三顆星），就得到該關的金句書籤卡。點一下可以看大圖、存到手機。"), ...cards),
    section("階段徽章與旅程稱號", `${titles.length}／7`,
      el("p", { class: "small" }, "一個階段的每一關都過關，就得到該階段的徽章和稱號。"),
      el("ul", { class: "medals" }, ...INDEX.stages.map(s => el("li", { class: s.n in r.badges ? "got" : "" }, medal(s, s.n in r.badges),
        el("b", {}, s.n in r.badges ? s.title : "？"), el("span", { class: "small" }, `第 ${s.n} 階段・${s.name}`))))),
    section("完成證書", r.cert.done ? `稱號「${FINAL_TITLE}」` : `${titles.length}／7 階段`,
      r.cert.done ? el("p", {}, `七個階段全部完成，得到稱號「${FINAL_TITLE}」。`) : el("p", { class: "small" }, `七個階段全部過關後，可以得到完成證書與稱號「${FINAL_TITLE}」，能填上名字、日期列印。`),
      r.cert.done ? el("a", { href: "#/cert", class: "btn primary cap" }, "打開完成證書") : null),
    section("讀經足跡", `共 ${days().length} 天`, footprint()),
    el("a", { href: "#/", class: "btn ghost cap" }, "回首頁"));
}

// 讀經足跡：月曆，玩過的日子打一個圈；只記錄，不算連續天數
function footprint() {
  const set = new Set(days()); const now = new Date(); let y = now.getFullYear(), mo = now.getMonth();
  const box = el("div", { class: "foot-cal" });
  function draw() {
    const first = new Date(y, mo, 1), nd = new Date(y, mo + 1, 0).getDate();
    const cells = []; for (let i = 0; i < first.getDay(); i++) cells.push(el("span", {}));
    let cnt = 0;
    for (let d = 1; d <= nd; d++) {
      const k = `${y}-${pad(mo + 1)}-${pad(d)}`, on = set.has(k); if (on) cnt++;
      cells.push(el("span", { class: (on ? "on" : "") + (k === dayStr() ? " today" : ""), "aria-label": `${mo + 1} 月 ${d} 日${on ? "：有玩" : ""}` }, d));
    }
    const atNow = y === now.getFullYear() && mo === now.getMonth();
    box.replaceChildren(
      el("div", { class: "calhead" },
        el("button", { class: "linkbtn", type: "button", "aria-label": "上個月", on: { click: () => { mo--; if (mo < 0) { mo = 11; y--; } draw(); } } }, "‹ 上個月"),
        el("b", {}, `${y} 年 ${mo + 1} 月`, el("span", { class: "small" }, `　${cnt} 天`)),
        el("button", { class: "linkbtn", type: "button", "aria-label": "下個月", disabled: atNow, on: { click: () => { mo++; if (mo > 11) { mo = 0; y++; } draw(); } } }, "下個月 ›")),
      el("div", { class: "calgrid wk" }, ..."日一二三四五六".split("").map(w => el("span", {}, w))),
      el("div", { class: "calgrid" }, ...cells),
      el("p", { class: "small" }, "每天玩過一局（闖關或自由行），這一天就畫上一個圈。中間停幾天也沒關係，不會扣掉任何東西。"));
  }
  draw(); return box;
}

/** 書籤卡頁 #/card/03-05 */
export async function cardPage(c, pid, sample = false) {
  const { view, INDEX, stage } = c;
  const n = Number(pid.slice(0, 2)); const s = INDEX.stages[n - 1];
  if (!s || (!sample && !hasCard("p" + pid))) return collectionPage(c);
  const S = await stage(n); const lv = S.levels.find(l => l.id === "p" + pid);
  if (!lv || !lv.maxim) return collectionPage(c);
  const holder = el("div", { class: "bmbig" }, el("p", { class: "small center" }, "書籤卡產生中…"));
  const acts = el("div", { class: "caprow" });
  view(n, sample ? el("p", { class: "samplenote" }, "範例：這是取得書籤卡後的樣子。第一次玩某一關就全部答對（三顆星），就會得到該關的書籤卡。") : null,
    el("p", { class: "kicker" }, `第 ${n} 階段・第 ${lv.n} 關`), el("h1", {}, `金句書籤卡・${lv.title}`), holder, acts,
    el("p", { class: "small" }, "存圖方法：手機請長按上面的圖片，選「儲存影像」或「加入照片」；電腦可在圖片上按右鍵「另存圖片」。若「下載圖片」按鈕沒有反應（例如在預覽頁面中），請改用長按或右鍵。"),
    el("a", { href: "#/collection", class: "btn ghost cap" }, "回收藏"));
  const cv = await drawCard(lv, s);
  const url = cv.toDataURL("image/png");
  const name = safeName(`${GAME} 書籤卡 ${lv.id} ${lv.title}`) + ".png";
  holder.replaceChildren(el("img", { src: url, alt: `金句書籤卡：第 ${n} 階段第 ${lv.n} 關「${lv.title}」，金句出自馬太福音 ${lv.maxim.r}`, class: "bmimg", "data-w": cv.width, "data-h": cv.height }));
  acts.append(el("a", { class: "btn primary cap", href: url, download: name, on: { click: () => { if (!sample) track("card/download"); } } }, "下載圖片"));
  try {
    const blob = await new Promise(ok => cv.toBlob(ok, "image/png"));
    const file = blob && new File([blob], name, { type: "image/png" });
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      acts.append(el("button", { class: "btn cap", type: "button", on: { click: () => navigator.share({ files: [file], title: GAME }).catch(() => {}) } }, "分享"));
    }
  } catch (e) { /* 不支援分享就只有下載 */ }
}

/** 完成證書 #/cert（列印版面；證書底圖未畫，先用紙紋與細框） */
export function certPage(c, sample = false) {
  const { view, INDEX } = c;
  sync(INDEX);
  const r = rw();
  if (!r.cert.done && !sample) return collectionPage(c);
  const keep = (k, v) => { if (sample) return; const o = rw(); o.cert[k] = v; save("rewards", o); };   // 範例不存檔
  const nameIn = el("input", { id: "certName", type: "text", maxlength: 20, placeholder: "請填上名字", value: sample ? "" : r.cert.name || "", "aria-label": "名字",
    on: { input: e => keep("name", e.target.value) } });
  const dateIn = el("input", { id: "certDate", type: "date", value: sample ? dayStr() : r.cert.date || r.cert.done, "aria-label": "日期",
    on: { change: e => keep("date", e.target.value) } });
  view(null, sample ? el("p", { class: "samplenote noprint" }, "範例：這是七個階段全部完成後得到的證書。完成後可以填上名字、日期並列印。") : null,
    el("div", { class: "cert", id: "cert" },
      el("p", { class: "certgame" }, GAME),
      el("h1", { class: "certtitle" }, "完成證書"),
      el("div", { class: "certname" }, nameIn),
      el("p", { class: "certbody" }, "跟著馬太福音的故事，讀完並答完全部七個階段、一百零八關，"),
      el("p", { class: "certbody" }, "一路同行，得到稱號"),
      el("p", { class: "certfinal" }, `「${FINAL_TITLE}」`),
      el("ul", { class: "certstages" }, ...INDEX.stages.map(s => el("li", {}, medal(s, true, "sm"), el("span", {}, s.title)))),
      el("div", { class: "certdate" }, el("span", {}, "日期"), dateIn)),
    el("div", { class: "noprint" },
      el("p", { class: "small" }, "填好名字和日期後按「列印」，可以印在紙上，或在列印視窗選「另存為 PDF」。"),
      el("div", { class: "actrow" }, el("a", { href: "#/collection", class: "btn" }, "回收藏"),
        el("button", { class: "btn primary", type: "button", on: { click: () => { if (!sample) track("cert/print"); window.print(); } } }, "列印"))));
}

/** 結算頁的獎勵提示（闖關）：回傳要放進結算頁的元素清單。 */
export function resultRewards(c, round, r) {
  const { INDEX } = c; const out = [];
  const lv = round.level; const s = INDEX.stages[round.stageN - 1];
  markToday();
  let delay = 0.9;
  if (r.stars === 3 && lv.maxim && awardCard(lv.id)) {
    play("card", delay); delay += 1.1; track("reward/card");
    out.push(el("div", { class: "card center gotcard" },
      el("p", { class: "kick" }, "第一次就全部答對！得到一張金句書籤卡"),
      el("div", { class: "scripture" }, "「" + lv.maxim.t + "」", el("span", { class: "ref" }, "馬太福音 " + lv.maxim.r)),
      el("a", { href: `#/card/${lv.id.slice(1)}`, class: "btn cap" }, "看書籤卡")));
  }
  if (G.stageDone(s)) {
    const a = awardBadge(s.n);
    if (a.badge) { play("badge", delay); track("reward/badge"); }
    if (a.cert) track("reward/cert");
    if (a.badge) out.push(el("div", { class: "card center gotbadge" }, medal(s, true, "lg"),
      el("p", {}, `第 ${s.n} 階段全部過關，得到徽章和稱號「${s.title}」！`)));
    if (a.cert) out.push(el("div", { class: "card center" }, el("p", {}, `七個階段全部完成！得到完成證書與稱號「${FINAL_TITLE}」。`),
      el("a", { href: "#/cert", class: "btn primary cap" }, "打開完成證書")));
  }
  return out;
}
