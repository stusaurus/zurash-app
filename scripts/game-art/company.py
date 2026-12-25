"""What friends bring to the rink, made from the painted parts: stars in their colours with their signs, the gate
and its switch."""
import numpy as np
from PIL import Image, ImageDraw

from paint import body, ease, resize, toned

# Deep, plain and light, as the colours of the pieces in game.css.
TINTS = {
    "orange": ("#8f3204", "#ee6414", "#ffa46b"),
    "blue": ("#0f3a85", "#2a6fd0", "#8fbcff"),
    "purple": ("#411a75", "#7d43c4", "#c69bf5"),
    "black": ("#131a2c", "#3b4766", "#93a1c2"),
}


def rgb(colour):
    return np.array([int(colour[i:i + 2], 16) for i in (1, 3, 5)], "float32")


def recoloured(image, colours):
    """The same light and shade in other colours, from the deepest to the lightest."""
    a = np.array(image).astype("float32")
    shade = a[..., :3] @ np.array([0.35, 0.5, 0.15], "float32")
    inside = shade[a[..., 3] > 200]
    low, high = np.percentile(inside, [2, 98])
    t = np.clip((shade - low) / (high - low), 0, 1)
    deep, plain, light = (rgb(one) for one in colours)
    white = np.array([255, 255, 255], "float32")
    at = [0, 0.3, 0.62, 0.86, 1]
    stops = [deep, plain * 0.86 + deep * 0.14, plain, light, light * 0.35 + white * 0.65]
    for c in range(3):
        a[..., c] = np.interp(t, at, [stop[c] for stop in stops])
    return Image.fromarray(a.round().clip(0, 255).astype("uint8"), "RGBA")


def chevron(draw, x, y, size, way, width):
    """An arrow head that points right (1) or left (-1)."""
    points = [(x - way * size * 0.5, y - size), (x + way * size * 0.5, y), (x - way * size * 0.5, y + size)]
    draw.line(points, "white", round(width), "curve")
    for px, py in (points[0], points[2]):
        draw.ellipse((px - width / 2, py - width / 2, px + width / 2, py + width / 2), "white")


def sign(draw, colour, x, y, r):
    """The friends' signs, see signs.js: the same way, the other way, the way before, and a bump."""
    if colour == "orange":
        chevron(draw, x - r * 0.3, y, r * 0.44, 1, r * 0.27)
        chevron(draw, x + r * 0.3, y, r * 0.44, 1, r * 0.27)
    if colour == "blue":
        chevron(draw, x - r * 0.45, y, r * 0.4, -1, r * 0.27)
        chevron(draw, x + r * 0.45, y, r * 0.4, 1, r * 0.27)
    if colour == "purple":
        for dx in (-0.3, 0.26):
            head, foot = (x + (dx + 0.2) * r, y - r * 0.4), (x + (dx - 0.2) * r, y + r * 0.5)
            for i in range(41):
                t = i / 40
                w = r * (0.2 - 0.13 * t)
                px = head[0] + (foot[0] - head[0]) * t ** 1.5
                py = head[1] + (foot[1] - head[1]) * t
                draw.ellipse((px - w, py - w, px + w, py + w), "white")
    if colour == "black":
        points = [(x + np.sin(i * np.pi / 8) * r * (0.72 if i % 2 == 0 else 0.3), y - np.cos(i * np.pi / 8) * r * (0.72 if i % 2 == 0 else 0.3)) for i in range(16)]
        draw.polygon(points, "white")


def star(colour):
    """The golden star in a friend's colour, with that friend's sign in its middle."""
    part = recoloured(body("star"), TINTS[colour])
    big = 896
    scale = 0.96 / max(part.size)
    w, h = round(part.width * scale * big), round(part.height * scale * big)
    canvas = Image.new("RGBA", (big, big))
    canvas.alpha_composite(resize(part, (w, h)), ((big - w) // 2, (big - h) // 2))
    x, y, r = big / 2, big * 0.545, big * 0.215
    badge = Image.new("RGBA", canvas.size)
    draw = ImageDraw.Draw(badge)
    deep = tuple(int(v) for v in rgb(TINTS[colour][0]))
    draw.ellipse((x - r, y - r, x + r, y + r), (255, 255, 255, 235))
    draw.ellipse((x - r * 0.88, y - r * 0.88, x + r * 0.88, y + r * 0.88), deep + (255,))
    sign(draw, colour, x, y, r * 0.92)
    canvas.alpha_composite(badge)
    return canvas


def doors():
    """The shut gate without the ice around it: it stands on its cell like a wall."""
    part = body("gate-closed")
    w, h = part.size
    return part.crop((round(w * 0.075), round(h * 0.075), round(w * 0.925), round(h * 0.9)))


def rails():
    """The open gate lies in the ice, and light comes from its posts, so that it is seen on a small rink as well."""
    part = toned(body("gate-open"))
    a = np.array(part).astype("float32")
    h, w = a.shape[:2]
    x = (np.arange(w) + 0.5) / w
    y = (np.arange(h) + 0.5) / h
    # From the inner edge of either post towards the middle, and not beyond their ends.
    far = np.minimum(np.abs(x - 0.135), np.abs(1 - 0.135 - x))
    inside = (x > 0.135) & (x < 1 - 0.135)
    light = np.where(inside, 1 - ease(far / 0.3), 0)[None, :] * (ease((y - 0.08) / 0.1) * ease((0.92 - y) / 0.1))[:, None] * 0.62
    green = np.array([44, 226, 158], "float32")
    a[..., :3] = a[..., :3] * (1 - light[..., None]) + green * light[..., None]
    return Image.fromarray(a.round().clip(0, 255).astype("uint8"), "RGBA")
