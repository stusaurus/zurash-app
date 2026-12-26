"""The covers for the sites on which the game may be shown: the paintings in reports/cover with the logo of the game.

    python3 -B scripts/game-art/covers.py <new folder>
"""
import sys
from pathlib import Path

from PIL import Image, ImageFilter

from paint import ROOT, SOURCE, resize

# CrazyGames asks for three covers whose only words are the name of the game.
# name: size, width of the logo and where its middle lies, in parts of the picture
COVERS = {
    "wide": ((1920, 1080), 0.41, (0.772, 0.155)),
    "tall": ((800, 1200), 0.93, (0.5, 0.185)),
    "square": ((800, 800), 0.80, (0.5, 0.165)),
}
# Poki asks for a square without words: everybody, a little nearer. Left, top and side in the square painting.
NEAR = (98, 160, 1094)


def cover(name):
    size, share, (x, y) = COVERS[name]
    picture = Image.open(ROOT / "reports" / "cover" / f"{name}.webp").convert("RGB")
    # The painting fills the cover; what is too much goes evenly from two sides.
    scale = max(size[0] / picture.width, size[1] / picture.height)
    picture = picture.resize((round(picture.width * scale), round(picture.height * scale)), Image.LANCZOS)
    left, top = (picture.width - size[0]) // 2, (picture.height - size[1]) // 2
    picture = picture.crop((left, top, left + size[0], top + size[1])).convert("RGBA")
    logo = Image.open(SOURCE / "logo.webp").convert("RGBA")
    logo = logo.crop(logo.getbbox())
    logo = resize(logo, (round(size[0] * share), round(size[0] * share * logo.height / logo.width)))
    at = (round(size[0] * x - logo.width / 2), round(size[1] * y - logo.height / 2))
    # A soft shadow lifts it off the sky.
    shade = Image.new("L", size, 0)
    shade.paste(logo.getchannel("A"), (at[0], at[1] + round(size[0] * 0.006)))
    shade = shade.filter(ImageFilter.GaussianBlur(size[0] * 0.009)).point(lambda value: round(value * 0.6))
    picture.paste(Image.new("RGBA", size, (3, 10, 52, 255)), (0, 0), shade)
    picture.alpha_composite(logo, at)
    return picture.convert("RGB")


def near():
    left, top, side = NEAR
    return Image.open(ROOT / "reports" / "cover" / "square.webp").convert("RGB").crop((left, top, left + side, top + side))


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    folder.mkdir(parents=True)
    for name in (*COVERS, "near"):
        image = near() if name == "near" else cover(name)
        image.save(folder / f"zurash-cover-{name}-{image.width}x{image.height}.png", optimize=True)
        print(name, image.size)
