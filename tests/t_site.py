"""網站與管理設計檢查（共用/上線管理規範 v1.1 第 2.1、4、8 節）：python3 -I tests/t_site.py [--deploy]
不開瀏覽器。--deploy：部署前的嚴格模式，LICENSE 與意見回饋連結缺少時算失敗（平常只列為「待辦」）。"""
import json, os, re, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB = os.path.join(ROOT, "web")
DEPLOY = "--deploy" in sys.argv
fails, todo = [], []
def ok(c, m):
    print(("✔ " if c else "✘ ") + m)
    if not c: fails.append(m)
def pending(c, m):
    if c: print("✔ " + m)
    elif DEPLOY: ok(False, m)
    else: print("… 待辦：" + m); todo.append(m)

# 1. 要部署的檔與說明檔不含另一網站、另一組織或個人帳號字樣（規範 2.1）
deploy = [os.path.join(d, f) for d, _, fs in os.walk(WEB) for f in fs if not f.endswith(".webp") and not f.endswith(".png")]
docs = [os.path.join(ROOT, f) for f in ("README.md", "LICENSE") if os.path.exists(os.path.join(ROOT, f))]
tools = [os.path.join(ROOT, "tools", f) for f in os.listdir(os.path.join(ROOT, "tools")) if f.endswith((".py", ".js"))]
BAD = re.compile(r"eflychan|mikechou|bible-learning-games|zen-koan|wumenguan|gmail\.com", re.I)
hit = []
for p in deploy + docs + tools:
    if os.path.basename(p) == "t_site.py": continue
    if BAD.search(open(p, encoding="utf-8", errors="ignore").read()): hit.append(os.path.relpath(p, ROOT))
ok(not hit, f"網頁 {len(deploy)} 個檔、說明檔、工具不含另一網站或個人帳號字樣" + (f"（{hit}）" if hit else ""))

# 2. GoatCounter：只用本站站名 eflyjidu、只在 eflyjidu.github.io 載入、事件前綴 wm/（規範第 6 節；D-064）
site = open(os.path.join(WEB, "js", "site.js"), encoding="utf-8").read()
ok('HOST = "eflyjidu.github.io"' in site and 'GC_SITE = "eflyjidu"' in site and "location.hostname === HOST" in site, "統計只在 eflyjidu.github.io 載入、站名 eflyjidu")
ok('path: "wm/" + name' in site, "統計事件前綴 wm/")
js = "".join(open(os.path.join(d, f), encoding="utf-8").read() for d, _, fs in os.walk(os.path.join(WEB, "js")) for f in fs if f.endswith(".js"))
names = sorted({n for n in re.findall(r'track\("([^"]+)"', js) if not n.endswith("-")} | {m + "-*" for m in re.findall(r'track\("([^"]+)-" \+', js)})
ok(all(re.fullmatch(r"[a-z]+/[a-z*-]+", n) for n in names) and len(names) >= 10, f"事件名稱 {len(names)} 種：{', '.join(names)}")
ok(len(re.findall(r"goatcounter\.com", js)) == 1, "goatcounter.com 只出現在 site.js 一處")

# 3. 意見回饋連結（規範第 5 節：forms.gle）
fb = re.search(r'FEEDBACK_URL = "([^"]*)"', site).group(1)
ok(fb == "" or re.fullmatch(r"https://forms\.gle/[A-Za-z0-9]+", fb), "意見回饋連結格式（空白或 forms.gle）")
pending(fb != "", "意見回饋表單連結（FEEDBACK_URL）")

# 4. LICENSE（規範第 4 節）
lic = os.path.join(ROOT, "LICENSE")
if os.path.exists(lic):
    t = open(lic, encoding="utf-8").read()
    ok(all(k in t for k in ("MIT License", "eflyjidu", "Public Domain", "59b18c5", "Scrollmapper", "CC BY 4.0", "SIL Open Font License")), "LICENSE 含 MIT、經文公版與來源、scrollmapper MIT、CC BY 4.0、字型 OFL")
    rd = open(os.path.join(ROOT, "README.md"), encoding="utf-8").read()
    ok("## 授權" in rd and "LICENSE" in rd, "README 有「授權」一節指向 LICENSE")
else:
    pending(False, "LICENSE（條文待使用者核可）")

# 5. PWA：manifest 範圍只在本資料夾、圖示存在；sw.js 為最新；noindex 仍在（試玩期）
m = json.load(open(os.path.join(WEB, "manifest.webmanifest"), encoding="utf-8"))
ok(m["id"] == m["start_url"] == m["scope"] == "./", "manifest id、start_url、scope 皆為 ./（範圍 /walk-matthew/）")
ok(all(os.path.exists(os.path.join(WEB, i["src"])) for i in m["icons"]) and any(i.get("purpose") == "maskable" for i in m["icons"]), "manifest 圖示存在（含 maskable）")
r = subprocess.run([sys.executable, "-I", os.path.join(ROOT, "tools", "build_web.py"), "--check"], capture_output=True, text=True)
ok(r.returncode == 0, "sw.js、version.js 為最新（tools/build_web.py --check）" + ("" if r.returncode == 0 else "：" + (r.stdout + r.stderr).strip()))
sw = open(os.path.join(WEB, "sw.js"), encoding="utf-8").read()
pre = json.loads(re.search(r"const PRECACHE = (\[.*?\]);", sw).group(1))
ok(all(os.path.exists(os.path.join(WEB, p)) for p in pre) and not any(p.startswith("img/full/") for p in pre), f"預快取 {len(pre)} 個檔都存在、不含大圖")
ok(sum(p.startswith("img/thumb/") for p in pre) == 115, "預快取含全部 115 張縮圖")
ok('k.startsWith("wm-")' in sw and "url.origin !== location.origin" in sw, "sw 只刪 wm- 舊快取、只處理同源請求")
html = open(os.path.join(WEB, "index.html"), encoding="utf-8").read()
ok('name="robots" content="noindex' in html, "試玩期 noindex 仍在")
ok('rel="manifest"' in html and "apple-touch-icon" in html, "index.html 連結 manifest 與 apple-touch-icon")

print(("待辦 %d 項（部署前須完成）" % len(todo)) if todo else "")
sys.exit(1 if fails else 0)
