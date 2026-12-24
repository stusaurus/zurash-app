"""Collect the copy behind the owner's private play link: the match game alone.

    python3 scripts/play-copy.py <new folder>

Publish the folder as it is. Only the front page differs from the repository:
it carries a description for the gallery, and the door to the adventure is left
out because the adventure's own pages are not part of this copy.
"""
import re
import shutil
import sys
from pathlib import Path

repo, out = Path(__file__).resolve().parents[1], Path(sys.argv[1]).resolve()
if out.exists():
    sys.exit(f"{out} exists already: name a new folder")
RULES = "engine geometry research-layouts trial-layouts learning ai route-ai cpu-worker cpu-seed".split()
files = ["game.css", "assets/zurash-approved-logo.webp", "assets/ice-world-mobile.webp"]
files += [f"src/{name}.js" for name in RULES]
files += sorted(str(p.relative_to(repo)) for p in (repo / "src/game").glob("*.js"))
files += sorted(str(p.relative_to(repo)) for p in (repo / "assets/game").iterdir() if p.suffix != ".txt" or "LICENSE" in p.name)
for name in files:
    (out / name).parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(repo / name, out / name)

page = (repo / "index.html").read_text()
def once(old, new):
    global page
    assert page.count(old) == 1, old
    page = page.replace(old, new)
once("<title>ズラッシュ！</title>", """<title>ズラッシュ！</title>
  <meta name="claude:search" content="ズラッシュ！は、氷の上を滑って星を3つ先に取る、ターン制の対戦パズルゲーム。壁を1つずらしてから滑り、星の上で止まると星が取れる。4人のライバルと3つの氷原で戦う1人用と、1台で遊ぶ2人用がある。白いトリケラトプスの「トリケン」が主役で、青い氷の世界が舞台。ZURASH, sliding ice puzzle, board game, browser game.">""")
once('      <a id="campaign-entry" href="./adventure.html" class="btn ice" data-text="title.adventure"></a>\n', "")
once('  <link rel="stylesheet" href="./game.css">\n', '  <link rel="stylesheet" href="./game.css">\n  <style>@media (orientation: portrait) { #pairButton { grid-column: 1 / -1; } }</style>\n')
(out / "index.html").write_text(page)

missing = set()
for file in out.rglob("*"):
    if file.suffix in {".js", ".css", ".html"}:
        for link in re.findall(r"""["'(](\.{1,2}/[\w./-]+\.(?:js|css|webp|png|svg|woff2|html))["')]""", file.read_text()):
            base = out if link.startswith("./assets") else file.parent
            if not (base / link).resolve().exists():
                missing.add(f"{file.relative_to(out)} -> {link}")
total = [p for p in out.rglob("*") if p.is_file()]
print(len(total), "files", round(sum(p.stat().st_size for p in total) / 1024), "KB", "missing:", missing or "none")
