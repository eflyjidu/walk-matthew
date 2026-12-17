"""原檔 → 網頁用 WebP（架構提案 §7；圖片設計規範 v0.6 第七節；D-030）
用法：python3 -I tools/make_images.py [原檔資料夾]（預設 assets/originals/，不進公開 repo）
- 依 content/images.json：採用檔（以 MD5 核對）→ 標準檔名
- 寬 1535（對話附圖）：右邊複製最後一欄補成 1536
- 4:3 大圖：置中裁 1365×1024 → 1200×900（web/img/full/）
- 1:1 縮圖：從 crop_x 起裁 1024×1024 → 480×480（web/img/thumb/）
任何一張找不到、MD5 不符或尺寸不對就中止。"""
import hashlib, json, os, sys
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "assets", "originals")
OUT = os.path.join(ROOT, "web", "img")
FULL, THUMB, Q_FULL, Q_THUMB = (1200, 900), 480, 70, 76

def main():
    lst = json.load(open(os.path.join(ROOT, "content", "images.json"), encoding="utf-8"))
    os.makedirs(os.path.join(OUT, "full"), exist_ok=True); os.makedirs(os.path.join(OUT, "thumb"), exist_ok=True)
    errs, total = [], 0
    for im in lst["images"]:
        p = os.path.join(SRC, im["file"])
        if not os.path.exists(p): errs.append(f"{im['name']}：找不到 {im['file']}"); continue
        md5 = hashlib.md5(open(p, "rb").read()).hexdigest()
        if not md5.startswith(im["md5"]): errs.append(f"{im['name']}：MD5 {md5[:12]} ≠ {im['md5']}"); continue
        a = Image.open(p).convert("RGB")
        if a.size == (1535, 1024) and im.get("pad"):
            b = Image.new("RGB", (1536, 1024)); b.paste(a, (0, 0)); b.paste(a.crop((1534, 0, 1535, 1024)), (1535, 0)); a = b
        if a.size != (1536, 1024): errs.append(f"{im['name']}：尺寸 {a.size}"); continue
        x4 = (1536 - 1365) // 2
        a.crop((x4, 0, x4 + 1365, 1024)).resize(FULL, Image.LANCZOS).save(os.path.join(OUT, "full", im["name"] + ".webp"), "WEBP", quality=Q_FULL, method=6)
        x1 = max(0, min(512, im.get("crop_x", 256)))
        a.crop((x1, 0, x1 + 1024, 1024)).resize((THUMB, THUMB), Image.LANCZOS).save(os.path.join(OUT, "thumb", im["name"] + ".webp"), "WEBP", quality=Q_THUMB, method=6)
        total += os.path.getsize(os.path.join(OUT, "full", im["name"] + ".webp")) + os.path.getsize(os.path.join(OUT, "thumb", im["name"] + ".webp"))
    if errs: print("\n".join(errs)); sys.exit(1)
    print(f"完成：{len(lst['images'])} 張 → web/img/full、web/img/thumb（共 {total / 1e6:.1f} MB）")

if __name__ == "__main__": main()
