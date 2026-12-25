"""The photos of you and your friends, and the ice they lie under. The places are cut from the approved background
of the game (assets/ice-world-mobile.webp) and its night (scenes.py); the poses are the approved ones.

    python3 -B scripts/game-art/photos.py
"""
import json
import re

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from paint import GAME, ROOT, SOURCE, blur, ease, resize, save

WIDTH, HEIGHT = 960, 720
DAY, NIGHT = ROOT / "assets" / "ice-world-mobile.webp", GAME / "world-tall.webp"
ROWS, COLUMNS = np.mgrid[0:HEIGHT, 0:WIDTH].astype("float32")


def mixed(top, bottom):
    """One light above, another one below: how much of red, green and blue is left."""
    t = ease(ROWS / HEIGHT)[..., None]
    return np.array(top, "float32") * (1 - t) + np.array(bottom, "float32") * t


def place(world, top, light):
    """A piece of the background, from this line on, a little out of focus and in this light."""
    image = Image.open(world).convert("RGB")
    height = round(image.width * HEIGHT / WIDTH)
    image = image.crop((0, top, image.width, top + height)).resize((WIDTH, HEIGHT), Image.LANCZOS)
    return np.array(image.filter(ImageFilter.GaussianBlur(2.2))).astype("float32") * light


def glow(a, x, y, radius, colour, strength):
    """Light from one side, as from a low sun."""
    near = np.exp(-(((COLUMNS - x) ** 2 + (ROWS - y) ** 2) / radius ** 2))[..., None] * strength
    return a + (255 - a) * near * np.array(colour, "float32") / 255


def lay(a, image, alpha=1.0):
    """Puts a picture of the whole size over what is there."""
    b = np.array(image).astype("float32")
    cover = b[..., 3:] / 255 * alpha
    return a * (1 - cover) + b[..., :3] * cover


def standing(a, who, pose, x, y, size, back=False, light=(1, 1, 1), lift=0, tilt=0):
    """One Triken with the feet at (x, y): their shadow, their reflection in the ice, and themselves."""
    figure = Image.open(GAME / f"triken-{who}-{pose}.webp").convert("RGBA")
    if back:
        figure = figure.transpose(Image.FLIP_LEFT_RIGHT)
    side = round(560 * size)
    figure = resize(figure, (side, side))
    if tilt:
        figure = figure.rotate(tilt, Image.BICUBIC, center=(side / 2, side * 0.8))
    feet = round(side * 0.915)
    shadow = Image.new("L", (WIDTH, HEIGHT), 0)
    ImageDraw.Draw(shadow).ellipse((x - side * 0.36, y - side * 0.055, x + side * 0.36, y + side * 0.05), fill=205 if lift else 215)
    shadow = np.array(shadow.filter(ImageFilter.GaussianBlur(side * (0.045 if lift else 0.026)))).astype("float32")[..., None] / 255
    a = a * (1 - shadow * 0.62) + np.array([18, 52, 108], "float32") * shadow * 0.62
    mirrored = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    mirrored.paste(figure.transpose(Image.FLIP_TOP_BOTTOM), (round(x - side / 2), y + lift - (side - feet)))
    mirrored = np.array(mirrored.filter(ImageFilter.GaussianBlur(3))).astype("float32")
    mirrored[..., 3] *= np.clip(1 - (ROWS - y) / (side * 0.34), 0, 1) * 0.3 * (ROWS > y - 6)
    a = lay(a, mirrored)
    whole = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    whole.paste(figure, (round(x - side / 2), y - lift - feet))
    lit = np.array(whole).astype("float32")
    lit[..., :3] = np.clip(lit[..., :3] * np.array(light, "float32"), 0, 255)
    return lay(a, lit)


def trails(a, lines, strength=0.85):
    """What the skates leave on the ice."""
    drawn = Image.new("L", (WIDTH * 2, HEIGHT * 2), 0)
    pen = ImageDraw.Draw(drawn)
    for (x0, y0), (x1, y1), (x2, y2) in lines:
        points = [((1 - t) ** 2 * x0 + 2 * t * (1 - t) * x1 + t * t * x2, (1 - t) ** 2 * y0 + 2 * t * (1 - t) * y1 + t * t * y2)
                  for t in np.linspace(0, 1, 60)]
        for i, (p, q) in enumerate(zip(points, points[1:])):
            pen.line((p[0] * 2, p[1] * 2, q[0] * 2, q[1] * 2), fill=round(40 + 215 * i / 59), width=7)
    line = np.array(drawn.resize((WIDTH, HEIGHT), Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.8))).astype("float32")[..., None] / 255
    return a + (255 - a) * line * strength


def snow(a, seed, count, sizes=(1.5, 5), strength=0.9, within=None):
    """Flakes in the air, the near ones large and soft."""
    dice = np.random.default_rng(seed)
    x0, y0, x1, y1 = within or (0, 0, WIDTH, HEIGHT)
    near, far = Image.new("L", (WIDTH, HEIGHT), 0), Image.new("L", (WIDTH, HEIGHT), 0)
    for i in range(count):
        x, y, r = dice.uniform(x0, x1), dice.uniform(y0, y1), dice.uniform(*sizes)
        layer = near if i % 6 == 0 else far
        r = r * 2.2 if layer is near else r
        ImageDraw.Draw(layer).ellipse((x - r, y - r, x + r, y + r), fill=round(dice.uniform(120, 255)) if layer is far else 120)
    flakes = np.maximum(np.array(far.filter(ImageFilter.GaussianBlur(0.9))), np.array(near.filter(ImageFilter.GaussianBlur(3.4))))
    return a + (255 - a) * (flakes.astype("float32")[..., None] / 255) * strength


def spray(a, x, y, way, seed, size=1.0):
    """Ice that flies up behind a skate."""
    dice = np.random.default_rng(seed)
    drops = Image.new("L", (WIDTH, HEIGHT), 0)
    pen = ImageDraw.Draw(drops)
    for _ in range(70):
        far = dice.exponential(42) * size
        px, py = x - way * far, y - far * dice.uniform(0, 0.75)
        r = max(0.8, dice.uniform(1, 5) * size * (1 - far / (260 * size)))
        pen.ellipse((px - r, py - r, px + r, py + r), fill=round(dice.uniform(150, 255)))
    return a + (255 - a) * (np.array(drops.filter(ImageFilter.GaussianBlur(0.7))).astype("float32")[..., None] / 255) * 0.95


def burst(a, x, y, size):
    """Where two bump into each other: a golden star with a white heart."""
    a = glow(a, x, y, size * 1.25, (255, 222, 130), 0.8)
    for scale, colour in ((1, (255, 176, 40)), (0.84, (255, 221, 92)), (0.6, (255, 252, 232))):
        drawn = Image.new("L", (WIDTH * 2, HEIGHT * 2), 0)
        points = []
        for i in range(24):
            turn, far = i * np.pi / 12 + 0.1, size * scale * (0.62 if i % 2 else (1 if i % 4 else 0.86))
            points.append(((x + np.cos(turn) * far) * 2, (y + np.sin(turn) * far) * 2))
        ImageDraw.Draw(drawn).polygon(points, fill=255)
        cover = np.array(drawn.resize((WIDTH, HEIGHT), Image.LANCZOS)).astype("float32")[..., None] / 255
        a = a + (np.array(colour, "float32") - a) * cover * 0.94
    return a


def star(a, name, x, y, side, tilt=0):
    image = resize(Image.open(GAME / f"{name}.webp"), (side, side)).rotate(tilt, Image.BICUBIC)
    whole = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    whole.paste(image, (round(x - side / 2), round(y - side / 2)))
    return lay(glow(a, x, y, side * 0.72, (255, 240, 190), 0.55), whole)


def developed(a):
    """Darker towards the corners, as photos are."""
    far = np.hypot((COLUMNS - WIDTH / 2) / WIDTH, (ROWS - HEIGHT / 2) / HEIGHT)
    a = a * (1 - 0.3 * ease((far - 0.42) / 0.32))[..., None]
    return Image.fromarray(np.clip(a, 0, 255).round().astype("uint8"))


# ---- The five photos -------------------------------------------------------------------------------------------

def orange():
    """Side by side, the same way, in the evening sun."""
    a = place(DAY, 372, mixed((1.12, 0.80, 0.62), (1.02, 0.82, 0.80)))
    a = glow(a, 860, 40, 430, (255, 196, 110), 0.72)
    light = (1.0, 0.955, 0.90)
    a = trails(a, [((-20, 470), (160, 520), (330, 548)), ((-20, 520), (150, 556), (300, 575)),
                   ((60, 726), (300, 708), (560, 668)), ((-10, 690), (260, 690), (520, 700))])
    a = standing(a, "orange", "slide", 330, 556, 0.80, light=light)
    a = spray(a, 176, 548, 1, 3, 0.8)
    a = standing(a, "green", "slide", 628, 668, 0.98, light=light)
    a = spray(a, 440, 660, 1, 4)
    return snow(a, 11, 70)


def blue():
    """Each of them the other way, at noon."""
    a = place(DAY, 548, mixed((0.98, 1.0, 1.0), (0.95, 0.98, 1.0)))
    a = glow(a, 480, -60, 460, (255, 255, 255), 0.4)
    a = trails(a, [((720, 700), (560, 620), (250, 652)), ((760, 716), (560, 650), (280, 676)),
                   ((240, 700), (400, 620), (710, 652)), ((200, 716), (400, 650), (680, 676))])
    a = standing(a, "green", "slide", 262, 652, 0.92, back=True)
    a = standing(a, "blue", "slide", 698, 652, 0.92)
    a = spray(a, 432, 646, -1, 5, 0.8)
    a = spray(a, 528, 646, 1, 6, 0.8)
    return snow(a, 12, 80)


def purple():
    """One after the other, the very same jump, after sunset."""
    a = place(DAY, 700, mixed((0.86, 0.62, 0.98), (0.80, 0.72, 1.0)))
    a = glow(a, 150, 30, 460, (255, 170, 214), 0.58)
    light = (0.985, 0.94, 1.0)
    a = standing(a, "purple", "win", 690, 566, 0.80, back=True, light=light, lift=26)
    a = standing(a, "green", "win", 340, 676, 0.98, back=True, light=light, lift=34)
    a = snow(a, 13, 90)
    return snow(a, 23, 26, (1, 3), 1, (160, 560, 900, 700))


def black():
    """The bump, by night."""
    a = place(NIGHT, 900, mixed((0.98, 1.0, 1.1), (1.0, 1.06, 1.12)))
    band = np.exp(-((ROWS - 96 - 34 * np.sin(COLUMNS / 150 + 0.6)) / 84) ** 2)[..., None]
    a = a + (np.array([70, 232, 176], "float32") - a) * band * 0.42
    light = (0.93, 0.965, 1.0)
    a = trails(a, [((60, 700), (150, 690), (250, 676)), ((520, 676), (600, 690), (690, 668)), ((500, 704), (600, 716), (680, 690))], 0.7)
    a = burst(a, 486, 500, 176)
    a = standing(a, "black", "slide", 716, 652, 0.90, light=light, tilt=6)
    a = standing(a, "green", "push", 250, 660, 0.94, light=light)
    a = spray(a, 620, 648, 1, 7, 0.9)
    return snow(a, 14, 90)


def everybody():
    """All five before the castle, in the morning."""
    a = place(DAY, 128, mixed((1.0, 0.97, 0.94), (0.96, 0.98, 1.0)))
    a = glow(a, 900, 20, 420, (255, 238, 190), 0.55)
    a = standing(a, "purple", "win", 212, 476, 0.62)
    a = standing(a, "black", "win", 748, 476, 0.62, back=True)
    a = standing(a, "orange", "win", 168, 672, 0.74, lift=14)
    a = standing(a, "blue", "win", 792, 672, 0.74, back=True, lift=14)
    a = standing(a, "green", "win", 480, 694, 0.86, lift=22)
    for name, x, y, side, tilt in (("star", 480, 92, 124, 0), ("star-orange", 386, 150, 72, 12), ("star-blue", 574, 150, 72, -12),
                                   ("star-purple", 420, 226, 58, -8), ("star-black", 540, 226, 58, 8)):
        a = star(a, name, x, y, side, tilt)
    return snow(a, 15, 90)


# ---- The ice ---------------------------------------------------------------------------------------------------------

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
    for name, paint in {"orange": orange, "blue": blue, "purple": purple, "black": black, "all": everybody}.items():
        print(save(developed(paint()), f"photo-{name}", 82))
    print(save(ice(), "photo-ice", 80))
