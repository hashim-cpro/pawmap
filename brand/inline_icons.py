"""Inline the PawMap icon sprites into social HTML files.

Headless Chrome renders from file://, where <use href="other.svg#id"> is
blocked, so each page carries its own copy of the sprites between the
<!--ICONS--> and <!--/ICONS--> markers. Re-run after editing either sprite:
    python3 brand/inline_icons.py brand/instagram/*.html
"""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SPRITES = (ROOT / "frontend/assets/pawmap-icons.svg").read_text() + (ROOT / "brand/icons-extra.svg").read_text()
BLOCK = re.compile(r"<!--ICONS-->.*?<!--/ICONS-->", re.S)

for name in sys.argv[1:]:
    path = pathlib.Path(name)
    html = path.read_text()
    if "<!--ICONS-->" not in html:
        print(f"skip {name}: no <!--ICONS--> marker")
        continue
    html = BLOCK.sub(lambda _: "<!--ICONS-->\n" + SPRITES + "<!--/ICONS-->", html)
    path.write_text(html)
    print(f"inlined icons into {name}")
