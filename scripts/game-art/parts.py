"""Turn the painted originals in reports/zurash-parts into the pictures of the game: the parts of the rink,
every rink, the buttons, the title and the world behind it all.

    python3 scripts/game-art/parts.py [part of a name ...]
"""
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image, ImageFilter

import company
import rinks
import scenes
from paint import blur, body, clean, resize, save, toned, SOURCE

SHADOW = (8, 34, 84)


def onto(size, part, box, shadow=None):
    """A part in a square picture: box is x, y, width, height in parts of that; shadow is how far down, how soft, how dark."""
    big = size * 2
    x, y, w, h = (round(v * big) for v in box)
    small = resize(part, (w, h))
    canvas = Image.new("RGBA", (big, big))
    if shadow:
        down, soft, strength = shadow
        shade = Image.new("L", canvas.size)
        shade.paste(small.getchannel("A"), (x, y + round(down * big)))
        shade = shade.filter(ImageFilter.GaussianBlur(soft * big)).point(lambda v: round(v * strength))
        dark = Image.new("RGBA", canvas.size, SHADOW + (0,))
        dark.putalpha(shade)
        canvas.alpha_composite(dark)
    canvas.alpha_composite(small, (x, y))
    return resize(canvas, (size, size))


def standing(name, original):
    """A wall or a block: it stands on its cell and throws a shadow."""
    return save(onto(256, body(original), (0.035, 0.02, 0.93, 0.93), (0.035, 0.02, 0.55)), name, 90)


def tile(name, original=None):
    """What lies in the ice, in the tone of the ice around it."""
    return save(onto(224, toned(body(original or name)), (0.015, 0.015, 0.97, 0.97)), name, 88)


def star(name, colour):
    return save(resize(company.star(colour), (224, 224)), name, 90)


def gate(name, shut):
    if shut:
        return save(onto(256, company.doors(), (0.035, 0.02, 0.93, 0.93), (0.035, 0.02, 0.55)), name, 90)
    return save(onto(224, company.rails(), (0.015, 0.015, 0.97, 0.97)), name, 88)


def thing(name):
    part = body(name)
    size = 0.96 / max(part.size)
    w, h = part.width * size, part.height * size
    return save(onto(224, part, ((1 - w) / 2, (1 - h) / 2, w, h)), name, 90)


def button(name, blank):
    part = body("menu")
    if blank:
        part = without_bars(part)
    return save(onto(160, part, (0.02, 0.02, 0.96, 0.96)), name, 90)


def without_bars(image):
    """The painted button without its three white bars: filled from the ice around them."""
    a = np.array(image).astype("float32")
    colour = a[..., :3]
    height, width = a.shape[:2]
    bars = np.zeros((height, width), "uint8")
    middle = slice(int(height * 0.22), int(height * 0.68)), slice(int(width * 0.18), int(width * 0.82))
    bars[middle] = (colour[middle].min(-1) > 120) * 255
    known = 1 - np.array(Image.fromarray(bars).filter(ImageFilter.MaxFilter(41))).astype("float32")[..., None] / 255
    filled, weight = np.zeros_like(colour), np.zeros_like(known)
    for radius in (10, 26, 70):
        near = blur(known, radius)
        good = np.clip(near / 0.2, 0, 1) * (1 - weight)
        filled += good * blur(colour * known, radius) / np.maximum(near, 1e-4)
        weight += good
    keep = blur(known, 5)
    a[..., :3] = colour * keep + filled / np.maximum(weight, 1e-4) * (1 - keep)
    return Image.fromarray(a.round().clip(0, 255).astype("uint8"), "RGBA")


def logo():
    image = clean(Image.open(SOURCE / "logo.webp"))
    ys, xs = np.where(np.array(image)[..., 3] > 8)
    image = image.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    return save(resize(image, (1080, round(image.height * 1080 / image.width))), "logo", 88)


def jobs():
    """What takes longest comes first."""
    yield "title-wide", scenes.title_across, ()
    yield "title-tall", scenes.title_upright, ()
    yield "world-tall", scenes.world_upright, ()
    yield "world-wide", scenes.world_across, ()
    yield "logo", logo, ()
    yield "wall", standing, ("wall", "stone")
    yield "block", standing, ("block", "block")
    for name in ("socket", "socket-gold", "portal", "portal-gold"):
        yield name, tile, (name,)
    for name in ("star", "mitten", "warp"):
        yield name, thing, (name,)
    for colour in company.TINTS:
        yield f"star-{colour}", star, (f"star-{colour}", colour)
    yield "gate", gate, ("gate", True)
    yield "gate-open", gate, ("gate-open", False)
    yield "switch", tile, ("switch", "switch-red")
    yield "switch-on", tile, ("switch-on", "switch-green")
    yield "button", button, ("button", True)
    yield "button-menu", button, ("button-menu", False)
    yield "icon-192", scenes.icon, ()
    for job in rinks.shapes().items():
        yield job[0], rinks.draw, (job,)


if __name__ == "__main__":
    wanted = sys.argv[1:]
    with ProcessPoolExecutor() as pool:
        for done in [pool.submit(make, *given) for name, make, given in jobs()
                     if not wanted or any(part in name for part in wanted)]:
            print(done.result())
