// 瀏覽器存檔（D-017）：前綴 wm-，每筆有版本號；讀取失敗只重設該筆。
const V = 1;
const DEFAULTS = {
  progress: () => ({ v: V, levels: {} }),   // levels[id] = { best: 0~3, plays: n }
  wrong: () => ({ v: V, ids: [] }),         // 錯題本（題號；不影響關卡星）
  settings: () => ({ v: V, showVerses: true, anim: true, sound: true, vol: 2, pass: 3 }),  // 先列經文（D-067）、動畫（D-068）、音效與音量（1 小～3 大）、每局通關次數（0～3，D-100）
  // 第 4 期獎勵（規格 7.3、D-022、D-028）：cards[關代號]、badges[階段] = 取得日期（補登的為 ""）；cert = 證書上的名字與日期
  rewards: () => ({ v: V, cards: {}, badges: {}, cert: { name: "", date: "", done: "" } }),
  footprint: () => ({ v: V, days: [] }),    // 讀經足跡：玩過的日期（本機時間 YYYY-MM-DD），只記錄、無中斷懲罰
};
export const PASS_MAX = 3;   // D-100：每局可用通關 0～3 次（取代 D-016「開局 3、滿分 +1、上限 9」）

function mem() { const m = {}; return { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = String(v); } }; }
let ls;
try { ls = window.localStorage; ls.setItem("wm-test", "1"); ls.removeItem("wm-test"); } catch (e) { ls = mem(); }

export function load(name) {
  try {
    const raw = ls.getItem("wm-" + name);
    if (raw) {
      const o = JSON.parse(raw);
      if (o && o.v === V) return { ...DEFAULTS[name](), ...o };   // 舊存檔缺的新欄位補預設值
    }
  } catch (e) { /* 損壞：重設這一筆 */ }
  const d = DEFAULTS[name](); save(name, d); return d;
}
export function save(name, obj) { try { ls.setItem("wm-" + name, JSON.stringify(obj)); } catch (e) { /* 空間不足或被擋：略過 */ } }

export function levelInfo(id) { return load("progress").levels[id] || { best: 0, plays: 0 }; }
export function passCount() { const n = Number(load("settings").pass); return Number.isInteger(n) && n >= 0 && n <= PASS_MAX ? n : 3; }
export function wrongIds() { return load("wrong").ids; }
export function removeWrong(ids) { const w = load("wrong"); w.ids = w.ids.filter(x => !ids.includes(x)); save("wrong", w); }
