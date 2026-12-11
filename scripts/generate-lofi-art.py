"""AURA lo-fi artwork generator.

Paints ORIGINAL square illustrations (no source imagery, no copying) in seven themes:
moonlight, shooting-stars, cloud-nine, midnight-city, rainy-nights, sunset-dreams, nostalgia.
Every image is produced from a fixed seed, so re-running the script reproduces the exact
same set. Output: public/artwork/lofi/<theme>-<n>.webp (640px) and <theme>-<n>-sm.webp (200px).

Usage: python3 scripts/generate-lofi-art.py [out_dir] [variants_per_theme]
Requires numpy + Pillow.
"""

import json
import math
import os
import random
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

S = 1024  # paint at 2x, downsample for anti-aliasing


def hexrgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))


def mix(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def shift(c, k):
    return tuple(max(0, min(255, int(v * k))) for v in c)


THEMES = {
    "moonlight": dict(
        skies=[("#0a0a2e", "#2b1f6e", "#7b62c9"), ("#070b2a", "#25307a", "#8c7ae0"), ("#100828", "#3a1d6b", "#a77fd8")],
        cloud=("#3b2f86", "#e8e2ff"), moon="crescent", stars=1.0, city=0.0, rain=False, sun=False, meteors=(0, 1), grain=0.05,
    ),
    "shooting-stars": dict(
        skies=[("#0b1745", "#3550a8", "#e7a6d4"), ("#081236", "#2c4a9e", "#f2b6d8"), ("#13114a", "#4a4fb8", "#ffc3dd")],
        cloud=("#c98bc3", "#ffe6f4"), moon="small", stars=0.8, city=0.0, rain=False, sun=False, meteors=(2, 5), grain=0.05,
    ),
    "cloud-nine": dict(
        skies=[("#6d86d8", "#a9bdf2", "#ffe0d2"), ("#7a8ee6", "#bcc8f6", "#ffe8c9"), ("#8a7fd8", "#c2b8f2", "#ffd9e0")],
        cloud=("#f4ecff", "#ffffff"), moon=None, stars=0.0, city=0.0, rain=False, sun=True, meteors=(0, 0), grain=0.04,
    ),
    "midnight-city": dict(
        skies=[("#090826", "#2a1c6a", "#8a64d0"), ("#06091f", "#1f2a6e", "#6e7fe0"), ("#0d0722", "#3b1a63", "#b56fc4")],
        cloud=("#35287a", "#d9ccff"), moon="full", stars=0.7, city=1.0, rain=False, sun=False, meteors=(0, 1), grain=0.05,
    ),
    "rainy-nights": dict(
        skies=[("#070a24", "#1e2160", "#5a54b0"), ("#060b22", "#1a2a5e", "#4f6fb8"), ("#0b0820", "#2a1d58", "#6a4fa8")],
        cloud=("#2a2763", "#a9a6e8"), moon=None, stars=0.0, city=0.8, rain=True, sun=False, meteors=(0, 0), grain=0.06,
    ),
    "sunset-dreams": dict(
        skies=[("#2b2a78", "#d26a9e", "#ffb37a"), ("#33307f", "#e47a95", "#ffc27d"), ("#272063", "#c45fa5", "#ff9f7a")],
        cloud=("#a8608e", "#ffd9b0"), moon=None, stars=0.1, city=0.6, rain=False, sun=True, meteors=(0, 0), grain=0.05,
    ),
    "nostalgia": dict(
        skies=[("#2c2650", "#9a6f8e", "#f0c08a"), ("#262a52", "#8a7a9a", "#e8c79a"), ("#30214a", "#a46a7a", "#f4b88a")],
        cloud=("#8e6f8c", "#ffe3b8"), moon="faint", stars=0.15, city=0.5, rain=False, sun=True, meteors=(0, 0), grain=0.1, poles=True,
    ),
}


def sky(top, mid, hor, rng):
    t, m, h = (np.array(hexrgb(c), np.float32) for c in (top, mid, hor))
    y = np.linspace(0, 1, S)[:, None]
    k1 = np.clip(y / 0.6, 0, 1)
    k2 = np.clip((y - 0.55) / 0.45, 0, 1)
    col = t[None, None, :] * (1 - k1[..., None]) + m[None, None, :] * k1[..., None]
    col = col * (1 - k2[..., None]) + h[None, None, :] * k2[..., None]
    col = np.repeat(col, S, axis=1)
    # soft diagonal light bloom
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32) / S
    cx, cy = rng.uniform(0.2, 0.8), rng.uniform(0.2, 0.5)
    bloom = np.exp(-(((xx - cx) ** 2) + ((yy - cy) ** 2)) * 4.5)[..., None]
    col = col + (h[None, None, :] - col) * bloom * 0.18
    return col


def tinted(size, mask, color):
    """Colour layer whose alpha is `mask` (blurring only the mask avoids dark fringes)."""
    layer = Image.new("RGBA", size, color + (0,))
    layer.putalpha(mask)
    return layer


def glow_layer(size, x, y, r, color, alpha):
    mask = Image.new("L", size, 0)
    ImageDraw.Draw(mask).ellipse([x - r, y - r, x + r, y + r], fill=alpha)
    return tinted(size, mask.filter(ImageFilter.GaussianBlur(r * 0.6)), color)


def draw_stars(img, rng, amount):
    if amount <= 0:
        return
    layer = Image.new("RGBA", img.size, (255, 250, 255, 0))
    d = ImageDraw.Draw(layer)
    n = int(260 * amount)
    for _ in range(n):
        x, y = rng.uniform(0, S), rng.uniform(0, S * 0.62) ** 1.0
        r = rng.choice([1, 1, 1, 2, 2, 3])
        a = int(rng.uniform(120, 255))
        d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 250, 255, a))
        if r == 3 and rng.random() < 0.5:  # sparkle cross
            d.line([x - 10, y, x + 10, y], fill=(255, 255, 255, 120), width=1)
            d.line([x, y - 10, x, y + 10], fill=(255, 255, 255, 120), width=1)
    img.alpha_composite(layer.filter(ImageFilter.GaussianBlur(0.6)))
    img.alpha_composite(layer)


def draw_moon(img, rng, kind, light):
    if not kind:
        return None
    x, y = rng.uniform(S * 0.25, S * 0.78), rng.uniform(S * 0.14, S * 0.34)
    r = {"crescent": rng.uniform(70, 110), "full": rng.uniform(80, 120), "small": rng.uniform(34, 50), "faint": rng.uniform(60, 90)}[kind]
    img.alpha_composite(glow_layer(img.size, x, y, r * 2.6, light, 110 if kind != "faint" else 60))
    moon = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(moon)
    d.ellipse([x - r, y - r, x + r, y + r], fill=(250, 248, 255, 255 if kind != "faint" else 150))
    if kind == "crescent":
        ox = r * rng.uniform(0.35, 0.55) * rng.choice([-1, 1])
        mask = Image.new("L", img.size, 0)
        ImageDraw.Draw(mask).ellipse([x - r + ox, y - r - r * 0.15, x + r + ox, y + r - r * 0.15], fill=255)
        moon.putalpha(Image.fromarray(np.minimum(np.array(moon.split()[3]), 255 - np.array(mask)).astype(np.uint8)))
    elif kind in ("full", "faint"):
        cr = ImageDraw.Draw(moon)
        for _ in range(9):
            a = rng.uniform(0, 2 * math.pi)
            dd = rng.uniform(0, r * 0.65)
            rr = rng.uniform(r * 0.06, r * 0.2)
            cx, cy = x + math.cos(a) * dd, y + math.sin(a) * dd
            cr.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=(208, 206, 240, 255 if kind == "full" else 150))
    img.alpha_composite(moon.filter(ImageFilter.GaussianBlur(1.2)))
    return (x, y, r)


def draw_sun(img, rng, hor):
    x, y = rng.uniform(S * 0.3, S * 0.7), rng.uniform(S * 0.5, S * 0.66)
    r = rng.uniform(90, 140)
    img.alpha_composite(glow_layer(img.size, x, y, r * 3.2, mix(hor, (255, 255, 255), 0.4), 140))
    img.alpha_composite(glow_layer(img.size, x, y, r * 0.9, (255, 246, 225), 255))


def draw_meteors(img, rng, count):
    for _ in range(count):
        mask = Image.new("L", img.size, 0)
        d = ImageDraw.Draw(mask)
        x0, y0 = rng.uniform(S * 0.45, S * 1.0), rng.uniform(S * 0.02, S * 0.25)
        ang = math.radians(rng.uniform(140, 160))  # travelling down-left
        length = rng.uniform(180, 380)
        steps = 60
        for i in range(steps):
            t = i / steps  # 0 = tail, 1 = head
            x = x0 + math.cos(ang) * length * t
            y = y0 + math.sin(ang) * length * t
            a = int(255 * t ** 1.8)
            w = max(1, int(1 + 4 * t))
            d.ellipse([x - w, y - w, x + w, y + w], fill=a)
        hx, hy = x0 + math.cos(ang) * length, y0 + math.sin(ang) * length
        img.alpha_composite(tinted(img.size, mask.filter(ImageFilter.GaussianBlur(4)), (226, 214, 255)))
        img.alpha_composite(tinted(img.size, mask.filter(ImageFilter.GaussianBlur(0.8)), (255, 250, 255)))
        img.alpha_composite(glow_layer(img.size, hx, hy, 14, (255, 255, 255), 255))


def cloud_shape(rng, cx, cy, w):
    blobs = []
    n = rng.randint(6, 10)
    for i in range(n):
        t = i / (n - 1)
        bx = cx - w / 2 + t * w + rng.uniform(-w * 0.04, w * 0.04)
        br = w * rng.uniform(0.09, 0.17) * (0.6 + 0.7 * math.sin(t * math.pi))
        blobs.append((bx, cy - br * 0.45, br))
    return blobs


def draw_cloud(img, rng, cx, cy, w, body, rim, alpha=255):
    """Anime-style cloud: soft body, lighter crown, bright lit rim along the underside."""
    blobs = cloud_shape(rng, cx, cy, w)
    mask = Image.new("L", img.size, 0)
    d = ImageDraw.Draw(mask)
    for bx, by, br in blobs:
        d.ellipse([bx - br, by - br, bx + br, by + br], fill=255)
    d.rounded_rectangle([cx - w / 2, cy - w * 0.06, cx + w / 2, cy + w * 0.05], radius=int(w * 0.05), fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(2.2))
    m = np.array(mask).astype(np.float32) / 255
    up = np.zeros_like(m)
    k = int(max(6, w * 0.022))
    up[:-k] = m[k:]  # mask shifted up: whatever is not covered is the lower edge
    rim_band = np.clip(m - up, 0, 1)
    ys = np.arange(S, dtype=np.float32)[:, None]
    top = cy - w * 0.32
    grad = np.clip((ys - top) / (w * 0.4), 0, 1)  # 0 at crown → 1 at base
    crown = np.array(mix(body, rim, 0.38), np.float32)
    base = np.array(shift(body, 0.82), np.float32)
    col = crown[None, None, :] * (1 - grad[..., None]) + base[None, None, :] * grad[..., None]
    col = col * (1 - rim_band[..., None] * 0.95) + np.array(rim, np.float32)[None, None, :] * rim_band[..., None] * 0.95
    a = np.clip(m * (alpha / 255.0), 0, 1)
    rgba = np.dstack([col, a * 255]).astype(np.uint8)
    img.alpha_composite(Image.fromarray(rgba, "RGBA"))
    # soft puffs of light on the upper-left of a few lobes
    hl = Image.new("RGBA", img.size, mix(body, rim, 0.6) + (0,))
    hd = ImageDraw.Draw(hl)
    for bx, by, br in blobs[1:-1]:
        if rng.random() < 0.6:
            hd.ellipse([bx - br * 0.7, by - br * 0.85, bx + br * 0.1, by - br * 0.25], fill=mix(body, rim, 0.6) + (int(alpha * 0.28),))
    hl = hl.filter(ImageFilter.GaussianBlur(w * 0.03))
    hl.putalpha(Image.fromarray((np.array(hl.split()[3]).astype(np.float32) * m).astype(np.uint8)))
    img.alpha_composite(hl)


def draw_city(img, rng, base_y, layers, sky_mid, window, poles=False):
    for li in range(layers):
        depth = li / max(1, layers - 1)  # 0 = far, 1 = near
        col = mix(shift(sky_mid, 0.55), (14, 10, 36), 0.35 + depth * 0.55)
        layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
        d = ImageDraw.Draw(layer)
        win = Image.new("RGBA", img.size, window + (0,))
        wd = ImageDraw.Draw(win)
        x = -20
        ground = base_y + depth * 40
        while x < S + 20:
            bw = rng.uniform(40, 120) * (1 + depth * 0.8)
            bh = min(rng.uniform(60, 260) * (0.6 + depth * 0.9), ground - S * 0.3)
            top = ground - bh
            d.rectangle([x, top, x + bw, ground], fill=col + (255,))
            if rng.random() < 0.35:  # roof eaves / water tanks
                d.rectangle([x - 6, top - 6, x + bw + 6, top + 4], fill=col + (255,))
            if rng.random() < 0.2:
                d.rectangle([x + bw * 0.3, top - 30, x + bw * 0.34, top], fill=col + (255,))
            cell = 18 + depth * 10
            wy = top + 14
            while wy < ground - 10:
                wx = x + 8
                while wx < x + bw - 12:
                    if rng.random() < 0.32:
                        wd.rectangle([wx, wy, wx + cell * 0.45, wy + cell * 0.55], fill=window + (int(170 + 85 * rng.random()),))
                    wx += cell
                wy += cell * 1.1
            x += bw + rng.uniform(-6, 10)
        # atmospheric haze sits between depth layers
        haze = Image.new("RGBA", img.size, shift(sky_mid, 0.9) + (0,))
        ImageDraw.Draw(haze).rectangle([0, ground - 120, S, ground], fill=shift(sky_mid, 0.9) + (int(40 * (1 - depth)),))
        img.alpha_composite(haze.filter(ImageFilter.GaussianBlur(40)))
        img.alpha_composite(layer)
        img.alpha_composite(win.filter(ImageFilter.GaussianBlur(4)))
        img.alpha_composite(win)
    # street below the skyline: dark road fading into a soft glow at the vanishing point
    street_top = int(base_y + 40)
    st = np.zeros((S - street_top, S, 4), np.float32)
    yy = np.linspace(0, 1, S - street_top)[:, None]
    xx = np.linspace(-1, 1, S)[None, :]
    road = np.array(shift(sky_mid, 0.28), np.float32)
    glow = np.array(window, np.float32)
    g = np.exp(-(xx ** 2) * 18) * (1 - yy) * 0.35
    st[..., :3] = road * (1 - g[..., None]) + glow * g[..., None]
    st[..., 3] = 255
    img.alpha_composite(Image.fromarray(st.astype(np.uint8), "RGBA"), (0, street_top))
    if poles:
        d = ImageDraw.Draw(img)
        px = rng.uniform(S * 0.12, S * 0.3)
        d.rectangle([px, S * 0.25, px + 9, S], fill=(18, 12, 34, 255))
        d.rectangle([px - 50, S * 0.29, px + 60, S * 0.29 + 7], fill=(18, 12, 34, 255))
        for k in range(4):
            y0 = S * 0.29 + k * 6
            pts = [(px - 50 + 30 * k, y0)]
            for i in range(1, 21):
                t = i / 20
                pts.append((px - 50 + 30 * k + t * (S + 100), y0 + math.sin(t * math.pi) * 60 + t * 120))
            d.line(pts, fill=(18, 12, 34, 230), width=3)


def draw_rain(img, rng, color):
    layer = Image.new("RGBA", img.size, color + (0,))
    d = ImageDraw.Draw(layer)
    slant = rng.uniform(0.08, 0.22)
    for _ in range(900):
        x, y = rng.uniform(-100, S), rng.uniform(0, S)
        l = rng.uniform(20, 46)
        d.line([x, y, x + l * slant, y + l], fill=color + (int(rng.uniform(50, 120)),), width=2)
    img.alpha_composite(layer.filter(ImageFilter.GaussianBlur(0.7)))


def draw_reflections(img, rng, base_y, window, sky_mid):
    # wet street: mirror the lower band, blur vertically, darken
    arr = np.array(img).astype(np.float32)
    band_top = int(base_y + 40)
    h = S - band_top
    src = arr[band_top - h : band_top][::-1]
    if src.shape[0] != h:
        return
    refl = Image.fromarray(src.astype(np.uint8)).filter(ImageFilter.GaussianBlur(6))
    r = np.array(refl).astype(np.float32)
    r[..., :3] = r[..., :3] * 0.55 + np.array(shift(sky_mid, 0.35), np.float32) * 0.45
    arr[band_top:] = r
    out = Image.fromarray(arr.astype(np.uint8))
    d = ImageDraw.Draw(out)
    for _ in range(40):  # vertical light streaks
        x = rng.uniform(0, S)
        w = rng.uniform(3, 10)
        streak = Image.new("RGBA", out.size, window + (0,))
        ImageDraw.Draw(streak).rectangle([x, band_top, x + w, S], fill=window + (int(rng.uniform(40, 100)),))
        out.alpha_composite(streak.filter(ImageFilter.GaussianBlur(5)))
    img.paste(out)


def draw_umbrellas(img, rng, base_y):
    d = ImageDraw.Draw(img)
    for _ in range(rng.randint(1, 3)):
        x = rng.uniform(S * 0.15, S * 0.85)
        y = base_y + rng.uniform(70, 150)
        r = rng.uniform(34, 54)
        col = rng.choice([(255, 170, 200), (170, 190, 255), (220, 180, 255)])
        d.pieslice([x - r, y - r, x + r, y + r], 180, 360, fill=col + (235,))
        d.line([x, y, x, y + r * 1.4], fill=(20, 14, 40, 255), width=4)


def finish(img, rng, grain, vignette=0.35):
    arr = np.array(img.convert("RGB")).astype(np.float32)
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32) / S
    v = 1 - vignette * (((xx - 0.5) ** 2 + (yy - 0.5) ** 2) * 2.2)
    arr *= v[..., None]
    noise = np.random.default_rng(rng.randint(0, 10**9)).normal(0, 255 * grain, (S, S, 1))
    arr += noise
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))


def paint(theme, idx):
    cfg = THEMES[theme]
    rng = random.Random(f"aura-{theme}-{idx}")
    top, mid, hor = cfg["skies"][idx % len(cfg["skies"])]
    base = sky(top, mid, hor, rng)
    img = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8)).convert("RGBA")
    draw_stars(img, rng, cfg["stars"] * rng.uniform(0.6, 1.2))
    light = mix(hexrgb(hor), (255, 255, 255), 0.5)
    if cfg["sun"]:
        draw_sun(img, rng, hexrgb(hor))
    draw_moon(img, rng, cfg["moon"], light)
    lo, hi = cfg["meteors"]
    draw_meteors(img, rng, rng.randint(lo, hi))
    body, rim = hexrgb(cfg["cloud"][0]), hexrgb(cfg["cloud"][1])
    # far clouds (hazy) then near clouds
    for _ in range(rng.randint(1, 3)):
        draw_cloud(img, rng, rng.uniform(0, S), rng.uniform(S * 0.25, S * 0.55), rng.uniform(260, 460), mix(body, hexrgb(mid), 0.45), mix(rim, hexrgb(mid), 0.35), 180)
    for _ in range(rng.randint(1, 3)):
        draw_cloud(img, rng, rng.uniform(0, S), rng.uniform(S * 0.35, S * 0.7), rng.uniform(360, 640), body, rim)
    base_y = rng.uniform(S * 0.66, S * 0.74)
    if cfg["city"] > 0:
        window = rng.choice([(255, 214, 160), (214, 190, 255), (255, 180, 214)]) if theme != "rainy-nights" else (190, 200, 255)
        draw_city(img, rng, base_y, 2 if cfg["city"] < 0.7 else 3, hexrgb(mid), window, poles=cfg.get("poles", False))
        if cfg["rain"]:
            draw_reflections(img, rng, base_y, window, hexrgb(mid))
            draw_umbrellas(img, rng, base_y)
    elif cfg.get("poles"):
        draw_city(img, rng, base_y, 1, hexrgb(mid), (255, 214, 160), poles=True)
    else:
        # low pastel cloud bank at the horizon for sky-only themes
        for _ in range(3):
            draw_cloud(img, rng, rng.uniform(0, S), S * rng.uniform(0.82, 0.95), rng.uniform(500, 800), mix(body, (255, 255, 255), 0.15), rim)
    if cfg["rain"]:
        draw_rain(img, rng, (200, 210, 255))
    return finish(img, rng, cfg["grain"])


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else "public/artwork/lofi"
    per = int(sys.argv[2]) if len(sys.argv) > 2 else 8
    os.makedirs(out, exist_ok=True)
    manifest = {}
    for theme in THEMES:
        manifest[theme] = per
        for i in range(per):
            img = paint(theme, i)
            img.resize((640, 640), Image.LANCZOS).save(os.path.join(out, f"{theme}-{i}.webp"), "WEBP", quality=80, method=6)
            img.resize((200, 200), Image.LANCZOS).save(os.path.join(out, f"{theme}-{i}-sm.webp"), "WEBP", quality=78, method=6)
            print("painted", theme, i, flush=True)
    with open(os.path.join(out, "manifest.json"), "w") as f:
        json.dump({"variants": manifest, "sizes": [640, 200]}, f, indent=2)


if __name__ == "__main__":
    main()
