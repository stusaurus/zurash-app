"""The large scenes: the painted title going on beside what was painted, and the approved ice world by night.
Neither original is changed: the title lies in its picture as it came, the approved world is only read."""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from paint import GAME, ROOT, SOURCE, blur, ease, picture, resize, save

# ---- The title ------------------------------------------------------------------------------------------------

# What must not be seen a second time beside the painting, generously outlined.
TRIKEN = [(20, 830), (40, 600), (95, 585), (150, 600), (190, 540), (300, 520), (325, 440), (415, 420), (420, 350),
          (545, 340), (620, 312), (690, 340), (770, 370), (790, 440), (840, 445), (935, 495), (930, 530), (860, 640),
          (900, 670), (910, 760), (905, 880), (850, 920), (780, 905), (740, 920), (780, 960), (775, 1015), (670, 1045),
          (665, 1130), (610, 1155), (430, 1150), (350, 1090), (330, 1050), (190, 1045), (120, 960), (20, 900)]
STAR = [(610, 1140), (760, 1120), (825, 1070), (900, 1120), (1024, 1125), (1024, 1300), (985, 1345), (660, 1345),
        (670, 1250), (610, 1200)]
# The night sky of the painting without its aurora: row → colour.
SKY = {0: (1, 18, 76), 100: (1, 22, 79), 200: (4, 26, 87), 260: (7, 33, 95), 300: (9, 37, 101), 340: (14, 44, 113),
       380: (28, 56, 130), 420: (44, 68, 148), 440: (56, 76, 158), 480: (60, 90, 165)}
NAVY = (6, 22, 84)
FLOOR = 960  # from this row on the tiles are drawn on beyond the right edge


def plate(a):
    """The scene without Triken and the star: filled from what lies around them."""
    mask = Image.new("L", (a.shape[1], a.shape[0]))
    for shape in (TRIKEN, STAR):
        ImageDraw.Draw(mask).polygon(shape, fill=255)
    known = 1 - np.array(mask.filter(ImageFilter.MaxFilter(9))).astype("float32")[..., None] / 255
    filled, weight = np.zeros_like(a), np.zeros_like(known)
    for radius in (8, 24, 70, 200):
        near = blur(known, radius)
        good = np.clip(near / 0.15, 0, 1) * (1 - weight)
        filled += good * blur(a * known, radius) / np.maximum(near, 1e-4)
        weight += good
    return a * known + filled / np.maximum(weight, 1e-4) * (1 - known)


def tiles(edge, width, height):
    """The floor right of the painting: its four grooves run on, and out of focus with the distance."""
    d = np.arange(width)[None, :].astype("float32")
    y = np.broadcast_to(np.arange(FLOOR, height)[:, None].astype("float32"), (height - FLOOR, width))
    # Where the grooves cross the edge, and how they go on. The last two meet at the corner of the star's tile.
    first, second, third, last = (
        at + slope * d + bend * d * d
        for at, slope, bend in ((1033, -0.24, 0), (1061, 0.33, 6e-5), (1163, 0.35, 8e-5), (1293, -0.19, -4e-5)))
    warm = np.exp(-d / 170)[..., None]  # the light of the star

    def ramp(t, *stops):
        t = np.clip(t, 0, 1) * (len(stops) - 1)
        i = np.minimum(t.astype(int), len(stops) - 2)
        f = (t - i)[..., None]
        stops = np.array(stops, "float32")
        return stops[i] * (1 - f) + stops[i + 1] * f

    def lit(colour, blue):
        return colour * warm + np.array(blue, "float32") * (1 - warm)

    def where(cond, colour, other):
        return np.where(cond[..., None], colour, other)

    below = (y - np.maximum(third, last)) / 190
    floor = lit(ramp((y - second) / np.maximum(third - second, 1), (70, 142, 195), (80, 142, 192), (103, 150, 191), (143, 165, 190)),
                (70, 140, 194))
    floor = where(y < second, np.array((73, 147, 202), "float32"), floor)
    floor = where(y < first, ramp((y - FLOOR) / 70, (50, 132, 187), (56, 139, 194)), floor)
    floor = where((y > third) & (y < last), lit(
        ramp((y - third) / np.maximum(last - third, 1), (172, 181, 196), (178, 175, 182), (166, 175, 188), (142, 167, 191)),
        (104, 154, 196)), floor)
    floor = where((y > last) & (y < third), np.array((74, 146, 200), "float32"), floor)
    floor = where((y > third) & (y >= last), lit(
        ramp(below, (150, 178, 203), (127, 169, 202), (92, 156, 201), (66, 140, 195), (60, 138, 198)),
        ramp(below, (92, 156, 203), (72, 144, 199), (58, 136, 196))), floor)

    def lip(groove, off, spread, colour, size, power, reach):
        w = (np.exp(-0.5 * ((y - groove - off - spread * d) / size) ** 2) * power * np.exp(-d / reach))[..., None]
        return floor * (1 - w) + lit(np.array(colour, "float32"), (178, 216, 242)) * w

    def bed(groove, half, colour):
        far = np.clip((np.abs(y - groove) - half * (1 + d / 900)) / 1.4, -30, 30)
        w = (np.exp(-d / 520) / (1 + np.exp(far)))[..., None]
        return floor * (1 - w) + np.array(colour, "float32") * w

    floor = bed(first, 4, (58, 143, 197))
    floor = lip(first, -5, 0, (110, 180, 224), 2.0, 0.8, 420)
    floor = lip(first, 5, 0, (116, 178, 222), 2.0, 0.8, 420)
    floor = lip(second, -1.5, 0, (150, 196, 232), 3.2, 0.9, 420)
    floor = bed(third, 8, (110, 149, 182))
    floor = lip(third, -8, -0.02, (214, 208, 212), 3.0, 0.9, 420)
    floor = lip(third, 11, 0.02, (186, 193, 206), 2.6, 0.8, 380)
    floor = lip(last, 0, 0, (255, 244, 222), 4.4, 1.0, 460)
    floor = lip(last, 7, 0, (196, 200, 210), 4.0, 0.55, 260)

    # Exactly the painting at the edge itself; its grain is lost soon, its light later.
    gap = edge[FLOOR:] - floor[:, 0]
    light = np.stack([np.convolve(np.pad(gap[:, c], 60, "edge"), np.hanning(41) / np.hanning(41).sum(), "same")[60:-60]
                      for c in range(3)], -1)
    floor = floor + light[:, None] * np.exp(-d / 150)[..., None] + (gap - light)[:, None] * np.exp(-d / 14)[..., None]
    padded = np.pad(floor, ((60, 60), (60, 60), (0, 0)), "edge")
    soft = [floor] + [blur(padded, radius)[60:-60, 60:-60] for radius in (2, 6, 16, 34)]
    steps = np.interp(d[0], [0, 40, 130, 280, 520], [0, 0.55, 1.5, 2.6, 4])
    out = np.zeros_like(floor)
    for i, step in enumerate(steps):
        low = min(int(step), 3)
        out[:, i] = soft[low][:, i] * (1 - step + low) + soft[low + 1][:, i] * (step - low)
    return out


def leftwards(behind, count):
    """What lies left of the painting, its nearest column first: the ice wall in the corner runs on the way it
    comes, the forest goes on as it is there, and everything between them goes straight on."""
    height = len(behind)
    rows = np.arange(height)
    # Exactly the painting at the edge itself. Its details are lost soon, those of the floor sooner than the wall's.
    edge = behind[:, :2].mean(1)
    broad = blur(np.pad(edge[:, None], ((90, 90), (0, 0), (0, 0)), "edge"), 30)[90:-90, 0]
    calm = broad + (behind[:, :14].mean(1) - broad) * (rows >= 1030)[:, None]
    # The wall: at which of its rows it rises how fast towards the left. The first one is its upper edge.
    wall = np.arange(1030, height + 1000)
    rise = np.interp(wall, (1030, 1150, 1385, 1540), (0.87, 0.54, 1.16, 1.2))
    out = np.empty((height, count, 3), "float32")
    for i in range(count):
        row = np.where(rows < wall[0] - rise[0] * i, rows, np.interp(rows, wall - rise * i, wall))
        column = calm + (edge - calm) * np.exp(-i / np.where(rows < 1030, 9, 22))[:, None]
        out[:, i] = np.stack([np.interp(row, rows, column[:, c]) for c in range(3)], -1)
    turn = np.arange(count) % 140
    forest = behind[:, np.where(turn < 70, turn, 139 - turn)]
    return forest + (out - forest) * ease((rows - 455) / 30)[:, None, None]


def widened(left, right):
    """The painted title with so many more columns of its world on both sides."""
    key = np.array(Image.open(SOURCE / "key.webp").convert("RGB")).astype("float32")
    height, width = key.shape[:2]
    rows = np.arange(height)
    dice = np.random.default_rng(11)
    behind = plate(key)
    # On both sides the ground goes on, ever more out of focus: first the column next to the painting.
    rightwards = np.pad(behind, ((0, 0), (0, 420), (0, 0)), "reflect")[:, width:]
    ground = {}
    for side, going_on, near_by in ((-1, leftwards(behind, 420), behind[:, :300]), (1, rightwards, behind[:, :-301:-1])):
        whole = np.concatenate([near_by[:, ::-1], going_on], 1)
        ground[side] = going_on, [blur(whole, radius)[:, 300:] for radius in (2.5, 9, 24, 60)]

    sky = np.stack([np.interp(rows, list(SKY), [colour[c] for colour in SKY.values()]) for c in range(3)], -1)
    # The far ground: the colours of the ice, without the warm light of the star.
    ice = np.concatenate([behind[:1150, 930:1010].mean(1), behind[1150:, 360:600].mean(1)])
    ice[:, 0] = np.minimum(ice[:, 0], ice[:, 1] * 0.55)
    ice[:, 2] = np.maximum(ice[:, 2], ice[:, 1] * 1.25)
    ice = blur(np.pad(ice, ((200, 200), (0, 0)), "edge")[:, None], 46)[200:-200, 0]
    calm = sky + (ice - sky) * ease((rows - 400) / 70)[:, None]

    out = np.zeros((height, left + width + right, 3), "float32")
    out[:, left:left + width] = key
    for side, count, row, slope in ((-1, left, 198, -0.52), (1, right, 241, -0.56)):
        d = np.arange(count).astype("float32")
        edge = key[:, :10].mean(1) if side < 0 else key[:, -10:].mean(1)
        # The aurora swings on in an arc: its light at the edge, moved along that arc, with rays of its own.
        glow = np.maximum(edge - sky, 0) * (1 - ease((rows - 300) / 30))[:, None]
        rise = np.where(d < 1000, slope * 1000 / np.pi * np.sin(np.pi * d / 1000), (d - 1000) * 0.4)
        shine = rays(count, 5 + side)
        far = np.empty((height, count, 3), "float32")
        for i in range(count):
            light = np.stack([np.interp(rows - rise[i], rows, glow[:, c], left=glow[0, c], right=0) for c in range(3)], -1)
            far[:, i] = light * shine[i] / shine[0]
        above = (1 - ease((rows - 270) / 110 if side < 0 else (rows - 318) / 40))[:, None, None]
        far = calm[:, None] + far * above
        going_on, soft = ground[side]
        turn = d.astype(int) % 760
        source = np.where(turn < 380, turn, 759 - turn)
        steps = np.minimum(d / 80, 3)
        low = np.minimum(steps.astype(int), 2)
        near = np.empty_like(far)
        for i in range(count):
            f = steps[i] - low[i]
            near[:, i] = soft[low[i]][:, source[i]] * (1 - f) + soft[low[i] + 1][:, source[i]] * f
            if i < 10:
                near[:, i] = going_on[:, i] * (1 - i / 10) + near[:, i] * i / 10
        near = near * (1 - above) + far * above
        away = ease((d - 90) / 420)[None, :, None]
        world = near * (1 - away) + far * away
        if side > 0:
            reach = min(count, 700)
            away = ease((d[:reach] - 170) / 420)[None, :, None]
            drawn = tiles(edge, reach, height) * (1 - away) + far[FLOOR:, :reach] * away
            blend = ease((rows[FLOOR:] - 985) / 40)[:, None, None]
            world[FLOOR:, :reach] = world[FLOOR:, :reach] * (1 - blend) + drawn * blend
        # Outwards it gets dark, and there are stars.
        dark = (np.clip(d / (700 if side < 0 else 1100), 0, 1)[None, :] * ease((rows - 380) / 200)[:, None])[..., None] * 0.6
        world = world * (1 - dark) + np.array(NAVY, "float32") * dark
        for _ in range(count // 32):
            world[dice.integers(6, 330), dice.integers(min(10, count - 1), count)] += dice.uniform(40, 150)
        world += dice.normal(0, 1.1, (height, count, 1))  # a little grain, against bands
        if side < 0:
            out[:, :left] = world[:, ::-1]
        else:
            out[:, left + width:] = world
    return picture(out)


def rays(count, seed):
    dice = np.random.default_rng(seed)

    def wave(step):
        heights, x = dice.random(count // step + 4), np.arange(count) / step
        i = x.astype(int)
        return heights[i] + (heights[i + 1] - heights[i]) * ease(x - i)

    return 0.72 + 0.28 * (wave(26) * 0.55 + wave(90) * 0.9)


def title_upright():
    return save(widened(240, 240), "title-tall", 80)


def title_across():
    return save(widened(260, 1500), "title-wide", 80)


# ---- The world behind every other screen --------------------------------------------------------------------------

NIGHT = np.array([[7, 16, 52], [15, 42, 104], [34, 84, 158], [78, 140, 204], [160, 206, 240]], "float32") / 255


def night(day):
    light = np.clip(((day * (0.25, 0.6, 0.15)).sum(-1) - 0.12) / 0.86, 0, 1) ** 1.25
    mapped = np.stack([np.interp(light, np.linspace(0, 1, 5), NIGHT[:, c]) for c in range(3)], -1)
    return mapped * 0.88 + day * mapped.mean(-1, keepdims=True) * 0.24


def aurora(height, width, low, dice):
    y, x = np.arange(height)[:, None] / height, np.arange(width) / width
    reach, light = low * 0.8, np.zeros((height, width, 3))

    def wave(step):
        heights, at = dice.random(width // step + 4), np.arange(width) / step
        i = at.astype(int)
        return heights[i] + (heights[i + 1] - heights[i]) * ease(at - i)

    for n, (up, bend, colour, much) in enumerate((
            (0, 0.05, (50, 214, 150), 0.8), (-0.035, -0.045, (40, 190, 180), 0.5), (-0.06, 0.03, (130, 90, 225), 0.35))):
        edge = low + (up + bend * (2 * (x - 0.5)) ** 2 + 0.012 * np.sin(x * 9 + n * 2)) * reach / 0.11
        shine = 0.55 + 0.9 * wave(max(4, width // 60)) * wave(max(6, width // 18))
        d = edge - y
        light += (np.where(d > 0, np.exp(-d / reach * 2.4), np.exp(np.minimum(d, 0) / 0.008)) * shine)[..., None] * np.array(colour) / 255 * much
    return light


def world(wide):
    dice = np.random.default_rng(7)
    day = Image.open(ROOT / "assets" / "ice-world-mobile.webp").convert("RGB")
    horizon = 0.135
    if wide:  # its upper part, far out of focus because it is shown so large
        day = day.crop((0, 0, day.width, int(day.width * 0.92))).resize((1280, 760), Image.LANCZOS)
        horizon = 0.3
    a = np.array(day).astype("float32") / 255
    a = blur(night(blur(a, 7) if wide else a), 1 if wide else 1.9)
    # Calm enough to play in front of it.
    around = blur(a, 70 if wide else 40)
    a = around + (a - around) * 0.8
    height, width = a.shape[:2]
    y = np.arange(height)[:, None, None] / height
    sky = np.clip((horizon - y) / (horizon * 0.44), 0, 1) * 0.82
    t = np.clip(y / (horizon * 1.48), 0, 1)
    a = a * (1 - sky) + (np.array((6, 20, 72)) * (1 - t) + np.array((34, 44, 116)) * t) / 255 * sky
    fade = np.clip((horizon * 1.8 - y) / (horizon * 0.6), 0, 1)
    a = 1 - (1 - a) * (1 - np.clip(aurora(height, width, horizon, dice) * fade, 0, 1))
    for _ in range(80):
        row, column = dice.integers(0, int(height * horizon * 0.95)), dice.integers(0, width)
        a[row, column] = np.maximum(a[row, column], dice.uniform(0.35, 0.95))
    return picture(a * 255)


def world_upright():
    return save(world(False), "world-tall", 80)


def world_across():
    return save(world(True), "world-wide", 80)


# ---- The icon -------------------------------------------------------------------------------------------------

def icon():
    """Triken's face from the title."""
    face = Image.open(SOURCE / "key.webp").convert("RGB").crop((400, 318, 1000, 918))
    small = resize(face, (192, 192)).convert("RGB")
    small.quantize(160, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG).save(GAME / "icon-192.png", optimize=True)
    return f"icon-192.png {(GAME / 'icon-192.png').stat().st_size // 1024}KB"
