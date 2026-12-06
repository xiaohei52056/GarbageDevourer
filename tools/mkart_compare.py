# -*- coding: utf-8 -*-
"""矢量版 vs 厚涂版 对比图。"""
import os
from PIL import Image, ImageDraw, ImageFont

SHOT = r"D:\vibe coding\垃圾吞噬者\截图\art"
PAPER = (232, 223, 200)


def font(size):
    for p in (r"C:\Windows\Fonts\msyh.ttc", r"C:\Windows\Fonts\simhei.ttf"):
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()


a = Image.open(os.path.join(SHOT, "mock_full_vec.png")).convert("RGB")
b = Image.open(os.path.join(SHOT, "mock_full_paint.png")).convert("RGB")
W = a.size[0]
SC = 0.78
aw, ah = int(W * SC), int(a.size[1] * SC)
a2 = a.resize((aw, ah), Image.LANCZOS)
b2 = b.resize((aw, ah), Image.LANCZOS)

W2 = aw + 48
H2 = 96 + (ah + 62) * 2 + 24
out = Image.new("RGB", (W2, H2), (20, 25, 32))
d = ImageDraw.Draw(out)
d.text((24, 22), "同一画面 · 两种风格对比", font=font(30), fill=PAPER)
y = 84
for tag, im, color in (("A · 扁平霓虹矢量", a2, (53, 224, 208)), ("B · 手绘厚涂卡通", b2, (240, 130, 30))):
    d.text((24, y), tag, font=font(22), fill=color)
    out.paste(im, (24, y + 36))
    y += ah + 62
out.save(os.path.join(SHOT, "compare_ab.png"))
print("ok", out.size)
