"""AURA app icons, favicons and social image.

Backgrounds are painted with the same original lo-fi engine as the album art
(scripts/generate-lofi-art.py): moonlit sky, cherry blossoms, city lights. The AURA mark and
wordmark are composited on top from the vector sources in public/brand (rendered with
rsvg-convert), so every icon uses the exact same logo geometry.

Run after `node scripts/generate-brand.mjs`:
    python3 scripts/generate-icons.py
Requires numpy, Pillow and rsvg-convert.
"""

import importlib.util
import io
import math
import os
import random
import subprocess

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(__file__)
spec = importlib.util.spec_from_file_location("lofi", os.path.join(HERE, "generate-lofi-art.py"))
lofi = importlib.util.module_from_spec(spec)
spec.loader.exec_module(lofi)

ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, "public", "icons")
BRAND = os.path.join(ROOT, "public", "brand")
FONT = os.path.join(ROOT, "node_modules", "geist", "dist", "fonts", "geist-sans", "Geist-Medium.ttf")


def svg(name, width):
    png = subprocess.run(["rsvg-convert", "-w", str(width), os.path.join(BRAND, name)], check=True, capture_output=True).stdout
    return Image.open(io.BytesIO(png)).convert("RGBA")


def blossoms(img, rng, cx, cy, spread, count):
    """Cherry-blossom canopy: clusters of soft pink petals with lighter highlights."""
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for _ in range(count):
        a = rng.uniform(0, 2 * math.pi)
        r = spread * rng.random() ** 0.6
        x, y = cx + math.cos(a) * r * 1.3, cy + math.sin(a) * r * 0.8
        s = rng.uniform(6, 16) * (img.size[0] / 1024)
        col = rng.choice([(255, 170, 205), (255, 190, 220), (245, 150, 195), (255, 214, 232)])
        d.ellipse([x - s, y - s, x + s, y + s], fill=col + (int(rng.uniform(170, 240)),))
    img.alpha_composite(layer.filter(ImageFilter.GaussianBlur(1.2)))
    # branch
    d = ImageDraw.Draw(img)
    w = img.size[0]
    d.line([(cx - spread * 1.4, cy + spread * 1.4), (cx - spread * 0.3, cy + spread * 0.2), (cx + spread * 0.5, cy - spread * 0.1)], fill=(40, 24, 60, 255), width=max(3, int(w / 90)))


def scene(size, seed=7, wide=False):
    """Moonlit lo-fi city with cherry blossoms, painted at 1024 then resized."""
    S = lofi.S
    rng = random.Random(f"aura-brand-{seed}")
    base = lofi.sky("#0c0b33", "#3b2f9a", "#c08ad8", rng)
    img = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8)).convert("RGBA")
    lofi.draw_stars(img, rng, 0.9)
    # moon top-right
    mx, my, mr = S * 0.74, S * 0.2, S * 0.1
    img.alpha_composite(lofi.glow_layer(img.size, mx, my, mr * 2.8, (220, 210, 255), 120))
    moon = Image.new("RGBA", img.size, (0, 0, 0, 0))
    md = ImageDraw.Draw(moon)
    md.ellipse([mx - mr, my - mr, mx + mr, my + mr], fill=(252, 246, 232, 255))
    for _ in range(7):
        a, dd, rr = rng.uniform(0, 6.3), rng.uniform(0, mr * 0.6), rng.uniform(mr * 0.08, mr * 0.2)
        md.ellipse([mx + math.cos(a) * dd - rr, my + math.sin(a) * dd - rr, mx + math.cos(a) * dd + rr, my + math.sin(a) * dd + rr], fill=(226, 218, 236, 255))
    img.alpha_composite(moon.filter(ImageFilter.GaussianBlur(1.0)))
    lofi.draw_meteors(img, rng, 1)
    lofi.draw_cloud(img, rng, S * 0.25, S * 0.42, 420, (88, 70, 170), (255, 205, 230), 220)
    lofi.draw_cloud(img, rng, S * 0.85, S * 0.55, 380, (110, 80, 180), (255, 190, 220), 230)
    lofi.draw_city(img, rng, S * 0.8, 2, (59, 47, 154), (255, 206, 150))
    blossoms(img, rng, S * 0.08, S * 0.1, S * 0.2, 260)
    out = lofi.finish(img, rng, 0.035, vignette=0.25)
    if wide:
        return out
    return out.resize((size, size), Image.LANCZOS)


def with_mark(bg, mark_scale, glow=True, offset_y=0.02):
    size = bg.size[0]
    m = svg("aura-mark.svg", int(size * mark_scale))
    x = (size - m.size[0]) // 2
    y = int((size - m.size[1]) / 2 + size * offset_y)
    out = bg.copy().convert("RGBA")
    if glow:
        halo = Image.new("RGBA", out.size, (0, 0, 0, 0))
        a = m.split()[3].point(lambda v: v)
        glow_img = Image.new("RGBA", m.size, (210, 190, 255, 0))
        glow_img.putalpha(a)
        halo.alpha_composite(glow_img, (x, y))
        out.alpha_composite(halo.filter(ImageFilter.GaussianBlur(size * 0.03)))
        # darken behind the mark a touch for contrast
        shade = Image.new("RGBA", out.size, (0, 0, 0, 0))
        ImageDraw.Draw(shade).ellipse([size * 0.2, size * 0.2, size * 0.8, size * 0.84], fill=(16, 10, 50, 90))
        out.alpha_composite(shade.filter(ImageFilter.GaussianBlur(size * 0.08)))
    out.alpha_composite(m, (x, y))
    return out


def rounded(img, radius_frac=0.225):
    size = img.size[0]
    mask = Image.new("L", (size * 4, size * 4), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, size * 4 - 1, size * 4 - 1], radius=int(size * 4 * radius_frac), fill=255)
    mask = mask.resize((size, size), Image.LANCZOS)
    out = img.copy()
    out.putalpha(mask)
    return out


def og_image():
    W, H = 1200, 630
    wide = scene(1024, seed=11, wide=True).resize((1200, 1200), Image.LANCZOS)
    canvas = wide.crop((0, 170, 1200, 800)).convert("RGBA")  # mostly sky; the city sits low
    shade = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(shade).ellipse([120, 90, 1080, 520], fill=(14, 10, 46, 150))
    canvas.alpha_composite(shade.filter(ImageFilter.GaussianBlur(60)))
    wm = svg("aura-wordmark.svg", 760)
    canvas.alpha_composite(wm, ((W - wm.size[0]) // 2, 150))
    font = ImageFont.truetype(FONT, 26)
    text = "WHERE MUSIC MEETS ATMOSPHERE"
    spaced = " ".join(text)  # wide letter-spacing like the concept
    d = ImageDraw.Draw(canvas)
    tw = d.textlength(spaced, font=font)
    d.text(((W - tw) / 2, 455), spaced, font=font, fill=(226, 216, 255, 235))
    return canvas.convert("RGB")


def main():
    os.makedirs(OUT, exist_ok=True)
    master = scene(1024)
    any_icon = rounded(with_mark(master, 0.64))
    full = with_mark(master, 0.64)
    maskable = with_mark(master, 0.5)  # mark inside the 80% safe zone
    for s in (192, 512):
        any_icon.resize((s, s), Image.LANCZOS).save(os.path.join(OUT, f"icon-{s}.png"), optimize=True)
        maskable.resize((s, s), Image.LANCZOS).save(os.path.join(OUT, f"icon-maskable-{s}.png"), optimize=True)
    full.resize((180, 180), Image.LANCZOS).convert("RGB").save(os.path.join(OUT, "apple-touch-icon.png"), optimize=True)
    # Favicons from the simplified favicon SVG (legible at 16–64 px).
    fav = svg("aura-favicon.svg", 256)
    for s in (32, 64):
        fav.resize((s, s), Image.LANCZOS).save(os.path.join(OUT, f"favicon-{s}.png"), optimize=True)
    fav.save(os.path.join(ROOT, "app", "favicon.ico"), sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])
    og = og_image()
    og.save(os.path.join(ROOT, "public", "brand", "aura-social.jpg"), quality=88, optimize=True, progressive=True)
    og.save(os.path.join(ROOT, "app", "opengraph-image.jpg"), quality=88, optimize=True, progressive=True)
    print("icons written")


if __name__ == "__main__":
    main()
