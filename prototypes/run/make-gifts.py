"""Cuts the nine gifts, the box they come in and the snowball out of the two painted sheets.

    python3 prototypes/run/make-gifts.py     (needs Pillow, NumPy and OpenCV)
"""
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(__file__).resolve().parent / "art"
NAMES = ["wreath", "lantern", "globe", "sock", "tree", "music", "bell", "skate", "statue"]


def keep(picture, name, quality=88):
    picture.save(OUT / f"{name}.webp", quality=quality, method=6, alpha_quality=95)
    print(name, picture.size, (OUT / f"{name}.webp").stat().st_size // 1024, "KB")


def small(picture, size):
    """Smaller, without a dark or coloured seam where it is half transparent."""
    return picture.convert("RGBa").resize(size, Image.LANCZOS).convert("RGBA")


def clean(picture, least=90):
    """The paintings have a very faint veil where nothing should be: it goes, and so does whatever is tiny."""
    one = np.array(picture.convert("RGBA"))
    alpha = np.clip((one[..., 3].astype(float) - 10) * 255 / 235, 0, 255)
    count, labels, stats, _ = cv2.connectedComponentsWithStats((alpha > 60).astype(np.uint8))
    large = [i for i in range(1, count) if stats[i, cv2.CC_STAT_AREA] > least]
    near = cv2.dilate(np.isin(labels, large).astype(np.uint8), np.ones((5, 5)))
    one[..., 3] = np.where(near > 0, alpha, 0).astype(np.uint8)
    return Image.fromarray(one)


def fitted(thing, room, side):
    """In the middle of a square, as large as it can be."""
    thing = thing.crop(thing.getbbox())
    scale = room / max(thing.size)
    thing = small(thing, [round(s * scale) for s in thing.size])
    square = Image.new("RGBA", (side, side))
    square.alpha_composite(thing, ((side - thing.width) // 2, (side - thing.height) // 2))
    return square


def gifts(sheet):
    side = sheet.width // 3
    for index, name in enumerate(NAMES):
        x, y = index % 3 * side, index // 3 * side
        keep(fitted(clean(sheet.crop((x, y, x + side, y + side))), 312, 320), f"gift-{name}")


def box(sheet):
    """Closed, and open in two pieces: the lid flies off. All three lie in the same square, standing on the same ground."""
    side, ground, split = 600, 594, 326
    frames = {
        "box-closed": (sheet.crop((0, 0, 630, 640)), 337, 1),
        "box-body": (sheet.crop((640, split, 1263, 640)), 921 - 640, 1.03),
        "box-lid": (sheet.crop((640, 0, 1263, split)), 921 - 640, 1.03),
    }
    for name, (part, middle, scale) in frames.items():
        part, top = clean(part), split if name == "box-body" else 0
        part = part.resize([round(s * scale) for s in part.size], Image.LANCZOS) if scale != 1 else part
        if name == "box-lid":  # The rays between the two stay with the box: they would end in a straight line under the lid.
            lid = np.array(part)
            low = np.arange(lid.shape[0])[:, None] > 285 * scale
            lid[..., 3] = np.where(low & (lid[..., 3] < 225), 0, lid[..., 3])
            part = Image.fromarray(lid)
        square = Image.new("RGBA", (side, side))
        at = (round(side / 2 - middle * scale), round(side - 6 - (ground - top) * scale))
        square.paste(part, at)
        keep(small(square, (480, 480)), name)
        if name == "box-closed":
            whole = square.crop(square.getbbox())
            keep(small(whole, (round(whole.width * 132 / whole.height), 132)), "box")


def snowball(sheet, size=300):
    """It rolls to the side: its lumps turn, while the light on it stays where it is. So the light is taken off the painting
    (whatever changes only slowly from one side to the other), and is a layer of its own."""
    ball = clean(sheet.crop((90, 690, 575, 1180)), 5000)
    left, top, right, bottom = ball.getbbox()
    side, x, y = round(max(right - left, bottom - top) * 1.06), (left + right) / 2, (top + bottom) / 2
    square = Image.new("RGBA", (side, side))
    square.paste(ball, (round(side / 2 - x), round(side / 2 - y)))
    one = np.array(square).astype(np.float64)
    v, u = np.mgrid[-1.06:1.06:side * 1j, -1.06:1.06:side * 1j]
    inside = (one[..., 3] > 250) & (u * u + v * v < 0.985)
    grid = lambda a, b: np.stack([a**i * b**j for i in range(5) for j in range(5 - i)], -1)
    light = np.stack([grid(u, v) @ np.linalg.lstsq(grid(u[inside], v[inside]), one[..., k][inside], rcond=None)[0] for k in range(3)], -1)
    white = np.array([250.0, 252, 255])
    lumps = one.copy()
    lumps[..., :3] = white + (one[..., :3] - light) * 1.35 - 6
    keep(small(Image.fromarray(lumps.clip(0, 255).astype(np.uint8)), (size, size)), "ball")
    # A little more shade than on the painting: it has to be seen on bright snow. It goes over the edge, where the page cuts it.
    deep, inner = np.array([78.0, 126, 194]), np.minimum(1, 0.95 / np.maximum(np.sqrt(u * u + v * v), 1e-9))
    light = grid(u * inner, v * inner) @ np.linalg.lstsq(grid(u[inside], v[inside]), one[..., :3][inside], rcond=None)[0]
    strength = np.clip(((white - light) / (white - deep)).mean(-1) * 1.25 - 0.04, 0, 0.8)
    shade = np.dstack([np.ones(u.shape + (3,)) * deep, strength * 255])
    keep(small(Image.fromarray(shade.clip(0, 255).astype(np.uint8)), (size, size)), "ball-shade", 80)


def pieces(sheet, cell=128):
    """The five large pieces of the burst snowball, and one of the small ones, side by side."""
    broken = np.array(clean(sheet.crop((640, 640, 1263, 1200))))
    count, labels, stats, _ = cv2.connectedComponentsWithStats((broken[..., 3] > 60).astype(np.uint8))
    order = sorted(range(1, count), key=lambda i: -stats[i, cv2.CC_STAT_AREA])[:6]
    strip = Image.new("RGBA", (cell * 6, cell))
    for nth, i in enumerate(order):
        one = broken.copy()
        one[..., 3] = np.where(cv2.dilate((labels == i).astype(np.uint8), np.ones((3, 3))) > 0, one[..., 3], 0)
        strip.alpha_composite(fitted(Image.fromarray(one), cell - 6, cell), (nth * cell, 0))
    keep(strip, "lumps")


if __name__ == "__main__":
    gifts(Image.open(ROOT / "reports/run/gifts.webp").convert("RGBA"))
    painted = Image.open(ROOT / "reports/run/box-ball.webp").convert("RGBA")
    for part in (box, snowball, pieces):
        part(painted)
