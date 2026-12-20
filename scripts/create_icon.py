"""Generate a crisp floating-island + Nova AI icon (.ico) using Pillow if installed."""

from pathlib import Path
import sys

ROOT_DIR = Path(__file__).resolve().parent.parent
OUT = ROOT_DIR / "assets" / "ai_with_human.ico"

try:
    from PIL import Image, ImageDraw
except ImportError:
    print("Pillow not installed; skipping icon generation.")
    sys.exit(0)

OUT.parent.mkdir(parents=True, exist_ok=True)
S = 256
img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
draw = ImageDraw.Draw(img)

# Sky rounded squircle backdrop
draw.rounded_rectangle((12, 12, 244, 244), radius=58, fill=(14, 42, 84, 255))
# Horizon glow circle
draw.ellipse((46, 36, 210, 200), fill=(36, 118, 198, 180))
# Sun orb
draw.ellipse((158, 48, 212, 102), fill=(254, 224, 122, 255))
# Floating island cliff (brown/slate triangle)
draw.polygon([(52, 152), (204, 152), (132, 224), (104, 206)], fill=(116, 124, 138, 255))
draw.polygon([(58, 148), (198, 148), (176, 174), (78, 172)], fill=(155, 107, 67, 255))
# Lush emerald plateau
draw.rounded_rectangle((46, 134, 210, 158), radius=12, fill=(102, 192, 90, 255))
# Cute floating AI Nova sphere + cyan halo
draw.ellipse((94, 62, 162, 76), outline=(56, 189, 248, 255), width=6)
draw.ellipse((92, 78, 164, 136), fill=(248, 250, 252, 255))
draw.rounded_rectangle((104, 94, 152, 118), radius=9, fill=(15, 23, 42, 255))
draw.rectangle((114, 101, 123, 111), fill=(56, 189, 248, 255))
draw.rectangle((133, 101, 142, 111), fill=(56, 189, 248, 255))

img.save(OUT, sizes=[(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (16, 16)])
print(f"Saved icon: {OUT}")
