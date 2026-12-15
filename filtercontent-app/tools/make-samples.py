"""Draws the three sample video cards (PNG) for tools/make-samples.sh. Plain colour, text label, no people.
10 s and 30 s are vertical 1080x1920. 75 s is landscape 1920x1080, so it fails the vertical 9:16 check."""
import sys
from PIL import Image, ImageDraw, ImageFont

out = sys.argv[1]
FONT = "/System/Library/Fonts/Helvetica.ttc"
cards = [
    ("sample-10s", (1080, 1920), "#00403F", "10 seconds", "Too short"),
    ("sample-30s", (1080, 1920), "#006768", "30 seconds", "Good length, vertical"),
    ("sample-75s", (1920, 1080), "#00524F", "75 seconds", "Too long, landscape"),
]
for name, (W, H), bg, mid, bottom in cards:
    im = Image.new("RGB", (W, H), bg)
    d = ImageDraw.Draw(im)
    small = ImageFont.truetype(FONT, 60)
    big = ImageFont.truetype(FONT, 150, index=1)
    x = 96
    y0 = H // 2 - 200
    d.text((x, 120), "Himalaya Content Filter", font=small, fill="#E3F1EF")
    d.text((x, y0), "Sample video", font=small, fill="#E3F1EF")
    d.text((x, y0 + 90), mid, font=big, fill="#FFFFFF")
    w = d.textlength(bottom, font=small)
    d.rounded_rectangle((x, y0 + 300, x + w + 80, y0 + 410), 55, fill="#FE7F22")
    d.text((x + 40, y0 + 322), bottom, font=small, fill="#00403F")
    d.text((x, H - 200), f"Demo file, no people. {W} x {H}", font=small, fill="#E3F1EF")
    im.save(f"{out}/{name}.png")
