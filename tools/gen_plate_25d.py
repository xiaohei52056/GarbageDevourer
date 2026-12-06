# 压块机台面：整块烘进贴图（钢框 + 内凹压槽 + 加强筋 + 四角护板）
import os, random
from PIL import Image, ImageDraw
OUT = r"D:\vibe coding\垃圾吞噬者\game\assets\art\tex"
PW = 256; RAD = 11; INSET = 12
rnd = random.Random(91307)
def cl(v): return max(0, min(255, int(v)))

plate = Image.new("RGBA", (PW, PW), (0, 0, 0, 0))
dp = ImageDraw.Draw(plate)

# 1) 钢框底：铺满整块画布（圆角交给 mask，不能留透明边）
for y in range(PW):
    k = 1.0 + 0.05 * ((y % 24) / 24.0 - 0.5)
    dp.line([(0, y), (PW, y)], fill=(cl(110 * k), cl(124 * k), cl(140 * k), 255))
for _ in range(900):
    y = rnd.randint(0, PW - 1)
    x0 = rnd.randint(0, PW - 30); ln = rnd.randint(6, 30); k = rnd.uniform(0.9, 1.1)
    dp.line([(x0, y), (x0 + ln, y)], fill=(cl(110 * k), cl(124 * k), cl(140 * k), 255))

# 2) 内凹压槽
dp.rounded_rectangle([INSET, INSET, PW - INSET - 1, PW - INSET - 1], radius=9, fill=(52, 63, 78, 255))
for y in range(INSET + 8, PW - INSET - 2):
    if rnd.random() < 0.45:
        k = rnd.uniform(0.94, 1.06); x0 = rnd.randint(INSET + 3, PW - INSET - 24)
        dp.line([(x0, y), (x0 + rnd.randint(6, 20), y)], fill=(cl(52 * k), cl(63 * k), cl(78 * k), 255))
dp.rounded_rectangle([INSET + 1, INSET + 1, PW - INSET - 2, INSET + 8], radius=4, fill=(38, 47, 58, 255))

# 3) 压槽里两道加强筋
for gy in (PW // 3, PW * 2 // 3):
    dp.rounded_rectangle([42, gy, PW - 42, gy + 6], radius=3, fill=(88, 101, 117, 255))
    dp.line([(42, gy + 6), (PW - 42, gy + 6)], fill=(40, 49, 61, 255))

# 4) 钢框倒角：外沿亮、靠压槽处暗
dp.rounded_rectangle([0, 0, PW - 1, PW - 1], radius=RAD, outline=(152, 167, 184, 255), width=2)
dp.rounded_rectangle([INSET - 2, INSET - 2, PW - INSET + 1, PW - INSET + 1], radius=10, outline=(34, 42, 53, 255), width=2)

# 5) 四角护板 + 螺丝
CS = 24
for (ox, oy) in ((3, 3), (PW - 3 - CS, 3), (3, PW - 3 - CS), (PW - 3 - CS, PW - 3 - CS)):
    dp.rectangle([ox, oy, ox + CS, oy + CS], fill=(80, 93, 109, 255))
    dp.line([(ox, oy), (ox + CS, oy)], fill=(134, 149, 166, 255))
    dp.line([(ox, oy + CS), (ox + CS, oy + CS)], fill=(46, 56, 68, 255))
    for (sx2, sy2) in ((ox + 5, oy + 5), (ox + CS - 5, oy + CS - 5)):
        dp.ellipse([sx2 - 2, sy2 - 2, sx2 + 2, sy2 + 2], fill=(178, 192, 208, 255))

# 6) 圆角裁切
mask = Image.new("L", (PW, PW), 0)
ImageDraw.Draw(mask).rounded_rectangle([0, 0, PW - 1, PW - 1], radius=RAD, fill=255)
plate.putalpha(mask)
plate.save(os.path.join(OUT, "plate.png"))
print("plate ok")
