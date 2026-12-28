"""Living room, kitchen, bedroom and garden."""
from paint import *

NAMES = ("before", "a", "b", "c")


def part(room, task, name, version=1):
    return PARTS / f"{room}/{task}-{name}-v{version}.webp"


def living():
    shell = load(PARTS / "backgrounds/living-shell-fixed-v1.webp")[..., :3]
    floor = polygon([(0, 670.5), (60, 678), (117, 670.5), (197, 658), (264, 648), (323, 640), (324, 631), (421, 639), (422, 642), (471, 642),
                     (780, 665.5), (781, 670), (837, 674.5), (872, 665), (872, 669), (960, 676), (960, 1080), (0, 1080)])
    lum = shell @ np.array([0.3, 0.59, 0.11], np.float32)
    m = floor.astype(np.float32)
    lit = blur(lum * m, 14) / np.maximum(blur(m, 14), 0.02)
    lit = np.clip((lit / 0.24) ** 0.45, 0.72, 1.28)
    edge = 1 - 0.4 * np.clip(1 - nd.distance_transform_edt(floor) / 26, 0, 1) ** 1.6
    # A sill of the same wood as the skirting board, where this floor ends in the archway.
    sill = 669 + 0.0787 * (xx - 872)
    on_sill = soft((xx > 871) & (yy > sill - 11) & (yy <= sill), 0, 0.6)
    wood = np.dstack([nd.map_coordinates(shell[..., i], [641 + 0.0787 * (xx - 185 - 472) - 3 - (sill - yy), xx - 185], order=1, mode="nearest") for i in range(3)])
    shell = over(shell, wood * np.array((0.82, 0.76, 0.84), np.float32), on_sill)
    rooms = {}
    for n in NAMES:
        t = np.asarray(Image.open(part("living", "ice-crane", n)).convert("RGB").resize((W, 560), Image.LANCZOS)).astype(np.float32) / 255
        ground = np.zeros((H, W, 3), np.float32)
        ground[540:] = t[:H - 540]
        rooms[n] = over(shell, np.clip(ground * (lit * edge)[..., None] * np.array((0.9, 0.86, 0.9) if n == "c" else (1, 0.96, 0.96), np.float32), 0, 1), soft(floor, 0))
    shelves = {n: stand(part("living", "home-living-2", n, 2 if n == "before" else 1), 316, 664, 176, (1.04, 0.95, 0.86), (0.98, 0.93, 0.93), at_wall=0.42, cast=(18, 6)) for n in NAMES}
    sofas = {n: stand(part("living", "home-living-1", n), 372, 1000, 556, (1.05, 0.97, 0.88), (0.93, 0.9, 0.97), cast=(44, 14)) for n in NAMES}
    return rooms, sofas, shelves


def kitchen():
    room = load(PARTS / "backgrounds/kitchen-shell-fixed-v1.webp")[..., :3]
    counters = {n: stand(part("kitchen", "ice-workshop", n), 588, 792, 410, (1.02, 0.96, 0.88), (1.03, 0.98, 0.93), flip=True, at_wall=0.4, cast=(-34, 12)) for n in NAMES}
    tables = {n: stand(part("kitchen", "home-kitchen-1", n), 150, 1036, 500, (1.04, 0.96, 0.87), (1.02, 0.95, 0.88), cast=(-34, 14)) for n in NAMES}
    stoves = {n: stand(part("kitchen", "home-kitchen-2", n), 296, 726, 184, (1.03, 0.95, 0.86), at_wall=0.42, cast=(-20, 8)) for n in NAMES}
    return room, counters, tables, stoves


def bedroom():
    shell = load(PARTS / "backgrounds/bedroom-shell-fixed-v1.webp")[..., :3]
    most, _, _ = colours(shell)
    least = shell.min(-1)
    wall = (most - least < 0.115) & (most < 0.46) & (shell[..., 2] > shell[..., 1] - 0.02) & (xx > 205) & (xx < 892) & (yy > 130) & (yy < 612)
    wall = nd.binary_fill_holes(nd.binary_closing(pieces(nd.binary_opening(wall, iterations=2), 2500), iterations=4))
    inside = (xx > 215) & (xx < 888) & (yy > 135) & (yy < 610)
    solid = (inside & ~wall).astype(np.float32)
    thrown = blur(nd.shift(solid, (13, 9), order=0), 7)
    near = blur(np.maximum(solid, (~inside).astype(np.float32)), 16)
    light = np.clip(1 - 0.42 * thrown - 0.38 * near, 0.3, 1) * (1 - 0.16 * np.clip((xx - 216) / 670, 0, 1) - 0.12 * np.clip((yy - 300) / 310, 0, 1))
    grain = shell.mean(-1)
    grain = np.clip(1 + (grain / np.maximum(blur(grain, 12), 0.05) - 1) * 0.5, 0.9, 1.1)
    rooms = {}
    for n in NAMES:
        old = n == "before"
        blue = n == "b"  # The same blue planks as in the hall.
        drawn = PARTS / "backgrounds/entry-wall-b-fixed-v1.webp" if blue else part("bedroom", "home-bedroom-1", n)
        paper = texture(drawn, 1.0 if old else 0.5 if blue else 0.62, (72, 52, 575, 575) if old else None)
        if not old:  # As bright at its lower edge as at its upper one, so that it can go on beneath itself.
            tones = blur(np.pad(paper, ((90, 90), (90, 90), (0, 0)), mode="reflect"), 60)[90:-90, 90:-90].mean(-1, keepdims=True)
            paper = np.clip(paper * (tones.mean() / tones), 0, 1)
        paper = spread(paper, xx - 216, yy - 136, mirror=old)
        tone = np.array((0.86, 0.80, 0.80), np.float32) * np.array((0.98, 0.94, 0.96) if old else (1.1, 1.03, 0.93), np.float32)
        rooms[n] = over(shell, np.clip(paper * (light * grain)[..., None] * tone, 0, 1), soft(wall, 2, 0.9))
    beds = {n: stand(part("bedroom", "home-bedroom-0", n), 232, 905, 590, (1.05, 0.95, 0.83), (0.9, 0.85, 0.92), k=0.7, at_wall=0.3) for n in NAMES}
    lamps = {n: stand(part("bedroom", "home-bedroom-2", n), 790, 848, 164, (1.05, 0.98, 0.9), (1.02, 0.96, 0.94), at_wall=0.36, cast=(22, 8)) for n in NAMES}
    return rooms, beds, lamps


def led(path, far, near, steps=5, lean=0.4, light=(1, 1, 1), above=(0.13, 0.04), without=()):
    """A path drawn straight ahead, led from one place to another: (middle, height, how wide) at its end and at its beginning.

    One drawing after the other, each as much smaller as the way is farther off. Of each just so much is taken that it
    needs no bending, and where it was cut the snow at the beginning of the one behind it lies over it.
    above: how much more is taken, and over what part of that it fades in; it stands out beside the narrower one behind.
    without: corners of what would be cut through there and is left out, as parts of the drawing.
    """
    s = Image.open(path).convert("RGBA")
    s = s.crop(s.getchannel("A").point(lambda v: 255 * (v > 40)).getbbox())
    a = np.asarray(s).astype(np.float32) / 255
    h, w = a.shape[:2]
    if without:
        hidden = Image.new("L", (w, h))
        for shape in without:
            ImageDraw.Draw(hidden).polygon([(x * w, y * h) for x, y in shape], fill=255)
        a[..., 3] *= 1 - blur(np.asarray(hidden).astype(np.float32) / 255, 1.2)
    a[..., :3] *= a[..., 3:]
    # Its own way of growing towards us, as one straight line: lamps and snow at its edge stay as they were drawn.
    rows = np.arange(h)
    middle_rows = slice(h // 8, h - h // 8)
    slope, start = np.polyfit(rows[middle_rows], (a[..., 3] > 0.5).sum(1)[middle_rows], 1)
    horizon = (far[1] * near[2] - near[1] * far[2]) / (near[2] - far[2])
    size = lambda y: near[2] * (y - horizon) / (near[1] - horizon)
    middle = lambda y: far[0] + (near[0] - far[0]) * (y - far[1]) / (near[1] - far[1])
    ratio = (far[2] / near[2]) ** (1 / steps)
    ends = start + slope * (h - 1)
    first = (ratio * ends - start) / slope
    whole = np.zeros((H, W, 4), np.float32)
    for step in range(steps):
        bottom = horizon + (near[1] - horizon) * ratio ** step
        top = horizon + (near[1] - horizon) * ratio ** (step + 1)
        row = first + (yy - top) / (bottom - top) * (h - 1 - first)
        scale = size(yy) / np.maximum(start + slope * row, w / 8)
        centre = middle(yy) * lean + middle((top + bottom) / 2) * (1 - lean)
        column = (xx - centre) / scale + w / 2
        farthest = step == steps - 1
        beyond = first - (0 if farthest else above[0] * h)
        there = (row >= max(0, beyond)) & (row <= h - 1) & (column >= 0) & (column <= w - 1)
        there = there * np.clip((row - max(0, beyond)) / ((0.09 if farthest else above[1]) * h), 0, 1)
        # As small as it gets, it must not glitter.
        fine = blur(a, max(0, 0.42 * w / size(np.float32((top + bottom) / 2)) - 0.3))
        one = np.dstack([nd.map_coordinates(fine[..., i], [row, column], order=1, mode="constant") * there for i in range(4)])
        whole = one + whole * (1 - one[..., 3:])
    whole[..., :3] = np.clip(whole[..., :3] / np.maximum(whole[..., 3:], 1e-3) * np.array(light, np.float32), 0, 1)
    return whole


# The crystals in the middle of the third path, which would be cut through where one drawing ends.
CRYSTALS = [[(0.215, 0.36), (0.10, 0.36), (0.10, 0.585), (0.15, 0.6), (0.2, 0.6), (0.245, 0.57)],
            [(0.77, 0.36), (0.92, 0.36), (0.905, 0.585), (0.86, 0.6), (0.8, 0.6), (0.765, 0.56)]]


def garden():
    room = load(PARTS / "backgrounds/garden-shell-fixed-v1.webp")[..., :3]
    paths = {}
    for n in NAMES:
        p = led(part("garden", "crystal-gate", n), (216, 292, 84), (405, 1110, 400), light=(0.97, 0.95, 1),
                above=(0.155, 0.02) if n == "a" else (0.13, 0.04), without=CRYSTALS if n == "c" else ())
        paths[n] = layer(p, blur(p[..., 3], 14) * 0.2, SNOW_SHADE)
    beds = {n: stand(part("garden", "home-garden-1", n), 556, 808, 306, (1, 0.96, 0.98), k=0.34, cast=(30, 2), wide=0.34, shade=SNOW_SHADE, sunk=11) for n in NAMES}
    benches = {n: stand(part("garden", "home-garden-2", n), 2, 640, 206, (1, 0.96, 0.98), k=0.34, cast=(18, 2), wide=0.34, shade=SNOW_SHADE, sunk=8) for n in NAMES}
    return room, paths, beds, benches
