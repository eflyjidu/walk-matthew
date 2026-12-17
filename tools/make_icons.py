"""App 圖示（PWA）：python3 -I tools/make_icons.py
來源：web/img/full/cover-1.webp（第 1 階段封面，AI 示意圖）裁正方形，放在水彩紙底色的圓裡，外圈一道墨褐細線。
產生 web/icons/：icon-192.png、icon-512.png（一般）、maskable-512.png（可遮罩，主體在 80% 安全區內）、apple-touch-icon.png（180）。
只在封面圖或樣式改變時重跑；輸出固定（同樣的輸入產生同樣的檔）。"""
import os
from PIL import Image, ImageDraw
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "web", "img", "full", "cover-1.webp")
OUT = os.path.join(ROOT, "web", "icons")
PAPER, INK = (246, 238, 223), (122, 78, 45)   # 畫面設計規範 v0.1：水彩紙 #F6EEDF、墨褐 #7A4E2D
CROP = (360, 40, 1020, 700)                     # 1200×900 中含伯利恆之星與小城的正方形
SS = 4                                          # 先放大 4 倍畫圓再縮小（邊緣平滑）

def make(size, circle, ring=True):
    big = size * SS
    base = Image.new("RGB", (big, big), PAPER)
    d = int(big * circle); off = (big - d) // 2
    art = Image.open(SRC).convert("RGB").crop(CROP).resize((d, d), Image.LANCZOS)
    mask = Image.new("L", (d, d), 0); ImageDraw.Draw(mask).ellipse((0, 0, d - 1, d - 1), fill=255)
    base.paste(art, (off, off), mask)
    if ring:
        w = max(SS, int(big * 0.012))
        ImageDraw.Draw(base).ellipse((off, off, off + d - 1, off + d - 1), outline=INK, width=w)
    return base.resize((size, size), Image.LANCZOS)

def main():
    os.makedirs(OUT, exist_ok=True)
    for name, size, circle in (("icon-192", 192, .9), ("icon-512", 512, .9), ("maskable-512", 512, .74), ("apple-touch-icon", 180, .86)):
        make(size, circle).save(os.path.join(OUT, name + ".png"), "PNG")
        print("✔", name)

if __name__ == "__main__":
    main()
