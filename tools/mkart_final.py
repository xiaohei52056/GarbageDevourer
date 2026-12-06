# -*- coding: utf-8 -*-
"""验收图：与 RendererV8 新版绘制参数一一对应（暖棕地面 / 黑口吞噬者 / 钢制闸门 / 圆钮 HUD）。"""
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = r"D:\vibe coding\垃圾吞噬者"
SHOT = os.path.join(ROOT, "截图", "art")
W, H = 1334, 750

SK_ground = [(106, 88, 64), (88, 73, 53), (78, 86, 94)]
MAT = {"metal": (142, 154, 166), "plastic": (206, 122, 70),
       "paper": (211, 198, 163), "glass": (127, 190, 180)}
INK = (20, 23, 29)
WALL = (24, 28, 34)
STEEL = (67, 76, 87)
STEEL_L = (96, 108, 122)
CYAN = (56, 217, 236)
ORANGE = (252, 104, 61)
GOLD = (239, 198, 100)
GREEN = (121, 225, 74)
WHITE = (240, 238, 232)
GREY = (150, 165, 175)
UI = (25, 28, 34)


def font(size, bold=False):
    p = r"C:\Windows\Fonts\msyhbd.ttc" if bold else r"C:\Windows\Fonts\msyh.ttc"
    try:
        return ImageFont.truetype(p, size)
    except Exception:
        return ImageFont.load_default()


img = Image.new("RGB", (W, H), SK_ground[0])
d = ImageDraw.Draw(img, "RGBA")

# 地面三区
d.rectangle([0, 0, 780, H], fill=SK_ground[0])
d.rectangle([780, 0, 1120, H], fill=SK_ground[1])
d.rectangle([1120, 0, W, H], fill=SK_ground[2])
for x in range(0, W, 84):
    d.line([(x, 0), (x, H)], fill=(255, 255, 255, 13))
for y in range(0, H, 84):
    d.line([(0, y), (W, y)], fill=(255, 255, 255, 13))
d.rectangle([0, 0, W, 40], fill=WALL)
d.rectangle([0, 40, W, 42], fill=(255, 255, 255, 20))

# 闸门（2/3 层完好）
gx0, gx1 = 742, 776
d.rounded_rectangle([gx0 - 4, 40, gx1 + 4, 710], 10, fill=(0, 0, 0, 60))
seg = 34
segH = (760 - 80) / 3
for y in range(40, 710, 42):
    layer = min(2, int((y - 40) // segH))
    if layer < 2:
        d.rectangle([gx0, y, gx1, y + 40], fill=STEEL)
        d.line([(gx0 + 4, y + 2), (gx1 - 4, y + 2)], fill=STEEL_L, width=2)
    else:
        d.rectangle([gx0, y, gx1, y + 40], fill=(0, 0, 0, 85))
d.text((700, 92), "闸门 2/3", font=font(14, True), fill=(255, 190, 130))

# 压实台
d.rounded_rectangle([300, 300, 520, 520], 16, fill=(46, 52, 58, 235))
d.rounded_rectangle([300, 300, 520, 520], 16, outline=(104, 118, 130, 120), width=3)
for i in range(6):
    d.line([(316 + i * 32, 510), (336 + i * 32, 310)], fill=(255, 255, 255, 16), width=6)
d.text((352, 262), "压板 · 需压砖", font=font(14, True), fill=GREY)

# 场景物件
def piece(cx, cy, w, h, color, radius=None, kind="rect"):
    radius = radius if radius is not None else 6
    d.ellipse([cx - w / 2 + 4, cy + h / 2 - 2, cx + w / 2 + 4, cy + h / 2 + h * 0.4], fill=(0, 0, 0, 72))
    if kind == "circle":
        d.ellipse([cx - w / 2, cy - w / 2, cx + w / 2, cy + w / 2], fill=color)
    elif kind == "tri":
        d.polygon([(cx, cy - w / 2), (cx + w / 2, cy + w / 2), (cx - w / 2, cy + w / 2)], fill=color)
    else:
        d.rounded_rectangle([cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2], radius, fill=color)


piece(356, 380, 44, 30, MAT["paper"], 3)
piece(414, 372, 34, 34, MAT["plastic"], kind="circle")
piece(462, 404, 36, 26, MAT["metal"], 4)
piece(392, 470, 48, 42, (178, 110, 82), 7)
d.text((500, 452), "已压好 1 块", font=font(15, True), fill=GOLD)

for (x, y, w, h, c, k) in [
    (150, 160, 34, 24, MAT["paper"], "rect"), (250, 120, 26, 26, MAT["metal"], "rect"),
    (150, 300, 32, 32, MAT["plastic"], "circle"), (600, 150, 34, 34, MAT["glass"], "tri"),
    (620, 320, 30, 22, MAT["metal"], "rect"), (520, 620, 34, 24, MAT["paper"], "rect"),
    (860, 210, 34, 24, MAT["metal"], "rect"), (960, 160, 30, 30, MAT["glass"], "tri"),
    (1000, 480, 34, 30, MAT["paper"], "rect"), (1060, 420, 30, 30, MAT["plastic"], "circle"),
    (860, 500, 30, 22, MAT["metal"], "rect"), (1250, 190, 30, 22, MAT["paper"], "rect"),
    (940, 650, 34, 24, MAT["glass"], "tri"), (1230, 380, 30, 22, MAT["plastic"], "circle"),
]:
    piece(x, y, w, h, c, kind=k)

# 小怪
mx, my = 660, 250
d.ellipse([mx - 20 + 3, my + 12, mx + 20 + 3, my + 32], fill=(0, 0, 0, 72))
d.ellipse([mx - 20, my - 20, mx + 20, my + 20], fill=(74, 82, 92))
d.ellipse([mx - 15, my - 1, mx + 15, my + 29], fill=(44, 50, 58, 150))
d.ellipse([mx - 5, my - 6, mx + 7, my + 6], fill=ORANGE)

# 玩家：暗球 + 硬受光面 + 黑口 + 青月牙
px, py, pr = 590, 600, 24
d.ellipse([px - 90, py - 90, px + 90, py + 90], outline=(215, 210, 200, 50), width=2)
d.ellipse([px - pr + 4, py + pr * 0.62 - 6, px + pr + 4, py + pr * 0.62 + pr * 0.42], fill=(0, 0, 0, 80))
d.ellipse([px - pr, py - pr, px + pr, py + pr], fill=(32, 39, 48))
d.ellipse([px - pr * 0.9, py - pr * 0.9, px + pr * 0.58, py + pr * 0.58], fill=(46, 60, 73))
import math
mox, moy = px + pr * 0.44, py
d.ellipse([mox - pr * 0.6, moy - pr * 0.52, mox + pr * 0.6, moy + pr * 0.52], fill=(10, 12, 16))
d.ellipse([mox - pr * 0.32, moy - pr * 0.26, mox + pr * 0.32, moy + pr * 0.26], fill=(22, 62, 74))
for t in range(-74, 75, 3):
    a = math.radians(t)
    cx2, cy2 = px + math.cos(a) * pr * 0.93, py + math.sin(a) * pr * 0.93
    d.ellipse([cx2 - 2.6, cy2 - 2.6, cx2 + 2.6, cy2 + 2.6], fill=CYAN)

# Boss 压缩机
bx, by, br = 1010, 430, 96
for rr, a in ((2.3, 12), (1.65, 14)):
    d.ellipse([bx - br * rr, by - br * rr, bx + br * rr, by + br * rr], fill=ORANGE + (a,))
d.ellipse([bx - br * 1.04 + 8, by + br * 0.9, bx + br * 1.04 + 8, by + br * 1.2], fill=(0, 0, 0, 84))
d.rounded_rectangle([bx - br, by - br * 0.92, bx + br, by + br * 0.92], 22, fill=(56, 66, 78))
d.rounded_rectangle([bx - br, by - br * 0.92, bx + br, by - br * 0.62], 20, fill=(70, 82, 96))
for i in range(3):
    y0 = by - br * 0.56 + i * br * 0.34
    d.rounded_rectangle([bx - br * 0.86, y0, bx + br * 0.86, y0 + br * 0.23], 9, fill=(74, 86, 100))
    d.rounded_rectangle([bx - br * 0.86, y0 + br * 0.03, bx + br * 0.86, y0 + br * 0.08], 3, fill=(104, 118, 134, 150))
for i in range(7):
    x0 = bx - br * 0.78 + i * (br * 1.56 / 7)
    d.polygon([(x0, by + br * 0.84), (x0 + br * 0.1, by + br * 0.84),
               (x0 + br * 0.02, by + br * 0.97), (x0 - br * 0.08, by + br * 0.97)], fill=GOLD)
d.rounded_rectangle([bx - br - 4, by - 26, bx - br + 22, by + 26], 7, fill=(14, 17, 21))
d.ellipse([bx - br + 2, by - 7, bx - br + 16, by + 7], fill=ORANGE)
d.ellipse([bx - 12, by - br * 0.78 - 12, bx + 12, by - br * 0.78 + 12], fill=ORANGE)
d.ellipse([bx - 7, by - br * 0.78 - 8, bx - 1, by - br * 0.78 - 2], fill=(255, 205, 175))
d.text((bx - 34, by - br - 60), "压缩机", font=font(16, True), fill=GOLD)

# HUD
u = Image.new("RGBA", (W, H), (0, 0, 0, 0))
ud = ImageDraw.Draw(u)
ud.rounded_rectangle([20, 16, 280, 38], 11, fill=UI + (236,))
ud.rounded_rectangle([23, 19, 277, 35], 8, fill=(52, 58, 64))
ud.rounded_rectangle([23, 19, 240, 35], 8, fill=GREEN)
ud.text((20, 46), "砖架 1/3", font=font(13, True), fill=GREY)

for i, (c, t) in enumerate([(MAT["paper"], "12"), (MAT["plastic"], "9"), (MAT["metal"], "9"), (MAT["glass"], "4")]):
    x = 20 + i * 62
    ud.rounded_rectangle([x, 72, x + 56, 100], 14, fill=(70, 76, 84, 225))
    ud.ellipse([x + 8, 79, x + 24, 95], fill=c)
    ud.text((x + 30, 78), t, font=font(13, True), fill=WHITE)

ox, oy = 1028, 16
ud.rounded_rectangle([ox, oy, ox + 288, oy + 132], 14, fill=(21, 24, 30, 234), outline=(58, 66, 76), width=2)
ud.text((ox + 14, oy + 12), "第 2 关　目标 1/4", font=font(15, True), fill=CYAN)
ud.text((ox + 274, oy + 12), "72s", font=font(15), fill=GREY, anchor="ra")
ud.text((ox + 14, oy + 40), "压出 1 块砖喂给压缩机", font=font(16, True), fill=WHITE)
ud.rounded_rectangle([ox + 14, oy + 68, ox + 274, oy + 78], 5, fill=(30, 36, 42))
ud.rounded_rectangle([ox + 14, oy + 68, ox + 174, oy + 78], 5, fill=CYAN)
ud.text((ox + 14, oy + 88), "0 / 1", font=font(13), fill=GREY)
ud.text((ox + 14, oy + 110), "为它打开大厅门之前，它不会追你", font=font(12), fill=(120, 136, 146))



# 技能圆钮
RING = [GOLD, CYAN, GREEN]
for i, (name, key) in enumerate([("冲刺", "L"), ("磁吸", "K"), ("护盾", "E")]):
    cx = W - 24 - 34 - (2 - i) * 84
    cy = H - 84
    ud.ellipse([cx - 34 + 2, cy - 34 - 5, cx + 34 + 2, cy + 34 - 5], fill=(0, 0, 0, 105))
    ud.ellipse([cx - 34, cy - 34, cx + 34, cy + 34], fill=(26, 29, 35, 240))
    ud.ellipse([cx - 34, cy - 34, cx + 34, cy + 34], outline=RING[i], width=3)
    ud.text((cx, cy - 9), name, font=font(15, True), fill=WHITE, anchor="mm")
    ud.text((cx, cy + 12), key, font=font(12, True), fill=RING[i], anchor="mm")

ud.text((20, H - 30), "WASD 移动　J 吐砖　L 冲刺　K 磁吸　E 护盾", font=font(13), fill=(130, 146, 156))

img = Image.alpha_composite(img.convert("RGBA"), u).convert("RGB")
img.save(os.path.join(SHOT, "skin_refstyle_final.png"))
print("ok")
