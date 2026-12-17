"""（舊版遺留）只保留 load、clauses 兩個函式，供 tools/legacy/draft_s6.py、draft_s7.py 匯入使用。
原 build_level.py（AO→AR→AT→AX 各版）的全部核對規則已移到 tools/checks.py，建置改用 tools/build_data.py。
不含經文；經文一律執行時由 ChiUn.json 取出。
"""
import json, re, subprocess

EXPECT = "42614e21b17ab66eddfafc229ec3eb93751cf05d"
SPLIT = r"[，；。：！？]"


def load(path):
    h = subprocess.run(["git", "hash-object", path], capture_output=True, text=True).stdout.strip()
    assert h == EXPECT, f"blob 不符 {h}"
    book = next(b for b in json.load(open(path, encoding="utf-8"))["books"] if b["name"] == "Matthew")
    V = {}
    for c in book["chapters"]:
        for v in c["verses"]:
            V[(c["chapter"], v["verse"])] = v["text"].replace(" ", "")
    return V


def clauses(t):
    return [s for s in re.split(SPLIT, t.replace("「", "").replace("」", "")) if s]
