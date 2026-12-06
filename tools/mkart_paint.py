# -*- coding: utf-8 -*-
"""厚涂卡通风：素材处理 + 第 1 关完整效果图 + 资产总表。"""
import os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = r"D:\vibe coding\垃圾吞噬者"
RAW = os.path.join(ROOT, "game", "assets", "art", "raw_paint")
ENT = os.path.join(ROOT, "game", "assets", "art", "sprites_paint")
TILE = os.path.join(ROOT, "game", "assets", "art", "tiles_paint")
SHOT = os.path.join(ROOT, "截图", "art")
for p in (ENT, TILE, SHOT):
    os.makedirs(p, exist_ok=True)

SIZE = {
    "player": (58, 60), "brick": (52, 52), "paper": (38, 37), "plastic": (40, 39),
    "metal": (38, 38), "glass": (38, 37), "minion": (50, 41), "boss": (198, 204),
    "gate": (46, 74), "plate": (210, 160), "pillar": (96, 96),
}
BG = (26, 33, 43)
PAPER = (232, 223, 200)
GREY = (140, 152, 166)


def font(size):
    for p in (r"C:\Windows\Fonts\msyh.ttc", r"C:\Windows\Fonts\simhei.ttf"):
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()


def trim(im):
    a = im.split()[-1]
    bb = a.point(lambda v: 255 if v > 8 else 0).getbbox()
    return im.crop(bb) if bb else im


def sprite(name, w, h, sharpen=45):
    src = Image.open(os.path.join(RAW, name + ".png")).convert("RGBA")
    src = trim(src)
    im = src.resize((w, h), Image.LANCZOS)
    if sharpen:
        rgb = im.convert("RGB").filter(ImageFilter.UnsharpMask(radius=1.0, percent=sharpen, threshold=0))
        im = rgb.convert("RGBA")
    alpha = src.resize((w, h), Image.LANCZOS).split()[-1].point(lambda v: 0 if v < 70 else v)
    im.putalpha(alpha)
    return im


for k, (w, h) in SIZE.items():
    sp = sprite(k, w, h)
    sp.save(os.path.join(ENT, k + ".png"))

g = Image.open(os.path.join(RAW, "ground.png")).convert("RGB")
gw, gh = g.size
m = int(gw * 0.03)
g = g.crop((m, m, gw - m, gh - m)).resize((256, 256), Image.LANCZOS)
# 厚涂笔触对比太强，平铺会看出重复的“云斑”，把对比压平一半
flat = Image.new("RGB", (256, 256), (30, 38, 48))
g = Image.blend(g, flat, 0.45).filter(ImageFilter.GaussianBlur(0.6))
g.save(os.path.join(TILE, "ground.png"))
print("sprites ok")

# ---------- 第 1 关完整效果图 ----------
W, H = 1334, 750
img = Image.new("RGB", (W, H), (26, 33, 43))
for x in range(0, W, 128):
    for y in range(0, H, 128):
        img.paste(g, (x, y))
ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
ImageDraw.Draw(ov).rectangle([1010, 0, W, H], fill=(120, 40, 20, 26))
img = Image.alpha_composite(img.convert("RGBA"), ov).convert("RGB")
d = ImageDraw.Draw(img)

sp = {k: Image.open(os.path.join(ENT, k + ".png")).convert("RGBA") for k in SIZE}

gx = 940
for y in range(40, H - 40, 66):
    seg = sp["gate"].resize((46, 66), Image.LANCZOS)
    img.paste(seg, (gx, y), seg)

pl = sp["plate"]
img.paste(pl, (600 - pl.size[0] // 2, 420 - pl.size[1] // 2), pl)
for (px, py) in [(1030, 620), (880, 140)]:
    img.paste(sp["pillar"], (px - 48, py - 48), sp["pillar"])

spots = [(180, 260), (240, 470), (330, 210), (400, 520), (150, 600), (520, 250), (610, 620),
         (1080, 300), (1150, 520), (1240, 250), (1230, 620), (980, 620), (860, 200)]
kinds = ["paper", "plastic", "metal", "glass"]
for i, (x, y) in enumerate(spots):
    s = sp[kinds[i % 4]]
    img.paste(s, (x - s.size[0] // 2, y - s.size[1] // 2), s)

b = sp["brick"]
img.paste(b, (660 - b.size[0] // 2, 470 - b.size[1] // 2), b)
p = sp["player"]
img.paste(p, (300 - p.size[0] // 2, 430 - p.size[1] // 2), p)
mn = sp["minion"]
img.paste(mn, (1150 - mn.size[0] // 2, 400 - mn.size[1] // 2), mn)
bs = sp["boss"]
img.paste(bs, (1210 - bs.size[0] // 2, 210 - bs.size[1] // 2), bs)

d.ellipse([300 - 80, 430 - 80, 300 + 80, 430 + 80], outline=(53, 224, 208), width=2)
d.rectangle([0, 0, W, 46], fill=(16, 21, 28))
d.text((20, 12), "第 1 关 · 前厅（教学）", font=font(18), fill=PAPER)
d.text((W - 210, 12), "目标 1/4  压出 1 块砖", font=font(18), fill=(53, 224, 208))
img.save(os.path.join(SHOT, "mock_full_paint.png"))
print("mock ok")

# ---------- 资产总表 ----------
ITEMS = [("player", "吞噬者 · 本体"), ("brick", "压实砖 · 通用"), ("paper", "散料 · 纸"),
         ("plastic", "散料 · 塑料"), ("metal", "散料 · 金属"), ("glass", "散料 · 玻璃"),
         ("minion", "小怪 · 废料蟹"), ("boss", "Boss · 压缩机"), ("gate", "闸门 · 单元"),
         ("plate", "重力压板"), ("pillar", "掩体柱"), ("ground", "地面 tile · 无缝")]
SW, SH = 1320, 1000
sheet = Image.new("RGB", (SW, SH), BG)
sd = ImageDraw.Draw(sheet)
sd.rectangle([0, 0, SW, 96], fill=(22, 28, 36))
sd.text((36, 22), "垃圾吞噬者 · 厚涂卡通风 · 资产总表", font=font(32), fill=PAPER)
sd.text((36, 64), "全部 1:1 游戏尺寸 · 透明底 PNG · 与矢量版同尺寸可直接对比", font=font(17), fill=GREY)
CW, CH, GAPX, GAPY, TOP, cols = 290, 280, 16, 14, 128, 4
for i, (key, label) in enumerate(ITEMS):
    path = os.path.join(TILE if key == "ground" else ENT, key + ".png")
    im = Image.open(path).convert("RGBA")
    f = max(1, min(4, 190 // max(im.size)))
    show = im.resize((im.size[0] * f, im.size[1] * f), Image.LANCZOS)
    cx = 36 + (i % cols) * (CW + GAPX)
    cy = TOP + (i // cols) * (CH + GAPY)
    sd.rectangle([cx, cy, cx + CW, cy + CH], fill=(20, 26, 34), outline=(44, 57, 71))
    sheet.paste(show, (cx + (CW - show.size[0]) // 2, cy + 14 + (196 - show.size[1]) // 2), show)
    sd.text((cx + 14, cy + 224), label, font=font(19), fill=PAPER)
    sd.text((cx + 14, cy + 250), f"{im.size[0]}x{im.size[1]}   ×{f}", font=font(15), fill=GREY)
sheet.save(os.path.join(SHOT, "sheet_all_paint.png"))
print("sheet ok")

