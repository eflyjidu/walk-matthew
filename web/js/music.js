// 開場背景音樂（D-114、D-118：古老里拉琴）：自編曲、程式合成（tools/make_music.py），音檔 audio/opening.mp3 預存，離線也能播。
// 按了音樂鈕才開始（瀏覽器規定）；按「進入」後淡出。
import { load } from "./store.js";
const LEN = 44.64;                                   // 一段的長度（秒）；尾音已疊回開頭，從這裡接回去聽不出接縫
const VOL = { 1: .18, 2: .35, 3: .6 };               // D-122：比第九次部署小一半（約 -6 dB）
let ac = null, out = null, src = null, buf = null, on = false;
export const playing = () => on;
export async function start() {
  if (on) return true;
  try {
    const C = window.AudioContext || window.webkitAudioContext; if (!ac) ac = new C();
    ac.resume(); on = true;                          // 要在點擊當下叫醒，iPhone 才會出聲
    if (!buf) { const r = await fetch("audio/opening.mp3"); if (!r.ok) throw new Error("audio"); const d = await r.arrayBuffer(); buf = await new Promise((y, n) => ac.decodeAudioData(d, y, n)); }
    if (!on) return true;
    const g = out = ac.createGain(), s = src = ac.createBufferSource(), t = ac.currentTime;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(VOL[load("settings").vol] || VOL[2], t + 1.5); g.connect(ac.destination);
    s.buffer = buf; s.loop = true; s.loopEnd = Math.min(LEN, buf.duration); s.connect(g); s.start(); return true;
  } catch (e) { on = false; return false; }
}
export function stop(sec = 1) {
  if (!on) return; on = false; const g = out, s = src; out = src = null; if (!g) return;
  const t = ac.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + sec);
  setTimeout(() => { try { s.stop(); } catch (e) { /* 已停 */ } g.disconnect(); if (!on) ac.suspend(); }, sec * 1000 + 100);
}
document.addEventListener("visibilitychange", () => { if (ac && on) document.hidden ? ac.suspend() : ac.resume(); });
