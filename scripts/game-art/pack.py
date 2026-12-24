"""Turn the PNG files of render.cjs and modes.cjs into assets/game/*.webp and derive the wide
backdrop and the icons. The approved pictures are only read.

    python3 scripts/game-art/pack.py <outDir of render.cjs>
"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
GAME = ROOT / "assets" / "game"


def save(image, name, quality=88):
    path = GAME / name
    image.save(path, "WEBP", quality=quality, method=6, alpha_quality=95)
    print(f"{name} {image.size} {path.stat().st_size / 1024:.0f}KB")


def main(source):
    for name, width, quality in [
        ("wall", 256, 90), ("star", 224, 90), ("rink", 1400, 84), ("crystal", 160, 90),
        ("block", 256, 90), ("socket", 192, 88), ("portal", 224, 90), ("mitten", 224, 90),
    ]:
        image = Image.open(source / f"{name}.png").convert("RGBA")
        height = round(image.height * width / image.width)
        save(image.resize((width, height), Image.LANCZOS), f"{name}.webp", quality)

    # The cards of the title, from modes.cjs.
    for name in ["mode-house", "mode-match"]:
        image = Image.open(source / f"{name}.png").convert("RGB")
        save(image.resize((600, 400), Image.LANCZOS), f"{name}.webp", 82)

    # One rink for every shape among the stages, as large as it was painted.
    (GAME / "rinks").mkdir(exist_ok=True)
    for path in sorted(source.glob("rink-*.png")):
        save(Image.open(path).convert("RGBA"), f"rinks/{path.stem}.webp", 82)

    # A soft, wide view of the approved ice world for landscape screens.
    world = Image.open(ROOT / "assets" / "ice-world-mobile.webp").convert("RGB")
    crop = world.crop((0, 292, 594, 292 + 334)).resize((1600, 900), Image.LANCZOS)
    wide = crop.filter(ImageFilter.GaussianBlur(9))
    save(ImageEnhance.Color(wide).enhance(1.05), "backdrop-wide.webp", 80)

    # Icon: the decided Triken's face on ice.
    face = Image.open(GAME / "triken-orange-win.webp").convert("RGBA")
    size = 512
    icon = world.crop((60, 1000, 460, 1400)).resize((size, size), Image.LANCZOS)
    icon = icon.filter(ImageFilter.GaussianBlur(6)).convert("RGBA")
    head = face.crop((150, 40, 560, 450)).resize((590, 590), Image.LANCZOS)
    icon.paste(head, (-40, 24), head)
    icon.convert("RGB").resize((192, 192), Image.LANCZOS).save(GAME / "icon-192.png", optimize=True)
    icon.convert("RGB").save(source / "icon-512.png")
    print("icon", (GAME / "icon-192.png").stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
