"""畫面測試（Playwright）：python3 -I tests/t_play.py。本機伺服器提供 web/，玩第 1 階段各關一局。"""
import re, http.server, json, os, socketserver, sys, threading
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB = os.path.join(ROOT, "web")
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s, *a, **k): super().__init__(*a, directory=WEB, **k)
    def log_message(s, *a): pass
srv = socketserver.TCPServer(("127.0.0.1", 0), H); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{port}/"
st1 = json.load(open(os.path.join(WEB, "data", "stage1.json"), encoding="utf-8"))
fails, errors = [], []

def answer(page, correct_q):
    """依資料作答：correct_q=True 選正解。"""
    qid = page.locator(".q").get_attribute("data-id")
    item = next(w for l in st1["levels"] for w in l["items"] if w["id"] == qid)
    if "seq" in item:
        names = [s["t"] for s in item["seq"]]
        if not correct_q: names = names[::-1]
        for nm in names: page.locator("main .btn").filter(has_text=re.compile("^\\d?" + re.escape(nm) + "$")).first.click()
        page.get_by_role("button", name="確定").click()
    elif "pairs" in item:
        prs = item["pairs"]
        for k, p in enumerate(prs):
            r = prs[k if correct_q else (k + 1) % len(prs)]["r"]["t"]
            page.locator(".match .btn").filter(has_text=re.compile("^" + re.escape(p["l"]["t"]) + "$")).first.click()
            page.locator(".match .btn").filter(has_text=re.compile("^「" + re.escape(r) + "」$")).first.click()
        page.get_by_role("button", name="確定").click()
    else:
        t = item["opts"][0 if correct_q else 1]["t"]
        page.locator("main button.btn").filter(has_text=re.compile("^「?" + re.escape(t) + "」?$")).first.click()

with sync_playwright() as p:
    b = p.chromium.launch()
    for w, h in ((375, 740), (768, 1024), (1280, 900)):
        ctx = b.new_context(viewport={"width": w, "height": h})
        page = ctx.new_page(); page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(BASE); page.get_by_text("開始闖關").click()
        page.locator("a.stage").first.click()
        levels = st1["levels"] if w == 375 else st1["levels"][:2]
        for lv in levels:
            page.goto(BASE + "#/p/" + lv["id"][1:]); page.get_by_text("讀好了，開始答題").click()
            n = 0
            while True:
                page.wait_for_selector(".q")
                answer(page, True); n += 1
                if page.locator(".feedback.bad").count(): fails.append(f"{w}px {lv['id']} 正解被判錯：{page.locator('.q').inner_text()}")
                nxt = page.get_by_role("button", name="下一題")
                if nxt.count(): nxt.click(); continue
                page.get_by_role("button", name="看結果").click(); break
            txt = page.locator("main").inner_text()
            exp = min(5, n)
            if "過關" not in txt or f"答對 {n} / {n}" not in txt: fails.append(f"{w}px {lv['id']} 結算不對：{txt[:60]}")
            if lv["id"] != "p01-01" and n != 5: fails.append(f"{lv['id']} 題數 {n}")
        # 答錯測試：全錯 → 不過關、記入錯題本
        page.goto(BASE + "#/p/01-03"); page.get_by_text("讀好了，開始答題").click()
        while True:
            page.wait_for_selector(".q"); answer(page, False)
            nxt = page.get_by_role("button", name="下一題")
            if nxt.count(): nxt.click(); continue
            page.get_by_role("button", name="看結果").click(); break
        if "再試一次" not in page.locator("main").inner_text(): fails.append(f"{w}px 全錯卻過關")
        wrong = page.evaluate("JSON.parse(localStorage.getItem('wm-wrong')).ids.length")
        if wrong < 5: fails.append(f"{w}px 錯題本只有 {wrong}")
        # 通關：用一次通關
        page.goto(BASE + "#/p/01-04"); page.get_by_text("讀好了，開始答題").click()
        before = page.evaluate("JSON.parse(localStorage.getItem('wm-pass')).n")
        page.get_by_text("用通關免答").click()
        after = page.evaluate("JSON.parse(localStorage.getItem('wm-pass')).n")
        if after != before - 1: fails.append(f"{w}px 通關未扣（{before}→{after}）")
        # 存檔損壞重設
        page.evaluate("localStorage.setItem('wm-progress','{壞掉')"); page.goto(BASE + "#/s/1"); page.reload()
        if not page.locator(".levels").count(): fails.append(f"{w}px 存檔損壞後畫面壞掉")
        # 設定：關掉先列經文 → 關卡頁經文收起
        page.goto(BASE + "#/settings"); page.locator("#showVerses").uncheck()
        page.goto(BASE + "#/s/1"); page.locator(".levels a").nth(1).click(); page.wait_for_selector(".q")
        if page.locator("details").count(): fails.append(f"{w}px 設定關掉後仍出現先讀經文畫面")
        page.goto(BASE + "#/settings"); page.locator("#showVerses").check()
        page.goto(BASE + "#/p/01-05")
        if not page.locator("details[open]").count(): fails.append(f"{w}px 設定打開後沒有先讀經文")
        if w == 375:
            page.goto(BASE + "#/p/01-09"); page.get_by_text("讀好了，開始答題").click(); page.wait_for_selector(".q")
            page.screenshot(path="/tmp/shot_q.png")
            page.goto(BASE + "#/p/01-09"); page.screenshot(path="/tmp/shot_level.png")
        ctx.close()
    b.close()
print("\n".join(fails + errors) or "全部通過：375／768／1280，第 1 階段 10 關正解全對、全錯不過關、錯題本、通關扣次、存檔損壞重設、設定先列經文開關")
sys.exit(1 if fails or errors else 0)
