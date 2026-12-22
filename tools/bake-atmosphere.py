"""Bake night lights and the water mask from the painted Nordvik tiles.

Usage: python3 tools/bake-atmosphere.py [--preview DIR]
Needs Pillow and NumPy. Writes assets/glow/*.webp, assets/water.webp and
assets/coupe-body.webp.
"""
import re, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
COLS, ROWS, TILE = 64, 40, 192
GLOW_COLS, GLOW_ROWS, GLOW_TILE = 16, 10, 384   # half the resolution of the terrain tiles

def filtered(a, kind):
    """Filter a 0..1 array with Pillow and return floats."""
    image = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
    return np.asarray(image.filter(kind), dtype=np.float32) / 255

def blur(a, radius): return filtered(a, ImageFilter.GaussianBlur(radius))
def box(a, radius): return filtered(a, ImageFilter.BoxBlur(radius))
def grow(a, size): return filtered(a, ImageFilter.MaxFilter(size))
def shrink(a, size): return filtered(a, ImageFilter.MinFilter(size))

def bodies(mask, seeds):
    """Keep the 4-connected regions that contain a seed point."""
    h, w = mask.shape
    todo, keep = bytearray(mask.astype(np.uint8).tobytes()), np.zeros(h * w, bool)
    for x, y in seeds:
        first = y * w + x
        if not todo[first]: continue
        todo[first] = 0
        body = [first]
        for i in body:
            x = i % w
            for j in (i - w, i + w, i - 1 if x else -1, i + 1 if x < w - 1 else -1):
                if 0 <= j < h * w and todo[j]:
                    todo[j] = 0
                    body.append(j)
        keep[body] = True
    return keep.reshape(h, w)

world = Image.new("RGB", (COLS * TILE, ROWS * TILE))
def load(i):
    return Image.open(ROOT / f"assets/nordvik/{i}.webp").convert("RGB").crop((2, 2, 194, 194))
pool = ThreadPoolExecutor()
for i, tile in enumerate(pool.map(load, range(COLS * ROWS))):
    world.paste(tile, (i % COLS * TILE, i // COLS * TILE))
half = np.asarray(world.resize((world.width // 2, world.height // 2), Image.BOX), dtype=np.float32)
r, g, b = half[..., 0], half[..., 1], half[..., 2]

# Lit windows are strongly yellow. Sunlit rock and birches are redder or duller.
lit = np.clip((g / np.maximum(r, 1) - 0.62) / 0.12, 0, 1) * np.clip((r - 172) / 50, 0, 1) * np.clip((g - 112) / 45, 0, 1) * np.clip((r - b - 68) / 50, 0, 1) * np.clip((g - b - 25) / 35, 0, 1)

# Keep only light close to a road, where the buildings are.
near = Image.new("L", (1586, 992))
draw = ImageDraw.Draw(near)
for block in re.findall(r"road\([\d.]+, \[(.*?)\]\s*(?:,\s*[\d.]+)?\);", (ROOT / "region.js").read_text(), re.S):
    points = [tuple(map(float, p.split(",")[:2])) for p in re.findall(r"\[([^\[\]]+)\]", block)]
    draw.line(points, fill=255, width=64, joint="curve")
near = np.asarray(near.resize((half.shape[1], half.shape[0])), dtype=np.float32) / 255
lit *= near
# Drop broad washes of gold light and lone pixels.
broad = box(lit, 20)
lit *= np.clip(1.6 - broad * 9, 0, 1)
lit = np.where(box(lit, 1) > 0.12, lit, 0)

tint = np.stack([np.full_like(r, 255), np.clip(g * 0.92, 0, 235), np.clip(b * 0.8, 0, 160)], -1)
glow = tint * lit[..., None]
halo = sum(blur(lit, s) * k for s, k in ((3, 1.1), (9, 2.2), (24, 3.2)))[..., None] * np.array([255, 148, 58])
glow = np.clip(glow + halo, 0, 255)
glow[glow.max(-1) < 5] = 0

out = ROOT / "assets/glow"
out.mkdir(exist_ok=True)
image = Image.fromarray(glow.astype(np.uint8))
def save(i):
    x, y = i % GLOW_COLS * GLOW_TILE, i // GLOW_COLS * GLOW_TILE
    tile = image.crop((x, y, x + GLOW_TILE, y + GLOW_TILE))
    if np.asarray(tile).max() < 40: return None
    tile.save(out / f"{i}.webp", quality=72, method=4)
    return i
for old in out.glob("*.webp"): old.unlink()
used = [i for i in pool.map(save, range(GLOW_COLS * GLOW_ROWS)) if i is not None]
print("glow tiles", len(used), used)

# Water is the large connected area of dark blue and teal.
small = np.asarray(Image.open(ROOT / "assets/overview.webp").convert("RGB"), dtype=np.float32)
soft = np.stack([blur(small[..., c] / 255, 1.6) * 255 for c in range(3)], -1)
r, g, b = soft[..., 0], soft[..., 1], soft[..., 2]
water = (b - r > 14) & (r < 92) & (b > g * 0.98) & (b < 165) | (g - r > 28) & (b - r > 28)
water = grow(shrink(water, 5), 5) > 0.5
yy, xx = np.mgrid[:water.shape[0], :water.shape[1]]
water &= yy > 100 + xx * 1.05 - np.clip(xx - 100, 0, None) * 1.05   # cliffs above the western fjord
water = bodies(water, [(100, 300), (700, 480), (200, 480), (60, 330), (1320, 480), (1150, 560), (1450, 785)])
water = shrink(grow(water, 5), 5) > 0.5
alpha = np.clip(blur(water, 1.5) * 1.5 - 0.35, 0, 1)
mask = np.zeros((*alpha.shape, 4), np.uint8)
mask[..., :3] = 255
mask[..., 3] = alpha * 255
Image.fromarray(mask).save(ROOT / "assets/water.webp", quality=80, method=6)
print("water share", round(float(water.mean()), 3))

# Split the coupe's paint from its glass and trim so the garage can recolour it.
coupe = np.asarray(Image.open(ROOT / "assets/coupe.webp").convert("RGBA"), dtype=np.float32)
r, g, b, a = (coupe[..., c] for c in range(4))
paint = np.clip(((r - b) / np.maximum(r, 1) - 0.45) / 0.25, 0, 1) * np.clip((r - 50) / 50, 0, 1) * (g > r * 0.18)
shade = np.clip(r / 232 * 0.86 + np.clip(g - 80, 0, 90) / 90 * 0.3, 0, 1) * 255
body = np.stack([shade, shade, shade, paint * a], -1).astype(np.uint8)
Image.fromarray(body).save(ROOT / "assets/coupe-body.webp", lossless=True)

if "--preview" in sys.argv:
    p = Path(sys.argv[sys.argv.index("--preview") + 1])
    Image.fromarray(body).save(p / "body.png")
    night = np.clip(half * np.array([.2, .26, .45]) + glow, 0, 255).astype(np.uint8)
    Image.fromarray(night[1100:2000, 3400:5000]).save(p / "night.png")
    Image.fromarray(np.clip(small * .5 + alpha[..., None] * np.array([0, 130, 60]), 0, 255).astype(np.uint8)).save(p / "water.png")
