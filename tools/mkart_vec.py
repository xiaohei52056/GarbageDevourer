# -*- coding: utf-8 -*-
"""扁平矢量风素材处理：等比缩到游戏内尺寸，边缘锐化保持轮廓干净。"""
import os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = r"D:\vibe coding\垃圾吞噬者"
RAW = os.path.join(ROOT, "game", "assets", "art", "raw_vec")
OUT = os.path.join(ROOT, "game", "assets", "art", "sprites_vec")
SHOT = os.path.join(ROOT, "截图", "art")
os.makedirs(OUT, exist_ok=True)
os.makedirs(SHOT, exist_ok=True)

SPEC = {
    "player":  (58,  "吞噬者"),
    "paper":   (38,  "纸废料"),
    "plastic": (40,  "塑料瓶"),
    "metal":   (38,  "金属块"),
    "glass":   (38,  "玻璃片"),
    "brick":   (52,  "压实砖"),
    "minion":  (50,  "废料蟹"),
    "boss":    (204, "压缩机"),
}

BG = (26, 33, 43)
PAPER = (232, 223, 200)
ORANGE = (240, 130, 30)
GREY = (122, 135, 148)


def trim(im):
    a = im.split()[-1]
    bbox = a.point(lambda v: 255 if v > 8 else 0).getbbox()
    return im.crop(bbox) if bbox else im


def to_sprite(im, target):
    w, h = im.size
    s = target / max(w, h)
    nw, nh = max(1, round(w * s)), max(1, round(h * s))
    small = im.resize((nw, nh), Image.LANCZOS)
    rgb = small.convert("RGB").filter(ImageFilter.UnsharpMask(radius=1.2, percent=90, threshold=0))
    alpha = small.split()[-1].point(lambda v: 0 if v < 60 else v)
    out = rgb.convert("RGBA")
    out.putalpha(alpha)
    return out


def load(name):
    return to_sprite(trim(Image.open(os.path.join(RAW, name + ".png")).convert("RGBA")), SPEC[name][0])


def font(size):
    for p in (r"C:\Windows\Fonts\msyh.ttc", r"C:\Windows\Fonts\simhei.ttf"):
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()


sprites = {}
for k in SPEC:
    sp = load(k)
    sp.save(os.path.join(OUT, k + ".png"))
    sprites[k] = sp
    print(f"{k:8s} {sp.size[0]}x{sp.size[1]}")

# ---------- 第 1 关 1:1 合成 ----------
W, H = 1334, 750
img = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(img)
for x in range(0, W, 120):
    d.line([(x, 0), (x, H)], fill=(33, 42, 54))
for y in range(0, H, 120):
    d.line([(0, y), (W, y)], fill=(33, 42, 54))
d.rectangle([0, 0, 780, H], fill=(24, 31, 40))
d.rectangle([780, 0, 1010, H], fill=(28, 34, 42))
d.rectangle([1010, 0, W, H], fill=(34, 28, 30))
gx = 940
for y in range(60, H - 60, 46):
    d.rectangle([gx, y, gx + 8, y + 26], fill=ORANGE)
d.rectangle([560, 380, 780, 560], outline=(120, 90, 40), width=3)
d.text((580, 400), "需压砖", font=font(16), fill=(150, 110, 50))
spots = [(180, 260), (240, 470), (330, 210), (400, 520), (150, 600), (520, 250), (610, 620),
         (1080, 300), (1150, 520), (1240, 250), (1230, 620), (980, 620), (860, 200)]
kinds = ["paper", "plastic", "metal", "glass"]
for i, (x, y) in enumerate(spots):
    sp = sprites[kinds[i % 4]]
    img.paste(sp, (x - sp.size[0] // 2, y - sp.size[1] // 2), sp)
b = sprites["brick"]
img.paste(b, (660 - b.size[0] // 2, 470 - b.size[1] // 2), b)
p = sprites["player"]
img.paste(p, (300 - p.size[0] // 2, 430 - p.size[1] // 2), p)
m = sprites["minion"]
img.paste(m, (1150 - m.size[0] // 2, 400 - m.size[1] // 2), m)
bs = sprites["boss"]
img.paste(bs, (1210 - bs.size[0] // 2, 210 - bs.size[1] // 2), bs)
img.save(os.path.join(SHOT, "mock_vec.png"))
print("mock ok")

# ---------- 资产规格表 ----------
SW, SH = 1500, 640
sheet = Image.new("RGB", (SW, SH), BG)
sd = ImageDraw.Draw(sheet)
sd.rectangle([0, 0, SW, 78], fill=(24, 30, 38))
sd.text((36, 24), "垃圾吞噬者 · 扁平霓虹矢量 · 资产规格（1:1 游戏尺寸）", font=font(30), fill=PAPER)
order = ["player", "brick", "paper", "plastic", "metal", "glass", "minion", "boss"]
CW, CH, GAP = 250, 270, 20
for i, k in enumerate(order):
    sp = sprites[k]
    factor = max(1, min(3, 190 // max(sp.size)))
    show = sp.resize((sp.size[0] * factor, sp.size[1] * factor), Image.LANCZOS)
    cx0 = 60 + (i % 4) * (CW + GAP)
    cy0 = 110 + (i // 4) * (CH + GAP)
    sd.rectangle([cx0, cy0, cx0 + CW, cy0 + CH], fill=(22, 28, 36), outline=(40, 52, 66))
    sheet.paste(show, (cx0 + (CW - show.size[0]) // 2, cy0 + 18 + (180 - show.size[1]) // 2), show)
    sd.text((cx0 + 16, cy0 + 208), SPEC[k][1], font=font(20), fill=PAPER)
    sd.text((cx0 + 16, cy0 + 234), f"{sp.size[0]}x{sp.size[1]} px  x{factor}", font=font(15), fill=GREY)
sheet.save(os.path.join(SHOT, "sheet_assets_vec.png"))
print("sheet ok")
