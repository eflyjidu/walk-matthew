// PWA：註冊 Service Worker、安裝到主畫面、大圖離線（架構提案 §8；D-065②）
// 只在正式網址與本機測試（127.0.0.1、localhost）註冊；claude.ai 試玩頁不啟用離線。
import { HOST } from "./site.js";
export const SW_ON = "serviceWorker" in navigator && [HOST, "127.0.0.1", "localhost"].includes(location.hostname);
let deferred = null;   // beforeinstallprompt（Chrome、Edge、Android）
const listeners = new Set();
export function onChange(f) { listeners.add(f); return () => listeners.delete(f); }
const emit = () => listeners.forEach(f => { try { f(); } catch (e) { /* 略過 */ } });

export function init() {
  if (!SW_ON) return;
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferred = e; emit(); });
  window.addEventListener("appinstalled", () => { deferred = null; emit(); });
  navigator.serviceWorker.register("sw.js", { scope: "./" }).catch(() => { /* 不支援或被擋：照常線上玩 */ });
}
export function installed() { return matchMedia("(display-mode: standalone)").matches || navigator.standalone === true; }
export function canPrompt() { return !!deferred; }
export async function promptInstall() {
  if (!deferred) return false;
  const e = deferred; deferred = null; emit();
  e.prompt(); const r = await e.userChoice.catch(() => ({ outcome: "dismissed" }));
  return r.outcome === "accepted";
}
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
/** 下載全部大圖（經 Service Worker 存進 wm-img-）；names = 圖名清單；onProgress(done, total) */
export async function downloadAll(names, onProgress) {
  if (!navigator.serviceWorker || !navigator.serviceWorker.controller) throw new Error("離線功能尚未就緒，請重新整理頁面後再試。");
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
