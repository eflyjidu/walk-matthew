// 與主同行・馬太福音　Service Worker（架構提案 §8；D-065②）。本檔由 tools/build_web.py 產生，請改 tools/sw.template.js。
// - 預快取（wm-shell-版本）：網頁、程式、樣式、題庫資料、全部縮圖、圖示
// - 4:3 大圖（wm-img-版本）：看過才存；安裝到主畫面後由網頁自動一次存齊（D-079）
// - 只處理本站（同源）GET 請求；網路字型、統計等外部請求不攔截（離線時字型改用系統明體）
// - 新版啟用時只刪 wm- 開頭的舊快取，不碰同網域其他遊戲的快取
const VERSION = "%%VERSION%%";
const SHELL = "wm-shell-" + VERSION;
const IMG = "wm-img-%%IMGVER%%";
const PRECACHE = %%PRECACHE%%;

self.addEventListener("install", e => {
  e.waitUntil((async () => {
    const c = await caches.open(SHELL);
    await c.addAll(PRECACHE.map(u => new Request(u, { cache: "reload" })));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("wm-") && k !== SHELL && k !== IMG) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("message", e => {
  if (e.data === "version" && e.source) e.source.postMessage({ version: VERSION, img: IMG });
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || !url.pathname.startsWith(new URL("./", self.registration.scope).pathname)) return;
  if (req.mode === "navigate") {
    e.respondWith((async () => (await caches.match(new URL("index.html", self.registration.scope).href, { cacheName: SHELL })) || fetch(req))());
    return;
  }
  if (url.pathname.includes("/img/full/")) {
    e.respondWith((async () => {
      const c = await caches.open(IMG);
      const hit = await c.match(req, { ignoreSearch: true });
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) await c.put(new Request(url.origin + url.pathname), res.clone()).catch(() => {});   // 存好才回應（下載全部時張數才準）
      return res;
    })());
    return;
  }
  e.respondWith((async () => (await caches.match(req, { cacheName: SHELL, ignoreSearch: true })) || fetch(req))());
});
