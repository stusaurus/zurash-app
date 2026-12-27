"""Paints the skies of one day over the endless road, and lights the mountains for each of them.

    python3 scripts/run-art/make-skies.py [dawn day dusk moon]     (needs Pillow, NumPy and OpenCV)

The night with its lights is painted (reports/run/way.webp, see make-art.py). These four are calculated: as large as that one, without the
sun or the moon, because the game puts the picture side by side with itself where the window is wide. A painted one can take the place of
any of them under the same name.
"""
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parents[2] / "assets/run"
W, H = 1536, 810  # Painted larger than it is kept.
Y, X = np.mgrid[0:H, 0:W]
v, u = Y / (H - 1), X / (W - 1)


def soften(a, r): return cv2.GaussianBlur(a.astype(np.float32), (0, 0), r)
def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
def over(base, colour, a): return base * (1 - a[..., None]) + colour * a[..., None]
def screen(base, light): return 1 - (1 - base) * (1 - np.clip(light, 0, 1))
def colour(code): return np.array([int(code[i:i + 2], 16) for i in (1, 3, 5)], float) / 255
def ramp(stops, t): return np.stack([np.interp(t, [s[0] for s in stops], [colour(s[1])[i] for s in stops]) for i in range(3)], -1)


def noise(seed, across, down, octaves=6, gain=.5):
    """Soft clouds of numbers from 0 to 1: so many heaps across and down, each octave twice as fine."""
    dice, out, whole = np.random.default_rng(seed), np.zeros((H, W)), 0
    for o in range(octaves):
        gx, gy = max(2, int(across * 2 ** o)), max(2, int(down * 2 ** o))
        grid = Image.fromarray(dice.random((gy + 3, gx + 3)).astype(np.float32))
        fine = np.asarray(grid.resize((int(W * (gx + 3) / gx), int(H * (gy + 3) / gy)), Image.BICUBIC))
        out += gain ** o * fine[int(H / gy):int(H / gy) + H, int(W / gx):int(W / gx) + W]
        whole += gain ** o
    return out / whole


def streaks(seed, across, down, low, high, where):
    """Long thin clouds that the wind has drawn out."""
    n = noise(seed, across, down, 7, .55)
    x = np.clip(X + (noise(seed + 9, 5, 4, 4) - .5) * 60, 0, W - 1).astype(int)
    y = np.clip(Y + (noise(seed + 10, 5, 4, 4) - .5) * 60, 0, H - 1).astype(int)
    return smooth(low, high, n[y, x]) * where


def stars(seed, many, low, power=1.0):
    dice, out = np.random.default_rng(seed), np.zeros((H, W, 3))
    for _ in range(many):
        x, y, m = dice.random() * W, dice.random() ** 1.25 * H * low, dice.random() ** 5
        size, bright, tint = .7 + m * 2.1, (.25 + .75 * m) * power, np.array([[1, 1, 1], [.8, .88, 1], [1, .93, .8]][dice.integers(3)])
        x0, x1, y0, y1 = int(max(0, x - 24)), int(min(W, x + 25)), int(max(0, y - 24)), int(min(H, y + 25))
        yy, xx = np.mgrid[y0:y1, x0:x1]
        d = (xx - x) ** 2 + (yy - y) ** 2
        out[y0:y1, x0:x1] += (np.exp(-d / (.9 * size ** 2)) * bright + (np.exp(-d / (13.5 * size ** 2)) * bright * .2 if m > .35 else 0))[..., None] * tint
    return out


def heap(seed, cx, cy, wide, high):
    """A tall cloud: large balls, on their rims smaller ones, on theirs smaller ones again. Gives where it is and which way it faces."""
    dice, top_of, nx, ny, inside, balls = np.random.default_rng(seed), np.full((H, W), -1.), *(np.zeros((H, W)) for _ in range(3)), []
    for i in range(11):
        t = (i + .5) / 11 * 2 - 1 + dice.normal() * .05
        top = 1 - abs(t) ** 1.7
        size = high * (.20 + .17 * top) * (.8 + .4 * dice.random())
        balls.append((cx + t * wide, cy - top * high * .62 * (.55 + .45 * dice.random()) - size * .2, size, 0))
    for level, (few, part) in enumerate(((9, .46), (8, .48), (5, .5))):
        for x, y, size, _ in [one for one in balls if one[3] == level]:
            for _ in range(few):
                a = -np.pi * (dice.random() * 1.25 - .12)
                balls.append((x + np.cos(a) * size * .86, y + np.sin(a) * size * .86, size * part * (.7 + .6 * dice.random()), level + 1))
    for x, y, size, level in balls:
        x0, x1, y0, y1 = int(max(0, x - size)), int(min(W, x + size + 1)), int(max(0, y - size)), int(min(H, y + size + 1))
        if x0 >= x1 or y0 >= y1: continue
        yy, xx = np.mgrid[y0:y1, x0:x1]
        dx, dy = (xx - x) / size, (yy - y) / size
        d = dx * dx + dy * dy
        h = np.sqrt(np.clip(1 - d, 0, 1)) * size * .9 + (cy - y) * .25 + level * high * .03
        there, w = (d < 1) & (h > top_of[y0:y1, x0:x1]), .45 + .18 * level
        for field, value in ((top_of, h), (nx, dx * w + (x - cx) / wide * .5), (ny, dy * w + (y - cy + high * .4) / high * .7), (inside, np.ones_like(d))):
            field[y0:y1, x0:x1][there] = value[there]
    return inside, nx, ny


def dawn():
    c = ramp([(0, "#1c2a86"), (.22, "#3a46ac"), (.42, "#7a6ac8"), (.58, "#c983c9"), (.72, "#f7a3b4"), (.84, "#ffc79f"), (1, "#ffe6b4")], v - (u - .5) ** 2 * .1)
    c = screen(c, stars(3, 240, .42, .75) * (1 - smooth(.12, .42, v))[..., None])
    c = screen(c, np.exp(-(((u - .5) / .42) ** 2 + ((v - .9) / .34) ** 2))[..., None] * colour("#ffb066") * .75)
    near = np.exp(-((u - .5) / .36) ** 2)
    for seed, down, low, high, a in ((11, 20, .50, .66, .85), (23, 28, .53, .70, .7)):
        d = streaks(seed, 3.2, down, low, high, smooth(.22, .40, v) * (1 - smooth(.80, .93, v)))
        lit = soften(np.clip(d - np.roll(d, -7, 0) + .38, 0, 1), 1.2)[..., None] ** 1.1  # The sun is still below them.
        dark = ramp([(0, "#4a4aa8"), (.5, "#8d68b8"), (1, "#e98aa0")], v)
        light = ramp([(0, "#d59ae0"), (.5, "#ffb3b8"), (.8, "#ffd79a"), (1, "#fff0c4")], v * (.8 + .3 * near))
        c = over(c, dark * (1 - lit) + light * lit, d * a)
    return c


def day():
    c = ramp([(0, "#1767cf"), (.3, "#3a96ec"), (.55, "#76c4f8"), (.75, "#b2e4fd"), (.9, "#dff5ff"), (1, "#f4fcff")], v)
    c = screen(c, np.exp(-(((u - .5) / .6) ** 2 + ((v - 1) / .32) ** 2))[..., None] * .35)
    c = over(c, np.ones(3) * .98, streaks(71, 2.2, 9, .56, .80, 1 - smooth(.36, .6, v)) * .42)
    for seed, cx, cy, wide, high in ((5, .10, .86, .20, .42), (9, .92, .86, .19, .50), (14, .37, .88, .15, .17), (17, .68, .88, .14, .16)):
        inside, nx, ny = heap(seed, cx * W, cy * H, wide * W, high * H)
        edge = noise(seed + 50, 26, 16, 4)
        a = soften(smooth(.32, .72, soften(inside, 2.4) + (edge - .5) * .5), 1.2)
        lit = np.clip(.60 - soften(nx, 2.6) * .34 - soften(ny, 2.6) * .62 + (edge - .5) * .14, 0, 1)
        lit *= 1 - .28 * smooth((cy - high * .95) * H, (cy + high * .10) * H, Y)
        fade = 1 - smooth((cy - high * .10) * H, (cy + high * .18) * H, Y)
        c = over(c, ramp([(0, "#7fb2ea"), (.35, "#a9d0f6"), (.62, "#e3f2ff"), (1, "#ffffff")], lit), np.clip(a * fade, 0, 1) * .97)
    return c


def dusk():
    c = ramp([(0, "#1a1c63"), (.2, "#3b2b86"), (.4, "#7f3f9e"), (.56, "#cf5792"), (.70, "#f77d6a"), (.83, "#ffab52"), (1, "#ffdf80")], v - (u - .5) ** 2 * .12)
    c = screen(c, stars(8, 120, .3, .5) * (1 - smooth(.06, .28, v))[..., None])
    c = screen(c, np.exp(-(((u - .5) / .5) ** 2 + ((v - .86) / .3) ** 2))[..., None] * colour("#ff9a3c") * .6)
    near = np.exp(-((u - .5) / .4) ** 2)
    for seed, across, down, low, high, a in ((41, 2.4, 12, .50, .64, .95), (57, 3.4, 22, .52, .68, .8)):
        d = streaks(seed, across, down, low, high, smooth(.10, .30, v) * (1 - smooth(.78, .92, v)))
        lit = soften(np.clip(d - np.roll(d, -9, 0) + .30, 0, 1), 1.4)[..., None]
        dark = ramp([(0, "#2c2570"), (.45, "#6a3488"), (.8, "#c2527a"), (1, "#f0805a")], v)
        light = ramp([(0, "#c06ac0"), (.4, "#ff7f8e"), (.65, "#ffb060"), (1, "#ffe9a0")], v * (.8 + .35 * near))
        c = over(c, dark * (1 - lit) + light * lit, d * a)
    return c


def moon():
    c = ramp([(0, "#060c33"), (.3, "#0c1a58"), (.55, "#163484"), (.78, "#2a5bb0"), (1, "#5f9ad8")], v)
    band = np.exp(-(((v - .36) - (u - .5) * -.42 + (noise(91, 4, 3, 5) - .5) * .12) / .12) ** 2)
    c = screen(c, (band * smooth(.35, .75, noise(95, 9, 6, 6, .6)))[..., None] * colour("#8f8cf0") * .55)
    c = screen(c, (band * smooth(.55, .85, noise(97, 14, 9, 5, .6)))[..., None] * colour("#ffd9f4") * .35)
    c = screen(c, stars(5, 1500, .86) * (1 - smooth(.62, .88, v))[..., None])
    c = screen(c, stars(6, 1600, .80, .55) * np.clip(band * 1.3, 0, 1)[..., None])
    d = streaks(111, 2.6, 16, .54, .74, smooth(.52, .70, v) * (1 - smooth(.86, .95, v)))
    return over(c, ramp([(0, "#20418f"), (1, "#a9cdf5")], np.clip(d - np.roll(d, 8, 0) + .35, 0, 1)), d * .55)


# Along these places (four times as large as the picture) the mountains really end: what is above still is the sky of the night.
RIDGE = [(0, 133), (40, 122), (92, 108), (130, 122), (170, 140), (300, 92), (425, 49), (470, 74), (520, 102), (600, 146), (640, 152), (720, 199), (775, 185), (850, 222), (910, 236),
         (960, 240), (1035, 202), (1090, 188), (1185, 150), (1300, 97), (1420, 46), (1530, 90), (1630, 118), (1672, 103), (1716, 124)]
LIGHT = {
    "dawn": ["#a98fd0", "#a58ccf", "#d3a4cf", "#f6c3c6", "#fff0de"], "day": ["#93bfe9", "#86b5e4", "#a9cff2", "#dceefc", "#ffffff"],
    "dusk": ["#8a4f98", "#6f4295", "#a3589c", "#ec8a86", "#ffd2a4"], "moon": ["#2b569f", "#1f4489", "#37619f", "#7fa3da", "#dbe8ff"],
}


def mountains(name):
    """The painted mountains, their light and shade in the colours of this hour."""
    painted = np.array(Image.open(OUT / "peaks.webp").convert("RGBA")).astype(np.float32)
    h, w = painted.shape[:2]
    mask = np.zeros((h * 4, w * 4), np.uint8)
    cv2.fillPoly(mask, [np.array([*RIDGE, (w * 4, h * 4), (0, h * 4)], np.int32)], 255)
    mask = cv2.resize(cv2.GaussianBlur(mask, (0, 0), 2), (w, h), interpolation=cv2.INTER_AREA)
    grey = painted[..., :3] @ np.array((.4, .45, .15), np.float32) / 255
    grey[:, :] = np.where(painted[..., 3] > 200, grey, .36)
    lit = ramp([(i, c) for i, c in zip((.28, .36, .48, .66, .84), LIGHT[name])], grey)
    # Below they grow pale: there the woods begin.
    lit = over(lit, colour(LIGHT[name][0]), smooth(.55, .9, np.mgrid[0:h, 0:w][0] / h) * .8)
    return Image.fromarray(np.dstack([np.clip(lit * 255, 0, 255), mask]).round().astype(np.uint8))


for name, paint in dict(dawn=dawn, day=day, dusk=dusk, moon=moon).items():
    if sys.argv[1:] and name not in sys.argv[1:]: continue
    grain = (np.random.default_rng(1).random((H, W, 1)) - .5) / 160  # So that no steps show in the soft colours.
    sky = Image.fromarray((np.clip(paint() + grain, 0, 1) * 255).round().astype(np.uint8)).resize((1024, 540), Image.LANCZOS)
    for what, image, how in (("sky", sky, dict(quality=86)), ("peaks", mountains(name), dict(quality=88, alpha_quality=95))):
        image.save(OUT / f"{what}-{name}.webp", method=6, **how)
        print(what, name, image.size, (OUT / f"{what}-{name}.webp").stat().st_size // 1024, "KB")
