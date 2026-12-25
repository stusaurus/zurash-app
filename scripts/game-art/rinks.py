"""Rinks of any shape, put together from the painted tile and the painted frame.

The picture shows 0.42 cells around the ice, as game.css and house.css expect it."""
import json
import re
from functools import lru_cache

from PIL import Image, ImageChops, ImageDraw, ImageFilter

from paint import GAME, ROOT, painted, resize, save, toned

CELL = 220  # working pixels in a cell
BANK = 0.42  # what the picture shows around the ice, in cells
CENTRE = 0.16  # the middle line of the frame lies this far outside the ice
GAP = 0.03  # between two tiles
GROUND = (70, 140, 190)  # what shows between them
SCALE = 0.00456 * CELL  # working pixels to a pixel of the painted frame
HEAVIEST = 90_000  # bytes: a slow line has to bring a rink in a moment

# Where the straight pieces and the knitted corners lie in the painted frame; the corners with the middle of their disc.
BARS = {"top": (215, 60, 1040, 124), "bottom": (215, 1138, 1040, 1206),
        "left": (56, 215, 120, 1030), "right": (1134, 215, 1200, 1030)}
DISCS = {"tl": (92, 89), "tr": (1161, 89), "bl": (92, 1171), "br": (1161, 1171)}
OUT, IN = 62, 108  # how far a corner reaches from there: away from the ice, and along the bars


@lru_cache(maxsize=1)
def pieces():
    frame = painted("frame")

    def part(box):
        cut = frame.crop(box)
        return resize(cut, (max(1, round(cut.width * SCALE)), max(1, round(cut.height * SCALE))))

    corners = {}
    for name, (x, y) in DISCS.items():
        left, right = (OUT, IN) if name[1] == "l" else (IN, OUT)
        up, down = (OUT, IN) if name[0] == "t" else (IN, OUT)
        corners[name] = part((x - left, y - up, x + right, y + down)), (left * SCALE, up * SCALE)
    tile = toned(painted("floor").crop((37, 44, 1218, 1221)))
    return {side: part(box) for side, box in BARS.items()}, corners, tile


def strip(bar, lies, length, start):
    """A bar of any length: the painted one, continued by its own mirror image."""
    flat = bar if lies else bar.transpose(Image.TRANSPOSE)
    out = Image.new("RGBA", (length, flat.height))
    x, turned = -(start * 137 % (flat.width // 2)), start % 2
    while x < length:
        out.paste(flat.transpose(Image.FLIP_LEFT_RIGHT) if turned else flat, (x, 0))
        x += flat.width
        turned ^= 1
    return out if lies else out.transpose(Image.TRANSPOSE)


def rink(columns, rows, cells=None):
    bars, corners, tile = pieces()
    there = set(range(columns * rows) if cells is None else cells)

    def ice(x, y):
        return 0 <= x < columns and 0 <= y < rows and y * columns + x in there

    def at(cells_from_edge):
        return (cells_from_edge + BANK) * CELL

    size = tuple(round((n + 2 * BANK) * CELL) for n in (columns, rows))
    every = [(x, y) for y in range(rows) for x in range(columns) if ice(x, y)]

    canvas = Image.new("RGBA", size)
    ground = Image.new("L", size)
    draw = ImageDraw.Draw(ground)
    for x, y in every:  # reaches below the frame
        draw.rectangle([at(x - 0.1), at(y - 0.1), at(x + 1.1), at(y + 1.1)], fill=255)
    canvas.paste(Image.new("RGBA", size, GROUND + (255,)), (0, 0), ground)
    square = round(CELL * (1 - GAP))
    small = resize(tile, (square, square))
    for x, y in every:
        canvas.alpha_composite(small, (round(at(x + GAP / 2)), round(at(y + GAP / 2))))

    # A run: neighbouring cells of the ice that all end at the same side. Each one gets a bar of its own.
    runs = []
    for side, dx, dy in (("top", 0, -1), ("bottom", 0, 1), ("left", -1, 0), ("right", 1, 0)):
        lies = dy != 0
        for line in range(rows if lies else columns):
            start = None
            for i in range((columns if lies else rows) + 1):
                x, y = (i, line) if lies else (line, i)
                ends = ice(x, y) and not ice(x + dx, y + dy)
                if ends and start is None:
                    start = i
                if not ends and start is not None:
                    runs.append((side, lies, line, start, i))
                    start = None

    frame = Image.new("RGBA", size)
    knitted = set()
    for number, (side, lies, line, start, stop) in enumerate(runs):
        outwards = -1 if side in ("top", "left") else 1
        border = line if outwards < 0 else line + 1
        ends = []
        for v, sign in ((start, -1), (stop, 1)):
            x, y = (v, border) if lies else (border, v)
            # One cell of ice around this corner of the grid: the frame turns outwards here. Otherwise it turns inwards.
            alone = sum(ice(x - i, y - j) for i in (0, 1) for j in (0, 1)) == 1
            ends.append((v + sign * CENTRE * (1 if alone else -1), alone))
            if alone:
                up, left = (outwards < 0, sign < 0) if lies else (sign < 0, outwards < 0)
                knitted.add((("t" if up else "b") + ("l" if left else "r"), x, y))
        thick = bars[side].height if lies else bars[side].width
        length = round(at(ends[1][0]) - at(ends[0][0]) + thick)
        bar = strip(bars[side], lies, length, number * 7 + line * 3 + start)
        # Both ends are cut at 45 degrees: the outer edge is the longer one at a corner that turns outwards.
        outer = [0 if ends[0][1] else thick, length if ends[1][1] else length - thick]
        inner = [thick if ends[0][1] else 0, length - thick if ends[1][1] else length]
        near, far = (outer, inner) if outwards < 0 else (inner, outer)
        shape = [(near[0], 0), (near[1], 0), (far[1], thick), (far[0], thick)]
        mask = Image.new("L", bar.size)
        ImageDraw.Draw(mask).polygon(shape if lies else [(y, x) for x, y in shape], fill=255)
        bar.putalpha(ImageChops.multiply(bar.getchannel("A"), mask))
        along, across = round(at(ends[0][0]) - thick / 2), round(at(border + outwards * CENTRE) - thick / 2)
        frame.alpha_composite(bar, tuple(max(0, v) for v in ((along, across) if lies else (across, along))))
    for name, x, y in sorted(knitted):
        corner, (mx, my) = corners[name]
        x, y = at(x + (-CENTRE if name[1] == "l" else CENTRE)), at(y + (-CENTRE if name[0] == "t" else CENTRE))
        frame.alpha_composite(corner, (max(0, round(x - mx)), max(0, round(y - my))))

    # The frame throws a soft shadow on the ice.
    shade = frame.getchannel("A").filter(ImageFilter.GaussianBlur(CELL * 0.07)).point(lambda v: round(v * 0.55))
    shade = ImageChops.multiply(ImageChops.offset(shade, 0, round(CELL * 0.03)), canvas.getchannel("A"))
    dark = Image.new("RGBA", size, (10, 40, 90, 0))
    dark.putalpha(shade)
    canvas.alpha_composite(dark)
    canvas.alpha_composite(frame)
    return canvas


def shapes():
    """The rink of every match, and one for every shape among the stages: name → (columns, rows, cells)."""
    found = {"rink": (7, 7, None)}
    for file in sorted((ROOT / "data/chapters/chapter-01/chunks").glob("*.json")):
        for stage in json.loads(file.read_text()):
            board = stage["board"]
            columns, rows, cells = board["width"], board["height"], board.get("playableCells")
            found[f"rinks/{name_of(columns, rows, cells)}"] = columns, rows, cells
    for stage in json.loads((ROOT / "data/friends/friends-v1.json").read_text())["stages"]:
        signs, columns, rows = "".join(stage["rows"]), len(stage["rows"][0]), len(stage["rows"])
        cells = [cell for cell, sign in enumerate(signs) if sign != "_"] if "_" in signs else None
        found[f"rinks/{name_of(columns, rows, cells)}"] = columns, rows, cells
    return found


def name_of(columns, rows, cells):
    """The same name as rinkName() in src/game/stages.js."""
    if cells is None:
        return f"rink-{columns}x{rows}"
    there = set(cells)
    bits = "".join("1" if cell in there else "0" for cell in range(columns * rows))
    bits += "0" * (-len(bits) % 4)
    return f"rink-{columns}x{rows}-{''.join(f'{int(four, 2):x}' for four in re.findall('....', bits))}"


def draw(job):
    name, (columns, rows, cells) = job
    image = rink(columns, rows, cells)
    # Few cells are shown larger than many.
    pixels = min(200, max(140, 1250 / (max(columns, rows) + 2 * BANK)))
    small = resize(image, tuple(round(n * pixels / CELL) for n in image.size))
    for quality in range(70, 40, -2):
        done = save(small, name, quality)
        if (GAME / f"{name}.webp").stat().st_size <= HEAVIEST:
            return done
    raise ValueError(f"{name} does not become light enough")
