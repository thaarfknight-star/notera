#!/usr/bin/env python3
"""Generate crisp 2x HD 24-bit BMP NSIS installer banners for Notera from Concept 01 assets."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
ICONS = ROOT / "src-tauri" / "icons"
SYMBOL_SRC = ICONS / "notera-symbol-1024.png"

def load_font(size: int, bold: bool = False):
    candidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    ]
    for p in candidates:
        if Path(p).exists():
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()

def draw_gradient_bar(draw: ImageDraw.ImageDraw, x0: int, y0: int, x1: int, y1: int):
    # Clarity Blue (#4169E1) -> Fresh Teal (#24A89A)
    w = max(1, x1 - x0)
    for x in range(x0, x1):
        t = (x - x0) / w
        r = int(0x41 + (0x24 - 0x41) * t)
        g = int(0x69 + (0xA8 - 0x69) * t)
        b = int(0xE1 + (0x9A - 0xE1) * t)
        draw.line([(x, y0), (x, y1)], fill=(r, g, b))

def make_sidebar():
    # 328x628 (2x HD of standard 164x314 NSIS welcome/finish sidebar)
    W, H = 328, 628
    img = Image.new("RGB", (W, H), (0x17, 0x24, 0x3A))
    draw = ImageDraw.Draw(img)

    # Subtle Midnight Ink -> Deep Teal vertical wash
    for y in range(H):
        t = y / H
        r = int(0x0E + (0x15 - 0x0E) * t)
        g = int(0x17 + (0x3A - 0x17) * t)
        b = int(0x26 + (0x4C - 0x26) * t)
        draw.line([(0, y), (W, y)], fill=(r, g, b))

    draw_gradient_bar(draw, 0, 0, W, 6)
    draw_gradient_bar(draw, 0, H - 6, W, H)

    sym = Image.open(SYMBOL_SRC).convert("RGBA").resize((164, 164), Image.Resampling.LANCZOS)
    img.paste(sym, ((W - 164) // 2, 118), sym)

    f_title = load_font(44, bold=True)
    f_sub = load_font(18, bold=False)
    f_foot = load_font(15, bold=False)

    title = "Notera"
    tw = draw.textbbox((0, 0), title, font=f_title)[2]
    draw.text(((W - tw) // 2, 308), title, fill=(0xF5, 0xF7, 0xFB), font=f_title)

    draw_gradient_bar(draw, 74, 370, W - 74, 375)

    sub1 = "Capture  •  Organize"
    sub2 = "Create"
    s1w = draw.textbbox((0, 0), sub1, font=f_sub)[2]
    s2w = draw.textbbox((0, 0), sub2, font=f_sub)[2]
    draw.text(((W - s1w) // 2, 396), sub1, fill=(0xCB, 0xD5, 0xE1), font=f_sub)
    draw.text(((W - s2w) // 2, 424), sub2, fill=(0x24, 0xA8, 0x9A), font=f_sub)

    foot = "Fast Offline Lecture Notes"
    fw = draw.textbbox((0, 0), foot, font=f_foot)[2]
    draw.text(((W - fw) // 2, 560), foot, fill=(0x8A, 0x99, 0xAF), font=f_foot)

    out = ICONS / "installer-sidebar.bmp"
    img.save(out, format="BMP")
    print(f"Generated {out} ({W}x{H})")

def make_header():
    # 300x114 (2x HD of standard 150x57 NSIS header)
    W, H = 300, 114
    img = Image.new("RGB", (W, H), (0x17, 0x24, 0x3A))
    draw = ImageDraw.Draw(img)
    draw_gradient_bar(draw, 0, H - 5, W, H)

    sym = Image.open(SYMBOL_SRC).convert("RGBA").resize((68, 68), Image.Resampling.LANCZOS)
    img.paste(sym, (24, (H - 68) // 2 - 2), sym)

    f_title = load_font(34, bold=True)
    draw.text((108, 34), "Notera", fill=(0xF5, 0xF7, 0xFB), font=f_title)

    out = ICONS / "installer-header.bmp"
    img.save(out, format="BMP")
    print(f"Generated {out} ({W}x{H})")

if __name__ == "__main__":
    make_sidebar()
    make_header()
