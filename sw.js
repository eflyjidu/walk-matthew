// 與主同行・馬太福音　Service Worker（架構提案 §8；D-065②）。本檔由 tools/build_web.py 產生，請改 tools/sw.template.js。
// - 預快取（wm-shell-版本）：網頁、程式、樣式、題庫資料、全部縮圖、圖示
// - 4:3 大圖（wm-img-版本）：看過才存；安裝到主畫面後由網頁自動一次存齊（D-079）
// - 只處理本站（同源）GET 請求；網路字型、統計等外部請求不攔截（離線時字型改用系統明體）
// - 新版啟用時只刪 wm- 開頭的舊快取，不碰同網域其他遊戲的快取
const VERSION = "2799f37873c5";
const SHELL = "wm-shell-" + VERSION;
const IMG = "wm-img-936597e622ce";
const PRECACHE = ["audio/opening.mp3","css/app.css","css/opening.css","data/index.json","data/stage1.json","data/stage2.json","data/stage3.json","data/stage4.json","data/stage5.json","data/stage6.json","data/stage7.json","icons/apple-touch-icon.png","icons/icon-192.png","icons/icon-512.png","icons/maskable-512.png","img/open/a-tall.webp","img/open/a-wide.webp","img/open/b-phone.webp","img/open/b-tall.webp","img/open/b-wide.webp","img/open/h-coll.webp","img/open/h-free.webp","img/open/h-play.webp","img/open/h-trip.webp","img/open/h-wrong.webp","img/open/p01-01.webp","img/open/p01-02.webp","img/open/p01-03.webp","img/open/p01-04.webp","img/open/p01-05.webp","img/open/p01-06.webp","img/open/p01-07.webp","img/open/p01-08.webp","img/open/p01-09.webp","img/open/p01-10.webp","img/open/p02-01.webp","img/open/p02-02.webp","img/open/p02-03.webp","img/open/p02-04.webp","img/open/p02-05.webp","img/open/p02-06.webp","img/open/p02-07.webp","img/open/p02-08.webp","img/open/p02-09.webp","img/open/p02-10.webp","img/open/p03-01.webp","img/open/p03-02.webp","img/open/p03-03.webp","img/open/p03-04.webp","img/open/p03-05.webp","img/open/p03-06.webp","img/open/p03-07.webp","img/open/p03-08.webp","img/open/p03-09.webp","img/open/p03-10.webp","img/open/p03-11.webp","img/open/p03-12.webp","img/open/p03-13.webp","img/open/p03-14.webp","img/open/p03-15.webp","img/open/p04-01.webp","img/open/p04-02.webp","img/open/p04-03.webp","img/open/p04-04.webp","img/open/p04-05.webp","img/open/p04-06.webp","img/open/p04-07.webp","img/open/p04-08.webp","img/open/p04-09.webp","img/open/p04-10.webp","img/open/p04-11.webp","img/open/p04-12.webp","img/open/p05-01.webp","img/open/p05-02.webp","img/open/p05-03.webp","img/open/p05-04.webp","img/open/p05-05.webp","img/open/p05-06.webp","img/open/p05-07.webp","img/open/p05-08.webp","img/open/p05-09.webp","img/open/p05-10.webp","img/open/p05-11.webp","img/open/p05-12.webp","img/open/p05-13.webp","img/open/p05-14.webp","img/open/p05-15.webp","img/open/p05-16.webp","img/open/p06-01.webp","img/open/p06-02.webp","img/open/p06-03.webp","img/open/p06-04.webp","img/open/p06-05.webp","img/open/p06-06.webp","img/open/p06-07.webp","img/open/p06-08.webp","img/open/p06-09.webp","img/open/p06-10.webp","img/open/p06-11.webp","img/open/p06-12.webp","img/open/p06-13.webp","img/open/p06-14.webp","img/open/p06-15.webp","img/open/p06-16.webp","img/open/p06-17.webp","img/open/p06-18.webp","img/open/p06-19.webp","img/open/p06-20.webp","img/open/p06-21.webp","img/open/p06-22.webp","img/open/p06-23.webp","img/open/p06-24.webp","img/open/p06-25.webp","img/open/p06-26.webp","img/open/p07-01.webp","img/open/p07-02.webp","img/open/p07-03.webp","img/open/p07-04.webp","img/open/p07-05.webp","img/open/p07-06.webp","img/open/p07-07.webp","img/open/p07-08.webp","img/open/p07-09.webp","img/open/p07-10.webp","img/open/p07-11.webp","img/open/p07-12.webp","img/open/p07-13.webp","img/open/p07-14.webp","img/open/p07-15.webp","img/open/p07-16.webp","img/open/p07-17.webp","img/open/p07-18.webp","img/open/p07-19.webp","img/open/papyrus.webp","img/open/sub.webp","img/open/tag.webp","img/open/title.webp","img/thumb/cover-1.webp","img/thumb/cover-2.webp","img/thumb/cover-3.webp","img/thumb/cover-4.webp","img/thumb/cover-5.webp","img/thumb/cover-6.webp","img/thumb/cover-7.webp","img/thumb/p01-01.webp","img/thumb/p01-02.webp","img/thumb/p01-03.webp","img/thumb/p01-04.webp","img/thumb/p01-05.webp","img/thumb/p01-06.webp","img/thumb/p01-07.webp","img/thumb/p01-08.webp","img/thumb/p01-09.webp","img/thumb/p01-10.webp","img/thumb/p02-01.webp","img/thumb/p02-02.webp","img/thumb/p02-03.webp","img/thumb/p02-04.webp","img/thumb/p02-05.webp","img/thumb/p02-06.webp","img/thumb/p02-07.webp","img/thumb/p02-08.webp","img/thumb/p02-09.webp","img/thumb/p02-10.webp","img/thumb/p03-01.webp","img/thumb/p03-02.webp","img/thumb/p03-03.webp","img/thumb/p03-04.webp","img/thumb/p03-05.webp","img/thumb/p03-06.webp","img/thumb/p03-07.webp","img/thumb/p03-08.webp","img/thumb/p03-09.webp","img/thumb/p03-10.webp","img/thumb/p03-11.webp","img/thumb/p03-12.webp","img/thumb/p03-13.webp","img/thumb/p03-14.webp","img/thumb/p03-15.webp","img/thumb/p04-01.webp","img/thumb/p04-02.webp","img/thumb/p04-03.webp","img/thumb/p04-04.webp","img/thumb/p04-05.webp","img/thumb/p04-06.webp","img/thumb/p04-07.webp","img/thumb/p04-08.webp","img/thumb/p04-09.webp","img/thumb/p04-10.webp","img/thumb/p04-11.webp","img/thumb/p04-12.webp","img/thumb/p05-01.webp","img/thumb/p05-02.webp","img/thumb/p05-03.webp","img/thumb/p05-04.webp","img/thumb/p05-05.webp","img/thumb/p05-06.webp","img/thumb/p05-07.webp","img/thumb/p05-08.webp","img/thumb/p05-09.webp","img/thumb/p05-10.webp","img/thumb/p05-11.webp","img/thumb/p05-12.webp","img/thumb/p05-13.webp","img/thumb/p05-14.webp","img/thumb/p05-15.webp","img/thumb/p05-16.webp","img/thumb/p06-01.webp","img/thumb/p06-02.webp","img/thumb/p06-03.webp","img/thumb/p06-04.webp","img/thumb/p06-05.webp","img/thumb/p06-06.webp","img/thumb/p06-07.webp","img/thumb/p06-08.webp","img/thumb/p06-09.webp","img/thumb/p06-10.webp","img/thumb/p06-11.webp","img/thumb/p06-12.webp","img/thumb/p06-13.webp","img/thumb/p06-14.webp","img/thumb/p06-15.webp","img/thumb/p06-16.webp","img/thumb/p06-17.webp","img/thumb/p06-18.webp","img/thumb/p06-19.webp","img/thumb/p06-20.webp","img/thumb/p06-21.webp","img/thumb/p06-22.webp","img/thumb/p06-23.webp","img/thumb/p06-24.webp","img/thumb/p06-25.webp","img/thumb/p06-26.webp","img/thumb/p07-01.webp","img/thumb/p07-02.webp","img/thumb/p07-03.webp","img/thumb/p07-04.webp","img/thumb/p07-05.webp","img/thumb/p07-06.webp","img/thumb/p07-07.webp","img/thumb/p07-08.webp","img/thumb/p07-09.webp","img/thumb/p07-10.webp","img/thumb/p07-11.webp","img/thumb/p07-12.webp","img/thumb/p07-13.webp","img/thumb/p07-14.webp","img/thumb/p07-15.webp","img/thumb/p07-16.webp","img/thumb/p07-17.webp","img/thumb/p07-18.webp","img/thumb/p07-19.webp","img/ui/cert-bg.webp","img/ui/check.webp","img/ui/cross.webp","img/ui/home.webp","img/ui/paper.webp","img/ui/ring.png","img/ui/rule.png","img/ui/star-empty.webp","img/ui/star-full.webp","img/ui/wreath.png","index.html","js/app.js","js/game.js","js/leader.js","js/music.js","js/opening.js","js/pwa.js","js/rewards.js","js/site.js","js/sound.js","js/store.js","js/types/_common.js","js/types/cloze.js","js/types/match.js","js/types/maxim.js","js/types/number.js","js/types/order.js","js/types/said_what.js","js/types/story_pick.js","js/types/who_said.js","js/types/who_to.js","js/types/word.js","js/ui.js","js/version.js","manifest.webmanifest"];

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
