# -*- coding: utf-8 -*-
"""2.5D 实机效果图：真实底图 + 真实精灵，按接地锚点合成。"""
import os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = r"D:\vibe coding\垃圾吞噬者"
RAW = os.path.join(ROOT, "game", "assets", "art", "raw_25d")
OUT = os.path.join(ROOT, "game", "assets", "art", "sprites_25d")
SHOT = os.path.join(ROOT, "截图", "art")
for p in (OUT, SHOT):
    os.makedirs(p, exist_ok=True)

W, H = 1334, 750
PAPER = (226, 220, 206)
CYAN = (80, 226, 208)
GREY = (150, 160, 172)


def font(size, bold=False):
    for p in (r"C:\Windows\Fonts\msyhbd.ttc" if bold else r"C:\Windows\Fonts\msyh.ttc",
              r"C:\Windows\Fonts\msyh.ttc", r"C:\Windows\Fonts\simhei.ttf"):
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()


def trim(im):
    a = im.split()[-1]
    bb = a.point(lambda v: 255 if v > 10 else 0).getbbox()
    return im.crop(bb) if bb else im


def load(name, w):
    src = trim(Image.open(os.path.join(RAW, name + ".png")).convert("RGBA"))
    h = max(1, round(src.size[1] * w / src.size[0]))
    im = src.resize((w, h), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=1.0, percent=55, threshold=0))
    im.putalpha(src.resize((w, h), Image.LANCZOS).split()[-1].point(lambda v: 0 if v < 70 else v))
    im.save(os.path.join(OUT, name + ".png"))
    return im


SIZES = {"player": 104, "brick": 78, "paper": 56, "plastic": 52, "metal": 56,
         "glass": 58, "minion": 74, "boss": 268, "gate": 118}
sp = {k: load(k, v) for k, v in SIZES.items()}

bg = Image.open(os.path.join(RAW, "bg.png")).convert("RGB").resize((W, H), Image.LANCZOS)
img = bg.copy()
d = ImageDraw.Draw(img, "RGBA")


def put(name, cx, base_y, scale=1.0, alpha=255):
    s = sp[name]
    if scale != 1.0:
        s = s.resize((max(1, int(s.size[0] * scale)), max(1, int(s.size[1] * scale))), Image.LANCZOS)
    x = int(cx - s.size[0] / 2)
    y = int(base_y - s.size[1])
    if alpha < 255:
        s = s.copy()
        s.putalpha(s.split()[-1].point(lambda v: v * alpha // 255))
    img.paste(s, (x, y), s)


put("gate", 655, 392)
put("brick", 505, 468)
put("player", 300, 524)
put("boss", 1120, 660)

spots = [(170, 690, "paper", 0.95), (250, 612, "plastic", 1.0), (420, 646, "metal", 0.95),
         (505, 592, "glass", 1.0), (612, 692, "paper", 0.9), (900, 690, "metal", 0.95),
         (762, 702, "paper", 0.9), (980, 622, "glass", 0.9), (1055, 705, "glass", 0.85),
         (398, 402, "metal", 0.78), (866, 432, "plastic", 0.78), (700, 470, "paper", 0.72)]
for x, y, k, s in spots:
    put(k, x, y, scale=s)

put("minion", 838, 566, scale=0.95)

# 吞噬范围：地面椭圆（不是正圆，兑现 2.5D 透视）
cx, cy = 300, 536
d.ellipse([cx - 92, cy - 32, cx + 92, cy + 32], outline=(80, 226, 208, 130), width=2)
d.ellipse([cx - 92, cy - 32, cx + 92, cy + 32], outline=(80, 226, 208, 35), width=6)

# 暗角
vig = Image.new("L", (W, H), 0)
ImageDraw.Draw(vig).ellipse([-W * 0.25, -H * 0.35, W * 1.25, H * 1.35], fill=255)
vig = vig.filter(ImageFilter.GaussianBlur(150))
dark = Image.new("RGB", (W, H), (6, 8, 12))
img = Image.composite(img, Image.blend(img, dark, 0.5), vig)

# HUD
d = ImageDraw.Draw(img, "RGBA")
d.text((24, 14), "第 1 关 · 前厅（教学）", font=font(19, True), fill=PAPER)
d.text((24, 42), "目标 1/4 · 压出 1 块砖", font=font(15), fill=CYAN)

d.rounded_rectangle([24, 76, 240, 132], 8, fill=(10, 14, 18, 150), outline=(60, 74, 88, 170), width=1)
d.text((36, 86), "胃袋", font=font(13), fill=GREY)
for i in range(3):
    x = 80 + i * 22
    if i < 2:
        d.rounded_rectangle([x, 84, x + 16, 102], 3, fill=(150, 132, 96, 210))
    else:
        d.rounded_rectangle([x, 84, x + 16, 102], 3, outline=(110, 122, 136, 110), width=1)
d.text((152, 86), "砖架 1/4", font=font(13), fill=GREY)
d.rounded_rectangle([152, 106, 226, 112], 3, fill=(40, 50, 60, 200))
d.rounded_rectangle([152, 106, 170, 112], 3, fill=CYAN)

bx, by = W - 320, 24
d.text((bx, by), "二号压缩机", font=font(14), fill=(222, 192, 152))
d.rounded_rectangle([bx, by + 22, bx + 276, by + 36], 4, fill=(28, 18, 16, 200), outline=(96, 62, 44, 190), width=1)
d.rounded_rectangle([bx + 2, by + 24, bx + 274, by + 34], 3, fill=(180, 58, 34))
d.text((bx + 222, by + 40), "760 / 760", font=font(12), fill=(190, 160, 140))

sk = [("吐砖 J", -1), ("冲刺 L", 0.35), ("磁吸 K", -1), ("护盾 E", 0.8)]
sx = W - 336
for i, (nm, cd) in enumerate(sk):
    x = sx + i * 80
    y = H - 82
    d.rounded_rectangle([x, y, x + 66, y + 52], 10, fill=(10, 14, 18, 165), outline=(58, 72, 86, 180), width=1)
    d.text((x + 9, y + 7), nm, font=font(13), fill=PAPER)
    if cd < 0:
        d.text((x + 9, y + 30), "就绪", font=font(12), fill=CYAN)
    else:
        d.rounded_rectangle([x + 8, y + 32, x + 58, y + 40], 3, fill=(30, 38, 46, 220))
        d.rounded_rectangle([x + 8, y + 32, x + 8 + int(50 * (1 - cd)), y + 40], 3, fill=(240, 160, 60))

img.save(os.path.join(SHOT, "preview_25d.png"))
print("saved")

