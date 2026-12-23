"""Draws the app icons from the treble clef of the bundled music font. Run: python3 tools/build_icons.py"""
import io
from pathlib import Path

from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets' / 'icons'
S = 1024                                                    # drawn large, then scaled down


def font(size):
    f = TTFont(ROOT / 'assets/fonts/noto-music-subset.woff2')
    f.flavor = None
    data = io.BytesIO()
    f.save(data)
    data.seek(0)
    return ImageFont.truetype(data, size)


def draw(scale):
    """`scale` shrinks the drawing for maskable icons, whose edges may be cut off."""
    img = Image.new('RGB', (S, S))
    px = img.load()
    for y in range(S):
        for x in range(S):
            d = min(1, ((x - S * 0.42) ** 2 + (y - S * 0.34) ** 2) ** 0.5 / (S * 0.86))
            px[x, y] = tuple(round(a + (b - a) * d) for a, b in zip((36, 58, 82), (13, 15, 20)))
    g = ImageDraw.Draw(img, 'RGBA')
    c, gap = S / 2, S * 0.118 * scale
    top = c - 2 * gap
    for i in range(5):
        y = top + i * gap
        g.rectangle((0 if scale == 1 else c - S * 0.5, y - 4 * scale, S, y + 4 * scale), fill=(246, 242, 232, 92))
    clef = font(round(4 * gap))                              # one staff space is a quarter of the font size
    g.text((c - 3.15 * gap, top + 4 * gap), '\U0001D11E', font=clef, fill=(246, 242, 232), anchor='ls')
    for dx, step, colour in ((0.72, 1, (79, 195, 247)), (2.02, 3, (255, 183, 77)), (3.32, 5, (129, 199, 132))):   # play, listen, sing
        x, y = c + (dx - 0.45) * gap, top + 4 * gap - step * gap / 2 - gap * 0.5
        head = Image.new('RGBA', (S, S))
        h = ImageDraw.Draw(head)
        h.ellipse((x - 0.64 * gap, y - 0.45 * gap, x + 0.64 * gap, y + 0.45 * gap), fill=colour)
        head = head.rotate(20, center=(x, y), resample=Image.BICUBIC)
        h = ImageDraw.Draw(head)
        h.rectangle((x + 0.5 * gap, y - 2.6 * gap, x + 0.62 * gap, y - 0.12 * gap), fill=colour)
        img.paste(head, (0, 0), head)
    return img


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    full, safe = draw(1), draw(0.74)
    for size in (180, 192, 512):
        full.resize((size, size), Image.LANCZOS).save(OUT / f'icon-{size}.png', optimize=True)
    safe.resize((512, 512), Image.LANCZOS).save(OUT / 'icon-maskable-512.png', optimize=True)
    print(*(f'{p.name} {p.stat().st_size}' for p in sorted(OUT.iterdir())))
