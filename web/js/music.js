// 開場背景音樂（D-114）：全部由程式合成（撥弦琴＋很輕的長音＋殘響），不用音檔，沒有授權問題、離線也能播。曲調為本遊戲自編。
// 先把一段 40 秒的曲子算成一段聲音，再一段接一段播（尾音重疊）。按了音樂鈕才開始（瀏覽器規定）。
import { load } from "./store.js";
const SR = 32000, STEP = 0.42, BAR = STEP * 6, BARS = 16, LEN = BAR * BARS, TAIL = 4.5;
const VOL = { 1: .22, 2: .42, 3: .7 };
// 每小節：[低音, 分散和弦五音]（MIDI 音高）
const D = [38, 57, 62, 66, 69, 66], A = [37, 57, 61, 64, 69, 64], Bm = [35, 54, 59, 62, 66, 62], Fm = [42, 57, 61, 66, 69, 66],
  G = [43, 55, 59, 62, 67, 62], Df = [42, 57, 62, 66, 69, 62], Em = [40, 55, 59, 64, 67, 64], A7 = [45, 55, 61, 64, 67, 61];
const CH = [D, A, Bm, Fm, G, Df, Em, A7, D, A, Bm, Fm, G, A7, D, D];
// 旋律：每小節 [第幾個半拍, 音高]…
const MEL = [[0, 78], [0, 76, 4, 73], [0, 74], [0, 73, 4, 69], [0, 71, 4, 74], [0, 69, 3, 74], [0, 76, 3, 79], [0, 76],
  [0, 78, 3, 81], [0, 76], [0, 74, 3, 78], [0, 73], [0, 71, 2, 74, 4, 79], [0, 76, 3, 73], [0, 74], []];
const hz = m => 440 * 2 ** ((m - 69) / 12);
// 撥弦琴音：基音加幾個泛音，越高的泛音越輕、越快消失；bright 越大越亮
function pluck(ac, m, dur, bright) {
  const n = Math.floor(SR * dur), b = ac.createBuffer(1, n, SR), d = b.getChannelData(0), f = hz(m), T = 1.15 * 2 ** ((62 - m) / 30);
  for (let k = 1; k <= 7 && f * k < SR * .42; k++) {
    const a = bright ** (k - 1) / k, w = 2 * Math.PI * f * k * (1 + .0002 * k * k) / SR, q = Math.exp(-Math.sqrt(k) / (T * SR));
    let e = a; for (let i = 0; i < n; i++) { d[i] += e * Math.sin(w * i); e *= q; }
  }
  const at = SR * .006, fade = SR * .15; for (let i = 0; i < n; i++) d[i] *= Math.min(1, i / at) * Math.min(1, (n - i) / fade);
  return b;
}
export async function render() {
  const O = window.OfflineAudioContext || window.webkitOfflineAudioContext, ac = new O(1, Math.floor(SR * (LEN + TAIL)), SR);
  const dry = ac.createGain(), wet = ac.createGain(), rev = ac.createConvolver(), lp = ac.createBiquadFilter();
  const ir = ac.createBuffer(1, SR * 3, SR), r = ir.getChannelData(0); for (let i = 0; i < r.length; i++) r[i] = (Math.random() * 2 - 1) * Math.exp(-i / SR * 2.4) * Math.min(1, i / 600);
  rev.buffer = ir; lp.type = "lowpass"; lp.frequency.value = 3200; dry.gain.value = .8; wet.gain.value = .3;
  lp.connect(dry).connect(ac.destination); lp.connect(rev).connect(wet).connect(ac.destination);
  const cache = {};
  const note = (m, t, g, dur, soft) => { const s = ac.createBufferSource(), v = ac.createGain(); s.buffer = cache[m + soft] || (cache[m + soft] = pluck(ac, m, dur, soft)); v.gain.value = g; s.connect(v).connect(lp); s.start(Math.max(0, t)); };
  const wob = () => (Math.random() - .5) * .018;                       // 一點點不整齊，像人彈的
  for (let b = 0; b < BARS; b++) {
    const t = b * BAR + .03, last = b === BARS - 1;
    note(CH[b][0], t, .2, 3.4, .55);
    for (let k = 1; k < 6; k++) if (!last || k < 4) note(CH[b][k], t + k * STEP + wob(), .085 + (k === 3 ? .02 : 0), 2.6, .5);
    for (let i = 0; i < MEL[b].length; i += 2) note(MEL[b][i + 1], t + MEL[b][i] * STEP + wob(), .21, 3.6, .62);
    for (const m of [CH[b][2], CH[b][3], CH[b][4]]) {                 // 很輕的長音墊底
      const o = ac.createOscillator(), v = ac.createGain(); o.type = "sine"; o.frequency.value = hz(m);
      v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(.016, t + 1.1); v.gain.linearRampToValueAtTime(0, t + BAR + 1); o.connect(v).connect(lp); o.start(t); o.stop(t + BAR + 1.05);
    }
  }
  return ac.startRendering();
}
let ac = null, out = null, buf = null, timer = 0, on = false;
export const playing = () => on;
export async function start() {
  if (on) return true;
  try {
    const C = window.AudioContext || window.webkitAudioContext; if (!ac) ac = new C();
    ac.resume(); on = true;                                            // 要在點擊當下叫醒，iPhone 才會出聲
    buf = buf || await render(); if (!on) return true;
    const g = out = ac.createGain(); g.gain.setValueAtTime(0, ac.currentTime); g.gain.linearRampToValueAtTime(VOL[load("settings").vol] || VOL[2], ac.currentTime + 1.5); g.connect(ac.destination);
    let next = ac.currentTime + .1;
    const more = () => { while (next < ac.currentTime + 8) { const s = ac.createBufferSource(); s.buffer = buf; s.connect(g); s.start(next); next += LEN; } };
    more(); timer = setInterval(more, 2000); return true;
  } catch (e) { on = false; return false; }
}
export function stop(sec = 1) {
  if (!on) return; on = false; clearInterval(timer); const g = out; out = null; if (!g) return;
  g.gain.cancelScheduledValues(ac.currentTime); g.gain.setValueAtTime(g.gain.value, ac.currentTime); g.gain.linearRampToValueAtTime(0, ac.currentTime + sec);
  setTimeout(() => { g.disconnect(); if (!on) ac.suspend(); }, sec * 1000 + 100);
}
document.addEventListener("visibilitychange", () => { if (ac && on) document.hidden ? ac.suspend() : ac.resume(); });
