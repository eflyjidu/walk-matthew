"""使用統計與關於頁測試（共用/上線管理規範 v1.1 第 6～8 節）：python3 -I tests/t_stats.py
1. 本機（127.0.0.1）：不載入 GoatCounter、不送出、沒有對外請求（網路字型除外，測試中擋掉）
2. 正式網址（以 Playwright 把 https://eflyjidu.github.io/walk-matthew/ 改由本機檔案提供；count.js 換成假計數器；不註冊 Service Worker）：
   站名、事件名稱與次數、前綴 wm/、無 JS 錯誤、沒有送到其他地方
3. 關於頁：意見回饋、使用統計說明、來源與授權（MIT）、隱私"""
import mimetypes, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from helpers import WEB, serve, run_round
from playwright.sync_api import sync_playwright
PROD = "https://eflyjidu.github.io/walk-matthew/"
FAKE = "window.__gcsrc=(document.currentScript||{}).dataset&&document.currentScript.dataset.goatcounter;window.goatcounter={count:function(o){(window.__gc=window.__gc||[]).push(o)}};"
fails, errors = [], []
def ok(c, m):
    print(("✔ " if c else "✘ ") + m)
    if not c: fails.append(m)

def local_file(route):
    path = route.request.url[len(PROD):].split("#")[0].split("?")[0] or "index.html"
    f = os.path.join(WEB, *path.split("/"))
    if not os.path.isfile(f): return route.fulfill(status=404, body="")
    route.fulfill(status=200, body=open(f, "rb").read(), headers={"Content-Type": mimetypes.guess_type(f)[0] or ("application/manifest+json" if f.endswith(".webmanifest") else "application/octet-stream")})

def gc(page): return [o["path"] for o in (page.evaluate("window.__gc || []"))]
def go(page, base, h): page.goto(base + "#/x"); page.goto(base + h)

with sync_playwright() as p:
    b = p.chromium.launch()
    # 1. 本機
    base = serve(WEB)
    ctx = b.new_context(service_workers="block")
    ctx.add_init_script("window.WM_NO_OPENING = true")   # 開場另由 t_open.py 測
    ext = []
    ctx.route(re.compile(r"https://fonts\.g"), lambda r: r.abort())
    ctx.on("request", lambda r: ext.append(r.url) if not r.url.startswith(base) and not r.url.startswith("data:") and "fonts.g" not in r.url else None)
    page = ctx.new_page(); page.on("pageerror", lambda e: errors.append("本機 " + str(e)))
    page.goto(base + "#/p/01-09"); page.get_by_text("讀好了，開始答題").click(); run_round(page)
    page.wait_for_selector(".resulthead")
    ok(page.evaluate("typeof window.goatcounter") == "undefined" and page.locator('script[src*="gc.zgo.at"]').count() == 0, "本機：未載入 GoatCounter")
    ok(not ext, "本機：沒有對外請求" + (f"（{ext[:3]}）" if ext else ""))
    ctx.close()

    # 2. 正式網址（攔截）
    ctx = b.new_context(service_workers="block", accept_downloads=True)
    ctx.add_init_script("window.WM_NO_OPENING = true")   # 開場另由 t_open.py 測
    sent = []
    ctx.route(re.compile(r"https://fonts\.g"), lambda r: r.abort())
    ctx.route(PROD + "**", local_file)
    ctx.route("https://gc.zgo.at/count.js", lambda r: r.fulfill(status=200, body=FAKE, headers={"Content-Type": "application/javascript"}))
    ctx.on("request", lambda r: sent.append(r.url) if not r.url.startswith(PROD) and not r.url.startswith("data:") and r.url != "https://gc.zgo.at/count.js" and "fonts.g" not in r.url else None)
    page = ctx.new_page(); page.on("pageerror", lambda e: errors.append("正式 " + str(e)))
    page.goto(PROD); page.wait_for_selector("h1.title")
    page.wait_for_function("window.__gc !== undefined || window.goatcounter !== undefined")
    ok(page.evaluate("window.__gcsrc") == "https://eflyjidu.goatcounter.com/count", "正式：站名 https://eflyjidu.goatcounter.com/count")
    # 闖關一局（第一次就滿分 → 書籤卡）
    go(page, PROD, "#/p/01-09"); page.get_by_text("讀好了，開始答題").click(); run_round(page); page.wait_for_selector(".resulthead")
    # 自由行一局（預設：一個階段）
    go(page, PROD, "#/free"); page.get_by_role("button", name="開始").click(); run_round(page); page.wait_for_selector(".resulthead")
    # 帶領者一場（直接公布到看總分）
    go(page, PROD, "#/leader"); page.get_by_role("button", name="開始").click()
    while True:
        page.get_by_role("button", name="直接公布答案").click()
        if page.get_by_role("button", name="看總分").count(): page.get_by_role("button", name="看總分").click(); break
        page.get_by_role("button", name="下一題").click()
    page.wait_for_selector(".totals")
    # 書籤卡下載
    go(page, PROD, "#/card/01-09"); page.wait_for_selector(".bmimg", timeout=15000)
    with page.expect_download(): page.get_by_role("link", name="下載圖片").click()
    # 範例頁不計
    go(page, PROD, "#/sample/card"); page.wait_for_selector(".bmimg", timeout=15000)
    page.wait_for_timeout(300)
    ev = gc(page)
    want = {"wm/play/level": 1, "wm/finish/level": 1, "wm/reward/card": 1, "wm/play/free-stage": 1, "wm/finish/free-stage": 1,
            "wm/play/leader": 1, "wm/finish/leader": 1, "wm/card/download": 1}
    got = {k: ev.count(k) for k in set(ev)}
    ok(got == want, f"正式：事件名稱與次數（{got}）")
    ok(all(e.startswith("wm/") for e in ev), "正式：事件前綴都是 wm/")
    ok(all(o.get("event") is True for o in page.evaluate("window.__gc")), "正式：都以事件送出（event: true）")
    ok(not sent, "正式：沒有送到其他地方" + (f"（{sent[:3]}）" if sent else ""))
    # 中途放棄不計 finish
    n0 = len(ev)
    go(page, PROD, "#/p/01-01"); page.get_by_text("讀好了，開始答題").click(); page.wait_for_selector(".q"); go(page, PROD, "#/")
    page.wait_for_timeout(200)
    ok(gc(page)[n0:] == ["wm/play/level"], "正式：中途放棄只記 play、不記 finish")

    # 3. 關於頁
    go(page, PROD, "#/about"); page.wait_for_selector(".about")
    t = page.locator("main").inner_text()
    fb = page.locator("#feedback")
    if fb.evaluate("e => e.tagName") == "A":
        ok(fb.get_attribute("target") == "_blank" and fb.get_attribute("rel") == "noopener" and fb.get_attribute("href").startswith("https://forms.gle/"), "關於：回饋連結（新分頁、forms.gle）")
    else:
        ok("準備中" in fb.inner_text(), "關於：回饋表單尚未提供時顯示「準備中」")
    ok(all(k in t for k in ("GoatCounter", "不使用 cookie", "不記錄個人身分、分數或作答內容", "離線遊玩時不會回報")), "關於：使用統計說明")
    ok(all(k in t for k in ("MIT", "github.com/eflyjidu/walk-matthew", "公版", "59b18c5", "CC BY 4.0", "SIL Open Font License")), "關於：來源與授權")
    ok("只存在您自己的瀏覽器" in t and "AI 示意圖" in t, "關於：隱私、AI 示意圖說明")
    ok(re.search(r"版本 [0-9a-f]{12}", t) is not None, "關於：顯示版本")
    go(page, PROD, "#/"); ok(page.get_by_role("link", name="關於・意見回饋").count() >= 1, "首頁有「關於・意見回饋」")
    ok("AI 示意圖" not in page.locator("body").inner_text(), "D-092：首頁（含頁尾、主視覺）不標「AI 示意圖」，只在關於頁說明")
    go(page, PROD, "#/s/1"); page.wait_for_selector(".hero img"); ok(page.locator("figcaption").count() == 0, "D-092：段落圖、封面不加圖說")
    b.close()
print("\n".join(errors))
print("全部通過" if not fails and not errors else f"失敗 {len(fails) + len(errors)} 項")
sys.exit(1 if fails or errors else 0)
