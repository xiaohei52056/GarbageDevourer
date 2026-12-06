# -*- coding: utf-8 -*-
"""场景件处理 + 第 1 关完整效果图合成。"""
import os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = r"D:\vibe coding\垃圾吞噬者"
RAW = os.path.join(ROOT, "game", "assets", "art", "raw_vec")
ENT = os.path.join(ROOT, "game", "assets", "art", "sprites_vec")
TILE = os.path.join(ROOT, "game", "assets", "art", "tiles")
SHOT = os.path.join(ROOT, "截图", "art")
for p in (TILE, SHOT):
    os.makedirs(p, exist_ok=True)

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


def sprite(name, w, h, sharpen=True):
    im = trim(Image.open(os.path.join(RAW, name + ".png")).convert("RGBA"))
    im = im.resize((w, h), Image.LANCZOS)
    if sharpen:
        rgb = im.convert("RGB").filter(ImageFilter.UnsharpMask(radius=1.0, percent=70, threshold=0))
        im = rgb.convert("RGBA")
        im.putalpha(Image.open(os.path.join(RAW, name + ".png")).convert("RGBA")
                    .resize((w, h), Image.LANCZOS).split()[-1].point(lambda v: 0 if v < 60 else v))
    return im


# 地面 tile：切掉边缘一圈，避免平铺时出现接缝
g = Image.open(os.path.join(RAW, "ground.png")).convert("RGB")
gw, gh = g.size
m = int(gw * 0.04)
g = g.crop((m, m, gw - m, gh - m)).resize((128, 128), Image.LANCZOS)
g.save(os.path.join(TILE, "ground.png"))
print("tile ok")

gate = sprite("gate", 46, 74)
plate = sprite("plate", 210, 160)
pillar = sprite("pillar", 96, 96)
gate.save(os.path.join(ENT, "gate.png"))
plate.save(os.path.join(ENT, "plate.png"))
pillar.save(os.path.join(ENT, "pillar.png"))
print("scene ok", gate.size, plate.size, pillar.size)

# ---------- 第 1 关完整效果图 ----------
W, H = 1334, 750
img = Image.new("RGB", (W, H), (26, 33, 43))
for x in range(0, W, 128):
    for y in range(0, H, 128):
        img.paste(g, (x, y))
# 分区氛围色
ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
od = ImageDraw.Draw(ov)
od.rectangle([1010, 0, W, H], fill=(120, 40, 20, 26))
img = Image.alpha_composite(img.convert("RGBA"), ov).convert("RGB")
d = ImageDraw.Draw(img)

sprites = {}
for k, size in {"player": (58, 60), "brick": (52, 52), "paper": (38, 37), "plastic": (40, 39),
                "metal": (38, 38), "glass": (38, 37), "minion": (50, 41), "boss": (198, 204)}.items():
    p = os.path.join(ENT, k + ".png")
    if os.path.exists(p):
        sprites[k] = Image.open(p).convert("RGBA")
    else:
        sprites[k] = sprite(k, *size)
        sprites[k].save(p)

# 闸门（竖直连续一段）
gx = 940
for y in range(40, H - 40, 66):
    seg = gate.resize((46, 66), Image.LANCZOS)
    img.paste(seg, (gx, y), seg)

# 压板
img.paste(plate, (600 - plate.size[0] // 2, 420 - plate.size[1] // 2), plate)
# 掩体柱
for (px, py) in [(1030, 620), (880, 140)]:
    img.paste(pillar, (px - 48, py - 48), pillar)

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
mn = sprites["minion"]
img.paste(mn, (1150 - mn.size[0] // 2, 400 - mn.size[1] // 2), mn)
bs = sprites["boss"]
img.paste(bs, (1210 - bs.size[0] // 2, 210 - bs.size[1] // 2), bs)

# 吞噬范围圈 + HUD 草案
d.ellipse([300 - 80, 430 - 80, 300 + 80, 430 + 80], outline=(53, 224, 208), width=2)
d.rectangle([0, 0, W, 46], fill=(16, 21, 28))
d.text((20, 12), "第 1 关 · 前厅（教学）", font=font(18), fill=PAPER)
d.text((W - 210, 12), "目标 1/4  压出 1 块砖", font=font(18), fill=(53, 224, 208))
img.save(os.path.join(SHOT, "mock_full_vec.png"))
print("full mock ok")
