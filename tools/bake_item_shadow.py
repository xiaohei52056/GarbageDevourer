from PIL import Image, ImageDraw, ImageFilter
import os, shutil

SRC = r'D:\vibe coding\垃圾吞噬者\game\assets\art\items\small'
DST = r'D:\vibe coding\垃圾吞噬者\game\build\web-mobile\items'
BAK = r'D:\vibe coding\垃圾吞噬者\game\assets\art\items\small_raw'
os.makedirs(BAK, exist_ok=True)

for n in ['metal', 'plastic', 'paper', 'glass', 'brick']:
    p = os.path.join(SRC, n + '.png')
    bp = os.path.join(BAK, n + '.png')
    if not os.path.exists(bp):
        shutil.copy2(p, bp)
    art = Image.open(bp).convert('RGBA')
    W, H = art.size
    canvas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    # 接触阴影：软边深色椭圆，压在物体底部
    sh = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(sh)
    cx, cy = W * 0.5, H * 0.88
    rx, ry = W * 0.33, H * 0.072
    d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=(0, 0, 0, 112))
    sh = sh.filter(ImageFilter.GaussianBlur(1.1))
    canvas.alpha_composite(sh)
    canvas.alpha_composite(art)
    canvas.save(p)
    canvas.save(os.path.join(DST, n + '.png'))
print('done')
