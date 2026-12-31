// PWA：註冊 Service Worker、安裝到主畫面、大圖離線（架構提案 §8；D-065②，D-079 改為安裝後自動下載全部大圖）
// 只在正式網址與本機測試（127.0.0.1、localhost）註冊；claude.ai 試玩頁不啟用離線。
// D-079：不再有「下載全部圖片」按鈕。安裝到主畫面（appinstalled）或以已安裝的 App 開啟時，自動把 115 張大圖存齊；
// 沒安裝時照舊「看過才存」。有沒下載成功的，下次以 App 開啟時自動補。
import { HOST, track } from "./site.js";
export const SW_ON = "serviceWorker" in navigator && [HOST, "127.0.0.1", "localhost"].includes(location.hostname);
let deferred = null;   // beforeinstallprompt（Chrome、Edge、Android）
const listeners = new Set();
export function onChange(f) { listeners.add(f); return () => listeners.delete(f); }
const emit = () => listeners.forEach(f => { try { f(); } catch (e) { /* 略過 */ } });

export function init() {
  if (!SW_ON) return;
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferred = e; emit(); });
  window.addEventListener("appinstalled", () => { deferred = null; emit(); autoDownload("install"); });
  navigator.serviceWorker.register("sw.js", { scope: "./" }).catch(() => { /* 不支援或被擋：照常線上玩 */ });
  // 新版上線：新的 Service Worker 接手後自動重新載入一次，玩家不必自己重新整理。
  // 正在答題時不打斷，等回到首頁、地圖、設定等畫面再重新載入。
  const had = !!navigator.serviceWorker.controller;
  let want = false, done = false;
  const calm = () => !document.documentElement.classList.contains("opening") && /^(#\/?)?(map|settings|about|collection|wrong|s\/\d)?$/.test(location.hash);
  // D-095：換新後顯示一次「已更新到新版」（重新載入前記號，載入後讀到就提示並清除）
  const reload = () => { if (done) return; done = true; try { localStorage.setItem("wm-updated", "1"); } catch (e) { /* 略過 */ } location.reload(); };
  try { if (localStorage.getItem("wm-updated")) { localStorage.removeItem("wm-updated"); updatedToast(); } } catch (e) { /* 略過 */ }
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (!had) return; want = true; if (calm()) reload(); });
  window.addEventListener("hashchange", () => { if (want && calm()) reload(); });
  onEntered = () => { if (want && calm()) reload(); };   // 開場進行中不打斷，按「進入」後才換新
}
let onEntered = null;
export function entered() { if (onEntered) onEntered(); }

// 「已更新到新版」小提示（D-095）：畫面上方，約 4 秒後淡出；點一下也會關掉
function updatedToast() {
  const show = () => {
    const t = document.createElement("div");
    t.id = "updToast"; t.className = "toast"; t.setAttribute("role", "status"); t.textContent = "已更新到新版";
    t.addEventListener("click", () => t.remove());
    document.body.append(t);
    setTimeout(() => t.classList.add("out"), 4000); setTimeout(() => t.remove(), 4800);
  };
  if (document.body) show(); else addEventListener("DOMContentLoaded", show, { once: true });
}

// 自動下載全部大圖（D-079）
let imageNames = [];
let pending = null;
/** 圖名清單載入後呼叫；以已安裝的 App 開啟（或安裝事件先到）時開始自動下載 */
export function setImageNames(names) {
  imageNames = names.slice();
  if (pending) autoDownload(pending); else if (installed()) autoDownload("launch");
}
let auto = null;          // 進行中的 Promise
let prog = null;          // { done, total, failed, running }
export function autoProgress() { return prog; }
function controller() {
  if (navigator.serviceWorker.controller) return Promise.resolve();
  return new Promise(res => navigator.serviceWorker.addEventListener("controllerchange", () => res(), { once: true }));
}
export function autoDownload(why) {
  if (!SW_ON || auto) return auto;
  if (!imageNames.length) { pending = why; return null; }
  pending = null;
  auto = (async () => {
    try {
      await controller();
      const s = await status();
      if (s.img >= imageNames.length) { prog = { done: imageNames.length, total: imageNames.length, failed: 0, running: false }; emit(); return; }
      const have = await cachedNames();
      const todo = imageNames.filter(n => !have.has(n));
      const base = imageNames.length - todo.length;
      prog = { done: base, total: imageNames.length, failed: 0, running: true }; emit();
      track("offline/auto-" + why);
      const r = await downloadAll(todo, d => { prog = { ...prog, done: base + d }; emit(); });
      prog = { done: base + r.done - r.failed, total: imageNames.length, failed: r.failed, running: false }; emit();
    } catch (e) { prog = prog ? { ...prog, running: false } : null; emit(); }
    finally { auto = null; }
  })();
  return auto;
}
async function cachedNames() {
  const out = new Set();
  try {
    const ik = (await caches.keys()).find(k => k.startsWith("wm-img-"));
    if (ik) for (const r of await (await caches.open(ik)).keys()) { const m = /\/img\/full\/([^/]+)\.webp$/.exec(new URL(r.url).pathname); if (m) out.add(decodeURIComponent(m[1])); }
  } catch (e) { /* 略過 */ }
  return out;
}
export function installed() { return matchMedia("(display-mode: standalone)").matches || navigator.standalone === true; }
export function canPrompt() { return !!deferred; }
export async function promptInstall() {
  if (!deferred) return false;
  const e = deferred; deferred = null; emit();
  try { await e.prompt(); } catch (err) { return false; }   // D-104：叫不出安裝視窗時不出錯，畫面改顯示選單路徑
  const r = await e.userChoice.catch(() => ({ outcome: "dismissed" }));
  return r.outcome === "accepted";
}
export function isEdge() { return /Edg\//.test(navigator.userAgent); }
export function isIOS() { return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1); }

/** 離線狀態：{ ready: 程式與縮圖已存好, img: 已存大圖張數 } */
export async function status() {
  if (!SW_ON || !window.caches) return { ready: false, img: 0 };
  try {
    const keys = await caches.keys();
    const reg = await navigator.serviceWorker.getRegistration();
    const ready = !!(reg && reg.active) && keys.some(k => k.startsWith("wm-shell-"));
    const ik = keys.find(k => k.startsWith("wm-img-"));
    const img = ik ? (await (await caches.open(ik)).keys()).length : 0;
    return { ready, img };
  } catch (e) { return { ready: false, img: 0 }; }
}
/** 下載大圖（經 Service Worker 存進 wm-img-）；names = 圖名清單；onProgress(done, total)；由 autoDownload 呼叫 */
export async function downloadAll(names, onProgress) {
  if (!navigator.serviceWorker || !navigator.serviceWorker.controller) throw new Error("離線功能尚未就緒");
  let done = 0, failed = 0; const queue = names.slice();
  async function worker() {
    while (queue.length) {
      const n = queue.shift();
      try { const r = await fetch(`img/full/${n}.webp`); if (!r.ok) failed++; await r.arrayBuffer(); } catch (e) { failed++; }
      done++; if (onProgress) onProgress(done, names.length);
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  return { done, failed };
}
