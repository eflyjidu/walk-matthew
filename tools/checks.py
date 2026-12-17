"""與主同行・馬太福音　核對規則（由 build_level.py 的 AR／AT／AX 版拆出，每種 kind 一個檢查函式）。

本檔不含經文。經文一律在執行時由 src/ChiUn.json（scrollmapper 59b18c5，git blob 42614e21…）取出。
每個 check_<kind>(it, lv) 做兩件事：
  1. 依原規則核對（不通過時用 lv.need 記錄錯誤，整個建置之後會中止）
  2. 回傳網頁要用的資料 dict：show（題目引用的經文片段）、opts（選項，正解固定放第一個）等
"""
import json, os, re, subprocess

EXPECT = "42614e21b17ab66eddfafc229ec3eb93751cf05d"
SPLIT = r"[，；。：！？]"


# ---------- 原文檔 ----------
def blob(path):
    return subprocess.run(["git", "hash-object", path], capture_output=True, text=True).stdout.strip()


def load_bible(path):
    """核對 blob，回傳 {(章,節): 經文（去空白）}，只取馬太福音。"""
    h = blob(path)
    if h != EXPECT:
        raise SystemExit(f"原文檔 blob 不符：{h}（應為 {EXPECT}）")
    book = next(b for b in json.load(open(path, encoding="utf-8"))["books"] if b["name"] == "Matthew")
    V = {}
    for c in book["chapters"]:
        for v in c["verses"]:
            V[(c["chapter"], v["verse"])] = v["text"].replace(" ", "")
    return V


def all_text(path):
    """整本 ChiUn 的經文（去空白）接成一個字串，給 D-002 檢查用。"""
    data = json.load(open(path, encoding="utf-8"))
    return "".join(v["text"].replace(" ", "") for b in data["books"] for c in b["chapters"] for v in c["verses"])


# ---------- 共用小工具（與 build_level.py 相同） ----------
def clauses(t):
    return [s for s in re.split(SPLIT, t.replace("「", "").replace("」", "")) if s]


def quote(t):
    m = re.search(r"「(.+?)」", t)
    if m:
        return m.group(1)
    return t.split("「", 1)[1] if "「" in t else None


def clean(t):
    """D1：略去和合本括號譯註。"""
    return re.sub(r"（[^）]*）", "", t)


def inrange(r, ch, v):
    return (r[0], r[1]) <= (ch, v) <= (r[2], r[3])


def fmt_range(r):
    return f"{r[0]}:{r[1]}–{r[3]}" if r[0] == r[2] else f"{r[0]}:{r[1]}–{r[2]}:{r[3]}"


def fmt_ranges(ers):
    return "、".join(f"{e[0]}:{e[1]}" if e[0] == e[2] and e[1] == e[3] else fmt_range(e) for e in ers)


def load_stories(base, upto):
    S = {}
    for s in range(1, upto + 1):
        S.update(json.load(open(os.path.join(base, f"s{s}.json"), encoding="utf-8")))
    return S


# ---------- 一關的核對環境 ----------
class Level:
    def __init__(self, V, allt, D, S):
        self.V, self.allt, self.D, self.S = V, allt, D, S
        self.P = D["passage"]
        self.ERS = D.get("exam_ranges") or [D.get("exam_range", self.P["range"])]
        self.errs = []

    def need(self, cond, msg, it):
        if not cond:
            self.errs.append(f'{it["id"]}: {msg}')
        return cond

    def own(self, it, *refs):
        """出處須在出題範圍內（exam_ranges；未給時為整段），allow_out 可列例外。"""
        ok = [tuple(x) for x in it.get("allow_out", [])]
        for r in refs:
            r = tuple(r)
            self.need(any(inrange(e, *r) for e in self.ERS) or r in ok, f"出處 {r[0]}:{r[1]} 不在出題範圍", it)

    def trap_in_passage(self, it, words, msg):
        tc, tv = it["trap_ref"]
        ws = [words] if isinstance(words, str) else words
        self.need(all(w in self.V[(tc, tv)] for w in ws) and inrange(self.P["range"], tc, tv), msg, it)


def S(text, ref=None):
    """經文片段（網頁以經文樣式顯示）。"""
    return {"t": text, "s": 1, **({"r": ref} if ref else {})}


def E(text):
    """編者文字。"""
    return {"t": text}


# ---------- 各題型 ----------
def check_story_pick(it, lv):
    V, c, v, i = lv.V, *it["clip"]
    lv.own(it, (c, v))
    cl = clauses(V[(c, v)])
    lv.need(i < len(cl), "片段序號超出", it)
    clip = cl[i] if i < len(cl) else ""
    lv.need(lv.allt.count(clip) == 1, f"片段不唯一：出現 {lv.allt.count(clip)} 次", it)
    lv.need(len(clip) >= 4, "片段太短", it)
    lv.need(it["ans"] in lv.S and inrange(lv.S[it["ans"]], c, v), "正解故事不含片段所在節", it)
    for d in it["dis"]:
        lv.need(d in lv.S, f"干擾故事 {d} 不在已解鎖故事表", it)
        lv.need(d in lv.S and not inrange(lv.S[d], c, v), f"干擾故事 {d} 含片段節", it)
    return dict(show=S(clip, f"{c}:{v}"), opts=[E(it["ans"])] + [E(d) for d in it["dis"]], ref=f"{c}:{v}")


def check_order(it, lv):
    st = it["stories"]
    for s in st:
        lv.need(s in lv.S, f"故事 {s} 不在已解鎖故事表", it)
    starts = [tuple(lv.S[s][:2]) for s in st if s in lv.S]
    chs = [s[0] for s in starts]
    lv.need(len(set(chs)) == len(chs) == len(st), "故事起始章相同", it)
    order = [s for _, s in sorted(zip(starts, st))]
    ref = "、".join(f"{s}（{lv.S[s][0]}:{lv.S[s][1]} 起）" for s in st if s in lv.S)
    if it["type"] == "2":
        lv.need(len(st) == 2, "題型 2 須兩個故事", it)
        first = order[0] if order else ""
        return dict(opts=[E(first)] + [E(s) for s in st if s != first], ref=ref)
    lv.need(len(st) == 3, "題型 4 須三個故事", it)
    return dict(seq=[E(s) for s in order], ref=ref)


def check_cloze(it, lv):
    c, v = it["ref"]
    t = lv.V[(c, v)]
    lv.own(it, (c, v))
    lv.need(t.count(it["ans"]) == 1, "挖空詞在該節不是剛好一次", it)
    for d in it["dis"]:
        lv.need(d not in t, f"干擾詞 {d} 出現在該節", it)
    if "trap" in it:
        lv.trap_in_passage(it, it["trap"], "陷阱詞不在本段標註節")
    body = clean(t).replace(it["ans"], "＿＿", 1).replace("「", "『").replace("」", "』")
    if body.count("『") != body.count("』"):
        body = body.replace("『", "").replace("』", "")
    return dict(show=S(body, f"{c}:{v}"), opts=[E(it["ans"])] + [E(d) for d in it["dis"]], ref=f"{c}:{v}")


def check_maxim(it, lv):
    V, (c, v) = lv.V, it["ref"]
    lv.own(it, (c, v))
    q = clean(quote(V[(c, v)]) or V[(c, v)])
    if "cut_after" in it:
        lv.need(it["cut_after"] in q, "cut_after 不在該節", it)
        q = q.split(it["cut_after"], 1)[-1]
    sep = it.get("sep", "，")
    front, _, back = q.partition(sep)
    lv.need(bool(back), "上半句後沒有標點可切", it)
    ans = re.split(r"[，；。！？]", back)[0]
    dis, drefs = [], []
    for dr in it["dis_refs"]:
        dc, dv = dr[0], dr[1]
        ds = dr[2] if len(dr) > 2 else "，"
        dq = clean(quote(V[(dc, dv)]) or V[(dc, dv)])
        lv.need(ds in dq, f"{dc}:{dv} 沒有標點可切", it)
        d = re.split(r"[，；。！？]", dq.partition(ds)[2])[0]
        lv.need(bool(d) and d != ans and d not in V[(c, v)], f"{dc}:{dv} 干擾項無效", it)
        lv.need(not inrange(lv.P["range"], dc, dv), f"干擾 {dc}:{dv} 在本段內", it)
        dis.append(S(d, f"{dc}:{dv}"))
        drefs.append(f"{dc}:{dv}")
    lv.need(len(set([ans] + [x["t"] for x in dis])) == 4, "選項重複", it)
    return dict(show=S(f"{front}{sep}＿＿", f"{c}:{v}"), opts=[S(ans, f"{c}:{v}")] + dis,
                ref=f"{c}:{v}（干擾項出處：" + "、".join(drefs) + "）")


def check_number(it, lv):
    c, v = it["ref"]
    t = lv.V[(c, v)]
    lv.own(it, (c, v))
    lv.need(it["ans"] in t, "正解數字不在該節", it)
    for d in it["dis"]:
        lv.need(d not in t, f"干擾數字 {d} 在該節", it)
    return dict(opts=[E(it["ans"])] + [E(d) for d in it["dis"]], ref=f"{c}:{v}")


def check_who_to(it, lv):
    V, (c, v) = lv.V, it["quote"]
    lv.own(it, (c, v), *it["ans_refs"])
    q = quote(V[(c, v)])
    lv.need(q is not None, "該節沒有引號話語", it)
    ctx = "".join(V[tuple(r)] for r in it["ans_refs"])
    for n in it["ans"]:
        lv.need(n in ctx, f"聽者 {n} 不在上下文", it)
    for grp in it["dis"]:
        lv.need(set(grp) != set(it["ans"]), "干擾組與正解相同", it)
        lv.need(not (set(grp) & set(it["ans"])), f"干擾組 {grp} 含正解人物（D-045）", it)
    if "trap" in it:
        lv.trap_in_passage(it, it["trap"], "陷阱人名不在本段標註節")
    return dict(show=S(clean(q or ""), f"{c}:{v}"),
                opts=[E(it.get("ans_label", "、".join(it["ans"])))] + [E("、".join(g)) for g in it["dis"]],
                ref=f"{c}:{v}（聽者見 " + "、".join(f"{a}:{b}" for a, b in it["ans_refs"]) + "）")


def check_said_what(it, lv):
    V = lv.V

    def sq(r):
        t = V[tuple(r)]
        return clean(quote(t) or t).rstrip("。！")
    lv.own(it, it["ans_ref"])
    ans = sq(it["ans_ref"])
    dis = [sq(r) for r in it["dis_refs"]]
    lv.need(len(set([ans] + dis)) == 4, "選項重複", it)
    for r in it["dis_refs"]:
        lv.need(not inrange(lv.P["range"], *r), f"干擾 {r} 在本段內", it)
    a = it["ans_ref"]
    return dict(opts=[S(ans, f"{a[0]}:{a[1]}")] + [S(d, f"{r[0]}:{r[1]}") for d, r in zip(dis, it["dis_refs"])],
                ref=f"{a[0]}:{a[1]}（干擾項出處：" + "、".join(f"{x}:{y}" for x, y in it["dis_refs"]) + "）")


def check_who_said(it, lv):
    V, (c, v) = lv.V, it["quote"]
    t = V[(c, v)]
    lv.own(it, (c, v))
    q = quote(t) or t.lstrip("「")
    before = t.split("「")[0] + (V.get((c, v - 1), "") if "「" not in t or t.index("「") == 0 else "")
    lv.need(it["ans"] in before, f"說話者 {it['ans']} 不在引號前（本節或前一節）", it)
    for d in it["dis"]:
        lv.need(d != it["ans"], "干擾項等於正解", it)
    if "trap" in it:
        lv.trap_in_passage(it, it["trap"], "陷阱人名不在本段標註節")
    return dict(show=S(clean(q), f"{c}:{v}"), opts=[E(it.get("ans_label", it["ans"]))] + [E(d) for d in it["dis"]],
                ref=f"{c}:{v}")


def check_word(it, lv):
    V, (c, v) = lv.V, it["ref"]
    refs = [(c, v)] + [tuple(r) for r in it.get("also", [])]
    lv.own(it, *refs)
    A = it["ans"] if isinstance(it["ans"], list) else [it["ans"]]
    if len(A) == 1:
        for r in refs:
            lv.need(A[0] in V[r], f"正解 {A[0]} 不在 {r[0]}:{r[1]}", it)
    else:
        for a in A:
            lv.need(any(a in V[r] for r in refs), f"正解 {a} 不在標註節", it)
    for d in it["dis"]:
        if isinstance(d, list):
            lv.need(set(d) != set(A), f"干擾組 {d} 與正解相同", it)
            for x in d:  # D-045：干擾組每個詞都要錯（陷阱詞例外，須在本段他節）
                lv.need(x not in A and (x == it.get("trap") or all(x not in V[r] for r in refs)),
                        f"干擾組 {d} 的「{x}」不是錯的（D-045）", it)
        else:
            lv.need(all(d not in V[r] for r in refs), f"干擾項 {d} 在標註節", it)
    if "trap" in it:
        lv.trap_in_passage(it, it["trap"], "陷阱詞不在本段標註節")
    return dict(opts=[E(it.get("ans_label", "、".join(A)))] + [E("、".join(d) if isinstance(d, list) else d) for d in it["dis"]],
                ref="、".join(f"{a}:{b}" for a, b in refs))


def check_match(it, lv):
    V, pairs = lv.V, []
    for names, act, (c, v) in it["pairs"]:
        lv.own(it, (c, v))
        lv.need(act in V[(c, v)], f"「{act}」不在 {c}:{v}", it)
        lv.need(all(n in V[(c, v)] for n in names), f"人名不在 {c}:{v}", it)
        pairs.append({"l": E("、".join(names)), "r": S(act, f"{c}:{v}")})
    lv.need(len(set(p["r"]["t"] for p in pairs)) == len(pairs), "配對右欄重複", it)
    lv.need(len(set(p["l"]["t"] for p in pairs)) == len(pairs), "配對左欄重複", it)
    return dict(pairs=pairs, ref="、".join(dict.fromkeys(f"{c}:{v}" for _, _, (c, v) in it["pairs"])))


KINDS = {
    "story_pick": check_story_pick, "order": check_order, "cloze": check_cloze, "maxim": check_maxim,
    "number": check_number, "who_to": check_who_to, "said_what": check_said_what, "who_said": check_who_said,
    "word": check_word, "match": check_match,
}
CHOICE = ("story_pick", "cloze", "maxim", "number", "who_to", "said_what", "who_said", "word")


def groups(it):
    g = it.get("excl", [])
    return set(g if isinstance(g, list) else [g])


def check_level(V, allt, D, S_):
    """核對一關，回傳 (網頁題目清單, 錯誤, 洩漏提醒)。"""
    lv = Level(V, allt, D, S_)
    out, answers = [], []
    for it in D["items"]:
        k = it["kind"]
        if k not in KINDS:
            lv.errs.append(f'{it["id"]}: 未知 kind')
            continue
        try:
            r = KINDS[k](it, lv)
        except (KeyError, IndexError, TypeError) as e:
            lv.errs.append(f'{it["id"]}: 資料格式錯誤 {e!r}')
            continue
        if k in CHOICE or (k == "order" and it["type"] == "2"):
            lv.need(len(r["opts"]) == 4 or (k == "order" and len(r["opts"]) == 2), "選項數目不對", it)
        if k in CHOICE:
            vis = it["q"] + (r["show"]["t"] if "show" in r else "") + "".join(o["t"] for o in r["opts"][1:]) + it.get("note", "")
            answers.append((it, r["opts"][0]["t"], vis))
        else:
            parts = [o["t"] for o in r.get("opts", r.get("seq", []))] + [p["l"]["t"] + p["r"]["t"] for p in r.get("pairs", [])]
            answers.append((it, None, it["q"] + "".join(parts) + it.get("note", "")))
        w = dict(id=it["id"], type=it["type"], kind=k, q=it["q"], ref=r["ref"])
        for key in ("show", "opts", "seq", "pairs"):
            if key in r:
                w[key] = r[key]
        if "note" in it:
            w["note"] = it["note"]
        if "trap" in it:
            w["trap"] = 1
        if groups(it):
            w["excl"] = sorted(groups(it))
        out.append(w)
    ids = [it["id"] for it in D["items"]]
    if len(set(ids)) != len(ids):
        lv.errs.append("題號重複")
    leaks = []
    for a, ans, _ in answers:  # D6 洩漏提醒（人工判斷，不中止）
        if not ans:
            continue
        parts = [x for x in ans.split("、") if len(x) >= 2] or ([ans] if len(ans) >= 2 else [])
        for b, _, vis in answers:
            if a is b or groups(a) & groups(b):
                continue
            hit = [x for x in parts if x in vis]
            if hit and len(hit) == len(parts):
                leaks.append(f"{b['id']} 的文字含 {a['id']} 的答案「{ans}」")
    return out, lv.errs, leaks


# ---------- 抽題（與 web/js/game.js 的規則相同；建置時用來證明每關抽得出 5 題） ----------
def can_draw(items, n=5, max_trap=2):
    """是否存在 n 題：互斥組不重疊、陷阱題不超過 max_trap（T3：簡單版不超過一半）。回溯搜尋。"""
    items = sorted(items, key=lambda w: len(w.get("excl", [])))

    def go(i, chosen, used, traps):
        if len(chosen) == n:
            return True
        if i == len(items) or len(chosen) + (len(items) - i) < n:
            return False
        w = items[i]
        g = set(w.get("excl", []))
        t = w.get("trap", 0)
        if not (g & used) and traps + t <= max_trap and go(i + 1, chosen + [w], used | g, traps + t):
            return True
        return go(i + 1, chosen, used, traps)
    return go(0, [], set(), 0)


# ---------- D-002：網頁程式碼不得含經文 ----------
CJK = re.compile(r"[\u3400-\u9fff\uf900-\ufaff]{8,}")


def d002_scan(paths, bible_text, n=8):
    """回傳 [(檔名, 字串)]：程式碼中連續 n 字以上與 ChiUn 相同的片段。"""
    hits = []
    for p in paths:
        src = open(p, encoding="utf-8").read()
        for m in CJK.finditer(src):
            s = m.group(0)
            for i in range(len(s) - n + 1):
                if s[i:i + n] in bible_text:
                    hits.append((p, s[i:i + n]))
                    break
    return hits


# ---------- 金句指標（第 4 期書籤卡；BB） ----------
# 指標 [章, 節, 起, 迄]：該節（略去括號譯註）依標點切成的第「起」～「迄」句（從 0 起算，迄含；引號不算切點）。
# 取出時保留句間標點；結尾若是逗號類標點就去掉，句號、驚嘆號、問號保留。
# 引號：切出來沒有配對的「」『』去掉；整句外層若剛好是一對「」也去掉（網頁外面會再加「」）；
#       （原文是『』時同理）；剩下成對的內層「」改成『』（引號裡再有引號的排法），經文字句一字不改。
MAXIM_SEG = r"[^，；。：！？]+[，；。：！？]?[」』]*"
MAXIM_MAX = 48  # 書籤卡版面上限（字，含標點）
# 兒童適合度（D-048、D-054②③、D-058②）：這些節不作金句；出題範圍外的節（D-033、D-049、D-054①④、D-058①③、T5）也不可
MAXIM_AVOID = [(14, 8, 14, 11), (21, 35, 21, 39), (21, 44, 21, 44), (22, 6, 22, 7), (22, 13, 22, 13),
               (23, 34, 23, 35), (24, 51, 24, 51), (25, 30, 25, 30), (25, 41, 25, 41), (25, 46, 25, 46),
               (26, 51, 26, 51), (26, 67, 26, 68), (27, 26, 27, 26), (27, 29, 27, 30), (27, 34, 27, 35),
               (27, 48, 27, 48), (27, 52, 27, 53)]
MAXIM_WORDS = ["娼妓"]


def maxim_segs(t):
    return re.findall(MAXIM_SEG, clean(t))


def _balance_quotes(s):
    """去掉沒有配對的引號（「」與『』各自配對）。"""
    keep = [True] * len(s)
    for o, c in ("「」", "『』"):
        st = []
        for i, ch in enumerate(s):
            if ch == o:
                st.append(i)
            elif ch == c:
                if st:
                    st.pop()
                else:
                    keep[i] = False
        for i in st:
            keep[i] = False
    return "".join(ch for ch, k in zip(s, keep) if k)


def maxim_text(V, m):
    c, v, a, b = m
    sg = maxim_segs(V[(c, v)])
    s = _balance_quotes("".join(sg[a:b + 1]).rstrip("，；："))
    for o, c in ("「」", "『』"):
        if s.startswith(o) and s.endswith(c) and _balance_quotes(s[1:-1]) == s[1:-1]:
            s = s[1:-1]
    return s.replace("「", "『").replace("」", "』")


def check_maxim_ptr(V, D, m):
    """回傳 (錯誤清單, 金句文字)。D 為題目檔（含 passage、exam_range(s)）。"""
    errs = []
    P = D["passage"]
    ers = D.get("exam_ranges") or [D.get("exam_range", P["range"])]
    if not (isinstance(m, list) and len(m) == 4 and all(isinstance(x, int) for x in m)):
        return [f'{P["id"]}: 金句指標格式應為 [章,節,起,迄]'], ""
    c, v, a, b = m
    if (c, v) not in V:
        return [f'{P["id"]}: 金句 {c}:{v} 不存在'], ""
    sg = maxim_segs(V[(c, v)])
    if not (0 <= a <= b < len(sg)):
        return [f'{P["id"]}: 金句句序 {a}～{b} 超出（該節 {len(sg)} 句）'], ""
    t = maxim_text(V, m)
    nq = lambda x: re.sub(r"[「」『』]", "", x)
    if nq(t) not in nq(clean(V[(c, v)])):
        errs.append(f'{P["id"]}: 金句取出結果與原文不連續')
    if not any(inrange(e, c, v) for e in ers):
        errs.append(f'{P["id"]}: 金句 {c}:{v} 不在出題範圍')
    if any(inrange(r, c, v) for r in MAXIM_AVOID):
        errs.append(f'{P["id"]}: 金句 {c}:{v} 屬兒童適合度不採用的節')
    if any(w in t for w in MAXIM_WORDS):
        errs.append(f'{P["id"]}: 金句含不用的詞')
    if len(t) > MAXIM_MAX:
        errs.append(f'{P["id"]}: 金句 {len(t)} 字，超過 {MAXIM_MAX}')
    if len(t) < 6:
        errs.append(f'{P["id"]}: 金句太短')
    return errs, t
