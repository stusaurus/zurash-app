"""Turn the PNG files of render.cjs and house.cjs into pictures of the game.

    python3 scripts/game-art/pack.py <outDir of those two>
"""
import sys
from pathlib import Path

from PIL import Image

from paint import save

PICTURES = {"crystal": (160, 160), "home": (168, 112)}

for name, size in PICTURES.items():
    print(save(Image.open(Path(sys.argv[1]) / f"{name}.png").resize(size, Image.LANCZOS), name, 90))
