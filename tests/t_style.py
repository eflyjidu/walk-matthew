"""全站格式檢查（D-120）：python3 -I tests/t_style.py。每一頁都打開量：標題、按鈕、卡片只能用規定的那幾種，字要夠清楚、按鈕要夠大、不可左右溢出。
規則寫在 web/css/app.css「全站格式規則」；要改格式，兩邊一起改。不含經文。"""
import collections, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from helpers import WEB, serve, answer, run_round
from playwright.sync_api import sync_playwright
SHOTS = sys.argv[sys.argv.index("--shots") + 1] if "--shots" in sys.argv else None
BASE = serve(WEB); fails, errors = [], []
def ok(c, m):
    print(("✔ " if c else "✘ ") + m)
    if not c: fails.append(m)
JS = r"""() => {
  const vis = e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && +c.opacity > .05; };
  const rgb = s => { const m = s.match(/[\d.]+/g).map(Number); return s.startsWith('color(') ? [m[0]*255, m[1]*255, m[2]*255, m[3] ?? 1] : [m[0], m[1], m[2], m[3] ?? 1]; };
  const lum = c => { const f = c.slice(0,3).map(v => { v /= 255; return v <= .03928 ? v/12.92 : ((v+.055)/1.055) ** 2.4; }); return .2126*f[0] + .7152*f[1] + .0722*f[2]; };
  const over = (a, b) => [0,1,2].map(i => a[i]*a[3] + b[i]*(1-a[3])).concat(1);
  const PAGE = [196, 158, 98, 1];     // 莎草紙底最暗處（四周加暗後）
  const bgOf = e => { const L = []; for (let x = e; x && x !== document.body; x = x.parentElement) { const c = getComputedStyle(x); if (/gradient/.test(c.backgroundImage)) { const g = c.backgroundImage.match(/rgba?\([^)]*\)/g); if (g) { L.push(rgb(g[g.length-1])); if (rgb(g[g.length-1])[3] === 1) break; } } const b = rgb(c.backgroundColor); if (b[3] > 0) { L.push(b); if (b[3] === 1) break; } }
    let c = PAGE; for (const l of L.reverse()) c = over(l, c); return c; };
  const S = e => { const c = getComputedStyle(e), r = e.getBoundingClientRect(); return { t: (e.innerText || e.querySelector('img')?.alt || '').trim().replace(/\s+/g, ' ').slice(0, 14), cls: String(e.className), fs: +(parseFloat(c.fontSize).toFixed(1)), col: c.color, w: c.fontWeight, ff: c.fontFamily.split(',')[0], h: Math.round(r.height), wd: Math.round(r.width), rad: c.borderTopLeftRadius, bg: c.backgroundImage.startsWith('linear') ? '漸層' : c.backgroundColor, bd: c.borderTopWidth + ' ' + c.borderTopColor }; };
  const main = document.querySelector('main'), q = s => [...main.querySelectorAll(s)].filter(vis);
  const low = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) { const n = w.currentNode, e = n.parentElement; if (!n.data.trim() || !vis(e) || e.closest('script,style,#opening,.homehero,.toast,:disabled,.locked,.burst,.spark,.bm:not(.got),.wmedal,.medal,.dot')) continue;
    const c = getComputedStyle(e), b = bgOf(e), f = over(rgb(c.color), b), a = lum(f), d = lum(b), k = (Math.max(a, d) + .05) / (Math.min(a, d) + .05), fs = parseFloat(c.fontSize), big = fs >= 24 || (fs >= 18.6 && +c.fontWeight >= 700);
    if (k < (big ? 3 : 4.5)) low.push(`${n.data.trim().slice(0, 10)} ${k.toFixed(1)}`); if (fs < 12.5) low.push(`字太小 ${fs}px ${n.data.trim().slice(0, 8)}`); }
  const tiny = [...document.querySelectorAll('header.bar a, main a, main button, main label.pill')].filter(vis).filter(e => !e.closest('p, li p, .bm') && !e.matches('.passbtn')).map(e => [e, e.getBoundingClientRect()]).filter(([, r]) => r.height < (r.width > 0 ? 36 : 0)).map(([e, r]) => `${(e.innerText || '').trim().slice(0, 8)} 高 ${Math.round(r.height)}`);
  const wide = [...main.querySelectorAll('*')].filter(vis).filter(e => { const r = e.getBoundingClientRect(); return (r.right > innerWidth + 1 || r.left < -1) && !e.closest('.hero, .homehero, .burst'); }).length;
  return { h1: q('h1:not(.certtitle)').filter(e => !e.closest('.homehero')).map(S), h2: q('h2').filter(e => !e.querySelector('img')).map(S), btn: q('.btn.cap, .actrow .btn, .nextbtn, .ldbtns .btn:not(.passbtn)').map(S), link: q('.linkbtn').map(S), card: q('.card, .ldcard, .lvcard, .stagegrid .stage, .hc, .sheet, .coll, .splitmain').filter(e => !e.matches('.splitmain .card, .sheet .card')).map(S), low: [...new Set(low)], tiny: [...new Set(tiny)], over: document.documentElement.scrollWidth > innerWidth || wide > 0 };
}"""
IDX = json.load(open(os.path.join(WEB, "data", "index.json"), encoding="utf-8"))["stages"]
with sync_playwright() as p:
    b = p.chromium.launch()
    for w, h in ((390, 844), (810, 994), (1280, 800)):
        out = {}
        c = b.new_context(viewport={"width": w, "height": h}, service_workers="block"); c.route(re.compile(r"https://fonts\.g"), lambda r: r.abort()); c.add_init_script("window.WM_NO_OPENING = true")
        g = c.new_page(); g.on("pageerror", lambda e: errors.append(str(e))); g.goto(BASE); g.wait_for_selector(".road")
        g.evaluate("l => { localStorage.setItem('wm-progress', JSON.stringify({ v: 1, levels: l })); localStorage.setItem('wm-rewards', JSON.stringify({ v: 1, cards: { 'p01-09': '2026-12-31' }, badges: { 1: '2026-12-31' }, cert: { name: '', date: '', done: '' } })); }",
                   {l["id"]: {"best": 3, "plays": 1} for s in IDX[:2] for l in s["levels"]})
        def snap(n):
            g.mouse.move(0, 0); g.wait_for_timeout(450); out[n] = g.evaluate(JS)
            if SHOTS: g.screenshot(path=os.path.join(SHOTS, f"{w}-{n}.png"))
        def go(u): g.goto(BASE + "#/x"); g.goto(BASE + u); g.wait_for_timeout(200)
        for n, u in (("首頁", "#/"), ("地圖", "#/map"), ("階段", "#/s/1"), ("階段7封面色", "#/s/2"), ("先讀經文", "#/p/01-03")): go(u); snap(n)
        g.get_by_text("讀好了，開始答題").click(); g.wait_for_selector(".q"); snap("答題"); answer(g, False); snap("答錯"); g.get_by_role("button", name="下一題").click(); run_round(g, True); g.wait_for_selector(".resulthead"); snap("闖關結算")
        for n, u in (("自由行", "#/free"), ("錯題本", "#/wrong"), ("設定", "#/settings"), ("關於", "#/about"), ("安裝", "#/install"), ("收藏", "#/collection"), ("書籤卡", "#/card/01-09"), ("證書", "#/sample/cert"), ("帶領者", "#/leader")): go(u); snap(n)
        go("#/free"); g.get_by_role("button", name="開始").click(); g.wait_for_selector(".q"); run_round(g, True); g.wait_for_selector(".resulthead"); snap("自由行結算")
        go("#/leader"); g.get_by_role("button", name="開始").click(); g.wait_for_selector(".q"); snap("帶領者答題"); g.get_by_role("button", name="直接公布答案").click(); snap("帶領者公布")
        def kinds(k, keys, skip=lambda n, e: False):
            d = collections.defaultdict(list)
            for n, v in out.items():
                for e in v[k]:
                    if not skip(n, e): d[tuple(e[x] for x in keys)].append(f"{n}「{e['t']}」")
            return d
        def rule(k, keys, most, name, **kw):
            d = kinds(k, keys, **kw); ok(len(d) <= most, f"{w}px {name}：{len(d)} 種（規定最多 {most}）" + ("" if len(d) <= most else "\n" + "\n".join(f"      {a} {len(l)} 處：{l[:3]}" for a, l in sorted(d.items(), key=lambda z: -len(z[1])))))
        lead = lambda n, e: n.startswith("帶領者")
        rule("h1", ("fs", "col", "w", "ff"), 1, "頁面標題", skip=lead)
        rule("h2", ("fs", "col", "w", "ff"), 1, "段落標題", skip=lead)
        rule("btn", ("rad", "fs", "bg", "bd", "col"), 3, "按鈕（一般、主要、警告）", skip=lead)
        hs = {(e["h"], n + e["t"]) for n, v in out.items() for e in v["btn"] if not n.startswith("帶領者") and not 52 <= e["h"] <= 54}
        ok(not hs, f"{w}px 按鈕高度都是 52px" + (f"：{sorted(hs)[:5]}" if hs else ""))
        rule("card", ("rad", "bg", "bd"), 1, "卡片與紙片")
        bad = {n: v["low"] for n, v in out.items() if v["low"]}; ok(not bad, f"{w}px 文字對比足夠、不小於 12.5px" + (f"：{json.dumps(bad, ensure_ascii=False)}" if bad else ""))
        bad = {n: v["tiny"] for n, v in out.items() if v["tiny"]}; ok(not bad, f"{w}px 可點的東西高度至少 36px" + (f"：{json.dumps(bad, ensure_ascii=False)}" if bad else ""))
        bad = [n for n, v in out.items() if v["over"]]; ok(not bad, f"{w}px {len(out)} 個畫面都沒有左右溢出" + (f"：{bad}" if bad else ""))
        c.close()
    b.close()
print("\n".join(errors)); print("全部通過" if not fails and not errors else f"失敗 {len(fails) + len(errors)} 項"); sys.exit(1 if fails or errors else 0)
