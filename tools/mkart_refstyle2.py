# -*- coding: utf-8 -*-
"""参考游戏视觉语言 → 本作内容。
风格要点：纯平涂色块、无纹理、硬投影、粗圆角几何、荧光单色点缀、极简网格地面、深色胶囊 UI。
每个函数对应渲染层里的一次绘制调用。"""
import os
import math
from PIL import Image, ImageDraw, ImageFont

ROOT = r"D:\vibe coding\垃圾吞噬者"
SHOT = os.path.join(ROOT, "截图", "art")
os.makedirs(SHOT, exist_ok=True)
W, H = 1334, 750

FLOOR_A = (99, 82, 61)
FLOOR_A_D = (82, 68, 50)
GRID_A = (114, 96, 72)
FLOOR_B = (69, 75, 79)
GRID_B = (84, 91, 96)
BAND = (38, 44, 51)
INK = (20, 23, 29)
UI_BG = (25, 28, 34)
UI_LINE = (62, 68, 78)
CYAN = (56, 217, 236)
ORANGE = (252, 104, 61)
GOLD = (239, 198, 100)
GREEN = (121, 225, 74)
WHITE = (240, 238, 232)
GREY = (150, 158, 168)
STEEL = (120, 132, 144)

PAPER = (199, 190, 169)
PLASTIC = (120, 145, 155)
METAL = (138, 147, 156)
GLASS = (146, 188, 185)
BRICK = (178, 110, 82)


def font(size, bold=False):
    p = r"C:\Windows\Fonts\msyhbd.ttc" if bold else r"C:\Windows\Fonts\msyh.ttc"
    try:
        return ImageFont.truetype(p, size)
    except Exception:
        return ImageFont.load_default()


img = Image.new("RGB", (W, H), FLOOR_A)
d = ImageDraw.Draw(img, "RGBA")


def zone(x0, y0, x1, y1, color, grid, step=84):
    d.rectangle([x0, y0, x1, y1], fill=color)
    for x in range(int(x0), int(x1), step):
        d.line([(x, y0), (x, y1)], fill=grid, width=1)
    for y in range(int(y0), int(y1), step):
        d.line([(x0, y), (x1, y)], fill=grid, width=1)


def piece(cx, cy, w, h, ang, color, radius=None, sh=(5, 7), alpha=70):
    """散件：圆角矩形 + 硬投影，旋转。"""
    radius = radius if radius is not None else min(w, h) // 2
    pad = int(max(w, h) * 1.2)
    sx, sy = w + pad * 2, h + pad * 2
    layer = Image.new("RGBA", (sx, sy), (0, 0, 0, 0))
    ld = ImageDraw.Draw(layer)
    ld.rounded_rectangle([pad, pad, pad + w, pad + h], radius, fill=color + (255,))
    layer = layer.rotate(ang, resample=Image.BICUBIC, center=(sx / 2, sy / 2))
    sh_l = Image.new("RGBA", layer.size, (0, 0, 0, 0))
    sh_l.putalpha(layer.split()[-1].point(lambda v: v * alpha // 255))
    ox, oy = int(cx - sx / 2), int(cy - sy / 2)
    img.paste(sh_l, (ox + sh[0], oy + sh[1]), sh_l)
    img.paste(layer, (ox, oy), layer)


def glow(cx, cy, r, color, strength=110):
    """Boss 周围的径向光晕——参考图里唯一用渐变的地方。"""
    g = Image.new("RGBA", (r * 2, r * 2), (0, 0, 0, 0))
    gd = ImageDraw.Draw(g)
    steps = 26
    for i in range(steps, 0, -1):
        rr = r * i / steps
        a = int(strength * (1 - i / steps) ** 2.1)
        gd.ellipse([r - rr, r - rr, r + rr, r + rr], fill=color + (a,))
    img.paste(g, (int(cx - r), int(cy - r)), g)


# ============ 地面分区 ============
zone(0, 0, 700, H, FLOOR_A, GRID_A)
d.rectangle([0, 470, 430, H], fill=FLOOR_A_D)
zone(700, 0, 762, H, BAND, BAND)
zone(762, 0, W, H, FLOOR_B, GRID_B)
d.rectangle([762, 0, W, 96], fill=(58, 64, 68))
d.rectangle([1120, 470, W, H], fill=(61, 67, 71))

# ============ 右侧压缩大厅通道 ============
d.rectangle([740, 0, 782, H], fill=(30, 35, 42))
for y in range(0, H, 120):
    d.rectangle([740, y, 782, y + 60], fill=(35, 41, 48))

# ============ 压实台 ============
d.rounded_rectangle([300, 236, 520, 452], 18, fill=(76, 63, 46))
d.rounded_rectangle([312, 248, 508, 440], 14, fill=(92, 77, 56))
for i in range(3):
    d.rounded_rectangle([336 + i * 58, 268, 378 + i * 58, 300], 8, fill=(104, 88, 64))
d.text((318, 200), "压实台", font=font(18, True), fill=GOLD)

# 台上待压的散料
piece(344, 330, 44, 38, 22, PAPER)
piece(400, 322, 38, 32, -18, PLASTIC)
piece(452, 348, 42, 15, 8, METAL, radius=8)

# 已压好的砖
d.rounded_rectangle([380, 396, 432, 448], 8, fill=(0, 0, 0, 70))
d.rounded_rectangle([376, 390, 428, 442], 8, fill=BRICK)
d.rounded_rectangle([384, 398, 420, 434], 5, fill=(152, 92, 68))
d.text((518, 396), "已压好 1 块", font=font(15, True), fill=GOLD)

# ============ 散落垃圾 ============
for (x, y, w, h, a, c) in [
    (120, 160, 34, 14, 28, PAPER), (236, 120, 26, 12, -14, METAL),
    (150, 300, 36, 13, 62, PLASTIC), (560, 150, 30, 26, 30, GLASS),
    (600, 330, 30, 12, -52, METAL), (520, 560, 34, 13, 18, PAPER),
    (330, 540, 28, 12, -30, PLASTIC), (120, 430, 30, 12, 44, METAL),
    (860, 210, 34, 13, 40, METAL), (900, 160, 26, 11, -24, GLASS),
    (1000, 300, 36, 26, 12, PAPER), (1060, 400, 28, 12, 66, PLASTIC),
    (860, 470, 30, 12, -34, METAL), (1290, 190, 28, 12, 20, PAPER),
    (940, 620, 36, 13, 8, GLASS), (1230, 350, 30, 12, -46, PLASTIC),
    (840, 300, 26, 11, 14, GLASS),
]:
    piece(x, y, w, h, a, c)

# ============ 小怪 ============
def minion(cx, cy):
    d.ellipse([cx - 24, cy - 18, cx + 24, cy + 26], fill=(0, 0, 0, 65))
    d.ellipse([cx - 22, cy - 22, cx + 22, cy + 22], fill=(52, 58, 66))
    d.ellipse([cx - 17, cy - 17, cx + 17, cy + 17], fill=(70, 78, 88))
    d.ellipse([cx - 6, cy - 4, cx + 6, cy + 8], fill=ORANGE)
    d.ellipse([cx - 14, cy - 16, cx - 4, cy - 8], fill=(120, 130, 142, 150))


minion(610, 268)

# ============ 玩家（吞噬者） ============
px, py = 570, 560
d.ellipse([px - 84, py - 84, px + 84, py + 84], outline=(215, 210, 200, 55), width=2)
d.ellipse([px - 34, py - 28, px + 28, py + 34], fill=(0, 0, 0, 75))
d.ellipse([px - 34, py - 34, px + 26, py + 26], fill=(30, 36, 45))
d.ellipse([px - 30, py - 30, px + 18, py + 20], fill=(46, 62, 78))
d.arc([px - 38, py - 38, px + 30, py + 30], start=-64, end=64, fill=CYAN, width=6)
d.polygon([(px + 22, py - 14), (px + 48, py), (px + 22, py + 14)], fill=WHITE)
d.ellipse([px - 26, py - 6, px - 2, py + 12], fill=(16, 20, 26))
d.ellipse([px - 22, py - 2, px - 8, py + 6], fill=(60, 78, 94))

# ============ Boss · 压缩机 ============
bx, by = 1002, 356
glow(bx, by, 286, ORANGE, 100)
d.ellipse([bx - 150, by + 86, bx + 150, by + 156], fill=(0, 0, 0, 48))
# 机身
d.rounded_rectangle([bx - 136, by - 176, bx + 136, by + 108], 22, fill=(56, 66, 78))
d.rounded_rectangle([bx - 136, by - 176, bx + 136, by - 112], 20, fill=(70, 82, 96))
d.rounded_rectangle([bx - 136, by - 176, bx + 136, by + 108], 22, outline=(44, 52, 62), width=3)
# 三道压缩板
for i in range(3):
    y0 = by - 104 + i * 62
    d.rounded_rectangle([bx - 122, y0, bx + 122, y0 + 46], 10, fill=(74, 86, 100))
    d.rounded_rectangle([bx - 122, y0, bx + 122, y0 + 10], 6, fill=(92, 105, 120))
# 危险条
for i in range(7):
    x0 = bx - 108 + i * 32
    d.polygon([(x0, by + 76), (x0 + 16, by + 76), (x0 + 6, by + 100), (x0 - 10, by + 100)],
              fill=GOLD)
d.rounded_rectangle([bx - 130, by + 70, bx + 130, by + 104], 6, fill=None, outline=(40, 46, 54), width=3)
# 侧边液压杆
for sx in (-1, 1):
    d.rounded_rectangle([bx + sx * 148 - 9, by - 96, bx + sx * 148 + 9, by + 34], 9, fill=STEEL)
# 指示灯
d.ellipse([bx - 16, by - 176, bx + 16, by - 144], fill=ORANGE)
d.ellipse([bx - 8, by - 170, bx + 2, by - 156], fill=(255, 190, 160))
d.text((bx - 40, by - 226), "压缩机", font=font(17, True), fill=GOLD)

# ============ HUD ============
u = Image.new("RGBA", (W, H), (0, 0, 0, 0))
ud = ImageDraw.Draw(u)

ud.rounded_rectangle([20, 14, 320, 118], 12, fill=UI_BG + (238,))
ud.rounded_rectangle([32, 26, 308, 46], 10, fill=(52, 58, 64))
ud.rounded_rectangle([32, 26, 258, 46], 10, fill=GREEN)
ud.ellipse([32, 28, 52, 44], fill=(188, 244, 150))
ud.rounded_rectangle([32, 54, 308, 68], 7, fill=(52, 58, 64))
ud.rounded_rectangle([32, 54, 148, 68], 7, fill=GOLD)
ud.text((32, 76), "胃袋 3/12   砖 1", font=font(18, True), fill=WHITE)

for i, (c, t) in enumerate([(GREY, "36"), (PLASTIC, "22"), (METAL, "9"), (GLASS, "4")]):
    x = 20 + i * 60
    ud.rounded_rectangle([x, 126, x + 54, 162], 18, fill=(70, 76, 84, 225))
    ud.ellipse([x + 8, 135, x + 26, 153], fill=c)
    ud.text((x + 31, 136), t, font=font(14, True), fill=WHITE)

ud.rounded_rectangle([418, 12, 918, 54], 21, fill=UI_BG + (242,))
ud.text((452, 22), "任务：压出 1 块砖 -> 喂给压缩机", font=font(17, True), fill=GOLD)

ud.rounded_rectangle([1150, 10, 1314, 54], 10, fill=UI_BG + (242,))
ud.text((1182, 16), "3:57", font=font(23, True), fill=WHITE)

for i, t in enumerate(["J 吐砖", "K 磁吸"]):
    x = 1130 + i * 96
    ud.rounded_rectangle([x, 100, x + 90, 136], 8, fill=(38, 42, 50, 232), outline=UI_LINE, width=1)
    ud.text((x + 9, 108), t, font=font(13, True), fill=WHITE)

ud.ellipse([44, 544, 224, 724], outline=(200, 196, 188, 85), width=2)
ud.ellipse([108, 608, 160, 660], fill=(190, 184, 172, 95))

slots = [(GOLD, "吐砖", "J"), (WHITE, "磁吸", "K"), (ORANGE, "冲刺", "L"), (CYAN, "护盾", "E")]
for i, (c, name, key) in enumerate(slots):
    x = 486 + i * 82
    ud.ellipse([x, 678, x + 64, 742], outline=c + (215,), width=3)
    ud.ellipse([x + 7, 685, x + 57, 735], fill=(30, 34, 40, 228))
    ud.text((x + 9, 690), name, font=font(13, True), fill=WHITE)
    ud.text((x + 25, 710), key, font=font(13, True), fill=c)

ud.ellipse([1120, 500, 1320, 700], outline=GOLD + (225,), width=4)
ud.ellipse([1126, 506, 1314, 694], fill=(26, 28, 34, 236))
ud.text((1170, 566), "冲刺", font=font(23, True), fill=WHITE)
ud.text((1178, 602), "20 能量", font=font(13), fill=GREY)

ud.ellipse([990, 596, 1116, 722], outline=CYAN + (225,), width=4)
ud.ellipse([996, 602, 1110, 716], fill=(26, 28, 34, 236))
ud.text((1022, 628), "磁吸", font=font(20, True), fill=WHITE)
ud.text((1028, 658), "18 能量", font=font(12), fill=GREY)

# 暗角
vg = Image.new("L", (W, H), 0)
ImageDraw.Draw(vg).rectangle([0, 0, W, H], fill=0)
mask = Image.new("L", (W, H), 0)
ImageDraw.Draw(mask).ellipse([-260, -220, W + 260, H + 220], fill=255)
mask = mask.filter(__import__("PIL.ImageFilter", fromlist=["x"]).GaussianBlur(120))
dark = Image.new("RGB", (W, H), (6, 8, 11))
img = Image.composite(img, dark, mask.point(lambda v: 255 - int((255 - v) * 0.35)))

img = Image.alpha_composite(img.convert("RGBA"), u).convert("RGB")
img.save(os.path.join(SHOT, "preview_refstyle_v3.png"))
print("saved")
