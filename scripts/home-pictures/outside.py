"""The house from outside, and its hall: wall, door and lamp."""
from paint import *

NAMES = ("before", "a", "b", "c")
DOOR = dict(before="before", a="natural", b="iceblue", c="crystal")


def leaf(style, size, flip=False):
    """The door without the stones around it: those are part of the house."""
    d = Image.open(DOORS / f"door_{DOOR[style]}_03.png").convert("RGB").crop((79, 82, 257, 369))
    d = d.transpose(Image.FLIP_LEFT_RIGHT) if flip else d
    return np.asarray(d.resize(size, Image.LANCZOS)).astype(np.float32) / 255


def hung(hole, style, light=(1, 1, 1), flip=False):
    """The door in its opening, a little back in the wall."""
    ys, xs = np.where(hole)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    full = np.zeros((H, W, 3), np.float32)
    full[y0:y1, x0:x1] = leaf(style, (x1 - x0, y1 - y0), flip)
    deep = 1 - 0.55 * np.clip(1 - nd.distance_transform_edt(hole) / 9, 0, 1)
    shade = 1 - 0.28 * np.clip(1 - (yy - y0) / 46, 0, 1)
    return np.dstack([np.clip(full * (deep * shade)[..., None] * np.array(light, np.float32), 0, 1), soft(hole, 0)])


# ---- From outside ---------------------------------------------------------------------------------

def at(points):
    """From a close look at the front of the house, twice as large."""
    return [(90 + x / 2, 300 + y / 2) for x, y in points]


def front():
    shell = load(PARTS / "backgrounds/house-shell-fixed-v1.webp")
    c, alpha = shell[..., :3], shell[..., 3]
    most, full, redder = colours(c)
    cream = (full < 0.49) & (redder > 0.055) & (most > 0.42) & (alpha > 0.9) & (c[..., 0] > c[..., 1])
    face = polygon(at([(98, 385), (625, 30), (690, 30), (1208, 410), (1208, 1010), (930, 1010), (900, 960), (480, 960), (98, 1000)]))
    side = polygon(at([(1303, 415), (1590, 250), (1590, 830), (1340, 985), (1303, 960)]))
    other = polygon(at([(165, 535), (435, 535), (435, 805), (165, 805)]), at([(500, 480), (896, 480), (896, 1030), (500, 1030)]),
                    at([(1385, 545), (1530, 430), (1530, 700), (1385, 790)])) | (np.hypot(xx - 417.5, yy - 414) < 41.5)
    wall = tidy(cream & face & ~other) | tidy(cream & side & ~other)
    wall &= ~polygon([(255, 708), (300, 708), (300, 738), (255, 738)], [(812, 655), (862, 634), (862, 672), (812, 694)])  # Snow on the sills.
    light = shading(c, wall, 0.8, s=5, edge=0.32, spots=33)
    turned = xx > 742
    u = np.where(turned, (xx - 742) * 1.7, xx - 138)
    v = np.where(turned, yy + (xx - 742) * 0.56, yy) - 470
    skins = {
        "a": (seamless(texture(PARTS / "backgrounds/entry-wall-a-fixed-v1.webp", 0.75), 90, 90), (1.05, 0.985, 0.93), 0, 0),
        "b": (seamless(texture(PARTS / "exterior/home-entry-1-b-v1.webp", 0.47), 46), (1, 1, 1), 0, -4),
        "c": (seamless(texture(PARTS / "exterior/home-entry-1-c-v1.webp", 0.56), 0), (1, 1, 1), 60, 40),
    }
    houses = {"before": load(PARTS / "backgrounds/house-shell-before-v2.webp")}
    for name, (skin, tone, du, dv) in skins.items():
        paper = np.clip(spread(skin, u + du, v + dv) * light[..., None] * np.array(tone, np.float32), 0, 1)
        houses[name] = np.dstack([over(c, paper, soft(wall)), alpha])
    dark = (most < 0.36) & polygon(at([(570, 520), (842, 520), (842, 1003), (570, 1003)]))
    hole = nd.binary_dilation(nd.binary_fill_holes(nd.binary_closing(dark, iterations=3)), iterations=2)
    doors = {n: hung(hole, n) for n in NAMES}
    lamps = {}
    for n in NAMES:
        part = sprite(PARTS / f"exterior/home-entry-2-{n}-v1.webp", 566, 684 if n != "before" else 688, 66)
        lamps[n] = layer(part, blur(np.roll(part[..., 3], (9, 7), (0, 1)), 5) * 0.42)
    return houses, doors, lamps


# ---- The hall ---------------------------------------------------------------------------------------

def hall():
    shell = load(PARTS / "backgrounds/entry-shell-fixed-v1.webp")[..., :3]
    # Between straight beams the wall is where they leave it free.
    wall = polygon(
        [(228, 160), (301, 160), (319.4, 199), (318.4, 458), (160, 458), (162, 243)], [(164.6, 160), (184, 160), (164.6, 189)],
        [(357.5, 160), (447, 160), (408.5, 201.5), (357.5, 201.5)], [(511, 160), (604, 160), (604, 201), (553, 201)],
        [(357.5, 239), (376, 239), (357.5, 260)], [(586.5, 238), (604.5, 238), (604.5, 260)],
        [(663, 158.5), (743, 158.5), (803.5, 239), (803.5, 261), (643, 261.5), (643, 196.5)], [(785, 158.5), (802.5, 158.5), (802.5, 184)])
    light = shading(shell, wall, 0.80, s=8, edge=0.34, spots=45)
    skins = {
        "before": (texture(PARTS / "backgrounds/entry-wall-before-fixed-v1.webp", 0.5), (0.98, 0.95, 0.95), -20, 0),
        "a": (seamless(texture(PARTS / "backgrounds/entry-wall-a-fixed-v1.webp", 0.9), 90, 90), (1.05, 0.955, 0.89), 0, 0),
        "b": (texture(PARTS / "backgrounds/entry-wall-b-fixed-v1.webp", 0.5), (0.98, 0.95, 0.98), 30, 0),
        "c": (texture(PARTS / "backgrounds/entry-wall-c-fixed-v1.webp", 0.5), (1, 0.97, 0.98), 0, 0),
    }
    rooms = {}
    for name, (skin, tone, du, dv) in skins.items():
        paper = np.clip(spread(skin, xx - 160 + du, yy - 158 + dv) * light[..., None] * np.array(tone, np.float32), 0, 1)
        rooms[name] = over(shell, paper, soft(wall))
    hole = polygon([(402, 372), (558, 372), (558, 607), (402, 607)]) | ((np.hypot(xx - 480, (yy - 372) * 0.95) < 78) & (yy < 373))
    doors = {n: hung(hole, n, (0.97, 0.88, 0.84), flip=True) for n in NAMES}
    lamps = {}
    for n in NAMES:
        part = sprite(PARTS / f"exterior/home-entry-2-{n}-v1.webp", 200, 408, 92, (1, 0.95, 0.9))
        lamps[n] = layer(part, blur(np.roll(part[..., 3], (12, 9), (0, 1)), 7) * 0.42)
    return rooms, doors, lamps
