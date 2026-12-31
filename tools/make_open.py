"""開場素材（D-106～D-111）→ web/img/open/：python3 -I tools/make_open.py <背景資料夾> <教育部隸書.ttf> <NotoSerifCJK-Medium.ttc>
背景資料夾：open-a-wide、open-a-tall、open-b-wide、open-b-tall、open-b-phone（.webp，已調色的成品；原圖在使用者手上，不進 repo）
- 金句、出處、關名一律從 web/data/stageN.json 讀出（build_data.py 已由原文檔取出並核對）；本檔不含經文（D-002）
- 隸書只用來把字「畫成圖片」，字型檔不進 repo、不上網頁（教育部隸書 CC BY-ND 3.0 TW）；隸書缺的字用思源宋體 TC
- 每關一張 pSS-NN.webp（740×1250）：上 1100 是右頁（階段＋金句＋出處），下 150 是左頁的關名；無失真 WebP
先跑 build_data.py，跑完本檔再跑 build_web.py。"""
import hashlib, json, os, shutil, sys
import numpy as np
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFilter, ImageFont
if len(sys.argv) < 4: sys.exit(__doc__)
SRC, LI, SERIF = sys.argv[1:4]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB = os.path.join(ROOT, "web"); OUT = os.path.join(WEB, "img", "open")
W, H, HT = 740, 1100, 150
INK, REF = (52, 30, 16), (110, 52, 26)
CMAP = TTFont(LI).getBestCmap(); _f = {}; missing = set()

def font(ch, size):
    li = ord(ch) in CMAP
    if not li: missing.add(ch)
    k = (li, size)
    if k not in _f: _f[k] = ImageFont.truetype(LI, size) if li else ImageFont.truetype(SERIF, int(size * .92), index=TC)
    return _f[k], 0 if li else size * .06
TC = next(i for i in range(10) if "TC" in ImageFont.truetype(SERIF, 20, index=i).getname()[0])
def width(t, size): return sum(font(c, size)[0].getlength(c) for c in t)
def draw(d, x, y, t, size, fill):
    for c in t:
        f, dy = font(c, size); d.text((x, y + dy), c, font=f, fill=fill); x += f.getlength(c)
def center(d, y, t, size, fill): draw(d, (W - width(t, size)) / 2, y, t, size, fill)

P = "，。、；：！？」』）"
def lines_of(text, size, maxw):
    out, cur = [], ""
    for ch in text:
        if not cur and out and ch in P: out[-1] += ch; continue
        if cur and width(cur + ch, size) > maxw:
            if ch in P: out.append(cur + ch); cur = ""
            else: out.append(cur); cur = ch
        else: cur += ch
    if cur: out.append(cur)
    for i in range(len(out) - 1):                       # 行尾不留上引號，移到下一行
        while out[i][-1] in "「『": out[i + 1] = out[i][-1] + out[i + 1]; out[i] = out[i][:-1]
    return out
def orphan(ls): return len(ls) > 1 and len([c for c in ls[-1] if c not in P]) < 2

def page(stage, lv, path):
    im = Image.new("RGBA", (W, H + HT), INK + (0,)); d = ImageDraw.Draw(im)
    s = int(W * .062); center(d, H * .13, f"第{'一二三四五六七'[stage - 1]}階段", s, INK + (200,))
    d.line([(W * .34, H * .22), (W * .66, H * .22)], fill=INK + (120,), width=2)
    best = None
    for size in range(int(W * .115), int(W * .055), -2):
        ls = lines_of("「" + lv["maxim"]["t"] + "」", size, W * .76)
        if len(ls) * size * 1.55 >= H * .5: continue
        if best is None: best = (size, ls)
        if not orphan(ls): best = (size, ls); break          # 最後一行不只剩一個字
        if size < best[0] * .85: break
    size, ls = best; lh = size * 1.55; y = H * .52 - len(ls) * lh / 2
    for i, t in enumerate(ls): center(d, y + i * lh, t, size, INK + (235,))
    center(d, H * .82, "馬太福音 " + lv["maxim"]["r"], int(W * .058), REF + (220,))
    ts = int(W * .08)
    while width(lv["title"], ts) > W * .92: ts -= 1
    center(d, H + 30, lv["title"], ts, INK + (215,))
    a = np.array(im); a[..., 3] = (a[..., 3].astype(int) + 8) // 17 * 17; a[a[..., 3] == 0] = 0      # 墨色只留 16 階，無失真壓縮較小
    Image.fromarray(a).save(path, lossless=True, method=6)
    return size

def gold(t, size, path, spacing):
    f = ImageFont.truetype(LI, size); w = int(sum(f.getlength(c) for c in t) + size * spacing * (len(t) - 1)) + size; h = int(size * 1.5)
    m = Image.new("L", (w, h), 0); d = ImageDraw.Draw(m); x = size / 2
    for c in t: d.text((x, size * .2), c, font=f, fill=255); x += f.getlength(c) + size * spacing
    y = np.linspace(0, 1, h)[:, None]
    g = np.stack([255 * (.98 - .1 * y), 255 * (.86 - .28 * y + .12 * np.sin(y * 9)), 255 * (.55 - .3 * y)], -1) * np.ones((1, w, 1))
    im = Image.fromarray(np.clip(g, 0, 255).astype(np.uint8)).convert("RGBA"); im.putalpha(m)
    sh = Image.new("RGBA", (w, h), (60, 30, 10, 0)); sh.putalpha(m.filter(ImageFilter.GaussianBlur(size * .06)).point(lambda v: int(v * .7)))
    o = Image.new("RGBA", (w, h + int(size * .06)), (0, 0, 0, 0)); o.paste(sh, (0, int(size * .05)), sh); o.paste(im, (0, 0), im)
    o.save(path, quality=90, method=6)
def cream(t, size, path):
    f = ImageFont.truetype(LI, size); w = int(f.getlength(t)) + size; h = int(size * 1.6)
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0)); sh = Image.new("L", (w, h), 0)
    ImageDraw.Draw(sh).text((size / 2, size * .25), t, font=f, fill=200)
    s = Image.new("RGBA", (w, h), (40, 20, 5, 0)); s.putalpha(sh.filter(ImageFilter.GaussianBlur(size * .12)))
    im.paste(s, (0, 2), s); ImageDraw.Draw(im).text((size / 2, size * .25), t, font=f, fill=(255, 246, 225, 255)); im.save(path, quality=90, method=6)

os.makedirs(OUT, exist_ok=True)
for n in ("a-wide", "a-tall", "b-wide", "b-tall", "b-phone"):
    shutil.copyfile(os.path.join(SRC, f"open-{n}.webp"), os.path.join(OUT, n + ".webp"))
gold("與主同行", 200, os.path.join(OUT, "title.webp"), .12)
gold("馬太福音", 96, os.path.join(OUT, "sub.webp"), .5)
cream("跟著主的腳步，走過馬太福音。", 88, os.path.join(OUT, "tag.webp"))
# 首頁（D-113）：隸書標題與莎草紙底
for k, t in dict(play="開始闖關", free="自由行", wrong="錯題本", coll="收藏", trip="我的旅程").items():
    f = ImageFont.truetype(LI, 96); im = Image.new("RGBA", (int(f.getlength(t)) + 16, 120), (58, 34, 16, 0))
    ImageDraw.Draw(im).text((8, 8), t, font=f, fill=(58, 34, 16, 255)); b = im.getbbox()
    im.crop((0, b[1] - 4, im.width, b[3] + 4)).save(os.path.join(OUT, f"h-{k}.webp"), lossless=True)
p = Image.open(os.path.join(SRC, "open-b-wide.webp")).convert("RGB").crop((800, 230, 1200, 730))      # 翻開圖的空白書頁，拉平亮度後鏡射拼接
a = np.asarray(p).astype(float) - np.asarray(p.filter(ImageFilter.GaussianBlur(60))).astype(float)
a = np.clip(a * .8 + np.array([243, 226, 188]), 0, 255).astype(np.uint8); a = np.concatenate([a, a[:, ::-1]], 1); a = np.concatenate([a, a[::-1]], 0)
Image.fromarray(a).save(os.path.join(OUT, "papyrus.webp"), quality=80)
n, small, marks = 0, [], {}
for s in range(1, 8):
    for lv in json.load(open(os.path.join(WEB, "data", f"stage{s}.json"), encoding="utf-8"))["levels"]:
        z = page(s, lv, os.path.join(OUT, lv["id"] + ".webp")); n += 1
        marks[lv["id"]] = hashlib.sha1("|".join((lv["title"], lv["maxim"]["t"], lv["maxim"]["r"])).encode()).hexdigest()[:12]
        if z < W * .08: small.append((lv["id"], z))
# 記號檔（不含經文）：t_data.py 用來核對書頁圖與目前的金句、關名一致；改了金句或關名要重跑本檔
json.dump(marks, open(os.path.join(ROOT, "content", "open_pages.json"), "w"), indent=0)
print(f"✔ {n} 關；隸書缺字改用思源宋體：{''.join(sorted(missing))}；字較小的關：{small}")
