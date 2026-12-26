#!/usr/bin/env python3
"""Puts together every picture of the house in the new game: python3 scripts/home-pictures/bake.py [room ...]

Writes assets/home/ and src/game/home-art.js. Needs numpy, scipy and pillow. The parts in assets/house are only read.
"""
import json
import sys
from concurrent.futures import ProcessPoolExecutor

from paint import *
import outside
import rooms

NAMES = ("before", "a", "b", "c")
OUT = ROOT / "assets/home"
TABLE = ROOT / "src/game/home-art.js"
CELL = 20


def scenes():
    """For each place its opaque picture, or one for each design of a task, and what lies over it from back to front."""
    forest = load(PARTS / "backgrounds/forest-fixed-v1.webp")[..., :3]

    def exterior():
        houses, doors, lamps = outside.front()
        return ("home-entry-1", {n: lay(forest, houses[n]) for n in NAMES}), [("home-entry-0", doors), ("home-entry-2", lamps)]

    def entry():
        walls, doors, lamps = outside.hall()
        return ("home-entry-1", walls), [("home-entry-0", doors), ("home-entry-2", lamps)]

    def living():
        floors, sofas, shelves = rooms.living()
        return ("ice-crane", floors), [("home-living-2", shelves), ("home-living-1", sofas)]

    def kitchen():
        room, counters, tables, stoves = rooms.kitchen()
        return (None, room), [("home-kitchen-2", stoves), ("ice-workshop", counters), ("home-kitchen-1", tables)]

    def bedroom():
        walls, beds, lamps = rooms.bedroom()
        return ("home-bedroom-1", walls), [("home-bedroom-2", lamps), ("home-bedroom-0", beds)]

    def garden():
        room, paths, beds, benches = rooms.garden()
        return (None, room), [("crystal-gate", paths), ("home-garden-2", benches), ("home-garden-1", beds)]

    return dict(exterior=exterior, entry=entry, living=living, kitchen=kitchen, bedroom=bedroom, garden=garden)


def save(picture, name, quality=84):
    picture.save(OUT / f"{name}.webp", quality=quality, alpha_quality=90, method=6)


def cells(change, cover):
    """Which parts of the picture change with a repair: a hexadecimal number for each row of squares, without the odd square far away."""
    seen = np.where(cover > 0.5, 0, change)
    share = (seen > 0.06).reshape(H // CELL, CELL, W // CELL, CELL).mean((1, 3)) > 0.22
    parts, _ = nd.label(share, np.ones((3, 3)))
    sizes = np.bincount(parts.ravel())
    sizes[0] = 0
    share &= sizes[parts] >= 0.04 * sizes.max()
    return "".join(f"{int(''.join('1' if v else '0' for v in row), 2):0{W // CELL // 4}x}" for row in share)


def around(mask, margin=0):
    ys, xs = np.where(mask)
    x0, y0 = max(0, xs.min() - margin), max(0, ys.min() - margin)
    x1, y1 = min(W, xs.max() + 1 + margin), min(H, ys.max() + 1 + margin)
    return [int(x0), int(y0), int(x1 - x0), int(y1 - y0)]


def room(name, make):
    (task, base), layers = make()
    table = {"base": task, "layers": [], "cells": {}, "box": {}}
    changes = {}
    if task:
        for n in NAMES:
            save(as_picture(base[n]), f"{name}-{n}")
        changes[task] = np.max([np.abs(base[n] - base["before"]).max(-1) for n in NAMES[1:]], 0)
    else:
        save(as_picture(base), name)
    for item, looks in layers:
        boxes = {}
        for n in NAMES:
            box = around(looks[n][..., 3] > 0.02)
            x, y, w, h = box
            save(as_picture(looks[n][y:y + h, x:x + w]), f"{name}-{item}-{n}")
            boxes[n] = box
        table["layers"].append({"task": item, "box": boxes})
        changes[item] = np.max([looks[n][..., 3] for n in NAMES], 0)
    order = [item for item, _ in layers]
    for item, change in changes.items():
        above = order[order.index(item) + 1:] if item in order else order
        cover = np.max([dict(layers)[one]["a"][..., 3] for one in above] or [np.zeros((H, W))], 0)
        table["cells"][item] = cells(change, cover)
        table["box"][item] = around(change > 0.4 if item in order else change > 0.12)
    return table


def swatches():
    """The small pictures between which one chooses."""
    from rooms import part
    things = {}
    for task, folder in (("home-entry-2", "exterior"), ("home-living-1", "living"), ("home-living-2", "living"), ("ice-workshop", "kitchen"),
                         ("home-kitchen-1", "kitchen"), ("home-kitchen-2", "kitchen"), ("home-bedroom-0", "bedroom"), ("home-bedroom-2", "bedroom"),
                         ("crystal-gate", "garden"), ("home-garden-1", "garden"), ("home-garden-2", "garden")):
        things[task] = {n: part(folder, task, n) for n in NAMES[1:]}
    for task, looks in things.items():
        for n, path in looks.items():
            s = Image.open(path).convert("RGBA")
            s = s.crop(s.getchannel("A").point(lambda v: 255 * (v > 40)).getbbox())
            s.thumbnail((208, 176), Image.LANCZOS)
            save(s, f"choice-{task}-{n}", 80)
    for n in NAMES[1:]:
        door = Image.open(DOORS / f"door_{outside.DOOR[n]}_03.png").convert("RGBA")
        door = door.crop(door.getchannel("A").point(lambda v: 255 * (v > 40)).getbbox())
        door.thumbnail((208, 176), Image.LANCZOS)
        save(door, f"choice-home-entry-0-{n}", 80)
    flat = {
        "home-entry-1": lambda n: Image.open(PARTS / f"backgrounds/entry-wall-{n}-fixed-v1.webp").crop((0, 0, 620, 465)),
        "ice-crane": lambda n: Image.open(part("living", "ice-crane", n)),
        "home-bedroom-1": lambda n: Image.open(PARTS / "backgrounds/entry-wall-b-fixed-v1.webp" if n == "b" else part("bedroom", "home-bedroom-1", n)),
    }
    for task, cut in flat.items():
        for n in NAMES[1:]:
            s = cut(n).convert("RGB")
            w = min(s.width, round(s.height * 4 / 3))
            s = s.crop(((s.width - w) // 2, 0, (s.width + w) // 2, round(w * 3 / 4)))
            save(s.resize((208, 156), Image.LANCZOS), f"choice-{task}-{n}", 80)


def fire():
    """The flames of the hearth by themselves, so that they can flicker."""
    shell = load(PARTS / "backgrounds/living-shell-fixed-v1.webp")[..., :3]
    most, _, _ = colours(shell)
    hearth = polygon([(104, 594), (106, 545), (118, 520), (130, 500), (142, 470), (152, 470), (168, 505), (182, 525), (190, 560), (190, 594)])
    flame = np.clip((shell @ np.array([0.3, 0.59, 0.11], np.float32) - 0.56) / 0.2, 0, 1) * blur(hearth.astype(np.float32), 5) * np.clip((592 - yy) / 14, 0, 1)
    flame = blur(flame, 1.2)
    x, y, w, h = around(flame > 0.03)
    save(as_picture(np.dstack([shell, flame])[y:y + h, x:x + w]), "fire")
    return [x, y, w, h]


ROOMS = ("exterior", "entry", "living", "kitchen", "bedroom", "garden")


def one(name):
    return swatches() if name == "choices" else fire() if name == "fire" else room(name, scenes()[name])


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    known = {}
    if TABLE.exists():
        known = json.loads(TABLE.read_text().split("export const HOME_ART = ", 1)[1].rsplit(";", 1)[0])
    names = sys.argv[1:] or [*ROOMS, "fire", "choices"]
    with ProcessPoolExecutor(4) as pool:
        known.update({name: made for name, made in zip(names, pool.map(one, names)) if made})
    lines = ",\n".join(f"  {json.dumps(name)}: {json.dumps(known[name], separators=(', ', ': '))}" for name in [*ROOMS, "fire"] if name in known)
    TABLE.write_text(f"""// Made by scripts/home-pictures/bake.py together with the pictures in assets/home: do not edit by hand.
// All on a canvas of {W} by {H}. box: where a picture lies, and where a repair can be seen as a whole.
// cells: the squares of {CELL} that a repair changes, row by row, {W // CELL // 4} hexadecimal digits for each.
export const HOME_ART = {{
{lines}
}};
""")


if __name__ == "__main__":
    main()
