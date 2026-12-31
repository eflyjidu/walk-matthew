"""開場測試（D-106～D-112）：python3 -I tests/t_open.py。不含經文。"""
import os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from helpers import WEB, serve
from playwright.sync_api import sync_playwright
BASE = serve(WEB); fails, errors = [], []
def ok(c, m):
    print(("✔ " if c else "✘ ") + m)
    if not c: fails.append(m)
ON = "document.documentElement.classList.contains('opening')"
PG = """() => Object.fromEntries([...document.querySelectorAll('.opg.show')].map(e => { const r = e.getBoundingClientRect(); return [e.dataset.side, { id: e.dataset.id, x: r.x, y: r.y, r: r.right, b: r.bottom, w: r.width }]; }))"""
with sync_playwright() as p:
    b = p.chromium.launch()
    def ctx(w, h, **k):
        c = b.new_context(viewport={"width": w, "height": h}, **k); c.route(re.compile(r"https://fonts\.g"), lambda r: r.abort()); return c
    def tab(c):
        g = c.new_page(); g.on("pageerror", lambda e: errors.append(str(e))); return g
    for w, h in ((390, 844), (375, 667), (810, 994), (1180, 800), (1280, 800), (844, 390)):
        c = ctx(w, h, service_workers="block"); g = tab(c); g.goto(BASE); g.wait_for_selector("#opening.go")
        ok(g.evaluate(ON) and g.locator(".ogo").is_visible() and g.evaluate("document.querySelector('main').inert && document.querySelector('header.bar').inert"), f"{w}×{h}：一打開就是開場，後面的首頁不能按")
        g.wait_for_function("document.querySelectorAll('.opg.show').length === 2", timeout=15000)
        first = g.evaluate(PG)
        ok(first["l"]["id"] == first["r"]["id"], f"{w}×{h}：左右頁是同一關")
        foot, head = g.locator(".ogo").bounding_box(), g.locator(".ot1").bounding_box()
        if w < h * .62:
            near = lambda s: g.wait_for_function("s => { const r = document.querySelector(`.opg.show[data-side=${s}]`).getBoundingClientRect(); return r.width > innerWidth * .6 && r.x > -2 && r.right < innerWidth + 2; }", arg=s, timeout=15000)
            for s, nm in (("l", "左頁插圖"), ("r", "右頁金句")):
                near(s); g.wait_for_timeout(1700); r = g.evaluate(PG)[s]
                ok(r["x"] >= -2 and r["r"] <= w + 2 and r["w"] >= w * .6 and r["b"] <= foot["y"], f"{w}×{h}：近看{nm}，整頁在畫面內、不被按鈕蓋住（寬 {r['w']:.0f}px）")
        else:
            g.wait_for_timeout(2500); r = g.evaluate(PG)
            ok(r["l"]["x"] >= 0 and r["r"]["r"] <= w and r["l"]["y"] >= -2 and (h < 500 or r["r"]["b"] <= foot["y"]), f"{w}×{h}：整本書在畫面內、不被按鈕蓋住")
        ok(g.evaluate("document.documentElement.scrollWidth <= innerWidth"), f"{w}×{h}：不左右捲動")
        ok(first["l"]["id"].startswith("p01"), f"{w}×{h}：從第 1 階段開始")
        g.wait_for_function("() => { const e = [...document.querySelectorAll('.opg.show')]; return e.length === 2 && e.every(x => x.dataset.id.startsWith('p02')); }", timeout=32000)
        ok(True, f"{w}×{h}：下一頁換到第 2 階段（D-115）")
        g.locator(".ogo").click(); g.wait_for_selector("#opening", state="detached")
        ok(not g.evaluate(ON) and g.locator("h1.title").is_visible() and not g.evaluate("document.querySelector('main').inert"), f"{w}×{h}：按「進入」到首頁")
        g.locator('a.hc[href="#/map"]').click(); g.wait_for_selector(".stagegrid")
        c.close()
    # 進入隨時可按
    c = ctx(390, 844, service_workers="block"); g = tab(c); g.goto(BASE); g.locator(".ogo").click(timeout=3000); g.wait_for_selector("#opening", state="detached")
    ok(g.locator("h1.title").is_visible(), "一開始就能按「進入」（D-110）")
    g.goto(BASE + "#/map"); g.reload(); g.wait_for_selector(".stagegrid"); ok(not g.evaluate(ON), "其他頁重新整理：不演開場")
    g.goto(BASE + "#/p/01-03"); g.reload(); g.wait_for_selector(".verses"); g.get_by_text("讀好了，開始答題").click(); g.wait_for_selector(".q"); g.reload(); g.wait_for_selector(".verses")
    ok(not g.evaluate(ON), "答題中重新整理：不演開場")
    g.evaluate("localStorage.setItem('wm-updated', '1')"); g.goto(BASE + "#/x"); g.goto("about:blank"); g.goto(BASE); g.wait_for_selector("h1.title")
    ok(not g.evaluate(ON), "新版自動換新後：不演開場")
    c.close()
    # 音樂（D-114）：按了才有聲、按「進入」後停；設定關掉音效時不顯示
    c = ctx(390, 844, service_workers="block"); g = tab(c); g.goto(BASE); g.locator(".omusic").click()
    g.wait_for_function("import('./js/music.js').then(m => m.playing())", timeout=20000); ok(g.locator(".omusic").get_attribute("aria-pressed") == "true", "音樂：按了開始播")
    g.locator(".omusic").click(); ok(not g.evaluate("import('./js/music.js').then(m => m.playing())"), "音樂：再按就停")
    g.locator(".omusic").click(); g.wait_for_timeout(300); g.locator(".ogo").click(); g.wait_for_timeout(200)
    ok(not g.evaluate("import('./js/music.js').then(m => m.playing())"), "音樂：按「進入」後淡出停止")
    g.evaluate("localStorage.setItem('wm-settings', JSON.stringify({ v: 1, sound: false }))"); g.reload(); g.wait_for_selector("#opening.go")
    ok(not g.locator(".omusic").is_visible(), "音樂：設定關掉音效時不顯示音樂鈕"); c.close()
    c = ctx(390, 844, service_workers="block", reduced_motion="reduce"); g = tab(c); g.goto(BASE); g.wait_for_selector(".opg.show", timeout=5000)
    ok(not g.evaluate("document.querySelector('.oa').classList.contains('zoom') || !!document.querySelector('.osweep')"), "減少動態：不推近、沒有光影，直接看到書頁")
    g.wait_for_timeout(9000); ok(g.locator(".osweep").count() == 0, "減少動態：換頁也沒有光影"); c.close()
    # 開場中有新版：不打斷，按「進入」後才換新；離線也能演
    c = ctx(390, 844); g = tab(c); g.goto(BASE); g.evaluate("navigator.serviceWorker.ready"); g.wait_for_function("navigator.serviceWorker.controller !== null", timeout=60000)
    c.set_offline(True); g.goto("about:blank"); g.goto(BASE); g.wait_for_function("document.querySelectorAll('.opg.show').length === 2", timeout=20000); g.wait_for_timeout(800)
    ok(g.evaluate("[...document.querySelectorAll('.oa img, .ob img, #opening header img, .otag')].every(i => i.naturalWidth > 0)"), "離線：開場背景、片名、書頁都顯示（沒存的大圖改用縮圖）")
    c.set_offline(False)
    g.evaluate("window.__a = 1; navigator.serviceWorker.dispatchEvent(new Event('controllerchange'))"); g.wait_for_timeout(1200)
    ok(g.evaluate("window.__a") == 1 and g.evaluate(ON), "開場中有新版：不打斷")
    with g.expect_navigation(timeout=10000): g.locator(".ogo").click()
    g.wait_for_selector("#updToast"); ok(not g.evaluate(ON), "按「進入」後換新，直接到首頁並提示已更新")
    b.close()
print("\n".join(errors)); print("全部通過" if not fails and not errors else f"失敗 {len(fails) + len(errors)} 項")
sys.exit(1 if fails or errors else 0)
