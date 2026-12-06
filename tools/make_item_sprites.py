import os
from PIL import Image, ImageOps, ImageEnhance

src = r"game\assets\art\items"
out = r"game\assets\art\items\small"
os.makedirs(out, exist_ok=True)

# 每种材质单独调色：把生成素材的色相/饱和拉回场景色板
GRADE = {
    "metal":   (0.32, 1.16),
    "plastic": (0.85, 1.20),
    "paper":   (0.70, 1.02),
    "glass":   (0.55, 0.96),
    "brick":   (0.45, 1.00),
}

for name in ["metal", "plastic", "paper", "glass", "brick"]:
    p = os.path.join(src, name + ".png")
    im = Image.open(p).convert("RGBA")
    bbox = im.split()[3].getbbox()
    if bbox:
        im = im.crop(bbox)
    w, h = im.size
    side = max(w, h)
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    canvas.paste(im, ((side - w) // 2, (side - h) // 2))
    canvas = canvas.resize((112, 112), Image.LANCZOS)

    r, g, b, a = canvas.split()
    rgb = ImageOps.posterize(Image.merge("RGB", (r, g, b)), 2)
    sat, bri = GRADE[name]
    rgb = ImageEnhance.Color(rgb).enhance(sat)
    rgb = ImageEnhance.Brightness(rgb).enhance(bri)
    canvas = Image.merge("RGBA", (*rgb.split(), a))

    q = os.path.join(out, name + ".png")
    canvas.save(q, optimize=True)
    print(name, os.path.getsize(q))
