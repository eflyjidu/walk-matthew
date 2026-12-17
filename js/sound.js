// 音效（BB3 使用者要求「增加幾種音效、增加趣味」）：全部用瀏覽器 Web Audio 即時合成，不用音檔（沒有授權問題、不必下載）。
// 設定頁可關、可選音量（小／中／大）；聲音都短而柔和，答錯不刺耳。
import { load } from "./store.js";

let ac = null;
export const played = [];   // 測試用：記下播過的音效名稱
const VOL = { 1: 0.10, 2: 0.20, 3: 0.34 };

function ctx() {
  if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ac = new A(); }
  if (ac.state === "suspended") ac.resume().catch(() => {});
  return ac;
}
// 一個音：頻率、開始（秒，相對現在）、長度、波形、相對音量、滑音終點
function tone(a, out, f, t0, dur, type = "sine", g = 1, f2 = null) {
  const o = a.createOscillator(), v = a.createGain(), t = a.currentTime + t0;
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  v.gain.setValueAtTime(0.0001, t);
  v.gain.exponentialRampToValueAtTime(g, t + 0.012);
  v.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(v).connect(out); o.start(t); o.stop(t + dur + 0.05);
}
// 鈴聲：基音＋泛音，尾音較長
function bell(a, out, f, t0, dur = 0.9, g = 1) {
  tone(a, out, f, t0, dur, "sine", g);
  tone(a, out, f * 2.01, t0, dur * 0.6, "sine", g * 0.35);
  tone(a, out, f * 3.02, t0, dur * 0.35, "sine", g * 0.15);
}
const N = { C4: 262, E4: 330, F4: 349, G4: 392, A4: 440, C5: 523, D5: 587, E5: 659, G5: 784, A5: 880, C6: 1047, E6: 1319, G6: 1568 };

const SOUNDS = {
  ok: (a, o) => { tone(a, o, N.C6, 0, 0.13, "triangle", .8); tone(a, o, N.E6, 0.09, 0.22, "triangle", .8); },          // 答對：叮咚往上
  bad: (a, o) => { tone(a, o, N.E4, 0, 0.22, "triangle", .55); tone(a, o, N.C4, 0.16, 0.32, "triangle", .5); },          // 答錯：輕輕往下，不刺耳
  pass: (a, o) => { tone(a, o, 420, 0, 0.28, "sine", .6, 1100); tone(a, o, N.G5, 0.22, 0.2, "triangle", .45); },       // 用通關：咻一聲
  clear: (a, o) => { [N.C5, N.E5, N.G5, N.C6].forEach((f, i) => tone(a, o, f, i * 0.1, 0.3, "triangle", .7)); },       // 過關：上行琶音
  perfect: (a, o) => { [N.C5, N.E5, N.G5, N.C6].forEach((f, i) => tone(a, o, f, i * 0.09, 0.28, "triangle", .7));     // 滿分：琶音＋亮晶晶
    [N.E6, N.G6, N.E6, N.G6].forEach((f, i) => tone(a, o, f, 0.4 + i * 0.07, 0.18, "sine", .35)); },
  retry: (a, o) => { tone(a, o, N.G4, 0, 0.25, "sine", .5); tone(a, o, N.E4, 0.2, 0.4, "sine", .45); },                // 再試一次：溫和兩音
  card: (a, o) => { bell(a, o, N.G5, 0, .9, .55); bell(a, o, N.C6, 0.18, 1.1, .55); },                                // 得到書籤卡：鈴聲
  badge: (a, o) => { [[N.G4, 0], [N.C5, .14], [N.E5, .28]].forEach(([f, t]) => tone(a, o, f, t, 0.22, "triangle", .7)); // 得到徽章：小號角
    tone(a, o, N.G5, 0.42, 0.7, "triangle", .75); tone(a, o, N.C5, 0.42, 0.7, "sine", .4); },
  tap: (a, o) => tone(a, o, N.A5, 0, 0.05, "sine", .35),                                                              // 排順序、配對的點選
  submit: (a, o) => { tone(a, o, N.D5, 0, 0.1, "sine", .5); tone(a, o, N.A5, 0.07, 0.12, "sine", .4); },              // 帶領者：一組答完（不透露對錯）
  reveal: (a, o) => { bell(a, o, N.E5, 0, .7, .5); bell(a, o, N.A5, 0.12, .9, .5); },                                 // 帶領者：公布答案
  tick: (a, o) => tone(a, o, 1200, 0, 0.035, "square", .12),                                                          // 倒數最後 5 秒
  timeup: (a, o) => { tone(a, o, N.A4, 0, 0.18, "square", .18); tone(a, o, N.F4, 0.16, 0.3, "square", .16); },        // 時間到
  final: (a, o) => { [N.C5, N.E5, N.G5].forEach((f, i) => tone(a, o, f, i * 0.12, 0.25, "triangle", .7));             // 帶領者總分
    [N.C5, N.E5, N.G5, N.C6].forEach(f => tone(a, o, f, 0.4, 0.9, "triangle", .32)); },
};

export function on() { const s = load("settings"); return s.sound !== false; }
/** 播放音效；設定關閉、瀏覽器不支援時安靜略過。delay：延後秒數（同一畫面有兩個音效時錯開）。 */
export function play(name, delay = 0) {
  if (!SOUNDS[name] || !on()) return;
  played.push(name);
  try {
    const a = ctx(); if (!a) return;
    const out = a.createGain(); out.gain.value = VOL[load("settings").vol] || VOL[2]; out.connect(a.destination);
    if (delay > 0) setTimeout(() => SOUNDS[name](a, out), delay * 1000); else SOUNDS[name](a, out);
  } catch (e) { /* 不支援就不出聲 */ }
}
export const NAMES = Object.keys(SOUNDS);
