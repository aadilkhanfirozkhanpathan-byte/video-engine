#!/usr/bin/env python3
"""Render captioned App Store & Google Play screenshots and the 1024x500 Play feature graphic.

shots.json format:
{
  "theme": {
    "background": "#0B1020",
    "background_end": "#172554",
    "text": "#F8FAFC",
    "subtext": "#CBD5E1",
    "accent": "#38BDF8",
    "device_frame": "#1E293B",
    "font": null
  },
  "screenshots": [
    {
      "image": "raw/01-home.png",
      "name": "01-hero",
      "caption": "Create *Studio* Reels Fast",
      "subtitle": "Export 9:16 videos in seconds"
    }
  ],
  "feature_graphic": {
    "title": "Build *Viral* Shorts",
    "subtitle": "Automated captions and crisp 1080p renders",
    "icon": "icon.png",
    "background": "#0B1020",
    "background_end": "#1E1B4B",
    "text": "#F8FAFC",
    "subtext": "#CBD5E1",
    "accent": "#38BDF8"
  }
}

Usage:
    python3 make_screenshots.py shots.json --out store-screenshots
    python3 make_screenshots.py --plain raw/*.png --out store-screenshots
    python3 make_screenshots.py --plain cover.png --devices play-feature-graphic --out store-screenshots
"""

from __future__ import annotations

import argparse
import glob
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Iterable

try:
    from PIL import Image, ImageDraw, ImageFilter, ImageFont
except ImportError as exc:
    raise SystemExit(
        "Pillow is required. Install it with: pip install pillow"
    ) from exc


DEVICES: dict[str, tuple[int, int, str]] = {
    "iphone-6.9": (1320, 2868, 'Apple App Store iPhone 6.9" (canonical required)'),
    "iphone-6.5": (1242, 2688, 'Apple App Store iPhone 6.5"'),
    "iphone-6.7": (1290, 2796, 'Apple App Store iPhone 6.7"'),
    "iphone-6.1": (1179, 2556, 'Apple App Store iPhone 6.1"'),
    "iphone-5.5": (1242, 2208, 'Apple App Store iPhone 5.5" (legacy)'),
    "ipad-13": (2064, 2752, 'Apple App Store iPad 13" (required if supporting iPad)'),
    "ipad-11": (1668, 2388, 'Apple App Store iPad 11"'),
    "mac-desktop": (2880, 1800, "Mac App Store 16:10 landscape"),
    "play-phone": (1080, 1920, "Google Play Phone (9:16)"),
    "play-tablet-7": (1200, 1920, 'Google Play 7" Tablet'),
    "play-tablet-10": (1600, 2560, 'Google Play 10" Tablet'),
    "play-feature-graphic": (1024, 500, "Google Play Cover / Feature Graphic (always 1024x500)"),
}

DEFAULT_DEVICES = [
    "iphone-6.9",
    "iphone-6.5",
    "ipad-13",
    "play-phone",
    "play-tablet-7",
    "play-tablet-10",
]

FONT_BOLD_CANDIDATES = (
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    "/usr/share/fonts/truetype/freefont/FreeSansBold.ttf",
    "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf",
    "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
    "/System/Library/Fonts/Helvetica.ttc",
    "C:/Windows/Fonts/arialbd.ttf",
)

FONT_REGULAR_CANDIDATES = (
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    "/usr/share/fonts/truetype/freefont/FreeSans.ttf",
    "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf",
    "/System/Library/Fonts/Supplemental/Arial.ttf",
    "/System/Library/Fonts/Helvetica.ttc",
    "C:/Windows/Fonts/arial.ttf",
)


def parse_hex(value: str, fallback: tuple[int, int, int]) -> tuple[int, int, int]:
    if not value:
        return fallback
    raw = value.strip().lstrip("#")
    if len(raw) == 3:
        raw = "".join(c * 2 for c in raw)
    if len(raw) != 6:
        return fallback
    return (int(raw[0:2], 16), int(raw[2:4], 16), int(raw[4:6], 16))


def mix_color(c1: tuple[int, int, int], c2: tuple[int, int, int], t: float) -> tuple[int, int, int]:
    return (
        int(round(c1[0] + (c2[0] - c1[0]) * t)),
        int(round(c1[1] + (c2[1] - c1[1]) * t)),
        int(round(c1[2] + (c2[2] - c1[2]) * t)),
    )


def resolve_font_path(custom: str | None, bold: bool = True) -> str | None:
    if custom:
        p = Path(custom).expanduser()
        if p.exists():
            return str(p)
        print(f"Warning: custom font not found at {p}, falling back to system font.", file=sys.stderr)
    candidates = FONT_BOLD_CANDIDATES if bold else FONT_REGULAR_CANDIDATES
    for candidate in candidates:
        if Path(candidate).exists():
            return candidate
    return None


def load_font(font_path: str | None, size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    if font_path:
        try:
            return ImageFont.truetype(font_path, size=size)
        except OSError:
            pass
    return ImageFont.load_default(size=size) if hasattr(ImageFont, "load_default") else ImageFont.load_default()


def make_gradient_bg(
    width: int,
    height: int,
    top_rgb: tuple[int, int, int],
    bottom_rgb: tuple[int, int, int],
    accent_rgb: tuple[int, int, int],
) -> Image.Image:
    # Fast 1px wide vertical ramp scaled horizontally, plus subtle soft radial glow
    ramp = Image.new("RGB", (1, height))
    pixels = [mix_color(top_rgb, bottom_rgb, y / max(1, height - 1)) for y in range(height)]
    ramp.putdata(pixels)
    bg = ramp.resize((width, height), Image.Resampling.BILINEAR).convert("RGBA")

    glow = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    gdraw = ImageDraw.Draw(glow)
    cx = width // 2
    cy = int(height * 0.62)
    rx = int(width * 0.62)
    ry = int(height * 0.42)
    gdraw.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=(*accent_rgb, 36))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=max(24, min(width, height) // 10)))
    return Image.alpha_composite(bg, glow)


def tokenize_styled_text(text: str) -> list[tuple[str, bool]]:
    """Split text into [(word, is_accent)] preserving *starred* accent markers."""
    tokens: list[tuple[str, bool]] = []
    parts = re.split(r"(\*[^*]+\*)", text.strip())
    for part in parts:
        if not part:
            continue
        is_accent = part.startswith("*") and part.endswith("*") and len(part) > 2
        clean = part[1:-1] if is_accent else part
        for word in clean.split():
            tokens.append((word, is_accent))
    return tokens


def load_image_rgba(path: Path) -> Image.Image:
    if path.suffix.lower() == ".svg":
        try:
            import cairosvg  # type: ignore
            from io import BytesIO

            png_bytes = cairosvg.svg2png(url=str(path.resolve()), output_width=1024, output_height=1024)
            return Image.open(BytesIO(png_bytes)).convert("RGBA")
        except ImportError:
            rsvg = shutil.which("rsvg-convert")
            if rsvg:
                with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tmp:
                    tmp_path = Path(tmp.name)
                try:
                    subprocess.run([rsvg, "-w", "1024", "-h", "1024", str(path), "-o", str(tmp_path)], check=True)
                    return Image.open(tmp_path).convert("RGBA")
                finally:
                    tmp_path.unlink(missing_ok=True)
            raise SystemExit("SVG icon requires cairosvg (pip install cairosvg) or rsvg-convert.")
    return Image.open(path).convert("RGBA")


def wrap_tokens(
    draw: ImageDraw.ImageDraw,
    tokens: list[tuple[str, bool]],
    font: ImageFont.ImageFont,
    max_width: int,
) -> list[list[tuple[str, bool]]]:
    lines: list[list[tuple[str, bool]]] = []
    current: list[tuple[str, bool]] = []
    for word, is_acc in tokens:
        candidate = current + [(word, is_acc)]
        text_line = " ".join(w for w, _ in candidate)
        if current and draw.textlength(text_line, font=font) > max_width:
            lines.append(current)
            current = [(word, is_acc)]
        else:
            current = candidate
    if current:
        lines.append(current)
    return lines


def fit_and_draw_caption(
    draw: ImageDraw.ImageDraw,
    caption: str,
    subtitle: str | None,
    x_center: int | None,
    x_left: int | None,
    y_top: int,
    max_width: int,
    max_height: int,
    text_rgb: tuple[int, int, int],
    subtext_rgb: tuple[int, int, int],
    accent_rgb: tuple[int, int, int],
    bold_font_path: str | None,
    reg_font_path: str | None,
    base_size: int,
    align_left: bool = False,
) -> int:
    tokens = tokenize_styled_text(caption)
    if not tokens:
        return y_top

    chosen_size = base_size
    lines: list[list[tuple[str, bool]]] = []
    font = load_font(bold_font_path, chosen_size)
    while chosen_size >= 22:
        font = load_font(bold_font_path, chosen_size)
        lines = wrap_tokens(draw, tokens, font, max_width)
        line_h = int(chosen_size * 1.18)
        total_h = len(lines) * line_h
        if len(lines) <= 3 and total_h <= max_height * (0.72 if subtitle else 0.92):
            break
        chosen_size -= 4

    line_h = int(chosen_size * 1.18)
    space_w = draw.textlength(" ", font=font)
    y = y_top
    for line in lines:
        widths = [draw.textlength(w, font=font) for w, _ in line]
        total_w = sum(widths) + space_w * max(0, len(line) - 1)
        if align_left and x_left is not None:
            cursor_x = float(x_left)
        else:
            cx = x_center if x_center is not None else max_width // 2
            cursor_x = cx - total_w / 2.0
        for (word, is_acc), w_px in zip(line, widths):
            color = accent_rgb if is_acc else text_rgb
            draw.text((round(cursor_x), y), word, font=font, fill=color)
            cursor_x += w_px + space_w
        y += line_h

    if subtitle:
        sub_size = max(18, int(chosen_size * 0.44))
        sub_font = load_font(reg_font_path, sub_size)
        sub_tokens = [(w, False) for w in subtitle.strip().split()]
        sub_lines = wrap_tokens(draw, sub_tokens, sub_font, max_width)
        y += max(8, chosen_size // 5)
        sub_h = int(sub_size * 1.28)
        for sline in sub_lines[:2]:
            stext = " ".join(w for w, _ in sline)
            sw = draw.textlength(stext, font=sub_font)
            sx = round(x_left if (align_left and x_left is not None) else (x_center or max_width // 2) - sw / 2.0)
            draw.text((sx, y), stext, font=sub_font, fill=subtext_rgb)
            y += sub_h

    return y


def draw_rounded_device_card(
    canvas: Image.Image,
    raw_img: Image.Image,
    box: tuple[int, int, int, int],
    frame_rgb: tuple[int, int, int],
    with_bezel: bool = True,
) -> Image.Image:
    bx, by, bw, bh = box
    src = raw_img.convert("RGBA")

    if with_bezel:
        bezel = max(10, int(min(bw, bh) * 0.024))
        outer_r = max(24, int(min(bw, bh) * 0.075))
        inner_r = max(16, outer_r - bezel)
        # Fit device tightly around screenshot aspect ratio inside (bw, bh)
        avail_w = bw - bezel * 2
        avail_h = bh - bezel * 2
        scale = min(avail_w / src.width, avail_h / src.height)
        sw = max(1, int(round(src.width * scale)))
        sh = max(1, int(round(src.height * scale)))
        fw = sw + bezel * 2
        fh = sh + bezel * 2
        fx = bx + (bw - fw) // 2
        fy = by + (bh - fh) // 2
    else:
        bezel = 0
        outer_r = max(18, int(min(bw, bh) * 0.04))
        inner_r = outer_r
        scale = min(bw / src.width, bh / src.height)
        sw = max(1, int(round(src.width * scale)))
        sh = max(1, int(round(src.height * scale)))
        fw, fh = sw, sh
        fx = bx + (bw - fw) // 2
        fy = by + (bh - fh) // 2

    # Drop shadow
    shadow = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    sdraw = ImageDraw.Draw(shadow)
    s_offset = max(8, fw // 36)
    sdraw.rounded_rectangle(
        (fx, fy + s_offset, fx + fw, fy + fh + s_offset),
        radius=outer_r,
        fill=(0, 0, 0, 115),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=max(12, fw // 24)))
    canvas = Image.alpha_composite(canvas, shadow)

    # Outer bezel
    if with_bezel:
        bezel_layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
        bdraw = ImageDraw.Draw(bezel_layer)
        rim = mix_color(frame_rgb, (255, 255, 255), 0.16)
        bdraw.rounded_rectangle(
            (fx, fy, fx + fw, fy + fh),
            radius=outer_r,
            fill=(*frame_rgb, 255),
            outline=(*rim, 255),
            width=max(2, bezel // 4),
        )
        canvas = Image.alpha_composite(canvas, bezel_layer)

    # Screenshot screen masked cleanly to inner_r
    screen = src.resize((sw, sh), Image.Resampling.LANCZOS)
    mask_hi = Image.new("L", (sw * 2, sh * 2), 0)
    mdraw = ImageDraw.Draw(mask_hi)
    mdraw.rounded_rectangle((0, 0, sw * 2 - 1, sh * 2 - 1), radius=inner_r * 2, fill=255)
    mask = mask_hi.resize((sw, sh), Image.Resampling.LANCZOS)
    screen.putalpha(mask)

    screen_layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    screen_layer.paste(screen, (fx + bezel, fy + bezel), screen)
    return Image.alpha_composite(canvas, screen_layer)


def render_captioned_screenshot(
    raw_path: Path,
    caption: str,
    subtitle: str | None,
    width: int,
    height: int,
    theme: dict,
    base_dir: Path,
) -> Image.Image:
    resolved_raw = raw_path if raw_path.is_absolute() else (base_dir / raw_path)
    if not resolved_raw.exists():
        raise SystemExit(f"Screenshot image not found: {resolved_raw}")

    bg_rgb = parse_hex(theme.get("background") or theme.get("bg") or "#0B1020", (11, 16, 32))
    bg_end = parse_hex(theme.get("background_end") or theme.get("bg_end") or "", mix_color(bg_rgb, (255, 255, 255), 0.10))
    text_rgb = parse_hex(theme.get("text") or theme.get("fg") or "#F8FAFC", (248, 250, 252))
    subtext_rgb = parse_hex(theme.get("subtext") or "", mix_color(text_rgb, bg_rgb, 0.28))
    accent_rgb = parse_hex(theme.get("accent") or theme.get("accent_color") or "#38BDF8", (56, 189, 248))
    frame_rgb = parse_hex(theme.get("device_frame") or "#1E293B", (30, 41, 59))

    bold_font_path = resolve_font_path(theme.get("font"), bold=True)
    reg_font_path = resolve_font_path(theme.get("font"), bold=False)

    canvas = make_gradient_bg(width, height, bg_rgb, bg_end, accent_rgb)
    draw = ImageDraw.Draw(canvas)

    raw_img = Image.open(resolved_raw)
    is_landscape_canvas = width > height

    if is_landscape_canvas:
        # Side-by-side or compact top caption for landscape outputs
        pad_x = int(width * 0.06)
        pad_y = int(height * 0.09)
        cap_w = int(width * 0.36)
        base_size = max(38, int(height * 0.062))
        fit_and_draw_caption(
            draw=draw,
            caption=caption,
            subtitle=subtitle,
            x_center=None,
            x_left=pad_x,
            y_top=int(height * 0.28),
            max_width=cap_w,
            max_height=int(height * 0.50),
            text_rgb=text_rgb,
            subtext_rgb=subtext_rgb,
            accent_rgb=accent_rgb,
            bold_font_path=bold_font_path,
            reg_font_path=reg_font_path,
            base_size=base_size,
            align_left=True,
        )
        dev_x = pad_x + cap_w + int(width * 0.04)
        dev_w = width - dev_x - pad_x
        dev_h = height - pad_y * 2
        canvas = draw_rounded_device_card(canvas, raw_img, (dev_x, pad_y, dev_w, dev_h), frame_rgb, with_bezel=True)
    else:
        pad_x = int(width * 0.08)
        top_pad = int(height * 0.055)
        cap_max_h = int(height * 0.23)
        base_size = max(44, int(width * 0.078))
        bottom_y = fit_and_draw_caption(
            draw=draw,
            caption=caption,
            subtitle=subtitle,
            x_center=width // 2,
            x_left=None,
            y_top=top_pad,
            max_width=width - pad_x * 2,
            max_height=cap_max_h,
            text_rgb=text_rgb,
            subtext_rgb=subtext_rgb,
            accent_rgb=accent_rgb,
            bold_font_path=bold_font_path,
            reg_font_path=reg_font_path,
            base_size=base_size,
            align_left=False,
        )
        gap = max(24, int(height * 0.025))
        dev_y = max(bottom_y + gap, int(height * 0.22))
        bottom_pad = int(height * 0.04)
        dev_h = max(200, height - dev_y - bottom_pad)
        dev_w = width - int(width * 0.14)
        dev_x = (width - dev_w) // 2
        canvas = draw_rounded_device_card(canvas, raw_img, (dev_x, dev_y, dev_w, dev_h), frame_rgb, with_bezel=True)

    return canvas.convert("RGB")


def render_plain_image(raw_path: Path, width: int, height: int, bg_rgb: tuple[int, int, int]) -> Image.Image:
    if not raw_path.exists():
        raise SystemExit(f"Image not found: {raw_path}")
    src = Image.open(raw_path).convert("RGB")

    # For play-feature-graphic (cover), fill the 1024x500 canvas by cover-crop without distorting aspect
    if (width, height) == (1024, 500):
        scale = max(width / src.width, height / src.height)
        nw = max(width, int(round(src.width * scale)))
        nh = max(height, int(round(src.height * scale)))
        resized = src.resize((nw, nh), Image.Resampling.LANCZOS)
        left = (nw - width) // 2
        top = (nh - height) // 2
        return resized.crop((left, top, left + width, top + height)).convert("RGB")

    # For screenshots in --plain mode, fit cleanly centered onto a subtle solid background
    canvas = Image.new("RGB", (width, height), bg_rgb)
    scale = min(width / src.width, height / src.height)
    nw = max(1, int(round(src.width * scale)))
    nh = max(1, int(round(src.height * scale)))
    resized = src.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas.paste(resized, ((width - nw) // 2, (height - nh) // 2))
    return canvas


def render_feature_graphic(fg_cfg: dict, theme: dict, base_dir: Path) -> Image.Image:
    width, height = 1024, 500
    merged = {**theme, **fg_cfg}
    bg_rgb = parse_hex(merged.get("background") or merged.get("bg") or "#0B1020", (11, 16, 32))
    bg_end = parse_hex(merged.get("background_end") or merged.get("bg_end") or "", mix_color(bg_rgb, (255, 255, 255), 0.14))
    text_rgb = parse_hex(merged.get("text") or merged.get("fg") or "#F8FAFC", (248, 250, 252))
    subtext_rgb = parse_hex(merged.get("subtext") or "", mix_color(text_rgb, bg_rgb, 0.25))
    accent_rgb = parse_hex(merged.get("accent") or merged.get("accent_color") or "#38BDF8", (56, 189, 248))
    frame_rgb = parse_hex(merged.get("device_frame") or "#1E293B", (30, 41, 59))

    bold_font_path = resolve_font_path(merged.get("font"), bold=True)
    reg_font_path = resolve_font_path(merged.get("font"), bold=False)

    canvas = make_gradient_bg(width, height, bg_rgb, bg_end, accent_rgb)
    draw = ImageDraw.Draw(canvas)

    title = fg_cfg.get("title") or fg_cfg.get("caption") or ""
    subtitle = fg_cfg.get("subtitle") or fg_cfg.get("subline")
    icon_rel = fg_cfg.get("icon")
    image_rel = fg_cfg.get("image")

    has_right_media = bool(icon_rel or image_rel)
    pad_x = 76
    text_max_w = 520 if has_right_media else (width - pad_x * 2)
    align_left = has_right_media

    if title:
        fit_and_draw_caption(
            draw=draw,
            caption=title,
            subtitle=subtitle,
            x_center=None if align_left else width // 2,
            x_left=pad_x if align_left else None,
            y_top=140 if not subtitle else 118,
            max_width=text_max_w,
            max_height=280,
            text_rgb=text_rgb,
            subtext_rgb=subtext_rgb,
            accent_rgb=accent_rgb,
            bold_font_path=bold_font_path,
            reg_font_path=reg_font_path,
            base_size=62 if has_right_media else 72,
            align_left=align_left,
        )

    if icon_rel:
        icon_path = Path(icon_rel) if Path(icon_rel).is_absolute() else (base_dir / icon_rel)
        if not icon_path.exists():
            raise SystemExit(f"Feature graphic icon not found: {icon_path}")
        tile_size = 260
        tile_x = width - pad_x - tile_size
        tile_y = (height - tile_size) // 2
        icon_loaded = load_image_rgba(icon_path).resize((tile_size, tile_size), Image.Resampling.LANCZOS)
        tile_bg = parse_hex(merged.get("icon_bg") or "", (255, 255, 255))
        icon_backing = Image.new("RGBA", (tile_size, tile_size), (*tile_bg, 255))
        icon_raw = Image.alpha_composite(icon_backing, icon_loaded)

        # Rounded squircle icon tile with drop shadow
        shadow = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
        sdraw = ImageDraw.Draw(shadow)
        sdraw.rounded_rectangle(
            (tile_x, tile_y + 14, tile_x + tile_size, tile_y + tile_size + 14),
            radius=56,
            fill=(0, 0, 0, 125),
        )
        shadow = shadow.filter(ImageFilter.GaussianBlur(radius=18))
        canvas = Image.alpha_composite(canvas, shadow)

        mask_hi = Image.new("L", (tile_size * 2, tile_size * 2), 0)
        ImageDraw.Draw(mask_hi).rounded_rectangle(
            (0, 0, tile_size * 2 - 1, tile_size * 2 - 1), radius=112, fill=255
        )
        icon_raw.putalpha(mask_hi.resize((tile_size, tile_size), Image.Resampling.LANCZOS))
        tile_layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
        tile_layer.paste(icon_raw, (tile_x, tile_y), icon_raw)
        canvas = Image.alpha_composite(canvas, tile_layer)

    elif image_rel:
        img_path = Path(image_rel) if Path(image_rel).is_absolute() else (base_dir / image_rel)
        if not img_path.exists():
            raise SystemExit(f"Feature graphic image not found: {img_path}")
        raw_img = Image.open(img_path)
        canvas = draw_rounded_device_card(
            canvas,
            raw_img,
            box=(640, 44, 308, 412),
            frame_rgb=frame_rgb,
            with_bezel=True,
        )

    return canvas.convert("RGB")


def parse_devices(raw: str | None) -> list[str]:
    if not raw:
        return list(DEFAULT_DEVICES)
    items = [d.strip().lower() for d in raw.split(",") if d.strip()]
    unknown = [d for d in items if d not in DEVICES]
    if unknown:
        raise SystemExit(
            f"Unknown device(s): {', '.join(unknown)}. Run --list-devices to see all valid keys."
        )
    return list(dict.fromkeys(items))


def safe_ensure_within(out_root: Path, path: Path) -> Path:
    resolved_root = out_root.resolve()
    resolved_path = path.resolve()
    if resolved_root != resolved_path and resolved_root not in resolved_path.parents:
        raise RuntimeError(f"Refusing to write outside --out directory: {resolved_path}")
    return path


def main(argv: Iterable[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Render App Store & Google Play screenshots and Play feature graphic (1024x500).",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=__doc__,
    )
    parser.add_argument("config", nargs="?", type=Path, help="Path to shots.json config file.")
    parser.add_argument("--out", type=Path, default=Path("store-screenshots"), help="Output directory.")
    parser.add_argument("--devices", type=str, default=None, help="Comma-separated device keys.")
    parser.add_argument("--landscape", action="store_true", help="Swap width/height for landscape screenshots.")
    parser.add_argument("--list-devices", action="store_true", help="List available device keys and exit.")
    parser.add_argument(
        "--plain",
        nargs="+",
        default=None,
        help="Skip captions and fit/frame the specified raw image path(s) to target sizes.",
    )
    parser.add_argument(
        "--bg",
        type=str,
        default="#0B1020",
        help="Background hex color for --plain mode padding (default: #0B1020).",
    )

    args = parser.parse_args(list(argv) if argv is not None else None)

    if args.list_devices:
        print("Available devices:")
        for key, (w, h, desc) in DEVICES.items():
            print(f"  {key:<22} {w}x{h:<10} {desc}")
        return 0

    out_dir = args.out
    out_dir.mkdir(parents=True, exist_ok=True)
    devices = parse_devices(args.devices)
    written: list[Path] = []

    if args.plain:
        expanded: list[Path] = []
        for pattern in args.plain:
            matches = sorted(glob.glob(pattern))
            expanded.extend(Path(m) for m in matches) if matches else expanded.append(Path(pattern))
        bg_rgb = parse_hex(args.bg, (11, 16, 32))
        for dev in devices:
            w, h, _ = DEVICES[dev]
            if args.landscape and dev != "play-feature-graphic" and h > w:
                w, h = h, w
            dev_dir = out_dir / dev
            dev_dir.mkdir(parents=True, exist_ok=True)
            for idx, img_path in enumerate(expanded, start=1):
                rendered = render_plain_image(img_path, w, h, bg_rgb)
                name = "feature-graphic.png" if dev == "play-feature-graphic" and len(expanded) == 1 else f"{idx:02d}-{img_path.stem}.png"
                dest = dev_dir / name
                rendered.save(dest, format="PNG", optimize=True)
                safe_ensure_within(out_dir, dest)
                written.append(dest)
    else:
        if not args.config:
            parser.error("Provide a shots.json config file or use --plain.")
        if not args.config.exists():
            raise SystemExit(f"Config file not found: {args.config}")

        data = json.loads(args.config.read_text(encoding="utf-8"))
        base_dir = args.config.resolve().parent
        theme = data.get("theme") or {}
        shots = data.get("screenshots") or data.get("shots") or []
        fg_cfg = data.get("feature_graphic")

        if shots:
            screenshot_devices = [d for d in devices if d != "play-feature-graphic"]
            for dev in screenshot_devices:
                w, h, _ = DEVICES[dev]
                if args.landscape and h > w:
                    w, h = h, w
                dev_dir = out_dir / dev
                dev_dir.mkdir(parents=True, exist_ok=True)
                for idx, shot in enumerate(shots, start=1):
                    img_rel = shot.get("image")
                    if not img_rel:
                        raise SystemExit(f"Screenshot #{idx} in {args.config} is missing 'image'.")
                    caption = shot.get("caption") or shot.get("headline") or ""
                    subtitle = shot.get("subtitle") or shot.get("subline")
                    merged_theme = {**theme, **{k: v for k, v in shot.items() if k in ("background", "bg", "background_end", "bg_end", "text", "fg", "subtext", "accent", "accent_color", "device_frame", "font")}}
                    rendered = render_captioned_screenshot(
                        raw_path=Path(img_rel),
                        caption=caption,
                        subtitle=subtitle,
                        width=w,
                        height=h,
                        theme=merged_theme,
                        base_dir=base_dir,
                    )
                    stem = shot.get("name") or f"{idx:02d}-{Path(img_rel).stem}"
                    dest = dev_dir / f"{stem}.png"
                    rendered.save(dest, format="PNG", optimize=True)
                    safe_ensure_within(out_dir, dest)
                    written.append(dest)

        if fg_cfg or "play-feature-graphic" in devices:
            if not fg_cfg:
                raise SystemExit("'play-feature-graphic' requested but 'feature_graphic' object missing in config.")
            fg_dir = out_dir / "play-feature-graphic"
            fg_dir.mkdir(parents=True, exist_ok=True)
            fg_img = render_feature_graphic(fg_cfg, theme, base_dir)
            dest = fg_dir / "feature-graphic.png"
            fg_img.save(dest, format="PNG", optimize=True)
            safe_ensure_within(out_dir, dest)
            written.append(dest)

    print(f"Exported {len(written)} store images into {out_dir.resolve()}:")
    for p in written:
        with Image.open(p) as im:
            print(f"  - {p.relative_to(out_dir)} ({im.size[0]}x{im.size[1]}, mode={im.mode})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
