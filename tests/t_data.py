"""資料與 D-002 測試：python3 -I tests/t_data.py（先跑 tools/build_data.py）。不含經文。"""
import glob, json, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import checks

fails = []
def ok(c, m):
    print(("✔ " if c else "✘ ") + m)
    if not c: fails.append(m)

src = os.path.join(ROOT, "src", "ChiUn.json")
ok(checks.blob(src) == checks.EXPECT, "src/ChiUn.json blob 42614e21…")
idx = json.load(open(os.path.join(ROOT, "web", "data", "index.json"), encoding="utf-8"))
ok(len(idx["stages"]) == 7 and sum(len(s["levels"]) for s in idx["stages"]) == 108, "7 階段 108 關")
tot = 0
for n in range(1, 8):
    d = json.load(open(os.path.join(ROOT, "web", "data", f"stage{n}.json"), encoding="utf-8"))
    for lv in d["levels"]:
        tot += len(lv["items"])
        for w in lv["items"]:
            if "opts" in w and w["kind"] != "order":
                assert len(w["opts"]) == 4, w["id"]
ok(tot == 1253, f"共 1,253 題（實得 {tot}）")
# D-002：網頁程式碼不得含 8 字以上與 ChiUn.json 相同的字串
code = [os.path.join(ROOT, "web", f) for f in ("index.html", "sw.js", "manifest.webmanifest")] + glob.glob(os.path.join(ROOT, "web", "css", "*.css")) + \
       glob.glob(os.path.join(ROOT, "web", "js", "**", "*.js"), recursive=True)
hits = checks.d002_scan(code, checks.all_text(src))
ok(not hits, f"D-002：網頁程式碼 {len(code)} 個檔不含經文" + (f"（命中 {hits}）" if hits else ""))
# 網站分開（上線管理規範 v1.1 t_site）
bad = [p for p in code + [os.path.join(ROOT, "README.md")] if os.path.exists(p) and any(w in open(p, encoding="utf-8").read().lower() for w in ("eflychan", "mikechou"))]
ok(not bad, "網頁與 README 不含另一網站字樣")
# 圖片（第 3 期）：7 封面＋108 段落圖都有大圖與縮圖
imgs = json.load(open(os.path.join(ROOT, "content", "images.json"), encoding="utf-8"))["images"]
names = {i["name"] for i in imgs}
need = {s["cover"] for s in idx["stages"]} | {l["id"] for s in idx["stages"] for l in s["levels"]}
miss = [n for n in sorted(need) if n not in names or not all(os.path.exists(os.path.join(ROOT, "web", "img", d, n + ".webp")) for d in ("full", "thumb"))]
ok(len(imgs) == 115 and not miss, f"圖片 115 張（大圖＋縮圖）齊全" + (f"（缺 {miss[:5]}）" if miss else ""))
# 金句（第 4 期）：108 關都有，且與原文檔依指標重新取出的結果相同
_V = checks.load_bible(src)
_P = {p["id"]: p["maxim"] for p in json.load(open(os.path.join(ROOT, "content", "passages.json"), encoding="utf-8"))}
_L = [l for n in range(1, 8) for l in json.load(open(os.path.join(ROOT, "web", "data", f"stage{n}.json"), encoding="utf-8"))["levels"]]
_bad = [l["id"] for l in _L if not l.get("maxim") or l["maxim"]["t"] != checks.maxim_text(_V, _P[l["id"]]) or l["maxim"]["r"] != f'{_P[l["id"]][0]}:{_P[l["id"]][1]}']
ok(len(_L) == 108 and not _bad, "金句 108 句與原文檔取出結果相同" + (f"（不符 {_bad[:5]}）" if _bad else ""))
# 開場書頁（D-106～D-112）：108 張都在，且是用目前的關名、金句、出處產生的
import hashlib
_M = json.load(open(os.path.join(ROOT, "content", "open_pages.json"), encoding="utf-8"))
_O = os.path.join(ROOT, "web", "img", "open")
_bad = [l["id"] for l in _L if not os.path.exists(os.path.join(_O, l["id"] + ".webp")) or _M.get(l["id"]) != hashlib.sha1("|".join((l["title"], l["maxim"]["t"], l["maxim"]["r"])).encode()).hexdigest()[:12]]
ok(not _bad and all(os.path.exists(os.path.join(_O, n + ".webp")) for n in ("a-wide", "a-tall", "b-wide", "b-tall", "b-phone", "title", "sub", "tag")), "開場書頁 108 張與目前金句、關名一致，背景與片名齊全" + (f"（不符 {_bad[:5]}）" if _bad else ""))
sys.exit(1 if fails else 0)
