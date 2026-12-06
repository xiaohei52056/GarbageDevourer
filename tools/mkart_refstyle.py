# -*- coding: utf-8 -*-
"""按参考游戏的视觉语言，用绘制指令搭出实机画面。
每个函数就是渲染层要调用的一个绘图步骤，颜色/尺寸直接照抄参考图取色。"""
import os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = r"D:\vibe coding\垃圾吞噬者"
SHOT = os.path.join(ROOT, "截图", "art")
os.makedirs(SHOT, exist_ok=True)

W, H = 1334, 750

# ---- 从参考图取出的色板 ----
FLOOR_A = (99, 82, 61)        # 橄榄棕地面
FLOOR_A_D = (73, 61, 44)      # 地面暗块
GRID_A = (117, 99, 74)        # 地面网格线
FLOOR_B = (69, 75, 79)        # 灰蓝地面
GRID_B = (86, 93, 98)
BAND = (38, 44, 51)           # 暗色竖带/墙
GATE = (67, 76, 87)           # 铁门
GATE_LINE = (52, 60, 70)
PANEL = (58, 70, 82)          # 金属面板
INK = (20, 23, 29)            # 最深的墨色
UI_BG = (25, 28, 34)
UI_LINE = (60, 66, 76)
CYAN = (56, 217, 236)
ORANGE = (252, 104, 61)
GOLD = (239, 198, 100)
GREEN = (121, 225, 74)
WHITE = (240, 238, 232)
GREY = (150, 158, 168)
DEBRIS = [(110, 92, 66), (95, 79, 57), (81, 66, 49), (124, 118, 106)]


def font(size, bold=False):
    for p in ((r"C:\Windows\Fonts\msyhbd.ttc" if bold else r"C:\Windows\Fonts\msyh.ttc"),
              r"C:\Windows\Fonts\msyh.ttc"):
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()


img = Image.new("RGB", (W, H), FLOOR_A)
d = ImageDraw.Draw(img, "RGBA")


def zone(x0, y0, x1, y1, color, grid, step=84):
    d.rectangle([x0, y0, x1, y1], fill=color)
    for x in range(int(x0), int(x1), step):
        d.line([(x, y0), (x, y1)], fill=grid, width=1)
    for y in range(int(y0), int(y1), step):
        d.line([(x0, y), (x1, y)], fill=grid, width=1)


def shadow_rect(box, radius=10, offset=(6, 8), alpha=70):
    x0, y0, x1, y1 = box
    d.rounded_rectangle([x0 + offset[0], y0 + offset[1], x1 + offset[0], y1 + offset[1]],
                        radius, fill=(0, 0, 0, alpha))


def debris(cx, cy, w, h, ang, color, radius=5):
    layer = Image.new("RGBA", (w * 3, h * 3), (0, 0, 0, 0))
    ld = ImageDraw.Draw(layer)
    ld.rounded_rectangle([w, h, w + w, h + h], radius, fill=color + (255,))
    layer = layer.rotate(ang, resample=Image.BICUBIC, center=(w * 1.5, h * 1.5))
    sh = Image.new("RGBA", layer.size, (0, 0, 0, 0))
    sh.putalpha(layer.split()[-1].point(lambda v: v * 55 // 255))
    img.paste(sh, (int(cx - w * 1.5) + 5, int(cy - h * 1.5) + 7), sh)
    img.paste(layer, (int(cx - w * 1.5), int(cy - h * 1.5)), layer)


# ================= 地面 =================
zone(0, 0, W, H, FLOOR_A, GRID_A)
d.rectangle([0, 0, W, H], fill=FLOOR_A)
# 暗色大块（低对比，制造地面分区）
d.rectangle([0, 470, 430, H], fill=FLOOR_A_D)
d.rectangle([430, 0, 700, 300], fill=(88, 73, 54))
zone(700, 0, 762, H, BAND, BAND)          # 暗色竖带
zone(762, 0, W, H, FLOOR_B, GRID_B)       # 右侧灰蓝区
d.rectangle([762, 0, W, 96], fill=(59, 65, 69))
d.rectangle([1150, 520, W, H], fill=(60, 66, 70))

# ================= 铁门 =================
shadow_rect([778, 206, 866, 524], 12, (8, 10), 80)
d.rounded_rectangle([778, 206, 866, 524], 12, fill=GATE)
for x in range(790, 856, 16):
    d.line([(x, 220), (x, 510)], fill=GATE_LINE, width=3)
d.rounded_rectangle([778, 206, 866, 524], 12, outline=(46, 53, 62), width=3)
d.text((798, 168), "铁门", font=font(20, True), fill=GOLD)

# ================= 散件 =================
for (x, y, w, h, a, c) in [
    (120, 150, 30, 12, 28, DEBRIS[0]), (300, 96, 26, 11, -14, DEBRIS[1]),
    (196, 250, 34, 12, 62, DEBRIS[2]), (452, 176, 30, 26, 30, DEBRIS[3]),
    (372, 520, 26, 11, -52, DEBRIS[0]), (520, 640, 30, 12, 18, DEBRIS[1]),
    (1180, 200, 30, 12, 40, DEBRIS[1]), (1240, 168, 26, 11, -24, DEBRIS[0]),
    (1080, 300, 34, 26, 12, DEBRIS[0]), (1210, 420, 28, 12, 66, DEBRIS[2]),
    (1040, 470, 30, 12, -34, DEBRIS[1]), (1300, 300, 28, 12, 20, DEBRIS[0]),
    (960, 640, 34, 12, 8, DEBRIS[1]), (1140, 610, 26, 11, -46, DEBRIS[2]),
]:
    debris(x, y, w, h, a, c)

# ================= 敌人 =================
d.ellipse([444, 396, 500, 452], fill=(0, 0, 0, 60))
d.ellipse([446, 392, 498, 444], fill=(58, 48, 42))
d.ellipse([452, 398, 492, 438], fill=(76, 62, 53))
d.ellipse([464, 410, 476, 422], fill=ORANGE)
d.rounded_rectangle([444, 366, 500, 374], 4, fill=(90, 40, 30))
d.rounded_rectangle([446, 367, 486, 373], 3, fill=ORANGE)
d.text((508, 366), "+6", font=font(18, True), fill=(150, 120, 96))

# ================= 玩家 =================
px, py = 660, 408
d.ellipse([px - 72, py - 72, px + 72, py + 72], outline=(210, 205, 195, 60), width=2)
d.ellipse([px - 30, py - 26, px + 24, py + 32], fill=(0, 0, 0, 70))
d.ellipse([px - 30, py - 30, px + 22, py + 26], fill=(30, 36, 45))
d.ellipse([px - 26, py - 26, px + 14, py + 20], fill=(45, 60, 74))
d.arc([px - 34, py - 34, px + 26, py + 26], start=-62, end=62, fill=CYAN, width=5)
d.polygon([(px + 20, py - 12), (px + 42, py), (px + 20, py + 12)], fill=WHITE)
d.ellipse([px - 22, py - 4, px - 2, py + 10], fill=(16, 20, 26))
d.text((px - 66, py - 104), "+7", font=font(18, True), fill=GOLD)

# ================= HUD =================
u = Image.new("RGBA", (W, H), (0, 0, 0, 0))
ud = ImageDraw.Draw(u)

# 左上状态条
ud.rounded_rectangle([22, 16, 322, 118], 12, fill=UI_BG + (235,))
ud.rounded_rectangle([34, 28, 310, 48], 10, fill=(52, 58, 64))
ud.rounded_rectangle([34, 28, 262, 48], 10, fill=GREEN)
ud.ellipse([34, 30, 54, 46], fill=(180, 240, 140))
ud.rounded_rectangle([34, 56, 310, 70], 7, fill=(52, 58, 64))
ud.rounded_rectangle([34, 56, 150, 70], 7, fill=GOLD)
ud.text((34, 78), "载砸 9/100", font=font(19, True), fill=WHITE)

# 资源计数
icons = [(GREY, "36"), (ORANGE, "22"), (GOLD, "0"), (CYAN, "0")]
for i, (c, t) in enumerate(icons):
    x = 22 + i * 62
    ud.rounded_rectangle([x, 128, x + 56, 164], 18, fill=(70, 76, 84, 220))
    ud.ellipse([x + 9, 137, x + 27, 155], fill=c)
    ud.text((x + 32, 138), t, font=font(15, True), fill=WHITE)

# 任务条
ud.rounded_rectangle([404, 14, 936, 56], 21, fill=UI_BG + (240,))
ud.text((482, 24), "任务：压出 1 块砖（需要「压实」）", font=font(18, True), fill=GOLD)

# 计时
ud.rounded_rectangle([1150, 12, 1314, 56], 10, fill=UI_BG + (240,))
ud.text((1176, 18), "3:57", font=font(24, True), fill=WHITE)
ud.text((1258, 70), "得分 73", font=font(15), fill=GREY)

# 右上小按钮
for i, t in enumerate(["J 吐砖", "K 磁吸"]):
    x = 1132 + i * 96
    ud.rounded_rectangle([x, 104, x + 88, 140], 8, fill=(38, 42, 50, 230), outline=UI_LINE, width=1)
    ud.text((x + 8, 112), t, font=font(14, True), fill=WHITE)

# 左下摇杆
ud.ellipse([46, 546, 226, 726], outline=(200, 196, 188, 90), width=2)
ud.ellipse([110, 610, 162, 662], fill=(190, 184, 172, 100))

# 底部技能槽
slots = [(GOLD, "吐砖", "J"), (ORANGE, "冲撞", "L"), (WHITE, "磁吸", "K"), (CYAN, "护盾", "E")]
for i, (c, name, key) in enumerate(slots):
    x = 470 + i * 84
    ud.ellipse([x, 682, x + 62, 744], outline=c + (220,), width=3)
    ud.ellipse([x + 6, 688, x + 56, 738], fill=(30, 34, 40, 225))
    ud.text((x + 8, 692), name, font=font(14, True), fill=WHITE)
    ud.text((x + 24, 712), key, font=font(14, True), fill=c)

# 右下大按钮
ud.ellipse([1116, 500, 1316, 700], outline=GOLD + (230,), width=4)
ud.ellipse([1122, 506, 1310, 694], fill=(26, 28, 34, 235))
ud.text((1166, 566), "冲撞", font=font(24, True), fill=WHITE)
ud.text((1176, 602), "20 能量", font=font(14), fill=GREY)

ud.ellipse([986, 596, 1116, 726], outline=CYAN + (230,), width=4)
ud.ellipse([992, 602, 1110, 720], fill=(26, 28, 34, 235))
ud.text((1018, 628), "磁吸", font=font(21, True), fill=WHITE)
ud.text((1024, 660), "18 能量", font=font(13), fill=GREY)

# 顶部/底部压暗
ud.rectangle([0, 0, W, 6], fill=(0, 0, 0, 60))
ud.rectangle([0, H - 6, W, H], fill=(0, 0, 0, 90))

img = Image.alpha_composite(img.convert("RGBA"), u).convert("RGB")
img.save(os.path.join(SHOT, "preview_refstyle.png"))
print("saved", img.size)
