"""網站建置的最後一步（架構提案 §4-3、§8）：python3 -I tools/build_web.py [--check]
- 算網頁檔案的雜湊 → 版本號（同樣的內容產生同樣的版本）
- 產生 web/js/version.js（關於頁顯示版本）與 web/sw.js（版本、預快取清單；範本 tools/sw.template.js）
- 預快取：index.html、manifest、css、js、data、img/thumb、img/ui（手繪素材，BE）、img/open（開場，CN）、icons；不含 img/full（看過才存，D-065②）
--check：只核對 web/sw.js、web/js/version.js 是否為最新，不寫檔（測試用）。先跑 build_data.py。"""
import hashlib, json, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB = os.path.join(ROOT, "web")
GEN = {"sw.js", "js/version.js"}
SHELL_DIRS = ("css", "js", "data", "img/thumb", "img/ui", "img/open", "audio", "icons")
SHELL_FILES = ("index.html", "manifest.webmanifest")

def files(sub):
    out = []
    for d, _, fs in os.walk(os.path.join(WEB, sub)):
        for f in fs:
            rel = os.path.relpath(os.path.join(d, f), WEB).replace(os.sep, "/")
            if rel not in GEN and not f.startswith("."): out.append(rel)
    return out

def digest(paths, extra=b""):
    h = hashlib.sha256(extra)
    for p in sorted(paths):
        h.update(p.encode() + b"\0" + hashlib.sha256(open(os.path.join(WEB, p), "rb").read()).digest())
    return h.hexdigest()[:12]

def build():
    shell = sorted(set(SHELL_FILES) | {p for d in SHELL_DIRS for p in files(d)})
    miss = [p for p in SHELL_FILES if not os.path.exists(os.path.join(WEB, p))]
    if miss: sys.exit(f"缺檔：{miss}")
    tpl = open(os.path.join(ROOT, "tools", "sw.template.js"), encoding="utf-8").read()
    version = digest(shell, tpl.encode())
    imgver = digest(files("img/full"))
    ver_js = f'// 由 tools/build_web.py 產生\nexport const VERSION = "{version}";\n'
    precache = sorted(shell + ["js/version.js"])
    sw = tpl.replace("%%VERSION%%", version).replace("%%IMGVER%%", imgver) \
            .replace("%%PRECACHE%%", json.dumps(precache, ensure_ascii=False, indent=0).replace("\n", ""))
    return {"sw.js": sw, "js/version.js": ver_js}, version, imgver, len(precache)

def main():
    out, version, imgver, n = build()
    if "--check" in sys.argv:
        stale = [k for k, v in out.items() if not os.path.exists(os.path.join(WEB, k)) or open(os.path.join(WEB, k), encoding="utf-8").read() != v]
        if stale: sys.exit(f"✘ 需重跑 tools/build_web.py：{stale}")
        print(f"✔ sw.js 與 version.js 為最新（版本 {version}）"); return
    for k, v in out.items():
        with open(os.path.join(WEB, k), "w", encoding="utf-8", newline="\n") as f: f.write(v)
    print(f"✔ 版本 {version}；大圖快取 wm-img-{imgver}；預快取 {n} 個檔")

if __name__ == "__main__":
    main()
