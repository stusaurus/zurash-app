"""What the scripts that turn the painted originals into the game's pictures have in common.
The originals in reports/zurash-parts are only read."""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "reports" / "zurash-parts"
GAME = ROOT / "assets" / "game"

# How the pale ice is toned, so that a white Triken stands out on it.
ICE = (0.90, 0.945, 0.98)


def save(image, name, quality=88):
    path = GAME / f"{name}.webp"
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, "WEBP", quality=quality, method=6, alpha_quality=95)
    return f"{name} {image.width}x{image.height} {path.stat().st_size / 1024:.0f}KB"


def clean(image):
    """Make the body opaque and drop the faint specks around it."""
    pixels = np.array(image.convert("RGBA"))
    alpha = pixels[..., 3].astype(int)
    alpha[alpha < 24] = 0
    alpha[alpha >= 235] = 255
    solid = Image.fromarray(((alpha > 200) * 255).astype("uint8"))
    body = solid.filter(ImageFilter.MinFilter(9)).filter(ImageFilter.MaxFilter(25))
    pixels[..., 3] = np.where(np.array(body) > 0, alpha, 0)
    return Image.fromarray(pixels.astype("uint8"))


def painted(name):
    return clean(Image.open(SOURCE / f"{name}.webp"))


def body(name):
    """One part without the empty room around it."""
    image = painted(name)
    ys, xs = np.where(np.array(image)[..., 3] > 128)
    return image.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))


def resize(image, size):
    """Another size without a dark or light seam: colours count as much as they cover."""
    a = np.array(image.convert("RGBA")).astype("float32") / 255
    a[..., :3] *= a[..., 3:]
    a = np.stack([np.array(Image.fromarray(a[..., c]).resize(size, Image.LANCZOS)) for c in range(4)], -1)
    alpha = np.clip(a[..., 3:], 0, 1)
    colour = np.clip(a[..., :3] / np.maximum(alpha, 1e-4), 0, 1)
    return Image.fromarray((np.dstack([colour, alpha]) * 255).round().astype("uint8"), "RGBA")


def toned(image, amount=ICE):
    """The pale ice a little deeper; what is not ice keeps its colour."""
    a = np.array(image.convert("RGBA")).astype("float32")
    colour = a[..., :3]
    pale = np.clip((colour.min(-1) - 120) / 70, 0, 1) * np.clip((colour[..., 2] - colour[..., 0] + 6) / 14, 0, 1)
    a[..., :3] = colour * (1 + (np.array(amount) - 1) * pale[..., None])
    return Image.fromarray(a.round().clip(0, 255).astype("uint8"), "RGBA")


def blur(a, radius):
    """Three box blurs after each other, which together come close to a Gaussian one of this radius."""
    n = max(1, round(radius * 0.94))
    a = a.astype("float64")
    for axis in (0, 1):
        for _ in range(3):
            pad = [(0, 0)] * a.ndim
            pad[axis] = (n + 1, n)
            total = np.cumsum(np.pad(a, pad, "edge"), axis=axis)
            size = total.shape[axis]
            upper = np.take(total, np.arange(2 * n + 1, size), axis=axis)
            lower = np.take(total, np.arange(0, size - 2 * n - 1), axis=axis)
            a = (upper - lower) / (2 * n + 1)
    return a.astype("float32")


def ease(t):
    """From 0 to 1, slowly at both ends."""
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def picture(a):
    return Image.fromarray(np.clip(a, 0, 255).round().astype("uint8"))
