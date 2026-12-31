// 開場（D-106～D-111、D-112）：晨光牧場的皮包書冊 → 推近 → 翻開近景，左頁插圖＋關名、右頁金句，柔和換頁；按「進入」到首頁。
// 本檔不含經文：書頁文字是 tools/make_open.py 由 web/data 產生的圖片（img/open/pSS-NN.webp）。
// 要不要演由 index.html 開頭的小段程式決定（網址停在首頁才演；新版自動換新、答題中重新整理都不演），本檔看 <html class="opening">。
import * as Music from "./music.js";
import * as Snd from "./sound.js";
const root = document.documentElement;
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
// 三套畫面：寬（電腦、橫放平板）、直（直放平板）、手機。座標是原圖像素；L、R 是左右書頁四角
const SET = {
  w: { W: 1536, H: 1024, a: "a-wide", b: "b-wide", focus: [768, 740], box: [180, 140, 1340, 800], pw: 920, ph: 1150, k: 1.12,
    l: [[290, 160], [758, 196], [758, 768], [232, 748]], r: [[768, 196], [1226, 150], [1282, 746], [768, 768]] },
  t: { W: 1024, H: 1536, a: "a-tall", b: "b-tall", focus: [512, 1130], box: [60, 500, 960, 1100], pw: 740, ph: 1090, k: 1,
    l: [[150, 516], [506, 544], [506, 1084], [96, 1062]], r: [[514, 544], [862, 512], [906, 1060], [514, 1086]] },
  p: { W: 1024, H: 1536, a: "a-tall", b: "b-phone", focus: [512, 1130], box: [170, 560, 900, 1010], pw: 740, ph: 1110, k: 1,
    l: [[264, 594], [512, 612], [512, 976], [240, 968]], r: [[520, 612], [758, 594], [784, 968], [520, 976]] },
};
const T = { zoom: 6000, toB: 3600, ink: 1400, both: 2200, left: 4200, pan: 1600 };
// 右頁停多久：依金句字數（D-115；長輩也讀得完），near＝手機近看時（左頁已另外看過）
const hold = (len, near) => near ? Math.min(17000, Math.max(6500, 3000 + len * 280)) : Math.min(20000, Math.max(9000, 5500 + len * 280));
const src = n => `img/open/${n}.webp`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const frame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
function ready(u, max = 6000) { const i = new Image(); i.src = u; return Promise.race([i.decode().catch(() => {}), sleep(max)]); }

// 由矩形 (0,0,w,h) 對應到任意四邊形的 CSS matrix3d
function quad(w, h, [[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
  const dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / den, k = (dx1 * sy - sx * dy1) / den;
  const a = x1 - x0 + g * x1, b = x3 - x0 + k * x3, d = y1 - y0 + g * y1, e = y3 - y0 + k * y3;
  return `matrix3d(${a / w},${d / w},0,${g / w},${b / h},${e / h},0,${k / h},0,0,1,0,${x0},${y0},0,1)`;
}

// 翻頁順序（D-115）：每翻一頁換一個階段（1→7 再回到 1），階段裡隨機挑還沒出現過的關，不會一直停在同一階段
function tour(stages) {
  const bag = stages.map(() => []), out = [];
  return i => {
    while (out.length <= i) {
      const s = out.length % stages.length;
      if (!bag[s].length) bag[s] = stages[s].slice().sort(() => Math.random() - .5);
      out.push(bag[s].pop());
    }
    return out[i];
  };
}

/** 演開場；stages = 七個階段的關 [[{ id, len 金句字數 }…]…]；onEnter = 按「進入」後呼叫 */
export function opening(stages, onEnter) {
  const box = document.getElementById("opening");
  if (!box || !root.classList.contains("opening")) return;
  const $ = s => box.querySelector(s);
  const A = $(".oa"), B = $(".ob"), sa = A.firstElementChild, sb = B.firstElementChild, head = $("header"), foot = $("footer"), t1 = $(".ot1");
  const others = [...document.body.children].filter(e => e !== box && e.tagName !== "SCRIPT");
  others.forEach(e => { e.inert = true; });
  let on = true, kind = "", set, cam = "both", opened = false, run = 0;
  const at = tour(stages); let cur = 0;

  function page(side) {
    const id = at(cur).id, { pw, ph, k } = set, el = document.createElement("div");
    el.className = "opg"; el.dataset.side = side; el.dataset.id = id;
    el.style.cssText = `width:${pw}px;height:${ph}px;transform:${quad(pw, ph, set[side])}`;
    const ink = document.createElement("i"); ink.style.backgroundImage = `url(${src(id)})`;
    if (side === "r") {
      const w = 740 * ph / 1100 * k, h = ph * k;
      ink.style.cssText += `;left:${(pw - w) / 2}px;top:${(ph - h) / 2}px;width:${w}px;height:${h}px;background-size:${w}px auto`;
    } else {
      const iw = pw * .8, ih = iw * .75, top = ph * .2, s = pw / 740;
      const pic = document.createElement("img"); pic.alt = ""; pic.decoding = "async";
      pic.addEventListener("error", () => { if (!pic.dataset.fb) { pic.dataset.fb = "1"; pic.src = `img/thumb/${id}.webp`; } });   // 離線且大圖還沒存：改用縮圖（D-096）
      pic.src = `img/full/${id}.webp`; pic.style.cssText = `left:${pw * .1}px;top:${top}px;width:${iw}px;height:${ih}px`;
      ink.style.cssText += `;left:0;top:${top + ih + ph * .035}px;width:${pw}px;height:${150 * s}px;background-size:${pw}px auto;background-position:0 ${-1100 * s}px`;
      el.append(pic);
    }
    el.append(ink); return el;
  }
  const loadPage = i => Promise.all([ready(src(at(i).id)), ready(`img/full/${at(i).id}.webp`)]);
  function build() {
    sa.querySelector("img").src = src(set.a); sb.querySelector("img").src = src(set.b);
    sb.querySelectorAll(".opg,.osweep").forEach(e => e.remove());
    const L = page("l"), R = page("r"); sb.append(L, R);
    if (opened) { L.classList.add("show"); R.classList.add("show"); }
  }
  function layout() {
    const vw = box.clientWidth, vh = box.clientHeight, k = vw / vh >= 1 ? "w" : vw / vh >= .62 ? "t" : "p";
    if (k !== kind) { kind = k; set = SET[k]; if (k !== "p") cam = "both"; build(); if (opened) loop(); }
    const { W, H } = set, cover = Math.max(vw / W, vh / H);
    for (const s of [sa, sb]) { s.style.width = W + "px"; s.style.height = H + "px"; }
    const put = (sc, fx, fy, px, py) => {      // 圖上 (fx,fy) 放到畫面 (px,py)，並保證鋪滿
      const x = Math.min(0, Math.max(vw - W * sc, px - fx * sc)), y = Math.min(0, Math.max(vh - H * sc, py - fy * sc));
      return { css: `translate(${x}px,${y}px) scale(${sc})`, y, sc };
    };
    const [ax, ay] = set.focus, ty = Math.min(.66, Math.max(.5, 1 - (H - ay) * cover / vh)) * vh, z = A.classList.contains("zoom");
    sa.style.transform = put(cover * (z ? 1.22 : 1), ax, ay, vw / 2, ty - (z ? vh * .03 : 0)).css;
    // 翻開的書放在片名與按鈕之間；手機近看單頁時，頁寬約占畫面 88%（D-112）
    const th = t1.offsetHeight * .6, top = th + 18, bot = vh - foot.offsetTop, cy = top + (vh - top - bot) / 2;
    const near = side => { const q = set[side], xs = q.map(p => p[0]), ys = q.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      return put(Math.max(cover, Math.min(vw * .88 / (x1 - x0), (vh - top - bot) / (y1 - y0))), (x0 + x1) / 2, (y0 + y1) / 2, vw / 2, cy); };
    const [x0, y0, x1, y1] = set.box, fx = (x0 + x1) / 2, fy = (y0 + y1) / 2;
    const v = !B.classList.contains("settle") ? put(cover * 1.1, fx, fy + 30, vw / 2, cy) : cam === "both" ? put(cover, fx, fy, vw / 2, cy) : near(cam);
    sb.style.transform = v.css;
    const bookTop = v.y + Math.min(...set.l.concat(set.r).map(p => p[1])) * v.sc;
    box.style.setProperty("--bty", Math.max(6, bookTop - th - 4) - parseFloat(getComputedStyle(head).paddingTop) + "px");
  }
  // 換頁（D-111）：書不動；一道柔和的光影從右往左掃過，舊內容淡出、新內容淡入
  function swap(side) {
    const old = sb.querySelector(`.opg[data-side=${side}]:not(.gone)`), nu = page(side); sb.append(nu);
    frame().then(() => { nu.classList.add("show"); if (old) { old.classList.add("gone"); old.classList.remove("show"); } });
    setTimeout(() => old && old.remove(), 1200);
  }
  function sweep() {
    if (still) return;
    const [x0, y0, x1, y1] = set.box, s = document.createElement("div"); s.className = "osweep";
    s.style.cssText = `left:${x0}px;top:${y0}px;width:${x1 - x0}px;height:${y1 - y0}px`; s.append(document.createElement("i")); sb.append(s);
    s.firstChild.animate([{ transform: "translateX(0%)" }, { transform: "translateX(-260%)" }], { duration: 1700, easing: "cubic-bezier(.45,.05,.4,1)", fill: "forwards" });
    setTimeout(() => s.remove(), 1750);
  }
  async function look(c) {            // 手機：鏡頭移到左頁或右頁；減少動態時淡出、換位置、淡入
    if (still) { B.classList.remove("on"); await sleep(350); cam = c; layout(); B.classList.add("on"); }
    else { sb.style.transition = `transform ${T.pan}ms cubic-bezier(.45,.05,.3,1)`; cam = c; layout(); await sleep(T.pan); }
  }
  async function loop() {
    const me = ++run, ok = () => on && me === run;
    if (kind === "p") {
      await sleep(T.both); if (!ok()) return;
      await look("l");
      while (ok()) {
        const nx = cur + 1, next = loadPage(nx);
        await sleep(T.left); if (!ok()) return;
        await look("r"); if (!ok()) return;
        await sleep(hold(at(cur).len, true)); await next; if (!ok()) return;
        cur = nx; swap("l"); await look("l"); if (!ok()) return;
        swap("r");
      }
    } else while (ok()) {
      const nx = cur + 1, next = loadPage(nx);
      await sleep(hold(at(cur).len)); await next; if (!ok()) return;
      cur = nx; sweep();
      await sleep(still ? 0 : 150); if (!ok()) return; swap("r");
      await sleep(still ? 0 : 550); if (!ok()) return; swap("l");
    }
  }
  async function start() {
    const first = loadPage(cur);
    await Promise.all([ready(src(set.a)), ready(src("title")), ready(src("tag"))]); if (!on) return;
    if (!still) {
      layout(); await frame();
      sa.style.transition = `transform ${T.zoom}ms cubic-bezier(.4,.1,.35,1)`;
      A.classList.add("on"); box.classList.add("go");
      await sleep(400); if (!on) return; A.classList.add("zoom"); layout();
      await Promise.all([sleep(T.toB - 400), ready(src(set.b))]); if (!on) return;
    } else await ready(src(set.b));
    box.classList.add("go", "bphase"); if (!still) sb.style.transition = "transform 2.4s cubic-bezier(.2,.7,.25,1)";
    B.classList.add("on", "settle"); layout();
    setTimeout(() => A.classList.remove("on"), 1800);
    await Promise.all([sleep(still ? 0 : T.ink), first]); if (!on) return;
    opened = true; sb.querySelectorAll(".opg").forEach((e, i) => setTimeout(() => e.classList.add("show"), still ? 0 : i * 500));
    loop();
  }
  // 背景音樂（D-114）：瀏覽器規定先點一下才能出聲；設定關掉音效時不顯示這顆按鈕
  const mb = $(".omusic"); mb.hidden = !Snd.on();
  mb.addEventListener("click", async () => {
    const want = mb.getAttribute("aria-pressed") !== "true"; mb.setAttribute("aria-pressed", want); mb.lastChild.textContent = want ? "音樂開" : "音樂";
    if (want) { if (!await Music.start()) { mb.setAttribute("aria-pressed", false); mb.lastChild.textContent = "音樂"; } } else Music.stop(.8);
  });
  function enter() {
    if (!on) return; on = false; run++; Music.stop(2.5);
    removeEventListener("resize", layout);
    others.forEach(e => { e.inert = false; });
    root.classList.remove("opening"); scrollTo(0, 0);
    box.classList.add("bye"); setTimeout(() => box.remove(), still ? 0 : 700);
    if (onEnter) onEnter();
  }
  addEventListener("resize", layout);
  $(".ogo").addEventListener("click", enter);
  layout(); start();
}
