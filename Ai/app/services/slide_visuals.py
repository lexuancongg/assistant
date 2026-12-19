import hashlib
import io
import math
from functools import lru_cache
from typing import Dict, Optional, Tuple

from PIL import Image, ImageDraw, ImageFont


def hex_to_rgb(hex_str: Optional[str]) -> Optional[Tuple[int, int, int]]:
    if not hex_str or not isinstance(hex_str, str):
        return None
    s = hex_str.strip().lstrip("#")
    if len(s) != 6:
        return None
    try:
        return (int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16))
    except ValueError:
        return None

THEME_PALETTES: Dict[str, Dict[str, Tuple[int, int, int]]] = {
    "google_blue": {
        "grad_start": (11, 87, 208),
        "grad_end": (7, 38, 99),
        "accent": (102, 178, 255),
        "accent_soft": (211, 227, 253),
        "light_bg": (255, 255, 255),
        "light_end": (244, 248, 254),
        "primary": (11, 87, 208),
    },
    "slate_executive": {
        "grad_start": (30, 41, 59),
        "grad_end": (15, 23, 42),
        "accent": (148, 163, 184),
        "accent_soft": (226, 232, 240),
        "light_bg": (255, 255, 255),
        "light_end": (245, 247, 250),
        "primary": (30, 41, 59),
    },
    "emerald_corporate": {
        "grad_start": (5, 122, 85),
        "grad_end": (4, 61, 46),
        "accent": (110, 231, 183),
        "accent_soft": (209, 250, 229),
        "light_bg": (255, 255, 255),
        "light_end": (243, 252, 248),
        "primary": (5, 122, 85),
    },
}


def _lerp_color(c1: Tuple[int, int, int], c2: Tuple[int, int, int], t: float) -> Tuple[int, int, int]:
    t = max(0.0, min(1.0, t))
    return (
        int(c1[0] + (c2[0] - c1[0]) * t),
        int(c1[1] + (c2[1] - c1[1]) * t),
        int(c1[2] + (c2[2] - c1[2]) * t),
    )


def _draw_linear_gradient(
    width: int,
    height: int,
    c1: Tuple[int, int, int],
    c2: Tuple[int, int, int],
    diagonal: bool = True,
) -> Image.Image:
    # Render on a fast smaller grid and upscale smoothly with BICUBIC for silky gradients
    gw, gh = 240, 135
    grid = Image.new("RGBA", (gw, gh))
    px = grid.load()
    denom = float((gw - 1) + (gh - 1)) if diagonal else float(gh - 1)
    for y in range(gh):
        for x in range(gw):
            t = (x + y) / denom if diagonal else y / denom
            r, g, b = _lerp_color(c1, c2, t)
            px[x, y] = (r, g, b, 255)
    return grid.resize((width, height), Image.Resampling.BICUBIC)


@lru_cache(maxsize=24)
def get_cover_background_bytes(
    theme_key: str = "google_blue",
    bg_start_hex: str = "",
    bg_end_hex: str = "",
    accent_hex: str = "",
) -> bytes:
    """Generate a 1920x1080 rich executive gradient + geometric glass background PNG."""
    p = THEME_PALETTES.get(theme_key, THEME_PALETTES["google_blue"])
    g_start = hex_to_rgb(bg_start_hex) or p["grad_start"]
    g_end = hex_to_rgb(bg_end_hex) or p["grad_end"]
    ac = hex_to_rgb(accent_hex) or p["accent"]
    w, h = 1920, 1080
    base = _draw_linear_gradient(w, h, g_start, g_end, diagonal=True)

    overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)

    # Translucent geometric circles on the right side
    draw.ellipse((1220, -180, 2120, 720), fill=(ac[0], ac[1], ac[2], 32))
    draw.ellipse((1380, 180, 2060, 860), fill=(255, 255, 255, 18))
    draw.ellipse((1080, 560, 1740, 1220), fill=(ac[0], ac[1], ac[2], 22))
    draw.ellipse((-180, 720, 420, 1320), fill=(255, 255, 255, 14))

    # Crisp concentric outline rings
    draw.ellipse((1300, 90, 1860, 650), outline=(255, 255, 255, 38), width=3)
    draw.ellipse((1420, 210, 1740, 530), outline=(ac[0], ac[1], ac[2], 65), width=2)

    # Subtle dot matrix pattern in top-right
    for gx in range(1380, 1860, 36):
        for gy in range(90, 450, 36):
            draw.ellipse((gx - 2, gy - 2, gx + 2, gy + 2), fill=(255, 255, 255, 45))

    # Diagonal light accent ribbons
    draw.polygon([(1150, 1080), (1500, 0), (1560, 0), (1210, 1080)], fill=(255, 255, 255, 12))
    draw.polygon([(1290, 1080), (1680, 0), (1715, 0), (1325, 1080)], fill=(ac[0], ac[1], ac[2], 18))

    combined = Image.alpha_composite(base, overlay).convert("RGB")
    buf = io.BytesIO()
    combined.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


@lru_cache(maxsize=24)
def get_content_background_bytes(
    theme_key: str = "google_blue",
    bg_start_hex: str = "",
    bg_end_hex: str = "",
    primary_hex: str = "",
    accent_hex: str = "",
) -> bytes:
    """Generate a clean 1920x1080 editorial slide background with subtle corner accents."""
    p = THEME_PALETTES.get(theme_key, THEME_PALETTES["google_blue"])
    l_start = hex_to_rgb(bg_start_hex) or p["light_bg"]
    l_end = hex_to_rgb(bg_end_hex) or p["light_end"]
    pr = hex_to_rgb(primary_hex) or p["primary"]
    asoft = hex_to_rgb(accent_hex) or p["accent_soft"]
    w, h = 1920, 1080
    base = _draw_linear_gradient(w, h, l_start, l_end, diagonal=False)

    overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)

    # Soft corner ambient shapes
    draw.ellipse((1520, -220, 2140, 400), fill=(asoft[0], asoft[1], asoft[2], 130))
    draw.ellipse((1640, -100, 2040, 300), outline=(pr[0], pr[1], pr[2], 32), width=3)
    draw.ellipse((-220, 820, 320, 1360), fill=(asoft[0], asoft[1], asoft[2], 95))

    # Subtle top-right dot cluster
    for gx in range(1660, 1870, 28):
        for gy in range(44, 170, 28):
            draw.ellipse((gx - 2, gy - 2, gx + 2, gy + 2), fill=(pr[0], pr[1], pr[2], 35))

    combined = Image.alpha_composite(base, overlay).convert("RGB")
    buf = io.BytesIO()
    combined.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def generate_slide_illustration_bytes(
    theme_key: str,
    seed_text: str,
    slide_index: int = 0,
    primary_hex: str = "",
    accent_hex: str = "",
) -> bytes:
    """Generate a crisp 720x840 corporate abstract infographic illustration for bullet slides."""
    p = THEME_PALETTES.get(theme_key, THEME_PALETTES["google_blue"])
    pr = hex_to_rgb(primary_hex) or p["grad_start"]
    g_end = _lerp_color(pr, (15, 23, 42), 0.45) if primary_hex else p["grad_end"]
    ac = hex_to_rgb(accent_hex) or p["accent"]
    w, h = 720, 840
    base = _draw_linear_gradient(w, h, pr, g_end, diagonal=True)
    overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    seed = int(hashlib.md5(f"{seed_text}:{slide_index}".encode("utf-8")).hexdigest()[:8], 16)
    variant = (seed + slide_index) % 3

    # Soft decorative rings
    draw.ellipse((360, -120, 860, 380), fill=(255, 255, 255, 22))
    draw.ellipse((-120, 520, 380, 1020), fill=(ac[0], ac[1], ac[2], 26))

    if variant == 0:
        # Abstract analytics bars & trend arc
        bars = [190, 290, 240, 370, 320]
        bx0 = 110
        for i, bh in enumerate(bars):
            x = bx0 + i * 105
            y_top = 600 - bh
            alpha = 180 if i == 3 else 115
            col = (255, 255, 255, alpha) if i != 3 else (ac[0], ac[1], ac[2], 235)
            draw.rounded_rectangle((x, y_top, x + 68, 600), radius=14, fill=col)
        # Trend line connecting peaks
        pts = [(bx0 + i * 105 + 34, 575 - bh) for i, bh in enumerate(bars)]
        draw.line(pts, fill=(255, 255, 255, 210), width=5)
        for px, py in pts:
            draw.ellipse((px - 9, py - 9, px + 9, py + 9), fill=(255, 255, 255, 255))
    elif variant == 1:
        # Connected knowledge nodes network
        nodes = [(180, 220), (520, 190), (360, 410), (170, 610), (530, 590)]
        edges = [(0, 2), (1, 2), (2, 3), (2, 4), (0, 1), (3, 4)]
        for a, b in edges:
            draw.line([nodes[a], nodes[b]], fill=(255, 255, 255, 95), width=4)
        for i, (nx, ny) in enumerate(nodes):
            r = 46 if i == 2 else 30
            draw.ellipse((nx - r - 10, ny - r - 10, nx + r + 10, ny + r + 10), fill=(255, 255, 255, 32))
            draw.ellipse((nx - r, ny - r, nx + r, ny + r), fill=(ac[0], ac[1], ac[2], 220) if i == 2 else (255, 255, 255, 200))
    else:
        # Concentric target / radar & milestone rings
        cx, cy = 360, 390
        for r, al in [(230, 28), (170, 45), (110, 75)]:
            draw.ellipse((cx - r, cy - r, cx + r, cy + r), outline=(255, 255, 255, al + 60), width=3, fill=(255, 255, 255, al))
        draw.ellipse((cx - 48, cy - 48, cx + 48, cy + 48), fill=(ac[0], ac[1], ac[2], 240))
        for deg in range(0, 360, 60):
            rad = math.radians(deg)
            ox = cx + int(math.cos(rad) * 170)
            oy = cy + int(math.sin(rad) * 170)
            draw.ellipse((ox - 12, oy - 12, ox + 12, oy + 12), fill=(255, 255, 255, 220))

    # Subtle bottom card badge
    draw.rounded_rectangle((70, 685, 650, 775), radius=20, fill=(255, 255, 255, 34), outline=(255, 255, 255, 70), width=2)
    font = ImageFont.load_default()
    draw.text((100, 718), f"SLIDE {slide_index + 1:02d}", fill=(255, 255, 255, 235), font=font)

    combined = Image.alpha_composite(base, overlay).convert("RGB")
    buf = io.BytesIO()
    combined.save(buf, format="PNG", optimize=True)
    return buf.getvalue()
