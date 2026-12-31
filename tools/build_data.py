"""與主同行・馬太福音　建置題庫資料：content/ ＋ src/ChiUn.json → web/data/*.json

用法（在 repo 根目錄）：python3 -I tools/build_data.py [--quiet] [--leaks] [--maxims]
步驟：核對原文檔 blob → 讀 content/stages.json、stories/、items/ → 依指標取經文 → 用 tools/checks.py 逐題核對
     → 全書核對（關數、題數、題號唯一、故事表首尾連續、每關抽得出 5 題）→ 寫出 web/data/
任何一題不過就整個中止，不寫出任何檔案。本檔不含經文。
"""
import glob, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import checks  # noqa: E402

SRC = os.path.join(ROOT, "src", "ChiUn.json")
CONTENT = os.path.join(ROOT, "content")
OUT = os.path.join(ROOT, "web", "data")
# 產品規格 v1.3 第 4、10 節：各階段關數與題數（BA：D-066 補 5 題，第 1、5、6 階段各 +2／+1／+2）
EXPECT = {1: (10, 117), 2: (10, 118), 3: (15, 164), 4: (12, 146), 5: (16, 185), 6: (26, 295), 7: (19, 228)}


def jload(p):
    return json.load(open(p, encoding="utf-8"))


def main(quiet=False):
    V = checks.load_bible(SRC)
    allt = "".join(V[k] for k in sorted(V))
    stages = jload(os.path.join(CONTENT, "stages.json"))
    passages = {p["id"]: p for p in jload(os.path.join(CONTENT, "passages.json"))}
    errs, leaks, data, seen, short, maxims = [], [], {}, {}, [], {}

    # 故事表：每階段首尾連續、無缺漏重疊；全書名稱不重複
    allnames = {}
    for st in stages:
        n = st["n"]
        S_n = jload(os.path.join(CONTENT, "stories", f"s{n}.json"))
        ch0, ch1 = st["chapters"]
        seq = [k for k in sorted(V) if ch0 <= k[0] <= ch1]
        cov = [k for r in S_n.values() for k in sorted(V) if checks.inrange(r, *k)]
        if cov != seq:
            errs.append(f"第 {n} 階段故事表沒有首尾連續（{ch0}–{ch1} 章）")
        for name in S_n:
            if name in allnames:
                errs.append(f"故事名稱重複：{name}（第 {allnames[name]}、{n} 階段）")
            allnames[name] = n

    for path in sorted(glob.glob(os.path.join(CONTENT, "items", "p*.json"))):
        D = jload(path)
        P = D["passage"]
        n = D.get("stage", 1)
        S_ = checks.load_stories(os.path.join(CONTENT, "stories"), n)
        if S_.get(P["title"]) != P["range"]:
            errs.append(f'{P["id"]}: 關名或範圍與故事表不符')
        items, e, lk = checks.check_level(V, allt, D, S_)
        errs += e
        leaks += lk
        for w in items:
            if w["id"] in seen:
                errs.append(f'{w["id"]}: 題號與 {seen[w["id"]]} 重複')
            seen[w["id"]] = P["id"]
        if not checks.can_draw(items):
            short.append(P["id"])
        ers = D.get("exam_ranges") or [D.get("exam_range", P["range"])]
        extra = passages.get(P["id"], {})
        lvl = dict(id=P["id"], n=D["level"], title=P["title"], range=checks.fmt_range(P["range"]),
                   verses=[[c, v, V[(c, v)]] for (c, v) in sorted(V) if checks.inrange(P["range"], c, v)],
                   items=items)
        if ers != [P["range"]]:
            lvl["exam"] = checks.fmt_ranges(ers)
        for k in ("blurb", "image", "crop"):
            if extra.get(k) is not None:
                lvl[k] = extra[k]
        # 金句（第 4 期書籤卡）：指標 [章,節,起,迄] → 程式取出經文並核對（checks.check_maxim_ptr）
        if extra.get("maxim") is None:
            errs.append(f'{P["id"]}: 缺金句指標')
        else:
            me, mt = checks.check_maxim_ptr(V, D, extra["maxim"])
            errs += me
            if mt:
                if mt in maxims:
                    errs.append(f'{P["id"]}: 金句與 {maxims[mt]} 相同')
                maxims[mt] = P["id"]
                c_, v_ = extra["maxim"][:2]
                lvl["maxim"] = {"t": mt, "r": f"{c_}:{v_}"}
        data.setdefault(n, []).append(lvl)

    for n, (nl, ni) in EXPECT.items():
        lv = data.get(n, [])
        got = (len(lv), sum(len(x["items"]) for x in lv))
        if got != (nl, ni):
            errs.append(f"第 {n} 階段應為 {nl} 關 {ni} 題，實得 {got[0]} 關 {got[1]} 題")
    for pid in passages:
        if not any(l["id"] == pid for lv in data.values() for l in lv):
            errs.append(f"passages.json 的 {pid} 沒有題目檔")

    if leaks and not quiet:
        print(f"洩漏提醒（人工判斷，不中止）共 {len(leaks)} 則；用 --leaks 列出")
    if short:
        print(f"抽題提醒（待決，不中止）：{len(short)} 關依互斥組抽不滿 5 題：" + "、".join(short))
    if "--maxims" in sys.argv:
        for mt, pid in maxims.items():
            print(pid, mt)
    if "--leaks" in sys.argv:
        print("\n".join(leaks))
    if errs:
        print("核對失敗：\n" + "\n".join(errs))
        sys.exit(1)

    os.makedirs(OUT, exist_ok=True)
    index = []
    for st in stages:
        n = st["n"]
        lv = sorted(data[n], key=lambda x: x["n"])
        doc = dict(stage=n, name=st["name"], title=st["title"], color=st["color"], levels=lv)
        with open(os.path.join(OUT, f"stage{n}.json"), "w", encoding="utf-8") as f:
            json.dump(doc, f, ensure_ascii=False, separators=(",", ":"))
        index.append(dict(n=n, name=st["name"], title=st["title"], color=st["color"], chapters=st["chapters"],
                          cover=st.get("cover"), levels=[dict(id=l["id"], n=l["n"], title=l["title"], range=l["range"],
                                                               count=len(l["items"]), ml=len(l["maxim"]["t"])) for l in lv]))
    with open(os.path.join(OUT, "index.json"), "w", encoding="utf-8") as f:
        json.dump(dict(game="wm", source="ChiUn 59b18c5 " + checks.EXPECT[:8], stages=index), f,
                  ensure_ascii=False, separators=(",", ":"))
    total = sum(len(l["items"]) for lv in data.values() for l in lv)
    print(f"全部核對通過：{sum(len(v) for v in data.values())} 關、{total} 題 → web/data/")


if __name__ == "__main__":
    main(quiet="--quiet" in sys.argv)
