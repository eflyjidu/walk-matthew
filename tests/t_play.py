"""畫面測試（Playwright）：python3 -I tests/t_play.py [--quick]
本機伺服器提供 web/。第 2 期：七階段依序解鎖、108 關各玩一局（375 寬）、自由行（一關／階段／全書／錯題本，5／8／10 題）、
錯題本頁、通關、存檔損壞重設、設定（先列經文、動畫）、各階段主色。
第 4 期：書籤卡（首次 ★★★、PNG、下載、108 張都畫得出）、徽章與稱號、收藏頁補登、證書（名字、列印）、讀經足跡、獎勵存檔損壞。"""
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
STG = [json.load(open(os.path.join(WEB, "data", f"stage{n}.json"), encoding="utf-8")) for n in range(1, 8)]
ITEM = {w["id"]: w for s in STG for l in s["levels"] for w in l["items"]}
QUICK = "--quick" in sys.argv
fails, errors = [], []

def answer(page, correct_q):
    """依資料作答：correct_q=True 選正解。"""
    item = ITEM[page.locator(".q").get_attribute("data-id")]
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

def run_round(page, correct=True, tag=""):
    """作答到結算，回傳題數與題號。"""
    n, ids = 0, []
    while True:
        page.wait_for_selector(".q")
        ids.append(page.locator(".q").get_attribute("data-id"))
        answer(page, correct); n += 1
        if correct and page.locator(".feedback.bad").count(): fails.append(f"{tag} 正解被判錯：{ids[-1]}")
        nxt = page.get_by_role("button", name="下一題")
        if nxt.count(): nxt.click(); continue
        page.get_by_role("button", name="看結果").click(); break
    return n, ids

def unlock_all(page, upto=7):
    lv = {l["id"]: {"best": 1, "plays": 1} for s in STG[:upto - 1] for l in s["levels"]}
    page.evaluate("p => localStorage.setItem('wm-progress', JSON.stringify({v:1, levels:p}))", lv)

def go(page, h):
    """先到別的網址再過去，確保觸發 hashchange（答題中網址不變）。"""
    page.goto(BASE + "#/x"); page.goto(BASE + h)

def ls(page, k): return page.evaluate(f"JSON.parse(localStorage.getItem('wm-{k}'))")

with sync_playwright() as p:
    b = p.chromium.launch()
    for w, h in ((375, 740), (768, 1024), (1280, 900)):
        full = w == 375 and not QUICK
        ctx = b.new_context(viewport={"width": w, "height": h}, service_workers="block")
        ctx.add_init_script("window.WM_NO_OPENING = true")   # 開場另由 t_open.py 測
        ctx.route(re.compile(r"https://fonts\.g"), lambda r: r.abort())   # 測試不抓網路字型
        page = ctx.new_page(); page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(BASE); page.get_by_role("link", name="開始闖關").click(); page.wait_for_selector(".stage")
        # 解鎖：一開始只有第 1 階段
        if page.locator("a.stage").count() != 1 or page.locator(".stage.locked").count() != 6: fails.append(f"{w}px 初始解鎖不對")
        if page.locator(".gate.open").count() != 1 or page.locator(".gate.shut").count() != 6: fails.append(f"{w}px 地圖開放標示不對")
        if page.evaluate("getComputedStyle(document.querySelector('.stage.locked')).opacity") != "1": fails.append(f"{w}px 未開放階段仍是淡色")
        # 設定頁「返回」回到進設定前的畫面
        page.goto(BASE + "#/settings"); page.get_by_role("link", name="返回").click(); page.wait_for_selector(".stage")
        if "map" not in page.url: fails.append(f"{w}px 設定返回沒有回到地圖")
        # 範例：書籤卡、證書（未取得也能看，不存檔）
        go(page, "#/sample/card"); page.wait_for_selector(".bmimg", timeout=15000)
        go(page, "#/sample/cert"); page.wait_for_selector(".cert"); page.fill("#certName", "範例")
        if ls(page, "rewards")["cert"]["name"]: fails.append(f"{w}px 證書範例寫進存檔")
        go(page, "#/map"); page.wait_for_selector(".stage")
        go(page, "#/s/2"); page.wait_for_timeout(300)
        if page.locator(".levels").count(): fails.append(f"{w}px 第 2 階段未解鎖卻能進入")
        # 第 1 階段各關正解全對（375 全部、其他寬 2 關）
        for lv in (STG[0]["levels"] if w == 375 else STG[0]["levels"][:2]):
            go(page, "#/p/" + lv["id"][1:]); page.get_by_text("讀好了，開始答題").click()
            n, _ = run_round(page, True, f"{w}px {lv['id']}")
            txt = page.locator("main").inner_text()
            if "過關" not in txt or f"答對 {n} / {n}" not in txt or n != 5: fails.append(f"{w}px {lv['id']} 結算不對（{n} 題）：{txt[:40]}")
        if w == 375:
            go(page, "#/map"); page.wait_for_selector(".stage")
            if page.locator("a.stage").count() != 2: fails.append("第 1 階段全過後第 2 階段沒有開放")
        # 主色：第 3 階段頁用第 3 階段顏色
        unlock_all(page); page.goto(BASE + "#/s/3"); page.wait_for_selector(".levels")
        acc = page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--accent').trim().toLowerCase()")
        if acc != STG[2]["color"].lower(): fails.append(f"{w}px 第 3 階段主色 {acc}")
        if page.locator("a.stage").count(): pass
        go(page, "#/map"); page.wait_for_selector(".stage")
        if page.locator("a.stage").count() != 7: fails.append(f"{w}px 全部過關後地圖沒有全開")
        # 抽題：108 關各抽 30 次都要有 5 題、互斥組不重疊、陷阱 ≤2（直接呼叫 game.js）
        if w == 375:
            short = page.evaluate("""async () => { const G = await import('./js/game.js'); const bad = [];
              for (let n = 1; n <= 7; n++) { const S = await (await fetch(`data/stage${n}.json`)).json();
                for (const l of S.levels) for (let k = 0; k < 30; k++) { const r = G.newRound(l, n).qs;
                  const gs = r.flatMap(q => q.excl || []); const tr = r.filter(q => q.trap).length;
                  if (r.length !== 5 || new Set(gs).size !== gs.length || tr > 2) { bad.push(l.id); break; } } }
              return bad; }""")
            if short: fails.append("抽題不足或違規：" + "、".join(short))
        # 108 關各玩一局（375 寬；含 D-066 補題的 7 關）
        todo = [l for s in STG for l in s["levels"]] if full else [l for s in STG for l in s["levels"] if l["id"] in
                ("p01-01", "p04-08", "p05-04", "p06-02", "p06-10", "p06-16", "p07-02")]
        if w != 375: todo = todo[:3]
        for lv in todo:
            go(page, "#/p/" + lv["id"][1:]); page.get_by_text("讀好了，開始答題").click()
            n, ids = run_round(page, True, f"{w}px {lv['id']}")
            if n != 5 or len(set(ids)) != 5: fails.append(f"{w}px {lv['id']} 題數 {n}")
            if "過關" not in page.locator("main").inner_text(): fails.append(f"{w}px {lv['id']} 沒有過關")
        # ===== 第 4 期獎勵 =====
        today = page.evaluate("(()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')})()")
        # 書籤卡：第一次就滿分 → 得到書籤卡、記讀經足跡
        page.evaluate("['progress','rewards','footprint'].forEach(k=>localStorage.removeItem('wm-'+k))")
        go(page, "#/p/01-01"); page.get_by_text("讀好了，開始答題").click(); run_round(page, True, f"{w}px 書籤卡")
        if "得到一張金句書籤卡" not in page.locator("main").inner_text(): fails.append(f"{w}px 首次 ★★★ 沒有書籤卡提示")
        if "p01-01" not in ls(page, "rewards")["cards"]: fails.append(f"{w}px 書籤卡未存檔")
        if today not in ls(page, "footprint")["days"]: fails.append(f"{w}px 讀經足跡未記今天")
        go(page, "#/p/01-01"); page.get_by_text("讀好了，開始答題").click(); run_round(page, True, f"{w}px 第二次")
        if "得到一張金句書籤卡" in page.locator("main").inner_text(): fails.append(f"{w}px 第二次又給書籤卡")
        go(page, "#/card/01-01"); page.wait_for_selector(".bmimg", timeout=15000)
        dim = page.evaluate("(()=>{const i=document.querySelector('.bmimg');return [i.naturalWidth,i.naturalHeight,i.src.slice(0,22)]})()")
        if dim != [720, 1280, "data:image/png;base64,"]: fails.append(f"{w}px 書籤卡 PNG 不對：{dim}")
        if not page.locator("a[download]").count(): fails.append(f"{w}px 書籤卡沒有下載按鈕")
        go(page, "#/card/01-02"); page.wait_for_selector(".coll")   # 未取得的卡不能直接看
        # 徽章與稱號：第 1 階段最後一關過關 → 徽章
        lv1 = {l["id"]: {"best": 1, "plays": 1} for l in STG[0]["levels"][:-1]}
        page.evaluate("p => { localStorage.setItem('wm-progress', JSON.stringify({v:1, levels:p})); localStorage.removeItem('wm-rewards'); }", lv1)
        go(page, "#/p/01-10"); page.get_by_text("讀好了，開始答題").click(); run_round(page, True, f"{w}px 徽章")
        if "得到徽章和稱號「啟程者」" not in page.locator("main").inner_text(): fails.append(f"{w}px 階段完成沒有徽章提示")
        if "1" not in ls(page, "rewards")["badges"]: fails.append(f"{w}px 徽章未存檔")
        # 收藏頁：補登（舊存檔已有 ★★★、已完成階段）、計數
        allp = {l["id"]: {"best": 3, "plays": 1} for s in STG for l in s["levels"]}
        page.evaluate("p => { localStorage.setItem('wm-progress', JSON.stringify({v:1, levels:p})); localStorage.removeItem('wm-rewards'); }", allp)
        go(page, "#/collection"); page.wait_for_selector(".coll")
        txt = page.locator("main").inner_text()
        if "108／108" not in txt or "7／7" not in txt or page.locator(".bm.got").count() != 108: fails.append(f"{w}px 收藏頁補登或計數不對")
        if page.locator(".foot-cal .on").count() < 1: fails.append(f"{w}px 讀經足跡沒有畫出今天")
        # 證書：名字、日期存檔；列印版面
        go(page, "#/cert"); page.wait_for_selector(".cert"); page.fill("#certName", "測試名字")
        if ls(page, "rewards")["cert"]["name"] != "測試名字" or not ls(page, "rewards")["cert"]["done"]: fails.append(f"{w}px 證書名字未存檔")
        if "同行到底" not in page.locator(".cert").inner_text(): fails.append(f"{w}px 證書沒有稱號")
        page.emulate_media(media="print")
        if page.locator(".bar").is_visible() or page.locator(".noprint").is_visible(): fails.append(f"{w}px 列印版面沒有隱藏頁首或按鈕")
        page.emulate_media(media="screen")
        # 未完成時證書頁不能打開
        page.evaluate("localStorage.removeItem('wm-progress'); localStorage.removeItem('wm-rewards')")
        go(page, "#/cert"); page.wait_for_selector(".coll")
        if page.locator(".cert").count(): fails.append(f"{w}px 未完成卻能打開證書")
        # 存檔損壞：只重設該筆
        page.evaluate("p => { localStorage.setItem('wm-progress', JSON.stringify({v:1, levels:p})); localStorage.setItem('wm-rewards','{壞'); localStorage.setItem('wm-footprint','[1,'); }", allp)
        go(page, "#/collection"); page.wait_for_selector(".coll")
        if len(ls(page, "progress")["levels"]) != 108 or len(ls(page, "rewards")["cards"]) != 108 or ls(page, "footprint")["days"] != []:
            fails.append(f"{w}px 獎勵存檔損壞處理不對")
        # 108 張書籤卡都畫得出來（375 寬）
        if w == 375:
            bad = page.evaluate("""async () => { const R = await import('./js/rewards.js'); const I = await (await fetch('data/index.json')).json(); const bad = [];
              for (const s of I.stages) { const S = await (await fetch(`data/stage${s.n}.json`)).json();
                for (const l of S.levels) { try { if (!l.maxim) throw 0; const c = await R.drawCard(l, s); if (c.width !== 720) throw 0; } catch (e) { bad.push(l.id); } } }
              return bad; }""")
            if bad: fails.append("書籤卡畫不出來：" + "、".join(bad))
            go(page, "#/card/06-25"); page.wait_for_selector(".bmimg", timeout=15000); page.screenshot(path="/tmp/shot_card_long.png", full_page=True)
        page.evaluate("localStorage.removeItem('wm-progress')"); unlock_all(page)
        # 答錯：全錯 → 不過關、記入錯題本
        page.evaluate("localStorage.removeItem('wm-wrong')")
        go(page, "#/p/01-03"); page.get_by_text("讀好了，開始答題").click()
        _, bad_ids = run_round(page, False)
        if "再試一次" not in page.locator("main").inner_text(): fails.append(f"{w}px 全錯卻過關")
        if sorted(ls(page, "wrong")["ids"]) != sorted(bad_ids): fails.append(f"{w}px 錯題本內容不對")
        # 錯題本頁：列出、移出一題
        go(page, "#/wrong"); page.wait_for_selector(".wrongitem")
        if page.locator(".wrongitem").count() != 5: fails.append(f"{w}px 錯題本頁只列 {page.locator('.wrongitem').count()} 題")
        page.locator(".wrongitem").first.get_by_role("button", name="移出錯題本").click(); page.wait_for_selector(".wrongitem")
        if len(ls(page, "wrong")["ids"]) != 4: fails.append(f"{w}px 移出錯題失敗")
        # 自由行：錯題本練習答對 → 移出、不影響關卡星
        prog_before = ls(page, "progress")
        go(page, "#/free"); page.locator("label", has_text="錯題本").click()
        page.get_by_role("button", name="開始").click()
        n, _ = run_round(page, True, f"{w}px 錯題本練習")
        if n != 4 or ls(page, "wrong")["ids"]: fails.append(f"{w}px 錯題本練習後未移出（{n} 題，剩 {ls(page, 'wrong')['ids']}）")
        if ls(page, "progress") != prog_before: fails.append(f"{w}px 自由行改到關卡星")
        # 自由行：全書 10 題、階段 8 題、一關 5 題
        for scope, cnt in (("全書", 10), ("一個階段", 8), ("一關", 5)):
            go(page, "#/free"); page.locator("label", has_text=scope).click(); page.locator("label", has_text=f"{cnt} 題").click()
            if scope != "全書": page.locator(".ldstage", has_text="往耶路撒冷").click()
            if scope == "一關": page.locator(".lvopt").nth(2).click()   # D-087 選關格子：第 3 關
            page.get_by_role("button", name="開始").click()
            n, ids = run_round(page, True, f"{w}px 自由行{scope}")
            if n != cnt or len(set(ids)) != cnt: fails.append(f"{w}px 自由行{scope} 題數 {n}")
            if scope != "全書" and not all(i.startswith("p06") for i in ids): fails.append(f"{w}px 自由行{scope} 範圍不對")
            if scope == "一關" and not all(i.startswith("p0603") for i in ids): fails.append(f"{w}px 自由行選關格子沒有選到第 3 關：{ids[:2]}")
        # 通關（D-100）：每局可用次數＝設定（預設 3）；用了只扣這一局，設定不變；設 0 就沒有通關鈕；頁首「通關 n」點了到設定
        go(page, "#/p/01-04"); page.get_by_text("讀好了，開始答題").click()
        if "剩 3" not in page.locator(".passbtn").inner_text(): fails.append(f"{w}px 通關：開局不是 3 次")
        page.get_by_text("用通關免答").click(); page.get_by_role("button", name="下一題").click(); page.wait_for_selector(".passbtn")
        if "剩 2" not in page.locator(".passbtn").inner_text(): fails.append(f"{w}px 通關：用了一次沒有扣這一局")
        if (ls(page, "settings") or {}).get("pass", 3) != 3: fails.append(f"{w}px 通關：用了改到設定")
        if page.locator("#passBadge").inner_text().strip() != "通關 2": fails.append(f"{w}px 通關：答題中頁首沒有跟著減少（{page.locator('#passBadge').inner_text()}）")
        go(page, "#/"); page.wait_for_selector("h1.title")
        if page.locator("#passBadge").inner_text().strip() != "通關 3": fails.append(f"{w}px 通關：離開答題後頁首沒有回到設定值")
        page.locator("#passBadge").click(); page.wait_for_selector("#passSet")
        page.evaluate("window.scrollTo(0, document.body.scrollHeight)"); y0 = page.evaluate("scrollY")
        page.locator("#passSet label", has_text="0 次").click(); page.wait_for_timeout(200)
        if y0 > 50 and page.evaluate("scrollY") < y0 - 40: fails.append(f"{w}px 設定：點通關次數後跳回最上面（D-103）")
        if ls(page, "settings").get("pass") != 0 or page.locator("#passBadge").inner_text().strip() != "通關 0": fails.append(f"{w}px 通關：設定 0 沒有生效")
        go(page, "#/p/01-04"); page.get_by_text("讀好了，開始答題").click(); page.wait_for_selector(".q")
        if page.locator(".passbtn").count(): fails.append(f"{w}px 通關：設 0 仍有通關鈕")
        page.evaluate("(() => { const o = JSON.parse(localStorage.getItem('wm-settings')); o.pass = 3; localStorage.setItem('wm-settings', JSON.stringify(o)); })()")
        # 存檔損壞重設
        page.evaluate("localStorage.setItem('wm-progress','{壞掉')"); page.goto(BASE + "#/s/1"); page.reload()
        try: page.wait_for_selector(".levels", timeout=8000)
        except Exception: fails.append(f"{w}px 存檔損壞後畫面壞掉")
        # 設定：先列經文開關
        page.goto(BASE + "#/settings"); page.locator("#showVerses").uncheck()
        page.goto(BASE + "#/s/1"); page.locator(".levels a").nth(1).click(); page.wait_for_selector(".q")
        if page.locator("details").count(): fails.append(f"{w}px 設定關掉後仍出現先讀經文畫面")
        page.goto(BASE + "#/settings"); page.locator("#showVerses").check()
        page.goto(BASE + "#/p/01-05")
        if not page.locator("details[open]").count(): fails.append(f"{w}px 設定打開後沒有先讀經文")
        # 設定：動畫開關（舊存檔沒有 anim 欄位時預設開）
        page.evaluate("localStorage.setItem('wm-settings', JSON.stringify({v:1, showVerses:true}))"); page.goto(BASE + "#/settings"); page.reload()
        if page.evaluate("document.documentElement.classList.contains('noanim')") or not page.locator("#anim").is_checked():
            fails.append(f"{w}px 舊存檔的動畫預設不是開")
        page.locator("#anim").uncheck()
        if not page.evaluate("document.documentElement.classList.contains('noanim')"): fails.append(f"{w}px 關動畫無效")
        page.locator("#anim").check()
        # 音效（BB3）：舊存檔沒有 sound 欄位時預設開；答對、過關有播；關掉後不播
        if not page.locator("#sound").is_checked(): fails.append(f"{w}px 音效預設不是開")
        page.evaluate("async () => { const S = await import('./js/sound.js'); S.played.length = 0; }")
        go(page, "#/p/01-02"); page.get_by_text("讀好了，開始答題").click(); run_round(page, True, f"{w}px 音效")
        got = page.evaluate("async () => (await import('./js/sound.js')).played.slice()")
        if "ok" not in got or not ({"clear", "perfect"} & set(got)): fails.append(f"{w}px 音效沒有播：{got}")
        page.goto(BASE + "#/settings"); page.locator("#sound").uncheck()
        page.evaluate("async () => { (await import('./js/sound.js')).played.length = 0; }")
        go(page, "#/p/01-02"); page.get_by_text("讀好了，開始答題").click(); run_round(page, True, f"{w}px 靜音")
        if page.evaluate("async () => (await import('./js/sound.js')).played.length"): fails.append(f"{w}px 關掉音效後仍播放")
        page.goto(BASE + "#/settings"); page.locator("#sound").check()
        # 帶領者模式：3 組、5 題、開啟通關；第 1 組答對、第 2 組答錯、第 3 組用通關；個人存檔不受影響
        before = {k: ls(page, k) for k in ("progress", "settings", "wrong")}
        go(page, "#/leader"); page.locator("label", has_text="一個階段").click(); page.locator(".ldstage", has_text="反對與天國比喻").click()
        page.locator(".wrap6 label", has_text="3").click(); page.locator("label", has_text="每組 1 次").click()
        page.get_by_role("button", name="開始").click()
        for qi in range(5):
            for g in range(3):
                page.wait_for_selector(".turn")
                who = page.locator(".turn b").inner_text()
                if who == "第 3 組": page.get_by_role("button", name=re.compile("用通關")).click() if qi == 0 else page.get_by_role("button", name="這組不作答").click()
                else: answer(page, who == "第 1 組")
                if page.locator(".feedback").count() and g < 2: fails.append(f"{w}px 帶領者：未全部作答就公布")
            page.wait_for_selector(".ldtable")
            if page.locator(".ldtable tbody tr").count() != 3: fails.append(f"{w}px 帶領者：公布表列數不對")
            page.get_by_role("button", name=re.compile("下一題|看總分")).click()
        tot = page.locator(".totals").inner_text()
        if "第 1 組　5 分" not in tot or "第 3 組　1 分" not in tot or "第 2 組　0 分" not in tot: fails.append(f"{w}px 帶領者總分不對：{tot}")
        if {k: ls(page, k) for k in ("progress", "settings", "wrong")} != before: fails.append(f"{w}px 帶領者改到個人存檔")
        # 帶領者：計時（時間到算未作答）
        page.clock.install()
        go(page, "#/leader"); page.locator("label", has_text="一關").click(); page.locator(".wrap6 label", has_text="1").first.click()
        page.locator("label", has_text="15 秒").click(); page.get_by_role("button", name="開始").click(); page.wait_for_selector(".clock")
        page.clock.run_for(16000); page.wait_for_selector(".ldtable")
        if "時間到" not in page.locator(".ldtable").inner_text(): fails.append(f"{w}px 帶領者計時到未自動公布")
        if w == 1280: page.screenshot(path="/tmp/shot_leader_reveal.png")
        if w == 375:
            for name, url in (("home", "#/"), ("map", "#/map"), ("free", "#/free"), ("wrong", "#/wrong")):
                page.goto(BASE + url); page.wait_for_timeout(300); page.screenshot(path=f"/tmp/shot_{name}.png")
        ctx.close()
    b.close()
print("\n".join(fails + errors) or ("全部通過：375／768／1280；解鎖、" + ("108 關各一局" if not QUICK else "7 關補題各一局")
      + "、自由行四種範圍與 5／8／10 題、錯題本頁與練習、通關、存檔損壞重設、設定兩個開關、階段主色、帶領者模式（3 組輪流、通關、計時）、獎勵（書籤卡、徽章、證書、足跡、收藏）、音效開關"))
sys.exit(1 if fails or errors else 0)
