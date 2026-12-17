"""手繪介面素材、首頁主視覺、證書底圖 → web/img/ui/（BE 對話；驗圖報告_介面素材_v1）：python3 -I tools/make_ui.py <原檔資料夾>
原檔（使用者手上，不進 repo）：ui-paper、ui-star-full-2、ui-check、ui-cross、ui-ring、ui-rule、ui-wreath、home、cert-bg（.png）
- paper：錯位交疊淡化接縫 → 512 WebP（body 紙紋，可無縫拼接）
- star-full、check、cross：裁到內容、置中 → 160 WebP
- star-empty：沒有原檔（D-083），由 star-full 的外形描出細線空心星
- ring、rule、wreath：黑的程度轉成透明度（只留 alpha），當 CSS mask 填各階段主色
- home：1200×800 WebP；cert-bg：1600×1067 WebP"""
import hashlib, os, sys
import numpy as np
from PIL import Image, ImageFilter

SRC = {"paper": "ui-paper.png", "star": "ui-star-full-2.png", "check": "ui-check.png", "cross": "ui-cross.png",
       "ring": "ui-ring.png", "rule": "ui-rule.png", "wreath": "ui-wreath.png", "home": "home.png", "cert": "cert-bg.png"}
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "web", "img", "ui")

def crop_square(im, pad=0.04):
    a = np.array(im)[..., 3]; ys, xs = np.where(a > 8)
    half = max(xs.max() - xs.min(), ys.max() - ys.min()) / 2 * (1 + pad)
    cx, cy = (xs.max() + xs.min()) / 2, (ys.max() + ys.min()) / 2
    return im.crop((int(cx - half), int(cy - half), int(cx + half), int(cy + half)))

def paper(im):
    p = np.array(im.convert("RGB")).astype(float); h, w, _ = p.shape
    r = np.roll(np.roll(p, h // 2, 0), w // 2, 1)
    y = np.abs(np.linspace(-1, 1, h))[:, None]; x = np.abs(np.linspace(-1, 1, w))[None, :]
    wgt = np.clip((1 - np.maximum(y, x)) / 0.35, 0, 1)[..., None]
    return Image.fromarray((p * wgt + r * (1 - wgt)).astype(np.uint8)).resize((512, 512), Image.LANCZOS)

def star_empty(im):
    b = im.split()[3].point(lambda v: 255 if v > 128 else 0)
    band = np.clip(np.array(b).astype(float) - np.array(b.filter(ImageFilter.MinFilter(21))).astype(float), 0, 255)
    rng = np.random.default_rng(1)
    n = np.array(Image.fromarray((rng.random(band.shape) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3))).astype(float)
    al = band * (0.75 + 0.25 * (n - n.min()) / (n.max() - n.min()))
    al = np.array(Image.fromarray(al.astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.5))).astype(float)
    rgb = np.broadcast_to(np.array([0xB8, 0xA8, 0x8E], float), al.shape + (3,))
    return Image.fromarray(np.dstack([rgb, al]).astype(np.uint8), "RGBA")

def mask(im, size, box=None):
    if box: im = im.crop(box)
    q = np.array(im.convert("RGBA")).astype(float)
    al = (q[..., 3] / 255) * np.clip((1 - q[..., :3].mean(2) / 255) / 0.75, 0, 1)
    return Image.fromarray(np.dstack([np.zeros(q.shape[:2] + (3,)), al * 255]).astype(np.uint8), "RGBA").resize(size, Image.LANCZOS)

def main():
    if len(sys.argv) < 2: sys.exit(__doc__)
    src = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
    O = {k: Image.open(os.path.join(src, f)) for k, f in SRC.items()}
    for k, f in SRC.items():
        print(f"  {f}: md5 {hashlib.md5(open(os.path.join(src, f), 'rb').read()).hexdigest()[:12]} {O[k].size}")
    out = {
        "paper.webp": paper(O["paper"]),
        "star-full.webp": crop_square(O["star"].convert("RGBA")).resize((160, 160), Image.LANCZOS),
        "star-empty.webp": crop_square(star_empty(O["star"].convert("RGBA"))).resize((160, 160), Image.LANCZOS),
        "check.webp": crop_square(O["check"].convert("RGBA")).resize((160, 160), Image.LANCZOS),
        "cross.webp": crop_square(O["cross"].convert("RGBA")).resize((160, 160), Image.LANCZOS),
        "ring.png": mask(O["ring"], (256, 256)),
        "wreath.png": mask(O["wreath"], (512, 512)),
        "home.webp": O["home"].convert("RGB").resize((1200, 800), Image.LANCZOS),
        "cert-bg.webp": O["cert"].convert("RGB").resize((1600, 1067), Image.LANCZOS),
    }
    a = np.array(O["rule"].convert("RGBA"))[..., 3]; ys, xs = np.where(a > 20)
    out["rule.png"] = mask(O["rule"], (960, 20), (xs.min(), ys.min() - 6, xs.max() + 1, ys.max() + 7))
    for name, im in out.items():
        p = os.path.join(OUT, name)
        if name.endswith(".png"): im.save(p)
        else: im.save(p, quality=90 if im.mode == "RGBA" else (82 if name == "paper.webp" else 80))
        print(f"✔ img/ui/{name} {im.size} {os.path.getsize(p) // 1024} KB")

if __name__ == "__main__":
    main()
