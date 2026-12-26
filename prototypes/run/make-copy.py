"""Collect the page of the way home in one folder, as it can be put on a page of its own.

    python3 prototypes/run/make-copy.py <new folder>
"""
import shutil
import sys
from pathlib import Path

here, out = Path(__file__).resolve().parent, Path(sys.argv[1]).resolve()
if out.exists():
    sys.exit(f"{out} exists already: name a new folder")
(out / "art").mkdir(parents=True)
for path in [*here.glob("*.html"), *here.glob("*.css"), *here.glob("*.js"), *(here / "art").iterdir()]:
    shutil.copy2(path, out / path.relative_to(here))
shutil.copy2(here.parents[1] / "src/game/sound.js", out / "game-sound.js")
link = out / "sound.js"
words = link.read_text()
assert "../../src/game/sound.js" in words
link.write_text(words.replace("../../src/game/sound.js", "./game-sound.js"))
print(*sorted(str(p.relative_to(out)) for p in out.rglob("*") if p.is_file()), sep="\n")
