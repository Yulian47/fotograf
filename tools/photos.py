#!/usr/bin/env python3
"""Готує фото для сайту: чорно-білу <назва>-grey-900.webp і кольорові
<назва>-color-900.webp (проявляється на сторінці) та <назва>-color-2000.webp (на весь екран).

    pip install pillow
    python3 tools/photos.py ~/Pictures/moi-foto/*.jpg

Друкує готові блоки <figure>, які треба вставити в index.html.
"""
import re
import sys
from pathlib import Path

from PIL import Image, ImageOps

OUT = Path(__file__).resolve().parent.parent / "images"

FIGURE = """<figure data-theme="" style="--r:{ratio}">
  <a href="images/{name}-color-2000.webp"><img src="images/{name}-grey-900.webp" data-color="images/{name}-color-900.webp" width="{w}" height="{h}" alt="DESCRIBE THE PHOTO"></a>
  <figcaption>PLACE</figcaption>
</figure>"""


def prepare(path):
    # exif_transpose повертає знімки з телефона в правильне положення;
    # EXIF (зокрема GPS) у готові файли не потрапляє.
    image = ImageOps.exif_transpose(Image.open(path)).convert("RGB")
    name = re.sub(r"[^\w-]+", "-", path.stem.lower()).strip("-")
    grey = ImageOps.autocontrast(image.convert("L"), cutoff=0.3).convert("RGB")
    for source, kind, long_side, quality in (
        (image, "color", 2000, 80),
        (image, "color", 900, 80),
        (grey, "grey", 900, 78),
    ):
        copy = source.copy()
        copy.thumbnail((long_side, long_side), Image.LANCZOS)
        copy.save(OUT / f"{name}-{kind}-{long_side}.webp", quality=quality, method=6)
    return FIGURE.format(name=name, w=copy.width, h=copy.height, ratio=round(copy.width / copy.height, 3))


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    OUT.mkdir(exist_ok=True)
    for arg in sys.argv[1:]:
        print(prepare(Path(arg)), end="\n\n")
