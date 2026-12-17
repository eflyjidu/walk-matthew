// 出題、抽題、計分、通關、關卡星（規格 v1.3 第 5、7 節；D-015～D-017、D-021、D-022、D-031、T3）
import { load, save, PASS_MAX } from "./store.js";

export const ROUND = 5;          // 闖關每關固定 5 題
export const MAX_TRAP = 2;       // T3：簡單版一局有陷阱的題不超過一半

// 抽題：互斥組（關內組與 S 開頭全階段組）每組只出一題；陷阱題不超過 2；盡量不同題型。
// 多試幾次取最好的一組（題數最多、題型最多）。少數關卡依互斥組抽不滿 5 題時，就抽到最多（親Q99 待決）。
export function draw(items, n = ROUND, tries = 60) {
  let best = [];
  for (let t = 0; t < tries; t++) {
    const pool = items.slice().sort(() => Math.random() - 0.5);
    const got = [], used = new Set(), types = {};
    let traps = 0;
    while (got.length < n) {
      const cand = pool.filter(w => !got.includes(w) && !(w.excl || []).some(g => used.has(g)) && traps + (w.trap || 0) <= MAX_TRAP);
      if (!cand.length) break;
      cand.sort((a, b) => (types[a.type] || 0) - (types[b.type] || 0));
      const w = cand[0];
      got.push(w); (w.excl || []).forEach(g => used.add(g)); traps += w.trap || 0; types[w.type] = (types[w.type] || 0) + 1;
    }
    const score = got.length * 10 + Object.keys(types).length;
    if (score > (best.score || 0)) { best = got; best.score = score; }
    if (got.length === n && Object.keys(types).length === n) break;
  }
  return best.sort(() => Math.random() - 0.5);
}

// 一局的狀態
export function newRound(level) {
  const qs = draw(level.items);
  return { level, qs, i: 0, results: [], usedPass: false };
}

// 結算：過關＝答錯不超過 1 題（5 題時即答對 4 題以上），通關題算答對（D-021）
export function finish(round) {
  const n = round.qs.length;
  const correct = round.results.filter(r => r === "ok" || r === "pass").length;
  const perfect = correct === n;
  const passed = correct >= n - 1;
  const prog = load("progress");
  const info = prog.levels[round.level.id] || { best: 0, plays: 0 };
  const first = info.plays === 0;
  let stars = 0;
  if (passed) stars = 1;
  if (perfect) stars = 2;
  if (perfect && first && !round.usedPass) stars = 3;   // ★★★：第一次玩這關就滿分且未用通關
  info.best = Math.max(info.best, stars); info.plays += 1;
  prog.levels[round.level.id] = info; save("progress", prog);
  const pass = load("pass");
  let gained = 0;
  if (perfect && !round.usedPass && pass.n < PASS_MAX) { pass.n += 1; gained = 1; save("pass", pass); }  // D-016
  const wrong = load("wrong");
  round.qs.forEach((q, k) => { if (round.results[k] === "bad" && !wrong.ids.includes(q.id)) wrong.ids.push(q.id); });
  save("wrong", wrong);
  return { n, correct, perfect, passed, stars, best: info.best, gained, first };
}

export function usePass(round) {
  const pass = load("pass");
  if (pass.n <= 0) return false;
  pass.n -= 1; save("pass", pass); round.usedPass = true; return true;
}

// 階段完成：該階段每一關都至少 ★
export function stageDone(stage) { const p = load("progress").levels; return stage.levels.every(l => (p[l.id]?.best || 0) >= 1); }
