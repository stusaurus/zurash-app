"""The friends from behind: Triken's own pictures, with the green turned into the colour each of them has everywhere else.

    python3 scripts/run-art/make-friends.py     (needs Pillow and NumPy; run make-art.py first)
"""
import importlib.util
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "assets/run"
SIZE = 320

spec = importlib.util.spec_from_file_location("sprites", ROOT / "scripts/triken-sprites.py")
sprites = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sprites)

for pose in ("glide", "lean", "jump"):
    picture = Image.open(OUT / f"{pose}.webp").convert("RGBA")
    for color in ("orange", "blue", "purple", "black"):
        hue, saturation, brightness, _, _ = sprites.COLORS[color]
        path = OUT / f"{pose}-{color}.webp"
        sprites.save(sprites.recolor(picture, hue, saturation, brightness), SIZE, path, 86)
        print(path.name, path.stat().st_size // 1024, "KB")
