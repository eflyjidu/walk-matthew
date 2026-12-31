"""離線（PWA）與存檔隔離測試（架構提案 §8、§10；D-065②）：python3 -I tests/t_offline.py
本機伺服器把 web/ 的複本放在 /walk-matthew/ 底下（模擬正式網址的資料夾），Service Worker 實際註冊：
1. 範圍 /walk-matthew/；預快取（程式、資料、全部縮圖）；大圖一開始沒有存
2. 看過的大圖自動存起來
3. 離線：重新開啟首頁、進關卡、玩完一局；沒看過的大圖取不到但畫面不壞
4. 沒有下載按鈕；頁首「安裝」鈕與安裝頁（D-082）；安裝（appinstalled）後自動存齊 115 張（D-079）
5. 新版 Service Worker：只刪 wm- 開頭的舊快取；同網域其他遊戲的快取（mt-、ac-、zk-）與存檔（mt-、ac-）不受影響
6. manifest 與圖示"""
import json, os, re, shutil, sys, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from helpers import WEB, serve, run_round
from playwright.sync_api import sync_playwright
fails, errors = [], []
def ok(c, m):
    print(("✔ " if c else "✘ ") + m)
    if not c: fails.append(m)

tmp = tempfile.mkdtemp(prefix="wm-offline-")
app = os.path.join(tmp, "walk-matthew")
shutil.copytree(WEB, app, ignore=shutil.ignore_patterns("full"))
os.symlink(os.path.join(WEB, "img", "full"), os.path.join(app, "img", "full"))
BASE = serve(tmp) + "walk-matthew/"
sw_src = open(os.path.join(app, "sw.js"), encoding="utf-8").read()
VER = re.search(r'const VERSION = "([0-9a-f]+)"', sw_src).group(1)
NPRE = len(json.loads(re.search(r"const PRECACHE = (\[.*?\]);", sw_src).group(1)))

CACHES = """async () => { const o = {}; for (const k of await caches.keys()) o[k] = (await (await caches.open(k)).keys()).length; return o; }"""
def caches(page): return page.evaluate(CACHES)
def img_count(page): return sum(v for k, v in caches(page).items() if k.startswith("wm-img-"))
def go(page, h): page.goto(BASE + "#/x"); page.goto(BASE + h)
def img_ok(page, sel): return page.evaluate(f"(() => {{ const i = document.querySelector('{sel}'); return !!i && i.complete && i.naturalWidth > 0; }})()")

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 375, "height": 740})
    ctx.add_init_script("window.WM_NO_OPENING = true")   # 開場另由 t_open.py 測
    ctx.route(re.compile(r"https://fonts\.g"), lambda r: r.abort())
    page = ctx.new_page(); page.on("pageerror", lambda e: errors.append(str(e)))
    # 同網域其他遊戲的存檔與快取（模擬）
    page.goto(BASE); page.wait_for_selector("h1.title")
    page.evaluate("""async () => { localStorage.setItem('mt-ch-best', '{"x":1}'); localStorage.setItem('ac-ch-best', '{"y":2}');
      for (const k of ['mt-shell-old', 'ac-shell-old', 'zk-img-old', 'wm-shell-old']) await (await caches.open(k)).put('/x-' + k, new Response('x')); }""")
    # 1. 註冊與預快取
    page.evaluate("navigator.serviceWorker.ready")
    page.wait_for_function("navigator.serviceWorker.controller !== null", timeout=30000)
    scope = page.evaluate("navigator.serviceWorker.getRegistration().then(r => r.scope)")
    ok(scope == BASE, f"Service Worker 範圍 {scope.replace(BASE[:-len('walk-matthew/')], '/')}")
    c = caches(page)
    ok(c.get("wm-shell-" + VER) == NPRE, f"預快取 wm-shell-{VER}：{c.get('wm-shell-' + VER)}／{NPRE} 個檔")
    ok("wm-shell-old" not in c, "啟用時刪掉舊的 wm- 快取")
    ok(all(k in c for k in ("mt-shell-old", "ac-shell-old", "zk-img-old")), "其他遊戲的快取（mt-、ac-、zk-）不受影響")
    ok(img_count(page) == 0, "大圖一開始沒有存")
    # 2. 看過才存
    go(page, "#/p/01-03"); page.wait_for_function("(() => { const i = document.querySelector('.hero:not(.home) img'); return i && i.complete && i.naturalWidth > 0; })()")
    page.wait_for_timeout(300)
    ok(img_count(page) == 1, f"看過的大圖自動存起來（{img_count(page)} 張）")
    # 3. 離線
    ctx.set_offline(True)
    page.goto(BASE); page.reload(); page.wait_for_selector("h1.title")
    ok(page.locator("h1.title img").get_attribute("alt") == "與主同行・馬太福音" and img_ok(page, "h1.title img"), "離線：重新開啟首頁")
    ok(page.evaluate("fetch('img/open/a-tall.webp').then(r => r.status)") == 200 and img_ok(page, ".play img"), "離線：首頁牧場背景與按鈕顯示")
    ok(page.evaluate("Promise.all(['img/ui/paper.webp','img/ui/ring.png','img/ui/wreath.png','img/ui/cert-bg.webp'].map(u => fetch(u).then(r => r.status)))") == [200] * 4, "離線：手繪素材可取得")
    page.locator(".road img").first.scroll_into_view_if_needed(); page.wait_for_function("document.querySelector('.road img').complete")
    ok(img_ok(page, ".road img"), "離線：首頁縮圖顯示")
    go(page, "#/s/1"); page.wait_for_selector(".levels"); page.locator(".levels img").first.scroll_into_view_if_needed()
    page.wait_for_function("document.querySelector('.levels img').complete"); ok(img_ok(page, ".levels img"), "離線：階段頁縮圖顯示")
    go(page, "#/p/01-03"); page.wait_for_selector(".verses")
    page.wait_for_function("document.querySelector('.hero:not(.home) img').complete")
    ok(img_ok(page, ".hero:not(.home) img"), "離線：看過的大圖顯示")
    ok(page.locator(".verses p").count() > 3, "離線：經文顯示")
    page.get_by_text("讀好了，開始答題").click(); n = run_round(page); page.wait_for_selector(".resulthead")
    ok(n == 5 and page.locator(".resulthead h1").inner_text() in ("過關！", "再試一次"), "離線：玩完一局並結算")
    go(page, "#/p/01-05"); page.wait_for_selector(".verses")
    page.wait_for_function("(() => { const i = document.querySelector('.hero:not(.home) img'); return !!i && i.dataset.fb === '1' && i.complete; })()")
    ok(img_ok(page, ".hero:not(.home) img") and "img/thumb/p01-05" in page.locator(".hero:not(.home) img").get_attribute("src") and page.locator("h1").count() == 1, "離線：沒存的大圖改用縮圖，不出現破圖（D-096）")
    ok(page.evaluate("JSON.parse(localStorage.getItem('wm-progress')).levels['p01-03'].plays") == 1, "離線：進度照常存檔")
    page.goto(BASE + "index.html#/about"); page.wait_for_selector(".about"); ok(True, "離線：以 index.html 開啟關於頁")
    ctx.set_offline(False)
    # 4. D-079：沒有「下載全部」按鈕；安裝（appinstalled）後自動存齊全部大圖
    go(page, "#/settings"); page.wait_for_selector("#passSet")
    t = page.locator("main").inner_text()
    ok("離線使用" not in t and page.locator("#offline, #dlAll").count() == 0, "設定：沒有「離線使用與安裝」（D-099）")
    go(page, "#/"); page.wait_for_selector("h1.title")
    ok(page.locator("#navInstall").is_visible() and page.locator("#homeInstall").count() == 0, "首頁：頁首有「安裝」鈕、首頁沒有安裝卡（D-082）")
    page.locator("#navInstall").click(); page.wait_for_selector("#homeInstall")
    ok("安裝成 App" in page.locator("#homeInstall").inner_text() and page.locator("#homeInstall #installHow, #homeInstall #installBtn").count() == 1, "安裝頁：有安裝說明與安裝方式")
    ok(not any(k in page.locator("main").inner_text() for k in ("Wi-Fi", "大圖", "小圖", "MB", "／115")), "安裝頁：不提張數、大圖小圖、Wi-Fi（D-096～D-098）")
    page.wait_for_timeout(1500)
    ok(img_count(page) <= 2, "沒安裝時不自動下載全部大圖")
    page.evaluate("window.dispatchEvent(new Event('appinstalled'))")
    for _ in range(240):
        if img_count(page) >= 115: break
        page.wait_for_timeout(500)
    ok(img_count(page) == 115, "安裝後自動下載：115 張存齊")
    go(page, "#/install"); page.wait_for_selector("#homeInstall")
    ok("全部圖片" not in page.locator("main").inner_text(), "安裝頁：不提圖片下載狀態（D-097）")
    ctx.set_offline(True)
    go(page, "#/p/01-07"); page.wait_for_function("document.querySelector('.hero:not(.home) img') && document.querySelector('.hero:not(.home) img').complete")
    ok(img_ok(page, ".hero:not(.home) img"), "離線：下載後沒看過的大圖也能顯示")
    ctx.set_offline(False)
    # 5. 新版 Service Worker（答題畫面不重新載入；回到首頁時自動重新載入一次）
    page.evaluate("window.__old = 1")
    with open(os.path.join(app, "sw.js"), "w", encoding="utf-8") as f: f.write(sw_src.replace(f'const VERSION = "{VER}"', 'const VERSION = "test-new"'))
    page.evaluate("navigator.serviceWorker.getRegistration().then(r => r.update())")
    # wait_for_function 不會等 Promise，改用輪詢：等新版啟用、舊的 wm-shell 刪掉
    for _ in range(120):
        k = page.evaluate("caches.keys()")
        st = page.evaluate("navigator.serviceWorker.getRegistration().then(r => [!!r.installing, !!r.waiting, r.active && r.active.state])")
        if "wm-shell-test-new" in k and "wm-shell-" + VER not in k and st == [False, False, "activated"]: break
        page.wait_for_timeout(500)
    page.wait_for_timeout(800)
    ok(page.evaluate("window.__old") == 1, "新版接手：關卡畫面不自動重新載入")
    with page.expect_navigation(timeout=15000): page.evaluate("location.hash = '#/'")
    page.wait_for_selector("h1.title")
    ok(page.evaluate("window.__old") is None, "新版接手：回到首頁時自動重新載入一次")
    ok(page.locator("#updToast").count() == 1 and "已更新到新版" in page.locator("#updToast").inner_text(), "D-095：換新後顯示「已更新到新版」")
    page.wait_for_timeout(5200); ok(page.locator("#updToast").count() == 0, "D-095：小提示約 5 秒內自動消失")
    ok(page.evaluate("localStorage.getItem('wm-updated')") is None, "D-095：提示記號已清除（只顯示一次）")
    page.evaluate("window.__new = 1"); page.wait_for_timeout(1500)
    ok(page.evaluate("window.__new") == 1, "重新載入後不再重複載入")
    c = caches(page)
    ok("wm-shell-" + VER not in c and c.get("wm-shell-test-new") == NPRE, "新版：舊的 wm-shell 刪除、新的預快取齊全" + ("" if "wm-shell-" + VER not in c and c.get("wm-shell-test-new") == NPRE else f"（{sorted(c.items())}）"))
    ok(img_count(page) == 115, "新版：大圖快取（版本相同）保留")
    ok(all(k in c for k in ("mt-shell-old", "ac-shell-old", "zk-img-old")), "新版：其他遊戲的快取不受影響")
    ok(page.evaluate("localStorage.getItem('mt-ch-best')") == '{"x":1}' and page.evaluate("localStorage.getItem('ac-ch-best')") == '{"y":2}', "存檔隔離：mt-、ac- 存檔不受影響")
    keys = page.evaluate("Object.keys(localStorage)")
    ok(all(k.startswith(("wm-", "mt-", "ac-")) for k in keys) and any(k.startswith("wm-") for k in keys), f"本遊戲只寫 wm- 開頭的存檔（{sorted(k for k in keys if k.startswith('wm-'))}）")
    # 6. manifest
    m = page.evaluate("fetch('manifest.webmanifest').then(r => r.json())")
    ok(m["id"] == m["start_url"] == m["scope"] == "./" and m["display"] == "standalone", "manifest：id、start_url、scope ./、standalone")
    st = page.evaluate("Promise.all(%s.map(u => fetch(u).then(r => r.status)))" % json.dumps([i["src"] for i in m["icons"]]))
    ok(all(s == 200 for s in st), "manifest：圖示都取得到")
    # 7. D-079：以已安裝的 App 開啟（新裝置、iPhone 主畫面）→ 開啟時自動存齊全部大圖
    ctx2 = b.new_context(viewport={"width": 375, "height": 740})
    ctx2.add_init_script("window.WM_NO_OPENING = true")   # 開場另由 t_open.py 測
    ctx2.route(re.compile(r"https://fonts\.g"), lambda r: r.abort())
    ctx2.add_init_script("Object.defineProperty(navigator, 'standalone', { get: () => true })")
    p2 = ctx2.new_page(); p2.on("pageerror", lambda e: errors.append(str(e)))
    p2.goto(BASE); p2.wait_for_selector("h1.title")
    for _ in range(240):
        if img_count(p2) >= 115: break
        p2.wait_for_timeout(500)
    ok(img_count(p2) == 115, "以已安裝的 App 開啟：自動存齊 115 張")
    go(p2, "#/"); p2.wait_for_selector("h1.title"); p2.wait_for_timeout(500)
    ok(not p2.locator("#navInstall").is_visible(), "已安裝且圖片存齊：頁首不顯示「安裝」鈕")
    ctx2.close()
    b.close()
shutil.rmtree(tmp, ignore_errors=True)
print("\n".join(errors))
print("全部通過" if not fails and not errors else f"失敗 {len(fails) + len(errors)} 項")
sys.exit(1 if fails or errors else 0)
