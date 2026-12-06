# 重新出散料图：Kenney 式干净扁平（无 posterize、无噪点），去白底、缩放、轻调色（向量化处理，快）
import os, urllib.request
from PIL import Image, ImageEnhance, ImageChops

SRC = r"game\assets\art\items"
RAW = os.path.join(SRC, "small_raw")
os.makedirs(RAW, exist_ok=True)

URLS = {
    "metal":   "https://aka.doubaocdn.com/s/3MWX9if0si",
    "plastic": "https://aka.doubaocdn.com/s/poAd7PZCp6",
    "paper":   "https://aka.doubaocdn.com/s/6iQZ2KM3ie",
    "glass":   "https://aka.doubaocdn.com/s/79slW76KlD",
    "brick":   "https://aka.doubaocdn.com/s/AjC1fKaORy",
}

GRADE = {
    "metal":   (0.58, 0.84),
    "plastic": (0.92, 1.00),
    "paper":   (0.52, 0.90),
    "glass":   (0.48, 0.88),
    "brick":   (0.74, 0.90),
}

SIZE = 128

def key_white(im, th=236, soft=214):
    im = im.convert("RGBA")
    r, g, b, a0 = im.split()
    m = ImageChops.darker(ImageChops.darker(r, g), b)
    key = m.point(lambda v: 0 if v >= th else (255 if v <= soft else int(255 * (th - v) / float(th - soft))))
    # 原图本身可能已带透明底，两者取交（逐通道乘）
    a = ImageChops.multiply(a0, key)
    im.putalpha(a)
    return im

for name, url in URLS.items():
    p = os.path.join(SRC, name + ".png")
    if not os.path.exists(p):
        urllib.request.urlretrieve(url, p)
    im = key_white(Image.open(p))
    bbox = im.split()[3].getbbox()
    if bbox:
        im = im.crop(bbox)
    w, h = im.size
    side = max(w, h)
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    canvas.paste(im, ((side - w) // 2, (side - h) // 2))
    canvas = canvas.resize((SIZE, SIZE), Image.LANCZOS)
    rgb = canvas.convert("RGB")
    sat, bri = GRADE[name]
    rgb = ImageEnhance.Color(rgb).enhance(sat)
    rgb = ImageEnhance.Brightness(rgb).enhance(bri)
    out = Image.merge("RGBA", (*rgb.split(), canvas.split()[3]))
    out.save(os.path.join(RAW, name + ".png"), optimize=True)
    print(name, out.size)
