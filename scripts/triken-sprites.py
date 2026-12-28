"""ズラッシュ版トリケンの原画（reports/triken-zurash）から、ゲーム用の絵を書き出す。

原画は変更しない。緑の部分だけを各プレイヤーの色に変え、全ポーズで
頭の大きさと足元の高さをそろえて assets/game/ に保存する。

    python3 scripts/triken-sprites.py
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "reports" / "triken-zurash"
OUTPUT = ROOT / "assets" / "game"

# file, scale that matches the head size of the standing pose, lift above the ice
POSES = {
    "stand": ("base-decided.png", 1.00, 0),
    "slide": ("poses/1-slide.png", 1.03, 0),
    "push": ("poses/2-push.png", 1.10, 0),
    "stop": ("poses/3-stop.png", 0.99, 0),
    "win": ("poses/4-win.png", 1.00, 70),
    "lose": ("poses/5-lose.png", 1.04, 0),
}
# hue, saturation gain, brightness gain, inner shade, outline
COLORS = {
    "orange": (0.055, 1.15, 1.60, (0.86, 0.66, 0.54), (0.70, 0.25, 0.04)),
    "green": (None, 1.00, 1.05, (0.50, 0.74, 0.62), (0.03, 0.36, 0.20)),
    "blue": (0.580, 1.15, 1.30, (0.42, 0.55, 0.82), (0.10, 0.25, 0.58)),
    "purple": (0.765, 0.92, 1.35, (0.64, 0.54, 0.84), (0.31, 0.13, 0.52)),
    "black": (0.625, 0.42, 0.62, (0.52, 0.56, 0.68), (0.09, 0.12, 0.21)),
}
CANVAS = 1400  # working canvas: every pose shares its centre line and ground line
GROUND = 1290


def clean(image):
    """Make the body opaque and drop the faint specks around it."""
    pixels = np.array(image.convert("RGBA"))
    alpha = pixels[..., 3].astype(int)
    alpha[alpha < 24] = 0
    alpha[alpha >= 235] = 255
    # Keep only what touches the body: a heavily blurred solid mask covers it.
    solid = Image.fromarray(((alpha > 200) * 255).astype("uint8"))
    body = solid.filter(ImageFilter.MinFilter(9)).filter(ImageFilter.MaxFilter(25))
    alpha = np.where(np.array(body) > 0, alpha, 0)
    pixels[..., 3] = alpha
    return Image.fromarray(pixels.astype("uint8"))


def place(image, scale, lift):
    """Put a pose on the shared canvas: centred, blades on the ground line."""
    alpha = np.array(image)[..., 3]
    ys, xs = np.where(alpha > 40)
    body = image.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    body = body.resize(
        (round(body.width * scale), round(body.height * scale)), Image.LANCZOS
    )
    canvas = Image.new("RGBA", (CANVAS, CANVAS), (0, 0, 0, 0))
    canvas.paste(body, ((CANVAS - body.width) // 2, GROUND - lift - body.height))
    return canvas


def recolor(image, hue, saturation, brightness):
    pixels = np.array(image).astype(float) / 255
    hsv = np.array(image.convert("RGB").convert("HSV")).astype(float) / 255
    h, s, v = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    green = ((h > 0.24) & (h < 0.50)) * np.clip((s - 0.08) / 0.10, 0, 1)
    target = np.stack(
        [
            h if hue is None else np.full_like(h, hue),
            np.clip(s * saturation, 0, 1),
            np.clip(v * brightness, 0, 1),
        ],
        -1,
    )
    painted = (
        np.array(
            Image.fromarray((target * 255).astype("uint8"), "HSV").convert("RGB")
        ).astype(float)
        / 255
    )
    pixels[..., :3] += (painted - pixels[..., :3]) * green[..., None]
    return pixels


def finish(pixels, shade, edge, outline):
    """Soft inner shade plus a thin outline, so a white body reads on ice."""
    alpha = Image.fromarray((pixels[..., 3] * 255).astype("uint8"))
    blur = np.array(alpha.filter(ImageFilter.GaussianBlur(26))).astype(float) / 255
    amount = (np.clip((1 - blur) * 1.6, 0, 1) * 0.55)[..., None]
    rgb = pixels[..., :3] * (1 - amount) + pixels[..., :3] * np.array(shade) * amount
    a = pixels[..., 3]
    if not outline:
        return np.dstack([rgb, a])
    grown = alpha.filter(ImageFilter.MaxFilter(outline * 2 + 1))
    grown = np.array(grown.filter(ImageFilter.GaussianBlur(2))).astype(float) / 255
    out = a + grown * (1 - a)
    mixed = rgb * a[..., None] + np.array(edge) * (grown * (1 - a))[..., None]
    return np.dstack([mixed / np.maximum(out, 1e-6)[..., None], out])


def save(pixels, size, path, quality):
    # Resize with premultiplied colour so the transparent area never bleeds in.
    alpha = pixels[..., 3:4]
    pre = np.dstack([pixels[..., :3] * alpha, alpha])
    small = [
        np.array(
            Image.fromarray(pre[..., c].astype("float32"), "F").resize(
                (size, size), Image.LANCZOS
            )
        )
        for c in range(4)
    ]
    a = np.clip(small[3], 0, 1)
    rgb = np.stack(small[:3], -1) / np.maximum(a, 1e-4)[..., None]
    image = np.dstack([np.clip(rgb, 0, 1), a])
    image[a < 0.004] = 0
    Image.fromarray((image * 255).round().astype("uint8"), "RGBA").save(
        path, "WEBP", quality=quality, method=6, alpha_quality=95
    )


def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    total = 0
    for pose, (name, scale, lift) in POSES.items():
        placed = place(clean(Image.open(SOURCE / name)), scale, lift)
        for color, (hue, sat, val, shade, edge) in COLORS.items():
            pixels = recolor(placed, hue, sat, val)
            piece = OUTPUT / f"piece-{color}-{pose}.webp"
            large = OUTPUT / f"triken-{color}-{pose}.webp"
            save(finish(pixels, shade, edge, 14), 256, piece, 86)
            save(finish(pixels, shade, edge, 5), 560, large, 86)
            total += piece.stat().st_size + large.stat().st_size
    print(f"{len(POSES) * len(COLORS) * 2} files, {total / 1024:.0f} KB")


if __name__ == "__main__":
    main()
