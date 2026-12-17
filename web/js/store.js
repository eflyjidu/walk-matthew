// 瀏覽器存檔（D-017）：前綴 wm-，每筆有版本號；讀取失敗只重設該筆。
const V = 1;
const DEFAULTS = {
  progress: () => ({ v: V, levels: {} }),   // levels[id] = { best: 0~3, plays: n }
  pass: () => ({ v: V, n: 3 }),             // 通關次數：開局 3、上限 9（D-016、D-017）
  wrong: () => ({ v: V, ids: [] }),         // 錯題本
  settings: () => ({ v: V, showVerses: true }),  // 設定：進入關卡時先列出經文（D-067，預設開）
};
export const PASS_MAX = 9;

function mem() { const m = {}; return { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = String(v); } }; }
let ls;
try { ls = window.localStorage; ls.setItem("wm-test", "1"); ls.removeItem("wm-test"); } catch (e) { ls = mem(); }

export function load(name) {
  try {
    const raw = ls.getItem("wm-" + name);
    if (raw) { const o = JSON.parse(raw); if (o && o.v === V) return o; }
  } catch (e) { /* 損壞：重設這一筆 */ }
  const d = DEFAULTS[name](); save(name, d); return d;
}
export function save(name, obj) { try { ls.setItem("wm-" + name, JSON.stringify(obj)); } catch (e) { /* 空間不足或被擋：略過 */ } }

export function levelInfo(id) { return load("progress").levels[id] || { best: 0, plays: 0 }; }
export function passCount() { return load("pass").n; }
