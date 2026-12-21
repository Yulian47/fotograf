#!/usr/bin/env python3
"""Готує фото для сайту: images/<назва>-900.webp і images/<назва>-2000.webp.

    pip install pillow
    python3 tools/photos.py ~/Pictures/moi-foto/*.jpg

Друкує готові блоки <figure>, які треба вставити в index.html.
"""
import re
import sys
from pathlib import Path

from PIL import Image, ImageOps

OUT = Path(__file__).resolve().parent.parent / "images"

FIGURE = """<figure data-cat="misto" style="--r:{ratio}">
  <a href="images/{name}-2000.webp"><img src="images/{name}-900.webp" width="{w}" height="{h}" loading="lazy" alt="ОПИШІТЬ ФОТО"></a>
  <figcaption>НАЗВА <span>Місце</span></figcaption>
</figure>"""


def prepare(path):
    # exif_transpose повертає знімки з телефона в правильне положення;
    # EXIF (зокрема GPS) у готові файли не потрапляє.
    image = ImageOps.exif_transpose(Image.open(path)).convert("RGB")
    name = re.sub(r"[^\w-]+", "-", path.stem.lower()).strip("-")
    for long_side, quality in ((2000, 82), (900, 78)):
        copy = image.copy()
        copy.thumbnail((long_side, long_side), Image.LANCZOS)
        copy.save(OUT / f"{name}-{long_side}.webp", quality=quality, method=6)
    return FIGURE.format(name=name, w=copy.width, h=copy.height, ratio=round(copy.width / copy.height, 3))


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    OUT.mkdir(exist_ok=True)
    for arg in sys.argv[1:]:
        print(prepare(Path(arg)), end="\n\n")
