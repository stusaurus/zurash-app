"""The photos of you and your friends, and the ice they lie under. The photos are painted: their originals lie in
reports/friends-photos and are only read.

    python3 -B scripts/game-art/photos.py
"""
import json
import re

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from paint import ROOT, SOURCE, blur, ease, resize, save

PHOTOS = ROOT / "reports" / "friends-photos"
# The ice, and the photos, which are looked at on the largest screens too.
WIDTH, HEIGHT = 960, 720
PRINT = (1200, 900)


def outlines():
    """The pieces as src/game/photo.js cuts them: the lines are written there."""
    text = (ROOT / "src" / "game" / "photo.js").read_text(encoding="utf-8")
    seams = json.loads(re.search(r"export const SEAMS = (\{.*?\n\});", text, re.S)[1])
    corners, upright, level = seams["corners"], seams["upright"], seams["level"]
    for row in range(2):
        for column in range(4):
            left, right = upright[row][column] or [], upright[row][column + 1] or []
            yield [corners[row][column], *(level[column] if row else []), corners[row][column + 1], *right,
                   corners[row + 1][column + 1], *([] if row else level[column][::-1]), corners[row + 1][column], *left[::-1]]


def ice():
    """Eight thick pieces over the photo, light at their upper edges, with a shimmer of what lies below."""
    up = 2
    size = (WIDTH * up, HEIGHT * up)
    # The skin of the painted floor: a square of it for every half of the photo, without its rim.
    floor = Image.open(SOURCE / "floor.webp").convert("RGB")
    edge = round(floor.width * 0.13)
    skin = floor.crop((edge, edge, floor.width - edge, floor.height - edge)).resize((size[0] // 2, size[0] // 2), Image.LANCZOS)
    sheet = Image.new("RGB", size)
    for i, turned in enumerate((skin, skin.transpose(Image.ROTATE_180))):
        sheet.paste(turned, (i * size[0] // 2, 0))
        sheet.paste(turned.transpose(Image.FLIP_TOP_BOTTOM), (i * size[0] // 2, size[0] // 2))
    grain = np.array(sheet).astype("float32").mean(-1)
    grain = np.clip((grain - blur(grain, 60)) * 1.5, -36, 36)

    # Between the pieces: a fine white crack.
    colour = np.full((size[1], size[0], 3), (238, 248, 255), "float32")
    alpha = np.full((size[1], size[0]), 0.94, "float32")
    dice = np.random.default_rng(4)
    for points in outlines():
        mask = Image.new("L", size, 0)
        ImageDraw.Draw(mask).polygon([(x / 100 * size[0], y / 100 * size[1]) for x, y in points], fill=255)
        body = np.array(mask.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1.1))).astype("float32") / 255
        # How high the piece rises towards its middle; what leans to the upper left catches the light.
        rise = blur(body, 13 * up)
        lean = np.gradient(rise, axis=0) + 0.7 * np.gradient(rise, axis=1)
        lean = np.clip(lean / 0.03, -1, 1)
        tone = np.array([165, 208, 240], "float32") * dice.uniform(0.95, 1.05)
        piece = tone + grain[..., None] * np.array([1.0, 0.8, 0.6], "float32")
        # A pale streak through every piece, as in thick ice.
        turn, off = dice.uniform(0.5, 0.9), dice.uniform(0.35, 0.65)
        cx, cy = np.mean(points, 0) / 100 * np.array(size)
        rows, columns = np.mgrid[0:size[1], 0:size[0]].astype("float32")
        along = (columns - cx) * np.cos(turn) + (rows - cy) * np.sin(turn) + (off - 0.5) * 160
        streak = np.exp(-(along / 44) ** 2) * 0.34 + np.exp(-((along - 78) / 13) ** 2) * 0.26
        piece = piece + (255 - piece) * streak[..., None]
        piece = piece + (255 - piece) * np.clip(lean, 0, 1)[..., None] * 0.95
        piece = piece * (1 - np.clip(-lean, 0, 1)[..., None] * np.array([0.62, 0.42, 0.24], "float32"))
        colour = colour * (1 - body[..., None]) + piece * body[..., None]
        edge = 1 - ease((rise - 0.5) / 0.5)
        alpha = alpha * (1 - body) + body * (0.80 + 0.2 * edge)
    out = np.dstack([np.clip(colour, 0, 255), alpha * 255]).round().astype("uint8")
    return resize(Image.fromarray(out, "RGBA"), (WIDTH, HEIGHT))


if __name__ == "__main__":
    for name in ("orange", "blue", "purple", "black", "all"):
        print(save(Image.open(PHOTOS / f"{name}.webp").convert("RGB").resize(PRINT, Image.LANCZOS), f"photo-{name}", 76))
    print(save(ice(), "photo-ice", 80))
