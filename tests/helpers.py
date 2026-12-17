"""測試共用：本機伺服器、依資料作答。不含經文。"""
import functools, http.server, json, os, re, socketserver, threading
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB = os.path.join(ROOT, "web")

def serve(directory):
    """在 127.0.0.1 隨機埠提供 directory；回傳 http://127.0.0.1:埠/"""
    class H(http.server.SimpleHTTPRequestHandler):
        def __init__(s, *a, **k): super().__init__(*a, directory=directory, **k)
        def log_message(s, *a): pass
        def end_headers(s):
            s.send_header("Cache-Control", "no-cache"); super().end_headers()
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), H); srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return f"http://127.0.0.1:{srv.server_address[1]}/"

@functools.lru_cache(None)
def items():
    out = {}
    for n in range(1, 8):
        d = json.load(open(os.path.join(WEB, "data", f"stage{n}.json"), encoding="utf-8"))
        for l in d["levels"]:
            for w in l["items"]: out[w["id"]] = w
    return out

def answer(page, correct=True):
    item = items()[page.locator(".q").get_attribute("data-id")]
    if "seq" in item:
        names = [s["t"] for s in item["seq"]]
        if not correct: names = names[::-1]
        for nm in names: page.locator("main .btn").filter(has_text=re.compile("^\\d?" + re.escape(nm) + "$")).first.click()
        page.get_by_role("button", name="確定").click()
    elif "pairs" in item:
        prs = item["pairs"]
        for k, p in enumerate(prs):
            r = prs[k if correct else (k + 1) % len(prs)]["r"]["t"]
            page.locator(".match .btn").filter(has_text=re.compile("^" + re.escape(p["l"]["t"]) + "$")).first.click()
            page.locator(".match .btn").filter(has_text=re.compile("^「" + re.escape(r) + "」$")).first.click()
        page.get_by_role("button", name="確定").click()
    else:
        t = item["opts"][0 if correct else 1]["t"]
        page.locator("main button.btn").filter(has_text=re.compile("^「?" + re.escape(t) + "」?$")).first.click()

def run_round(page, correct=True):
    n = 0
    while True:
        page.wait_for_selector(".q"); answer(page, correct); n += 1
        nxt = page.get_by_role("button", name="下一題")
        if nxt.count(): nxt.click(); continue
        page.get_by_role("button", name="看結果").click(); return n
