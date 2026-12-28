"""Cuts the pictures of the way home out of paintings that the game has already.

    python3 scripts/run-art/make-art.py     (needs Pillow, NumPy and OpenCV)

Triken from behind comes from reports/run/back.webp and back-leap.webp, what stands on the ice from reports/run/things.webp, the sky and
the mountains from reports/run/way.webp, firs and the house from the paintings of the house.
"""
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "assets/run"
HOME = ROOT / "assets/home"


def keep(image, name, quality=88):
    image.save(OUT / f"{name}.webp", quality=quality, method=6, alpha_quality=95)
    print(name, image.size, (OUT / f"{name}.webp").stat().st_size // 1024, "KB")


def triken(sheet, names, box, size, larger=(1, 1, 1, 1)):
    """larger: how much, so that the head is as wide in all the pictures. box: the square they all stand in; size: that of the file."""
    sheet = Image.open(ROOT / "reports/run" / sheet).convert("RGBA")
    half = sheet.width // 2
    for index, name in enumerate(names):
        x, y = index % 2 * half, index // 2 * half
        one = np.array(sheet.crop((x, y, x + half, y + half)))
        alpha = one[..., 3].astype(float)
        alpha = np.clip((alpha - 10) * 255 / 235, 0, 255)  # The painting has a very faint veil where nothing should be.
        # Only the figure itself: whatever floats beside it goes.
        count, labels, stats, _ = cv2.connectedComponentsWithStats((alpha > 60).astype(np.uint8))
        largest = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
        near = cv2.dilate((labels == largest).astype(np.uint8), np.ones((5, 5)))
        one[..., 3] = np.where(near > 0, alpha, 0).astype(np.uint8)
        figure = Image.fromarray(one)
        # All four on the same square, with their feet on its lower edge.
        figure = figure.crop(figure.getbbox())
        if larger[index] != 1: figure = figure.resize([round(side * larger[index]) for side in figure.size], Image.LANCZOS)
        square = Image.new("RGBA", (box, box))
        square.alpha_composite(figure, ((box - figure.width) // 2, box - figure.height))
        keep(square.resize((size, size), Image.LANCZOS), name)


def outlined(picture, outline):
    """How much of every point belongs to what has been outlined by hand. The outline is rough: close to it, the colours decide."""
    height, width = picture.shape[:2]
    inside = np.zeros((height, width), np.uint8)
    cv2.fillPoly(inside, [np.array([(x * width, y * height) for x, y in outline], np.int32)], 1)
    mask = np.full((height, width), cv2.GC_BGD, np.uint8)
    mask[cv2.dilate(inside, np.ones((13, 13))) > 0] = cv2.GC_PR_BGD
    mask[inside > 0] = cv2.GC_PR_FGD
    mask[cv2.erode(inside, np.ones((21, 21))) > 0] = cv2.GC_FGD
    cv2.grabCut(cv2.cvtColor(picture, cv2.COLOR_RGB2BGR), mask, None, np.zeros((1, 65)), np.zeros((1, 65)), 4, cv2.GC_INIT_WITH_MASK)
    solid = np.isin(mask, (cv2.GC_FGD, cv2.GC_PR_FGD)).astype(np.uint8)
    solid = cv2.morphologyEx(solid, cv2.MORPH_OPEN, np.ones((5, 5)))
    return cv2.GaussianBlur(cv2.erode(solid, np.ones((3, 3))).astype(np.float32), (0, 0), 1.4)


def fir(source, box, name, middle, right, left, whole):
    """A fir, along an outline drawn by hand. Below "whole" something stands before its left side: there it is its own mirror image."""
    picture = np.array(Image.open(HOME / source).convert("RGB").crop(box).resize((580, 800), Image.LANCZOS))
    height, width = picture.shape[:2]
    alpha = outlined(picture, [*right, *reversed(left)])
    axis, row = round(middle * width), round(whole * height)
    reach = min(axis, width - axis)
    blend = np.clip((np.arange(height) - row) / 40, 0, 1)[:, None, None]  # Not from one line to the next.
    for layer in (picture, alpha):
        there = layer[:, axis - reach:axis].astype(np.float32)
        mirrored = layer[:, axis:axis + reach][:, ::-1].astype(np.float32)
        mix = blend if layer.ndim == 3 else blend[..., 0]
        layer[:, axis - reach:axis] = there * (1 - mix) + mirrored * mix
    alpha[row:, :axis - reach] = 0
    alpha *= np.clip((height * .93 - np.arange(height)) / (height * .09), 0, 1)[:, None]  # It sinks into the snow.
    tree = Image.fromarray(np.dstack([picture, (alpha * 255).astype(np.uint8)]))
    tree = tree.crop(tree.getbbox())
    keep(tree.resize((round(tree.width * .62), round(tree.height * .62)), Image.LANCZOS), name)


def home():
    """The house as it is once it has been repaired, without what is around it."""
    house = Image.open(HOME / "exterior-a.webp").convert("RGBA")
    for name, at in (("home-entry-0", (372, 556)), ("home-entry-2", (565, 594))):
        house.alpha_composite(Image.open(HOME / f"exterior-{name}-a.webp").convert("RGBA"), at)
    picture = np.array(house.convert("RGB"))
    alpha = outlined(picture, [(x / 100, y / 100) for x, y in [
        (4.4, 44), (6, 49.5), (8.5, 48.5), (11, 48.5), (11, 72), (10, 72.5), (10, 77), (6, 77.5), (5, 79.5), (5.5, 84.5), (14, 85.5),
        (24.5, 87), (25, 89), (28.5, 90), (28.5, 93), (25, 94.5), (24.5, 96.5), (40, 97.3), (44, 95.5), (44, 93.5), (47, 92.5), (47.5, 89.5),
        (54, 90.5), (68, 91.3), (76, 88.5), (84, 85), (94, 77), (97.5, 73.5), (97.5, 70.5), (94.5, 68.5), (93.5, 64), (93.5, 41),
        (94.5, 37), (94.5, 34), (92, 31.5), (85, 27), (79, 22.5), (77, 21.5), (76.5, 10), (77.2, 8.5), (77, 5.5), (74, 3.8), (68, 3.3),
        (64.5, 5), (64, 8), (65.5, 9.5), (66, 14.5), (60, 12), (56, 10.2), (53, 11), (46, 17), (42.5, 18.3), (38, 20.5), (30, 26),
        (20, 34), (10, 38.5), (5.5, 41.5)]])
    house = Image.fromarray(np.dstack([picture, (alpha * 255).astype(np.uint8)]))
    house = house.crop(house.getbbox())
    keep(house.resize((round(house.width * .75), round(house.height * .75)), Image.LANCZOS), "house", 84)


def things():
    """What stands on the ice and beside it. The block comes in two parts: its ice, and the snow that lies on it."""
    sheet = np.array(Image.open(ROOT / "reports/run/things.webp").convert("RGBA"))
    sheet[..., 3] = np.clip((sheet[..., 3].astype(float) - 40) * 255 / 205, 0, 255).astype(np.uint8)  # Without the faint veil around.
    cut = lambda x, y, w, h: Image.fromarray(sheet[y:y + h, x:x + w])
    keep(cut(92, 308, 246, 109), "fence", 90)
    keep(cut(910, 208, 248, 279), "snowman")
    keep(cut(456, 793, 344, 256), "arch")

    block = sheet[178:480, 507:747].copy()
    height, width = block.shape[:2]
    hue = cv2.cvtColor(block[..., :3], cv2.COLOR_RGB2HSV)
    white = ((hue[..., 1] < 62) & (hue[..., 2] > 140) & (block[..., 3] > 60)).astype(np.uint8)
    white[128:] = 0
    white[:62] = block[:62, :, 3] > 60
    white = cv2.morphologyEx(cv2.morphologyEx(white, cv2.MORPH_CLOSE, np.ones((9, 9))), cv2.MORPH_OPEN, np.ones((7, 7)))
    count, labels, stats, _ = cv2.connectedComponentsWithStats(white)
    white = (labels == 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))).astype(np.uint8)
    for x in range(width):  # Nothing but snow above its lower edge.
        rows = np.flatnonzero(white[:, x])
        if len(rows): white[:rows[-1] + 1, x] = 1
    soft = cv2.GaussianBlur(white.astype(np.float32), (0, 0), 1.1)
    snow = block.copy()
    snow[..., 3] = (snow[..., 3] * soft).astype(np.uint8)
    snow = Image.fromarray(snow)
    keep(snow.crop(snow.getbbox()), "block-snow", 90)
    # Below the snow the ice goes on: it mirrors itself there.
    ice = block[86:299, 12:233].copy()
    under = 34
    ice[:under] = ice[under:2 * under][::-1]
    ice[:under, :, 3] = ice[under, :, 3]
    ice = Image.fromarray(ice)
    keep(ice.crop(ice.getbbox()), "block-ice", 90)


def pieces():
    """What the ice breaks into: six pieces of the painted block, each with the light on its edges."""
    ice = Image.open(OUT / "block-ice.webp").convert("RGB").resize((420, 420), Image.LANCZOS)
    sheet = Image.new("RGBA", (6 * 128, 128))
    forms = [[(12, 30), (70, 6), (118, 48), (92, 116), (30, 104)], [(20, 12), (112, 40), (70, 120)], [(8, 60), (52, 10), (120, 26), (104, 90), (48, 118)],
             [(30, 8), (100, 18), (116, 74), (60, 122), (10, 84)], [(14, 20), (90, 8), (118, 100), (44, 116)], [(40, 6), (92, 50), (84, 122), (28, 92)]]
    for i, form in enumerate(forms):
        left, top = (i % 3) * 140 + 6, (i // 3) * 190 + 40
        one = np.array(ice.crop((left, top, left + 128, top + 128))).astype(np.float32)
        inside = np.zeros((512, 512), np.uint8)
        points = np.array(form, np.int32) * 4
        cv2.fillPoly(inside, [points], 255)
        edge = np.zeros((512, 512), np.uint8)
        cv2.polylines(edge, [points], True, 255, 22)
        # One side of it lies in the shade.
        shade = np.zeros((512, 512), np.uint8)
        middle = points.mean(0).astype(np.int32)
        for a in range(len(points) // 2): cv2.fillPoly(shade, [np.array([points[a], points[a + 1], middle])], 255)
        inside, edge, shade = (cv2.resize(m, (128, 128), interpolation=cv2.INTER_AREA).astype(np.float32)[..., None] / 255 for m in (inside, edge, shade))
        one = one * (.78 + .34 * shade) + 18
        one = one * (1 - edge * .8) + np.array((236, 251, 255), np.float32) * edge * .8
        sheet.paste(Image.fromarray(np.dstack([np.clip(one, 0, 255), inside * 255]).astype(np.uint8)), (i * 128, 0))
    keep(sheet, "pieces", 88)


def golden():
    """Ice that is made to be broken: the painted ice and its pieces, with the colours of the stars in place of its blues, from dark to light."""
    steps = np.array([(0, 0xB2, 0x50, 0x0C), (.28, 0xF6, 0x9C, 0x16), (.5, 0xFF, 0xC8, 0x2E), (.7, 0xFF, 0xE6, 0x78), (.9, 0xFF, 0xFA, 0xD6), (1, 0xFF, 0xFF, 0xFF)], np.float32)
    for name, file in (("block-ice", "block-gold"), ("pieces", "pieces-gold")):
        picture = np.array(Image.open(OUT / f"{name}.webp").convert("RGBA")).astype(np.float32)
        light = picture[..., :3] @ np.array((.3, .59, .11), np.float32)
        dark, bright = np.percentile(light[picture[..., 3] > 40], (2, 98))
        light = np.clip((light - dark) / (bright - dark), 0, 1)
        colours = np.dstack([np.interp(light, steps[:, 0], steps[:, i]) for i in (1, 2, 3)])
        keep(Image.fromarray(np.dstack([colours, picture[..., 3]]).clip(0, 255).astype(np.uint8)), file, 88)


def ramp():
    """The ramp as one sees it from behind: ice with arrows of snow, knitted borders like the gate, a roll of snow at its upper edge."""
    wide, high, border = 900, 460, 46
    ice = np.array(Image.open(OUT / "block-ice.webp").convert("RGB").resize((230, 230), Image.LANCZOS)).astype(np.float32)[26:-44, 34:-34]
    row = np.concatenate([ice, ice[:, ::-1]] * 3, 1)
    picture = np.concatenate([row, row[::-1], row], 0)[:high, :wide]
    # Lighter towards the top: there the sky is reflected.
    way = np.linspace(1, 0, high)[:, None, None]
    picture = picture * (.62 + .2 * way) + np.array((120, 205, 250), np.float32) * (.12 + .3 * way) * .8
    snow = Image.open(OUT / "block-snow.webp").convert("RGBA")
    grain = np.array(snow.convert("RGB").crop((60, 30, 170, 62)).resize((wide, high), Image.LANCZOS)).astype(np.float32)
    grain = grain * .35 + np.array((238, 245, 255), np.float32) * .65
    mask = np.zeros((high * 2, wide * 2), np.uint8)
    for y in (120, 245, 370):
        points = [(wide / 2 - 215, y + 62), (wide / 2, y - 42), (wide / 2 + 215, y + 62), (wide / 2 + 215, y + 16), (wide / 2, y - 88), (wide / 2 - 215, y + 16)]
        cv2.fillPoly(mask, [np.array(points, np.int32) * 2], 255)
    mask = cv2.GaussianBlur(cv2.resize(mask, (wide, high), interpolation=cv2.INTER_AREA).astype(np.float32) / 255, (0, 0), 1.2)[..., None]
    fall = cv2.GaussianBlur(np.roll(mask, 9, 0), (0, 0), 6)
    fall = fall[..., None] if fall.ndim == 2 else fall
    picture = picture * (1 - fall * .45) + np.array((8, 48, 120), np.float32) * fall * .45
    picture = picture * (1 - mask) + grain * mask
    # The borders are knitted: a straight piece of the gate, green and white in turn.
    sheet = np.array(Image.open(ROOT / "reports/run/things.webp").convert("RGB"))
    leg = Image.fromarray(sheet[938:1026, 465:499]).resize((border, 119), Image.LANCZOS)
    band = np.concatenate([np.array(leg)] * 4, 0)[:high].astype(np.float32)
    round_ = np.sin(np.linspace(.35, np.pi - .35, border))[None, :, None] * .35 + .72
    picture[:, :border], picture[:, -border:] = band * round_, band[:, ::-1] * round_
    out = Image.fromarray(np.dstack([np.clip(picture, 0, 255), np.full((high, wide), 255.)]).astype(np.uint8))
    lip = Image.new("RGBA", (wide, 74))
    for i in range(6): lip.alpha_composite(snow.resize((210, 74), Image.LANCZOS), (min(wide - 210, max(0, i * 150 - 30)), 0))
    whole = Image.new("RGBA", (wide, high + 40))
    whole.alpha_composite(out, (0, 40))
    whole.alpha_composite(lip, (0, 0))
    keep(whole, "ramp", 88)


def far():
    """The night sky and the mountains, without the firs and the house that stand before them in the painting."""
    way = np.array(Image.open(ROOT / "reports/run/way.webp").convert("RGB"))

    def outside(shape, polygons):
        mask = np.zeros(shape, np.uint8)
        for points in polygons:
            cv2.fillPoly(mask, [np.array(points, np.int32)], 1)
        return mask

    # The sky: behind everything else the colours simply go on.
    high = 540
    sky = way[:high].astype(np.float32)
    left = [(0, 255), (40, 255), (85, 330), (118, 360), (150, 362), (190, 435), (215, 436), (232, 478), (262, 474), (300, 468), (345, 462), (400, 480), (450, 500), (470, 508), (512, 498), (540, 484), (590, 484)]
    right = [(1023, 255), (985, 255), (940, 335), (905, 368), (880, 368), (835, 432), (805, 434), (790, 478), (760, 476), (712, 462), (660, 484), (620, 500)]
    hidden = outside((high, 1024), [left + right[::-1] + [(1023, high), (0, high)]])
    small = cv2.resize(sky, (256, high // 4), interpolation=cv2.INTER_AREA)
    gone = cv2.resize(hidden, (256, high // 4), interpolation=cv2.INTER_NEAREST) > 0
    gone = cv2.dilate(gone.astype(np.uint8), np.ones((3, 3))) > 0
    fill = small.copy()
    fill[gone] = small[~gone].mean(0)
    for _ in range(9000):
        edge = np.pad(fill, ((1, 1), (1, 1), (0, 0)), mode="edge")
        fill[gone] = ((edge[:-2, 1:-1] + edge[2:, 1:-1] + edge[1:-1, :-2] + edge[1:-1, 2:]) / 4)[gone]
    fill = cv2.resize(fill, (1024, high), interpolation=cv2.INTER_CUBIC)
    soft = cv2.GaussianBlur(cv2.dilate(hidden, np.ones((9, 9))).astype(np.float32), (0, 0), 5)[..., None]
    soft = np.maximum(soft, cv2.dilate(hidden, np.ones((5, 5)))[..., None])
    keep(Image.fromarray(np.clip(sky * (1 - soft) + fill * soft, 0, 255).astype(np.uint8)), "sky", 90)

    # The mountains: both sides of the valley, moved together where the house stood.
    top, low = 462, 560
    trees = outside(way.shape[:2], [
        [(272, 494), (282, 512), (290, 535), (306, 560), (322, 610), (225, 610), (235, 560), (256, 530), (262, 508)], [(210, 440), (228, 470), (246, 500), (262, 610), (180, 610), (180, 480)],
        [(327, 530), (340, 552), (350, 575), (372, 610), (300, 610), (312, 570)], [(364, 550), (376, 572), (392, 610), (340, 610), (352, 575)], [(392, 562), (420, 610), (370, 610)], [(412, 575), (430, 610), (395, 610)],
        [(748, 494), (738, 512), (730, 535), (714, 560), (698, 610), (795, 610), (785, 560), (764, 530), (758, 508)], [(815, 440), (797, 470), (779, 500), (763, 610), (850, 610), (850, 480)],
        [(695, 528), (682, 552), (672, 575), (650, 610), (722, 610), (710, 570)], [(658, 548), (646, 572), (630, 610), (682, 610), (670, 575)], [(630, 562), (602, 610), (652, 610)], [(607, 575), (590, 610), (627, 610)],
        [(425, 582), (436, 560), (512, 508), (540, 520), (540, 490), (584, 490), (584, 560), (600, 585), (600, 610), (425, 610)]])
    trees = cv2.dilate(trees, np.ones((13, 13)))
    trees[:492] = 0
    bare = cv2.inpaint(way, trees, 7, cv2.INPAINT_TELEA).astype(np.float32)
    # Their foot, where the firs stood, lies in the mist.
    foot = np.clip((np.arange(len(way)) - 505) / 38, 0, 1)[:, None, None]
    foot = np.maximum(foot, cv2.GaussianBlur(trees.astype(np.float32), (0, 0), 4)[..., None] * .8)
    bare = bare * (1 - foot) + np.array((38, 96, 200), np.float32) * foot
    ridge = {"left": [(238, 497), (262, 489), (290, 495), (318, 484), (343, 474), (366, 484), (392, 498), (415, 508), (432, 508), (458, 518), (490, 526)],
             "right": [(585, 523), (612, 511), (640, 508), (662, 498), (690, 482), (712, 473), (738, 484), (762, 494), (786, 489)]}
    halves = []
    for line in ridge.values():
        inside = outside(way.shape[:2], [line + [(line[-1][0], low), (line[0][0], low)]])
        # Close to the ridge the colours decide: the snow is lighter than the night.
        near = cv2.dilate(inside, np.ones((9, 9))) - cv2.erode(inside, np.ones((9, 9)))
        blue = cv2.GaussianBlur(way.astype(np.float32), (0, 0), .8)
        night = blue[..., 0] + blue[..., 1] < 118
        cut = np.where((near > 0) & night, 0, np.where(near > 0, 1, inside)).astype(np.uint8)
        cut = cv2.morphologyEx(cut, cv2.MORPH_OPEN, np.ones((3, 3)))
        alpha = cv2.GaussianBlur(cut.astype(np.float32), (0, 0), .8)
        halves.append(np.dstack([bare, alpha * 255])[top:low, line[0][0]:line[-1][0]])
    one, two = halves
    blend = np.linspace(0, 1, 24)[None, :, None]
    both = np.concatenate([one[:, :-24], one[:, -24:] * (1 - blend) + two[:, :24] * blend, two[:, 24:]], 1)
    keep(Image.fromarray(np.clip(both, 0, 255).astype(np.uint8)), "peaks", 90)


def others():
    """What the game has already: a star, and Triken who is glad, or sad."""
    keep(Image.open(ROOT / "assets/game/star.webp").convert("RGBA"), "star")
    for name in ("win", "lose"):
        keep(Image.open(ROOT / f"assets/game/triken-green-{name}.webp").convert("RGBA"), name)


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    triken("back.webp", ("glide", "lean", "jump", "sit"), 560, 400)
    triken("back-leap.webp", ("rise", "soar", "touch", "glad"), 700, 500, (1.28, 1.23, 1.24, 1.29))
    home()
    things()
    pieces()
    golden()
    ramp()
    far()
    others()
    fir("garden.webp", (590, 40, 735, 240), "fir-cold", .487, [
        (.487, .02), (.51, .08), (.525, .12), (.56, .155), (.52, .18), (.52, .2), (.58, .24), (.635, .285), (.55, .31), (.57, .34),
        (.65, .38), (.72, .44), (.6, .46), (.62, .49), (.72, .54), (.8, .615), (.68, .63), (.72, .66), (.82, .71), (.79, .74), (.86, .8),
        (.88, .84), (.75, .87), (.82, .9), (.8, .95)], [
        (.47, .08), (.455, .12), (.415, .155), (.46, .18), (.46, .2), (.4, .24), (.345, .285), (.42, .32), (.35, .36), (.25, .445),
        (.38, .46), (.33, .5), (.26, .55), (.18, .61), (.27, .63), (.2, .68), (.13, .72), (.1, .8), (.1, .95)], .66)
    fir("exterior-a.webp", (110, 10, 255, 210), "fir-warm", .43, [
        (.43, .035), (.445, .09), (.46, .13), (.51, .18), (.525, .22), (.47, .225), (.48, .26), (.54, .3), (.6, .385), (.52, .4),
        (.56, .43), (.65, .51), (.69, .6), (.58, .6), (.62, .64), (.7, .71), (.71, .77), (.66, .77), (.72, .8), (.8, .84), (.87, .93), (.87, .95)], [
        (.415, .09), (.4, .13), (.35, .17), (.32, .21), (.38, .22), (.38, .25), (.3, .3), (.245, .37), (.31, .38), (.3, .42), (.25, .45),
        (.17, .55), (.25, .56), (.26, .6), (.16, .65), (.1, .71), (.1, .8), (.1, .95)], .62)
