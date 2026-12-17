"""產生金句審閱用 markdown（給使用者抽查）：python3 -I tools/maxim_review.py [輸出檔]

金句一律由程式依 content/passages.json 的指標從原文檔取出；本檔不含經文。
可選的 content/reviews/maxims_notes.json：{"changed": {關代號: [舊指標, 理由]}, "kept": {關代號: 說明}}
"""
import glob, json, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import checks  # noqa: E402

V = checks.load_bible(os.path.join(ROOT, "src", "ChiUn.json"))
P = {p["id"]: p for p in json.load(open(os.path.join(ROOT, "content", "passages.json"), encoding="utf-8"))}
S = json.load(open(os.path.join(ROOT, "content", "stages.json"), encoding="utf-8"))
np = os.path.join(ROOT, "content", "reviews", "maxims_notes.json")
N = json.load(open(np, encoding="utf-8")) if os.path.exists(np) else {"changed": {}, "kept": {}}
out = []
for st in S:
    out.append(f"\n## 第 {st['n']} 階段・{st['name']}\n\n| 關 | 關名 | 出處 | 金句（程式取出） | 字數 | 備註 |\n|---|---|---|---|---|---|")
    for path in sorted(glob.glob(os.path.join(ROOT, "content", "items", f"p0{st['n']}-*.json"))):
        D = json.load(open(path, encoding="utf-8")); pid = D["passage"]["id"]; m = P[pid]["maxim"]
        t = checks.maxim_text(V, m)
        note = ""
        if pid in N["changed"]:
            note = f"審核後改（原 {N['changed'][pid][0][0]}:{N['changed'][pid][0][1]}）：{N['changed'][pid][1]}"
        elif pid in N["kept"]:
            note = "保留，請看：" + N["kept"][pid]
        out.append(f"| {pid} | {D['passage']['title']} | {m[0]}:{m[1]} | 「{t}」 | {len(t)} | {note} |")
text = "\n".join(out) + "\n"
if len(sys.argv) > 1:
    open(sys.argv[1], "w", encoding="utf-8").write(text)
else:
    print(text)
