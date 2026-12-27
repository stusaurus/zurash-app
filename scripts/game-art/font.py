"""Build the game's two small font files from Rounded M+ 1c (SIL OFL 1.1).

Only the characters the finished game shows are kept. Run it again after
changing src/game/text.js, index.html, the things in src/run, the names of rinks, repairs or designs,
or the words of a stage:

    npm pack @fontsource/m-plus-rounded-1c@5 && tar xzf fontsource-*.tgz
    pip install fonttools brotli
    python3 scripts/game-art/font.py package
"""
import json
import re
import sys
import tempfile
from pathlib import Path

from fontTools import subset
from fontTools.merge import Merger
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[2]
GAME = ROOT / "assets" / "game"


def characters():
    text = (ROOT / "src/game/text.js").read_text()
    text += re.sub(r"<[^>]+>", "", (ROOT / "index.html").read_text())
    text += "".join(re.findall(r'name: "([^"]+)"', (ROOT / "src/engine.js").read_text()))
    house = (ROOT / "src/puzzle/house.js").read_text()
    text += "".join(re.findall(r"(?:name|finish):'([^']*)'", house)) + re.search(r"const labels=(.*?);", house, re.S)[1]
    text += "".join(re.findall(r"\['([^']+)','", (ROOT / "src/puzzle/house-designs.js").read_text()))
    for chunk in sorted((ROOT / "data/chapters/chapter-01/chunks").glob("*.json")):
        for stage in json.loads(chunk.read_text()):
            text += stage["chapter"]["title"] + stage["chapter"]["focus"]
    for stage in json.loads((ROOT / "data/friends/friends-v1.json").read_text())["stages"]:
        text += stage["name"] + stage["clue"]
    for name in ("gifts", "room", "page", "run"):
        text += (ROOT / f"src/run/{name}.js").read_text()
    text += "".join(map(chr, range(32, 127)))
    return "".join(sorted({c for c in text if c >= " "}))


def main(package):
    wanted = characters()
    for weight in (700, 900):
        with tempfile.TemporaryDirectory() as folder:
            parts = []
            for script in ("japanese", "latin"):
                font = TTFont(package / "files" / f"m-plus-rounded-1c-{script}-{weight}-normal.woff2")
                font.flavor = None
                options = subset.Options(layout_features=["kern"], hinting=False, notdef_outline=True)
                worker = subset.Subsetter(options)
                have = set(font.getBestCmap())
                done = {ord(c) for c in "".join(p[1] for p in parts)}
                text = "".join(c for c in wanted if ord(c) in have and ord(c) not in done)
                if not text:
                    continue
                worker.populate(text=text)
                worker.subset(font)
                path = Path(folder) / f"{script}.ttf"
                font.save(path)
                parts.append((path, text))
            font = Merger().merge([str(p) for p, _ in parts]) if len(parts) > 1 else TTFont(parts[0][0])
            font.flavor = "woff2"
            target = GAME / f"zurash-rounded-{weight}.woff2"
            font.save(target)
            missing = [c for c in wanted if ord(c) not in font.getBestCmap()]
            print(f"{target.name} {target.stat().st_size / 1024:.0f}KB, missing: {''.join(missing) or 'none'}")
    (GAME / "zurash-rounded-characters.txt").write_text(wanted + "\n")
    (GAME / "zurash-rounded-LICENSE.txt").write_text((package / "LICENSE").read_text())


if __name__ == "__main__":
    main(Path(sys.argv[1]))
