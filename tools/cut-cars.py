"""Cut the garage cars out of docs/references/cars.webp.

Writes assets/<car>.webp and its greyscale paint mask assets/<car>-body.webp for each car,
left to right. Every sprite is 192 x 352 pixels for 18 x 33 world units, with the car centred.
"""
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
CARS = ["volt", "fjord", "aura"]
SIZE, UNIT = (192, 352), 192 / 18
SCALE = 0.0385  # World units per pixel of the sheet, so a five metre car is 30 units long.

sheet = np.asarray(Image.open(ROOT / "docs/references/cars.webp").convert("RGB"), dtype=np.float32) / 255
# Remove the green, including the part mixed into soft edges.
spill = np.clip(sheet[..., 1] - np.maximum(sheet[..., 0], sheet[..., 2]), 0, 1)
alpha = np.clip((1 - spill - 0.08) / 0.84, 0, 1)
clean = sheet.copy()
clean[..., 1] = np.minimum(clean[..., 1], np.maximum(clean[..., 0], clean[..., 2]))
columns = np.flatnonzero((alpha > 0.5).sum(0) > 3)
groups = [g for g in np.split(columns, np.flatnonzero(np.diff(columns) > 20) + 1) if len(g) > 100]
assert len(groups) == len(CARS), f"found {len(groups)} cars"

for name, group in zip(CARS, groups):
    rows = np.flatnonzero((alpha[:, group[0]:group[-1]] > 0.5).sum(1) > 3)
    cx, cy = (group[0] + group[-1] + 1) / 2, (rows[0] + rows[-1] + 1) / 2
    w, h = SIZE[0] / UNIT / SCALE, SIZE[1] / UNIT / SCALE
    # Colour is premultiplied while scaling so the background cannot bleed in.
    layers = [clean[..., c] * alpha for c in range(3)] + [alpha]
    box = (cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2)
    pad = 200
    box = tuple(v + pad for v in box)
    r, g, b, a = (np.asarray(Image.fromarray(np.pad(layer, pad)).resize(SIZE, Image.LANCZOS, box), dtype=np.float32)
                  for layer in layers)
    a = np.clip(a, 0, 1)
    r, g, b = (np.clip(c / np.maximum(a, 1e-3), 0, 1) * 255 for c in (r, g, b))
    Image.fromarray(np.stack([r, g, b, a * 255], -1).round().astype(np.uint8)).save(ROOT / f"assets/{name}.webp", quality=92, method=6)
    # Orange is paint. Red lamps, glass and trim keep their own colours.
    paint = (np.clip(((r - b) / np.maximum(r, 1) - 0.45) / 0.25, 0, 1) * np.clip((r - 25) / 35, 0, 1)
             * np.clip((g / np.maximum(r, 1) - 0.15) / 0.08, 0, 1))
    shade = np.clip(r / 232 * 0.86 + np.clip(g - 80, 0, 90) / 90 * 0.3, 0, 1) * 255
    Image.fromarray(np.stack([shade, shade, shade, paint * a * 255], -1).round().astype(np.uint8)).save(
        ROOT / f"assets/{name}-body.webp", lossless=True)
    print(name, f"{len(group) * SCALE:.1f} x {len(rows) * SCALE:.1f} units")
