// 出題、抽題、計分、通關、關卡星（規格 v1.3 第 5、7 節；D-015～D-017、D-021、D-022、D-024、D-031、T3）
import { load, save, PASS_MAX } from "./store.js";

export const ROUND = 5;          // 闖關每關固定 5 題
export const FREE_COUNTS = [5, 8, 10];   // 自由行可選題數（D-024），預設 5

// 互斥組的鍵：「S1:」～「S7:」開頭是全階段組（D-031②），其他是關內組，混出多關時加上關代號區分
function gkey(w, g) { return /^S\d+:/.test(g) ? g : (w._lid || "") + "|" + g; }

// 抽題：同一互斥組只出一題；陷阱題不超過 maxTrap（T3：不超過一局一半）；盡量不同題型、不同關。
// 多試幾次取最好的一組（題數最多、題型最多）。
export function draw(items, n = ROUND, maxTrap = Math.floor(n / 2), tries = 60) {
  let best = [];
  for (let t = 0; t < tries; t++) {
    const pool = items.slice().sort(() => Math.random() - 0.5);
    const got = [], used = new Set(), types = {}, lvs = {};
    let traps = 0;
    while (got.length < n) {
      const cand = pool.filter(w => !got.includes(w) && !(w.excl || []).some(g => used.has(gkey(w, g))) && traps + (w.trap || 0) <= maxTrap);
      if (!cand.length) break;
      // 已出現較少的題型、較少的關優先（pool 已打亂，同分時等於隨機）
      cand.sort((a, b) => ((types[a.type] || 0) + (lvs[a._lid] || 0)) - ((types[b.type] || 0) + (lvs[b._lid] || 0)));
      const w = cand[0];
      got.push(w); (w.excl || []).forEach(g => used.add(gkey(w, g))); traps += w.trap || 0;
      types[w.type] = (types[w.type] || 0) + 1; if (pool.length > n * 3) lvs[w._lid] = (lvs[w._lid] || 0) + 1;
    }
    const score = got.length * 100 + Object.keys(types).length;
    if (score > (best.score || 0)) { best = got; best.score = score; }
    if (got.length === n && Object.keys(types).length >= Math.min(n, 5)) break;
  }
  if (best.length < n && items.length <= 40) {   // 題型優先的抽法湊不滿時，改用完整搜尋（同 tools/checks.py can_draw）
    const full = search(items.slice().sort(() => Math.random() - 0.5), n, maxTrap);
    if (full) best = full;
  }
  return best.sort(() => Math.random() - 0.5);
}
function search(items, n, maxTrap) {
  const go = (i, got, used, traps) => {
    if (got.length === n) return got;
    if (i === items.length || got.length + items.length - i < n) return null;
    const w = items[i], ks = (w.excl || []).map(g => gkey(w, g)), t = w.trap || 0;
    if (!ks.some(k => used.has(k)) && traps + t <= maxTrap) {
      const r = go(i + 1, got.concat([w]), new Set([...used, ...ks]), traps + t);
      if (r) return r;
    }
    return go(i + 1, got, used, traps);
  };
  return go(0, [], new Set(), 0);
}

// 把關卡的題目加上所屬關（自由行混出、錯題本用）
export function tag(level, stageN) { return level.items.map(w => ({ ...w, _lid: level.id, _lt: level.title, _ln: level.n, _sn: stageN })); }

// 闖關一局
export function newRound(level, stageN) {
  return { mode: "level", level, stageN, qs: draw(tag(level, stageN), ROUND, 2), i: 0, results: [], usedPass: false };
}
// 自由行一局：opt = { scope: "passage"|"stage"|"book"|"wrong", n, label, ... }
export function newFreeRound(pool, opt) {
  const n = Math.min(opt.n, pool.length);
  return { mode: "free", opt, qs: draw(pool, n, Math.floor(opt.n / 2)), i: 0, results: [], usedPass: false };
}

function updateWrong(round) {
  const wrong = load("wrong"); let removed = 0, added = 0;
  round.qs.forEach((q, k) => {
    const r = round.results[k];
    if (r === "bad" && !wrong.ids.includes(q.id)) { wrong.ids.push(q.id); added++; }
    if (r === "ok" && round.mode === "free" && round.opt.scope === "wrong" && wrong.ids.includes(q.id)) {
      wrong.ids = wrong.ids.filter(x => x !== q.id); removed++;   // 錯題本練習答對（未用通關）就移出
    }
  });
  save("wrong", wrong);
  return { added, removed };
}
function bonus(round, perfect) {   // D-016：全靠自己滿分，通關 +1（上限 9）
  const pass = load("pass");
  if (perfect && !round.usedPass && pass.n < PASS_MAX) { pass.n += 1; save("pass", pass); return 1; }
  return 0;
}

// 結算（闖關）：過關＝答錯不超過 1 題（5 題時即答對 4 題以上），通關題算答對（D-021）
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
  const gained = bonus(round, perfect);
  const wb = updateWrong(round);
  return { n, correct, perfect, passed, stars, best: info.best, gained, first, ...wb };
}
// 結算（自由行）：只有通關獎勵，不影響關卡星（D-021、D-024）
export function finishFree(round) {
  const n = round.qs.length;
  const correct = round.results.filter(r => r === "ok" || r === "pass").length;
  const perfect = correct === n;
  const gained = bonus(round, perfect);
  const wb = updateWrong(round);
  return { n, correct, perfect, gained, ...wb };
}

export function usePass(round) {
  const pass = load("pass");
  if (pass.n <= 0) return false;
  pass.n -= 1; save("pass", pass); round.usedPass = true; return true;
}

// 階段完成：該階段每一關都至少 ★
export function stageDone(stage) { const p = load("progress").levels; return stage.levels.every(l => (p[l.id]?.best || 0) >= 1); }
export function stageCleared(stage) { const p = load("progress").levels; return stage.levels.filter(l => (p[l.id]?.best || 0) >= 1).length; }
