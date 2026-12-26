"""Tools for putting the painted parts of the house together so that no seam shows.

Everything is worked out on one canvas of 960 by 1080 points. A wall gets its new surface only where the painting
shows wall, keeps the shadows that beams, snow and curtains throw on it, and furniture stands on the floor with a
shadow of its own. The parts are those of assets/house, which stay as they are.
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

ROOT = Path(__file__).resolve().parents[2]
PARTS = ROOT / "assets/house/v7"
DOORS = ROOT / "assets/house/exterior/door/prototypes"
W, H = 960, 1080
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)


def load(path, size=(W, H)):
    picture = Image.open(path).convert("RGBA")
    return np.asarray(picture.resize(size, Image.LANCZOS) if size else picture).astype(np.float32) / 255


def blur(a, s):
    return nd.gaussian_filter(a, (s, s, 0) if a.ndim == 3 else s)


def over(base, top, mask):
    return base * (1 - mask[..., None]) + top * mask[..., None]


def polygon(*shapes):
    picture = Image.new("L", (W, H))
    for points in shapes:
        ImageDraw.Draw(picture).polygon([tuple(p) for p in points], fill=255)
    return np.asarray(picture) > 0


def colours(c):
    most, least = c.max(-1), c.min(-1)
    return most, (most - least) / np.maximum(most, 0.01), c[..., 0] - c[..., 2]


def pieces(mask, least):
    """Only what is at least so large."""
    names, count = nd.label(mask)
    if not count:
        return mask
    sizes = nd.sum(mask, names, range(1, count + 1))
    return np.isin(names, [i + 1 for i, size in enumerate(sizes) if size >= least])


def tidy(mask, least=60, holes=220):
    mask = nd.binary_closing(pieces(nd.binary_opening(mask), least), iterations=2)
    return ~pieces(~mask, holes)


def soft(mask, grow=1, edge=0.8):
    return nd.gaussian_filter((nd.binary_dilation(mask, iterations=grow) if grow else mask).astype(np.float32), edge)


def texture(path, scale, crop=None):
    t = Image.open(path).convert("RGB")
    t = t.crop(crop) if crop else t
    return np.asarray(t.resize((round(t.width * scale), round(t.height * scale)), Image.LANCZOS)).astype(np.float32) / 255


def seamless(t, lap, down=0):
    """A pattern that goes on beside itself: its last columns turn into its first ones."""
    if lap:
        f = np.linspace(0, 1, lap)[None, :, None]
        t = np.concatenate([t[:, -lap:] * (1 - f) + t[:, :lap] * f, t[:, lap:-lap]], 1)
    if down:
        f = np.linspace(0, 1, down)[:, None, None]
        t = np.concatenate([t[-down:] * (1 - f) + t[:down] * f, t[down:-down]], 0)
    return t


def spread(t, u, v, mirror=False):
    h, w = t.shape[:2]
    if mirror:
        u, v = np.mod(u, 2 * w), np.mod(v, 2 * h)
        u, v = np.where(u < w, u, 2 * w - 1 - u), np.where(v < h, v, 2 * h - 1 - v)
    u, v = np.mod(u, w), np.mod(v, h)
    x0, y0 = np.floor(u).astype(int), np.floor(v).astype(int)
    fx, fy = (u - x0)[..., None], (v - y0)[..., None]
    x1, y1 = (x0 + 1) % w, (y0 + 1) % h
    x0, y0 = x0 % w, y0 % h
    return (t[y0, x0] * (1 - fx) + t[y0, x1] * fx) * (1 - fy) + (t[y1, x0] * (1 - fx) + t[y1, x1] * fx) * fy


def shading(c, mask, level, s=4, edge=0.25, spots=0):
    """The light and the shadows that lie on a surface already, without what is drawn on it, such as spots up to a size."""
    light = c @ np.array([0.3, 0.59, 0.11], np.float32)
    if spots:
        light = nd.grey_closing(np.where(mask, light, 0), size=(spots, spots))
    m = mask.astype(np.float32)
    there = blur(light * m, s) / np.maximum(blur(m, s), 0.02)
    there = np.clip(np.where(m > 0, there, level) / level, 0.35, 1.14)
    return there * (1 - edge * blur(1 - m, 3.5))


def tint(colour, k):
    return 1 - k + k * np.array(colour, np.float32)


def warm(room, x, y, radius, k, colour=(1, 0.66, 0.3), flat=1.0):
    d = np.sqrt((xx - x) ** 2 + ((yy - y) / flat) ** 2) / radius
    f = np.clip(1 - d, 0, 1) ** 2 * k
    return 1 - (1 - room) * (1 - f[..., None] * np.array(colour, np.float32))


def sprite(path, x, base, width, light=(1, 1, 1), across=None, flip=False, crop=None):
    """A part on its canvas: its left edge, the line on which it stands, and how wide it is."""
    s = Image.open(path).convert("RGBA")
    s = s.crop(crop) if crop else s
    s = s.crop(s.getchannel("A").point(lambda v: 255 * (v > 40)).getbbox())
    s = s.transpose(Image.FLIP_LEFT_RIGHT) if flip else s
    # What is half see-through at its edge keeps the colour of the part itself.
    a = np.asarray(s).astype(np.float32) / 255
    solid = (a[..., 3] > 0.85).astype(np.float32)
    near = blur(a[..., :3] * solid[..., None], 2) / np.maximum(blur(solid, 2), 1e-3)[..., None]
    a[..., :3] = np.where(solid[..., None] > 0, a[..., :3], np.clip(near, 0, 1))
    a[..., 3] = np.clip((a[..., 3] - 0.12) / 0.8, 0, 1)
    height = round(s.height * width / s.width)
    s = Image.fromarray((a * 255).astype("uint8")).resize((round(width), height), Image.LANCZOS)
    canvas = Image.new("RGBA", (W, H))
    canvas.paste(s, (round(x), round(base - height)), s)
    out = np.asarray(canvas).astype(np.float32) / 255
    # Pasting onto nothing has mixed the edge with black.
    f = np.clip(xx / W, 0, 1)[..., None]
    tone = np.array(light, np.float32) * (1 - f) + np.array(across or light, np.float32) * f
    colour = np.asarray(Image.fromarray((a[..., :3] * 255).astype("uint8")).resize((round(width), height), Image.LANCZOS))
    full = np.zeros((H, W, 3), np.float32)
    left, top = round(x), round(base - height)
    y0, y1, x0, x1 = max(top, 0), min(top + height, H), max(left, 0), min(left + round(width), W)
    full[y0:y1, x0:x1] = colour[y0 - top:y1 - top, x0 - left:x1 - left] / 255
    alpha = np.zeros((H, W), np.float32)
    alpha[y0:y1, x0:x1] = np.asarray(s.getchannel("A"))[y0 - top:y1 - top, x0 - left:x1 - left] / 255
    out = np.dstack([np.clip(full * tone, 0, 1), alpha])
    return out


SHADE = np.array([0.055, 0.035, 0.10], np.float32)


def contact(foot, feet=(), k=0.62, cast=(46, 14), wide=0.34, near=7, far=20):
    """How dark the floor is under a thing: most between its feet, less where its shadow falls away from the light."""
    under = blur(polygon(foot).astype(np.float32), near) * k
    thrown = blur(polygon([(x + cast[0], y + cast[1]) for x, y in foot]).astype(np.float32), far) * wide
    dark = 1 - (1 - under) * (1 - thrown)
    for x, y, rx, ry in feet:
        dark = 1 - (1 - dark) * (1 - np.exp(-(((xx - x) / rx) ** 2 + ((yy - y) / ry) ** 2) * 1.3) * 0.6)
    return dark


def behind(part, shift=(10, 20), s=14, k=0.3):
    """The shadow of a thing on the wall it stands or hangs at."""
    return blur(nd.shift(part[..., 3], shift, order=0), s) * k


def layer(part, dark, shade=SHADE):
    """The part with its shadow as one see-through picture."""
    a = part[..., 3]
    alpha = a + dark * (1 - a)
    colour = (part[..., :3] * a[..., None] + shade * (dark * (1 - a))[..., None]) / np.maximum(alpha, 1e-4)[..., None]
    return np.dstack([np.clip(colour, 0, 1), alpha])


def lay(room, top):
    return over(room, top[..., :3], top[..., 3])


def as_picture(a):
    return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype("uint8"))


SNOW_SHADE = np.array([0.24, 0.25, 0.62], np.float32)


def footprint(alpha):
    """Where a thing stands: the lowest line that touches it from below, and the corner behind that nobody sees."""
    solid = alpha > 0.5
    columns = np.where(solid.any(0))[0]
    low = [(int(x), int(H - 1 - np.argmax(solid[::-1, x]))) for x in columns]
    chain = []
    for p in low:
        while len(chain) > 1 and (chain[-1][0] - chain[-2][0]) * (p[1] - chain[-2][1]) >= (chain[-1][1] - chain[-2][1]) * (p[0] - chain[-2][0]):
            chain.pop()
        chain.append(p)
    # What hangs far over at the sides, such as an arm rest, does not reach the floor.
    base = max(y for _, y in chain)
    tall = base - np.where(solid.any(1))[0].min()
    chain = [p for p in chain if base - p[1] < 0.42 * tall]
    near = max(chain, key=lambda p: p[1])
    first, last = chain[0], chain[-1]
    back = (first[0] + last[0] - near[0], first[1] + last[1] - near[1])
    return chain, back


def stand(path, x, base, width, light=(1, 1, 1), across=None, flip=False, crop=None, k=0.62, cast=(40, 12), wide=0.34, at_wall=0, shade=SHADE, sunk=0):
    """Furniture on the floor, with the shadow under it, beside it, and on a wall right behind it."""
    part = sprite(path, x, base, width, light, across, flip, crop)
    chain, back = footprint(part[..., 3])
    if sunk:  # In deep snow nobody sees where it ends: a small drift lies in front of it.
        at = np.arange(W)
        line = np.interp(at, [p[0] for p in chain], [p[1] for p in chain])
        drift = sunk * (0.8 + 0.35 * np.sin(at / 13.7) * np.sin(at / 6.1 + 1) + 0.2 * np.sin(at / 29))
        part[..., 3] *= np.clip((line - drift - yy) / 3 + 0.5, 0, 1)
    size = width / 40
    feet = [(px, py - size * 0.3, size * 1.7, size * 0.6) for px, py in chain[:: max(1, len(chain) // 5)]]
    dark = contact([*chain, back], feet, k, cast, wide, near=max(4, width / 70), far=max(9, width / 28))
    if at_wall:
        line = min(p[1] for p in chain) - 6
        dark = np.maximum(dark, behind(part, (int(width * 0.05), int(cast[0] * 0.5)), width / 26, at_wall) * np.clip((line - yy) / 14, 0, 1))
    whole = layer(part, dark, shade)
    if sunk:
        from_line = yy - (line - drift)
        ends = np.clip((at - chain[0][0] + sunk) / (2 * sunk), 0, 1) * np.clip((chain[-1][0] + sunk - at) / (2 * sunk), 0, 1)
        snow = np.clip(from_line / 2.5 + 0.6, 0, 1) * np.clip(1 - (from_line - 1) / (sunk * 1.7), 0, 1) ** 0.8 * ends
        bright = np.clip(1 - from_line / (sunk * 2.2), 0, 1)[..., None]
        colour = np.array((0.78, 0.77, 0.99), np.float32) * (1 - bright) + np.array((0.95, 0.94, 1), np.float32) * bright
        alpha = snow + whole[..., 3] * (1 - snow)
        whole[..., :3] = (colour * snow[..., None] + whole[..., :3] * (whole[..., 3] * (1 - snow))[..., None]) / np.maximum(alpha, 1e-4)[..., None]
        whole[..., 3] = alpha
    return whole
