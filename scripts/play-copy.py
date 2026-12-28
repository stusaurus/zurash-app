"""Collect the copy behind the owner's private play link: the finished game alone.

    python3 scripts/play-copy.py <new folder>

Publish the folder as it is. Only the front page differs from the repository: it
carries a description for the gallery, and the way to chapter two is left out
because that page is not part of this copy.
"""
import re
import shutil
import sys
from pathlib import Path

repo, out = Path(__file__).resolve().parents[1], Path(sys.argv[1]).resolve()
if out.exists():
    sys.exit(f"{out} exists already: name a new folder")


def modules(start):
    """A module and everything it imports or starts as a Worker."""
    found, waiting = set(), [start]
    while waiting:
        path = waiting.pop()
        if path in found:
            continue
        found.add(path)
        for link in re.findall(r"""(?:from\s*|import\s*\(?\s*|new URL\(\s*)["'](\.{1,2}/[\w./-]+\.js)["']""", (repo / path).read_text()):
            waiting.append(str((repo / path).parent.joinpath(link).resolve().relative_to(repo)))
    return sorted(found)


def folder(name, *endings):
    return sorted(str(p.relative_to(repo)) for p in (repo / name).rglob("*") if p.name.endswith(endings))


files = ["game.css", "house.css", "friends.css", "run.css", "data/campaign.json", "data/friends/friends-v1.json"]
files += [f"data/chapters/chapter-01/{name}.json" for name in ("chapter", "manifest", "challenges-v1")]
files += folder("data/chapters/chapter-01/chunks", ".json")
files += modules("src/game/main.js")
files += folder("assets/game", ".webp", ".png", ".svg", ".woff2", "LICENSE.txt")
files += folder("assets/home", ".webp")
files += folder("assets/run", ".webp", ".svg")
for name in files:
    (out / name).parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(repo / name, out / name)

page = (repo / "index.html").read_text()


def once(old, new):
    global page
    assert page.count(old) == 1, old
    page = page.replace(old, new)


once("<title>ズラッシュ！</title>", """<title>ズラッシュ！</title>
  <meta name="claude:search" content="ズラッシュ！は、氷の上を滑って星を取るパズルゲーム。壁を1つずらしてから滑り、星の上で止まると星が取れる。50のステージをクリアして集めた星で家を直していく「家づくり」と、4人のライバルや友だちと星を取り合う「対戦」、勝ったライバルといっしょに滑って写真の氷を割る「なかま」、スケートで家まで滑っておみやげを集める「かえりみち」、集めた物や写真やトロフィーをかざる「トリケンのへや」がある。白いトリケラトプスの「トリケン」が主役で、オーロラのかかる夜の氷の世界が舞台。ZURASH, sliding ice puzzle, house building, board game, browser game.">""")
once('  <link rel="stylesheet" href="./house.css">\n', '  <link rel="stylesheet" href="./house.css">\n  <style>#beyond { display: none; }</style>\n')
once(' href="./chapter-two.html"', "")
(out / "index.html").write_text(page)

OLDER = "./assets/triken-orange-80.png"  # Only the older pages draw it.
missing = set()
for file in out.rglob("*"):
    if file.suffix in {".js", ".css", ".html"}:
        for link in re.findall(r"""["'(](\.{1,2}/[\w./-]+\.(?:js|css|webp|png|svg|woff2|html|json))["')]""", file.read_text()):
            base = out if link.startswith(("./assets/", "./data/")) else file.parent
            if link != OLDER and not (base / link).resolve().exists():
                missing.add(f"{file.relative_to(out)} -> {link}")
total = [p for p in out.rglob("*") if p.is_file()]
print(len(total), "files", round(sum(p.stat().st_size for p in total) / 1024), "KB", "missing:", missing or "none")
