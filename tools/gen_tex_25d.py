# 生成 2.5D 场景贴图：地砖 / 传送带皮带 / 压块机台面
# 输出到 game/assets/art/tex/，构建后需复制到 build/web-mobile/tex/
import os
import random
from PIL import Image, ImageDraw

OUT = r'D:\vibe coding\垃圾吞噬者\game\assets\art\tex'
os.makedirs(OUT, exist_ok=True)

CELL = 84
N = 4
S = CELL * N  # 336


def clamp(v):
    return max(0, min(255, int(v)))


# ---------------- 地砖 ----------------
rnd = random.Random(20261203)
img = Image.new('RGB', (S, S), (104, 86, 62))
d = ImageDraw.Draw(img)

for cy in range(N):
    for cx in range(N):
        x0, y0 = cx * CELL, cy * CELL
        base = rnd.uniform(0.90, 1.09)
        col = (clamp(104 * base), clamp(86 * base), clamp(62 * base))
        d.rectangle([x0, y0, x0 + CELL - 1, y0 + CELL - 1], fill=col)
        # 板面轻微色差：右下角压暗
        d.polygon([(x0, y0 + CELL - 1), (x0 + CELL - 1, y0 + CELL - 1), (x0 + CELL - 1, y0)],
                  fill=(clamp(col[0] * 0.97), clamp(col[1] * 0.97), clamp(col[2] * 0.97)))
        # 左上受光边
        d.line([(x0, y0), (x0 + CELL - 1, y0)], fill=(clamp(col[0] * 1.16), clamp(col[1] * 1.16), clamp(col[2] * 1.14)))
        d.line([(x0, y0), (x0, y0 + CELL - 1)], fill=(clamp(col[0] * 1.10), clamp(col[1] * 1.10), clamp(col[2] * 1.09)))
        # 右下砖缝（浅，只做分块，不做黑线）
        d.line([(x0 + CELL - 2, y0), (x0 + CELL - 2, y0 + CELL - 1)], fill=(clamp(col[0] * 0.74), clamp(col[1] * 0.74), clamp(col[2] * 0.74)))
        d.line([(x0, y0 + CELL - 2), (x0 + CELL - 1, y0 + CELL - 2)], fill=(clamp(col[0] * 0.80), clamp(col[1] * 0.80), clamp(col[2] * 0.80)))
        # 板面颗粒
        for _ in range(60):
            px = rnd.randint(x0 + 2, x0 + CELL - 4)
            py = rnd.randint(y0 + 2, y0 + CELL - 4)
            k = rnd.uniform(0.94, 1.06)
            d.point((px, py), fill=(clamp(col[0] * k), clamp(col[1] * k), clamp(col[2] * k)))

# 污渍：低对比实心斑块，不用描边圈（描边圈会读成"涂鸦"）
for _ in range(12):
    px, py = rnd.randint(0, S - 1), rnd.randint(0, S - 1)
    rr = rnd.randint(10, 26)
    k = rnd.uniform(0.93, 0.98)
    d.ellipse([px - rr, py - int(rr * 0.4), px + rr, py + int(rr * 0.4)],
              fill=(clamp(104 * k), clamp(86 * k), clamp(62 * k)))

# 四角铆钉（每格一角，形成 84px 节奏）
for cy in range(N):
    for cx in range(N):
        px, py = cx * CELL + 6, cy * CELL + 6
        d.ellipse([px - 2, py - 2, px + 2, py + 2], fill=(128, 110, 84))
        d.ellipse([px - 1, py - 1, px + 1, py + 1], fill=(92, 76, 54))

img.save(os.path.join(OUT, 'floor.png'))

# ---------------- 传送带皮带 ----------------
BW, BH = 192, 56
belt = Image.new('RGB', (BW, BH), (66, 77, 91))
db = ImageDraw.Draw(belt)
for y in range(BH):
    # 上下压暗，中段稍亮
    if y < 6 or y > BH - 7:
        c = (44, 53, 65)
    elif y < 14 or y > BH - 15:
        c = (58, 68, 82)
    else:
        c = (76, 88, 103)
    db.line([(0, y), (BW, y)], fill=c)
# 横向肋条（48px 一拍，左右可拼）
for x in range(0, BW, 48):
    db.rectangle([x, 3, x + 2, BH - 4], fill=(96, 110, 128))
    db.rectangle([x + 3, 3, x + 6, BH - 4], fill=(48, 57, 70))
    db.rectangle([x + 7, 3, x + 8, BH - 4], fill=(84, 97, 113))
# 皮带磨损
for _ in range(120):
    px, py = rnd.randint(0, BW - 1), rnd.randint(6, BH - 7)
    k = rnd.uniform(0.9, 1.08)
    db.point((px, py), fill=(clamp(76 * k), clamp(88 * k), clamp(103 * k)))
belt.save(os.path.join(OUT, 'belt.png'))

# ---------------- 压块机台面 ----------------
PW = 256
RAD = 11
plate = Image.new('RGBA', (PW, PW), (0, 0, 0, 0))
dp = ImageDraw.Draw(plate)
for y in range(PW):
    k = 1.0 + 0.06 * ((y % 32) / 32.0 - 0.5)
    dp.line([(RAD, y), (PW - RAD, y)], fill=(clamp(96 * k), clamp(110 * k), clamp(126 * k), 255))
# 拉丝
for _ in range(900):
    y = rnd.randint(RAD, PW - RAD - 1)
    x0 = rnd.randint(RAD, PW - RAD - 40)
    ln = rnd.randint(8, 40)
    k = rnd.uniform(0.9, 1.1)
    dp.line([(x0, y), (x0 + ln, y)], fill=(clamp(96 * k), clamp(110 * k), clamp(126 * k), 255))
# 几处油污与磨损
for _ in range(10):
    px, py = rnd.randint(RAD + 10, PW - RAD - 10), rnd.randint(RAD + 10, PW - RAD - 10)
    rr = rnd.randint(10, 34)
    dp.ellipse([px - rr, py - rr // 2, px + rr, py + rr // 2],
               fill=(clamp(84 + rnd.randint(-6, 6)), clamp(96 + rnd.randint(-6, 6)), clamp(112 + rnd.randint(-6, 6)), 255))

# 台面结构：两道拼板缝（三分），板缝两侧一亮一暗，读成"拼装钢板"
for gy in (PW // 3, PW * 2 // 3):
    dp.line([(RAD, gy - 1), (PW - RAD, gy - 1)], fill=(126, 140, 156, 255))
    dp.line([(RAD, gy), (PW - RAD, gy)], fill=(72, 84, 98, 255))
    dp.line([(RAD, gy + 1), (PW - RAD, gy + 1)], fill=(88, 100, 114, 255))
# 四角护板：一块略暗的 L 形贴片 + 两颗小螺丝
CS = 34
for (ox, oy) in ((RAD, RAD), (PW - RAD - CS, RAD), (RAD, PW - RAD - CS), (PW - RAD - CS, PW - RAD - CS)):
    dp.rectangle([ox, oy, ox + CS, oy + CS], fill=(86, 99, 114, 255))
    dp.line([(ox, oy + CS), (ox + CS, oy + CS)], fill=(64, 75, 88, 255))
    dp.line([(ox + CS, oy), (ox + CS, oy + CS)], fill=(64, 75, 88, 255))
    dp.ellipse([ox + 6, oy + 6, ox + 10, oy + 10], fill=(150, 164, 180, 255))
    dp.ellipse([ox + CS - 10, oy + CS - 10, ox + CS - 6, oy + CS - 6], fill=(150, 164, 180, 255))

# 圆角裁切：Sprite 是矩形，圆角必须烘进 alpha，否则四角会戳出机壳
mask = Image.new('L', (PW, PW), 0)
ImageDraw.Draw(mask).rounded_rectangle([0, 0, PW - 1, PW - 1], radius=RAD, fill=255)
plate.putalpha(mask)
plate.save(os.path.join(OUT, 'plate.png'))

print('written', OUT)
