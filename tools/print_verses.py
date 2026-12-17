"""印出各關出題範圍的經文，每節依金句指標的切句方式編號（給挑選金句用）。

用法：python3 -I tools/print_verses.py [關代號 …]（例：p01-01 p02-04；不給則全部）
金句指標 [章,節,起,迄] 的「起」「迄」就是這裡每句前的編號。本檔不含經文。
"""
import glob, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import checks  # noqa: E402

V = checks.load_bible(os.path.join(ROOT, "src", "ChiUn.json"))
want = set(sys.argv[1:])
for path in sorted(glob.glob(os.path.join(ROOT, "content", "items", "p*.json"))):
    D = json.load(open(path, encoding="utf-8"))
    P = D["passage"]
    if want and P["id"] not in want:
        continue
    ers = D.get("exam_ranges") or [D.get("exam_range", P["range"])]
    print(f'=== {P["id"]} {P["title"]}（{checks.fmt_range(P["range"])}；出題範圍 {checks.fmt_ranges(ers)}）')
    for k in sorted(V):
        if not checks.inrange(P["range"], *k):
            continue
        ok = any(checks.inrange(e, *k) for e in ers) and not any(checks.inrange(r, *k) for r in checks.MAXIM_AVOID)
        sg = checks.maxim_segs(V[k])
        mark = "" if ok else "  ✗"
        print(f"{k[0]}:{k[1]}{mark} " + " ".join(f"[{i}]{s}" for i, s in enumerate(sg)))
