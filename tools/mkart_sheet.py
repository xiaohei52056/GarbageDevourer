# -*- coding: utf-8 -*-
"""整套矢量素材一页看全。"""
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = r"D:\vibe coding\垃圾吞噬者"
ENT = os.path.join(ROOT, "game", "assets", "art", "sprites_vec")
TILE = os.path.join(ROOT, "game", "assets", "art", "tiles")
SHOT = os.path.join(ROOT, "截图", "art")

BG = (26, 33, 43)
PAPER = (232, 223, 200)
GREY = (140, 152, 166)
CYAN = (53, 224, 208)

ITEMS = [
    ("player",  "吞噬者 · 本体", "58x60"),
    ("brick",   "压实砖 · 通用", "52x52"),
    ("paper",   "散料 · 纸", "38x37"),
    ("plastic", "散料 · 塑料", "40x39"),
    ("metal",   "散料 · 金属", "38x38"),
    ("glass",   "散料 · 玻璃", "38x37"),
    ("minion",  "小怪 · 废料蟹", "50x41"),
    ("boss",    "Boss · 压缩机", "198x204"),
    ("gate",    "闸门 · 单元", "46x74"),
    ("plate",   "重力压板", "210x160"),
    ("pillar",  "掩体柱", "96x96"),
    ("ground",  "地面 tile · 无缝", "128x128"),
]


def font(size):
    for p in (r"C:\Windows\Fonts\msyh.ttc", r"C:\Windows\Fonts\simhei.ttf"):
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()


SW, SH = 1320, 1000
sheet = Image.new("RGB", (SW, SH), BG)
sd = ImageDraw.Draw(sheet)
sd.rectangle([0, 0, SW, 96], fill=(22, 28, 36))
sd.text((36, 22), "垃圾吞噬者 · 扁平霓虹矢量 · 资产总表", font=font(32), fill=PAPER)
sd.text((36, 64), "全部 1:1 游戏尺寸 · 透明底 PNG · 地形与 UI 由代码绘制", font=font(17), fill=GREY)
sd.line([(36, 112), (SW - 36, 112)], fill=(45, 58, 72), width=1)

CW, CH, GAPX, GAPY, TOP = 290, 280, 16, 14, 128
cols = 4
for i, (key, label, size) in enumerate(ITEMS):
    path = os.path.join(TILE if key == "ground" else ENT, key + ".png")
    im = Image.open(path).convert("RGBA")
    box = 190
    f = max(1, min(4, box // max(im.size)))
    show = im.resize((im.size[0] * f, im.size[1] * f), Image.LANCZOS)
    cx = 36 + (i % cols) * (CW + GAPX)
    cy = TOP + (i // cols) * (CH + GAPY)
    sd.rectangle([cx, cy, cx + CW, cy + CH], fill=(20, 26, 34), outline=(44, 57, 71))
    sheet.paste(show, (cx + (CW - show.size[0]) // 2, cy + 14 + (196 - show.size[1]) // 2), show)
    sd.text((cx + 14, cy + 224), label, font=font(19), fill=PAPER)
    sd.text((cx + 14, cy + 250), size + f"  ×{f}", font=font(15), fill=GREY)

sheet.save(os.path.join(SHOT, "sheet_all_vec.png"))
print("ok", sheet.size)
