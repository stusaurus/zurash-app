"""Makes the pictures of Triken's room: the painting, the front halves of its hooks, which go before what hangs on them,
and the trophies.

    python3 prototypes/run/make-room.py     (needs Pillow, NumPy and OpenCV)
"""
from importlib import import_module
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

painted = import_module("make-gifts")
ROOT = Path(__file__).resolve().parents[2]
OUT = Path(__file__).resolve().parent / "art"
CUPS = ["cup-snow", "cup-ball", "cup-star"]  # The upper row. The lower one is for the game itself: match, friends, house.
HOOKS, TOP, HIGH = (200, 409, 618, 826), 280, 64  # Where each hook bends, and the strip of the painting that they are in.


def keep(picture, name, quality=84):
    picture.save(OUT / f"{name}.webp", quality=quality, method=6, alpha_quality=95)
    print(name, picture.size, (OUT / f"{name}.webp").stat().st_size // 1024, "KB")


def brass(part):
    """Where the hook is in this piece of the painting."""
    hue, much, light = cv2.split(cv2.cvtColor(part, cv2.COLOR_RGB2HSV))
    sure = ((hue >= 17) & (hue <= 32) & (much > 90) & (light > 150)).astype(np.uint8)
    mask = np.where(sure > 0, cv2.GC_PR_FGD, cv2.GC_PR_BGD).astype(np.uint8)
    mask[cv2.erode(sure, np.ones((3, 3))) > 0] = cv2.GC_FGD
    cv2.grabCut(cv2.cvtColor(part, cv2.COLOR_RGB2BGR), mask, None, np.zeros((1, 65)), np.zeros((1, 65)), 6, cv2.GC_INIT_WITH_MASK)
    count, labels, stats, _ = cv2.connectedComponentsWithStats(np.isin(mask, (cv2.GC_FGD, cv2.GC_PR_FGD)).astype(np.uint8))
    return labels == 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA])


def hooks(painting):
    """The brass from the bend to the tip, cut out along its edge. All four are painted alike, so they decide together."""
    strip = np.array(painting.crop((0, TOP, painting.width, TOP + HIGH)))
    edges = [(x - 34, x + 46) for x in HOOKS]
    found = (np.sum([brass(strip[:, a:b]) for a, b in edges], axis=0) >= 2).astype(np.float32)
    found = cv2.GaussianBlur(cv2.morphologyEx(found, cv2.MORPH_CLOSE, np.ones((3, 3))), (3, 3), 0)
    # The stem is behind what hangs there: only from the bend on.
    found *= np.clip((np.arange(80) - 29) / 6, 0, 1)
    alpha = np.zeros(strip.shape[:2], np.float32)
    for a, b in edges:
        alpha[:, a:b] = found
    keep(Image.fromarray(np.dstack([strip, (alpha * 255).round().astype(np.uint8)])), "room-hooks", 92)


def cups(sheet, side=320, edge=4):
    """All as large as they were painted beside each other, and standing on the same ground."""
    third = sheet.width // 3
    ones = [painted.clean(sheet.crop((i * third, 0, (i + 1) * third, sheet.height // 2))) for i in range(3)]
    ones = [one.crop(one.getbbox()) for one in ones]
    scale = (side - 2 * edge) / max(max(one.size) for one in ones)
    for one, name in zip(ones, CUPS):
        one = painted.small(one, [round(s * scale) for s in one.size])
        square = Image.new("RGBA", (side, side))
        square.alpha_composite(one, ((side - one.width) // 2, side - edge - one.height))
        keep(square, name, 88)


if __name__ == "__main__":
    painting = Image.open(ROOT / "reports/run/room.webp").convert("RGB")
    keep(painting, "room")
    hooks(painting)
    cups(Image.open(ROOT / "reports/run/cups.webp").convert("RGBA"))
