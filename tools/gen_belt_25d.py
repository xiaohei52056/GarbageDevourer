import os, random
from PIL import Image, ImageDraw
OUT = r"D:\vibe coding\垃圾吞噬者\game\assets\art\tex"
BW, BH = 192, 56
rnd = random.Random(4412)
def cl(v): return max(0, min(255, int(v)))
belt = Image.new("RGB", (BW, BH), (66, 77, 91))
db = ImageDraw.Draw(belt)
for y in range(BH):
    if y < 5 or y > BH - 6: c = (40, 48, 60)
    elif y < 13 or y > BH - 14: c = (56, 66, 80)
    else: c = (78, 90, 106)
    db.line([(0, y), (BW, y)], fill=c)
# 横向肋条：亮脊 + 暗槽，读感更强
for x in range(0, BW, 48):
    db.rectangle([x, 2, x + 2, BH - 3], fill=(118, 132, 150))
    db.rectangle([x + 3, 2, x + 6, BH - 3], fill=(34, 42, 53))
    db.rectangle([x + 7, 2, x + 9, BH - 3], fill=(92, 105, 122))
for _ in range(140):
    px, py = rnd.randint(0, BW - 1), rnd.randint(6, BH - 7)
    k = rnd.uniform(0.9, 1.08)
    db.point((px, py), fill=(cl(78 * k), cl(90 * k), cl(106 * k)))
belt.save(os.path.join(OUT, "belt.png"))
print("belt ok")
