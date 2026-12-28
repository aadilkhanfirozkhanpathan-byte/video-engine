#!/usr/bin/env python3
"""Export iOS, macOS, Android, and Web app icons from a single master image or SVG.

Usage:
    python3 make_icons.py icon.png --out app-icons --bg "#0F172A"
    python3 make_icons.py icon.svg --out app-icons --bg "#0F172A" --platforms ios,android,web
"""

from __future__ import annotations

import argparse
import json
import math
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Iterable

try:
    from PIL import Image, ImageChops, ImageDraw, ImageOps
except ImportError as exc:
    raise SystemExit(
        "Pillow is required. Install it with: pip install pillow"
    ) from exc


ALL_PLATFORMS = ("ios", "macos", "android", "web")

ANDROID_DENSITIES = (
    ("mdpi", 48, 108),
    ("hdpi", 72, 162),
    ("xhdpi", 96, 216),
    ("xxhdpi", 144, 324),
    ("xxxhdpi", 192, 432),
)

MACOS_SIZES = (
    ("16x16", "1x", 16),
    ("16x16", "2x", 32),
    ("32x32", "1x", 32),
    ("32x32", "2x", 64),
    ("128x128", "1x", 128),
    ("128x128", "2x", 256),
    ("256x256", "1x", 256),
    ("256x256", "2x", 512),
    ("512x512", "1x", 512),
    ("512x512", "2x", 1024),
)

IOS_LEGACY_SPECS = (
    ("iphone", "20x20", "2x", 40, "Icon-App-20x20@2x.png"),
    ("iphone", "20x20", "3x", 60, "Icon-App-20x20@3x.png"),
    ("iphone", "29x29", "2x", 58, "Icon-App-29x29@2x.png"),
    ("iphone", "29x29", "3x", 87, "Icon-App-29x29@3x.png"),
    ("iphone", "40x40", "2x", 80, "Icon-App-40x40@2x.png"),
    ("iphone", "40x40", "3x", 120, "Icon-App-40x40@3x.png"),
    ("iphone", "60x60", "2x", 120, "Icon-App-60x60@2x.png"),
    ("iphone", "60x60", "3x", 180, "Icon-App-60x60@3x.png"),
    ("ipad", "20x20", "1x", 20, "Icon-App-20x20@1x.png"),
    ("ipad", "20x20", "2x", 40, "Icon-App-20x20@2x-ipad.png"),
    ("ipad", "29x29", "1x", 29, "Icon-App-29x29@1x.png"),
    ("ipad", "29x29", "2x", 58, "Icon-App-29x29@2x-ipad.png"),
    ("ipad", "40x40", "1x", 40, "Icon-App-40x40@1x.png"),
    ("ipad", "40x40", "2x", 80, "Icon-App-40x40@2x-ipad.png"),
    ("ipad", "76x76", "1x", 76, "Icon-App-76x76@1x.png"),
    ("ipad", "76x76", "2x", 152, "Icon-App-76x76@2x.png"),
    ("ipad", "83.5x83.5", "2x", 167, "Icon-App-83.5x83.5@2x.png"),
    ("ios-marketing", "1024x1024", "1x", 1024, "Icon-App-1024x1024@1x.png"),
)


def parse_hex_color(value: str) -> tuple[int, int, int]:
    raw = value.strip().lstrip("#")
    if len(raw) == 3:
        raw = "".join(c * 2 for c in raw)
    if len(raw) != 6:
        raise ValueError(f"Invalid hex color: {value!r}")
    try:
        r = int(raw[0:2], 16)
        g = int(raw[2:4], 16)
        b = int(raw[4:6], 16)
    except ValueError as exc:
        raise ValueError(f"Invalid hex color: {value!r}") from exc
    return (r, g, b)


def rgb_to_hex(rgb: tuple[int, int, int]) -> str:
    return "#{:02X}{:02X}{:02X}".format(*rgb)


def render_svg_to_rgba(svg_path: Path, size: int = 2048) -> Image.Image:
    try:
        import cairosvg  # type: ignore

        png_bytes = cairosvg.svg2png(
            url=str(svg_path.resolve()),
            output_width=size,
            output_height=size,
        )
        from io import BytesIO

        return Image.open(BytesIO(png_bytes)).convert("RGBA")
    except ImportError:
        rsvg = shutil.which("rsvg-convert")
        if rsvg:
            with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tmp:
                tmp_path = Path(tmp.name)
            try:
                subprocess.run(
                    [rsvg, "-w", str(size), "-h", str(size), str(svg_path), "-o", str(tmp_path)],
                    check=True,
                )
                return Image.open(tmp_path).convert("RGBA")
            finally:
                tmp_path.unlink(missing_ok=True)
        raise SystemExit(
            "SVG input requires cairosvg (pip install cairosvg) or rsvg-convert."
        )


def load_master_rgba(path: Path, target_size: int = 1024) -> tuple[Image.Image, bool]:
    if not path.exists():
        raise SystemExit(f"Input file not found: {path}")
    is_svg = path.suffix.lower() == ".svg"
    if is_svg:
        img = render_svg_to_rgba(path, size=max(2048, target_size * 2))
    else:
        img = Image.open(path).convert("RGBA")

    w, h = img.size
    if w != h:
        print(
            f"Warning: {path.name} is {w}x{h} (non-square); center-cropping to square.",
            file=sys.stderr,
        )
        side = min(w, h)
        left = (w - side) // 2
        top = (h - side) // 2
        img = img.crop((left, top, left + side, top + side))
        w, h = img.size

    if not is_svg and w < target_size:
        print(
            f"Warning: {path.name} is {w}x{h}, smaller than recommended {target_size}x{target_size}.",
            file=sys.stderr,
        )

    if img.size != (target_size, target_size):
        img = img.resize((target_size, target_size), Image.Resampling.LANCZOS)
    return img, is_svg


def sample_edge_bg(img: Image.Image) -> tuple[int, int, int]:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    pts = [
        (2, 2),
        (w - 3, 2),
        (2, h - 3),
        (w - 3, h - 3),
        (w // 2, 2),
        (w // 2, h - 3),
        (2, h // 2),
        (w - 3, h // 2),
    ]
    opaque_pixels = []
    for x, y in pts:
        r, g, b, a = rgba.getpixel((x, y))
        if a >= 200:
            opaque_pixels.append((r, g, b))
    if not opaque_pixels:
        return (255, 255, 255)
    rs = sorted(p[0] for p in opaque_pixels)
    gs = sorted(p[1] for p in opaque_pixels)
    bs = sorted(p[2] for p in opaque_pixels)
    mid = len(opaque_pixels) // 2
    return (rs[mid], gs[mid], bs[mid])


def has_transparent_edges(img: Image.Image) -> bool:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    corners = [(1, 1), (w - 2, 1), (1, h - 2), (w - 2, h - 2)]
    return any(rgba.getpixel(pt)[3] < 245 for pt in corners)


def flatten_opaque(img: Image.Image, bg_rgb: tuple[int, int, int]) -> Image.Image:
    base = Image.new("RGBA", img.size, (*bg_rgb, 255))
    composited = Image.alpha_composite(base, img.convert("RGBA"))
    return composited.convert("RGB")


def resize_save(img: Image.Image, size: int, dest: Path, mode: str | None = None) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    resized = img if img.size == (size, size) else img.resize((size, size), Image.Resampling.LANCZOS)
    if mode and resized.mode != mode:
        resized = resized.convert(mode)
    resized.save(dest, format="PNG", optimize=True)


def make_circle_masked(img_rgb: Image.Image, size: int) -> Image.Image:
    # Render mask at 4x for crisp anti-aliased circular boundary
    hi = size * 4
    sq = img_rgb.convert("RGBA").resize((hi, hi), Image.Resampling.LANCZOS)
    mask = Image.new("L", (hi, hi), 0)
    draw = ImageDraw.Draw(mask)
    draw.ellipse((0, 0, hi - 1, hi - 1), fill=255)
    sq.putalpha(mask)
    return sq.resize((size, size), Image.Resampling.LANCZOS)


def build_adaptive_foreground(master: Image.Image, fg_override: Path | None) -> Image.Image:
    canvas_size = 1024
    if fg_override is not None:
        fg_rgba, _ = load_master_rgba(fg_override, canvas_size)
        bbox = fg_rgba.getchannel("A").getbbox()
        if bbox is None:
            return fg_rgba
        bw = bbox[2] - bbox[0]
        bh = bbox[3] - bbox[1]
        # If the supplied foreground is edge-to-edge opaque, scale cleanly into Android's 66% safe zone
        if not has_transparent_edges(fg_rgba) or max(bw, bh) > int(canvas_size * 0.78):
            cropped = fg_rgba.crop(bbox)
            target_box = int(canvas_size * 0.64)
            scale = target_box / max(cropped.size)
            nw = max(1, round(cropped.width * scale))
            nh = max(1, round(cropped.height * scale))
            scaled = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
            out = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
            out.paste(scaled, ((canvas_size - nw) // 2, (canvas_size - nh) // 2), scaled)
            return out
        return fg_rgba

    # No --foreground supplied:
    if has_transparent_edges(master):
        bbox = master.getchannel("A").getbbox()
        out = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
        if bbox:
            cropped = master.crop(bbox)
            target_box = int(canvas_size * 0.64)
            scale = target_box / max(cropped.size)
            nw = max(1, round(cropped.width * scale))
            nh = max(1, round(cropped.height * scale))
            scaled = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
            out.paste(scaled, ((canvas_size - nw) // 2, (canvas_size - nh) // 2), scaled)
        return out

    # Full-bleed master icon: preserve full bleed so adaptive masks never reveal a bordered box
    return master.copy()


def build_maskable_icon(master_opaque: Image.Image, bg_rgb: tuple[int, int, int], size: int = 512) -> Image.Image:
    # PWA maskable safe zone is central 80% diameter circle
    inner = int(round(size * 0.80))
    scaled = master_opaque.resize((inner, inner), Image.Resampling.LANCZOS)
    canvas = Image.new("RGB", (size, size), bg_rgb)
    offset = (size - inner) // 2
    canvas.paste(scaled, (offset, offset))
    return canvas


def safe_ensure_within(out_root: Path, path: Path) -> Path:
    resolved_root = out_root.resolve()
    resolved_path = path.resolve()
    if resolved_root != resolved_path and resolved_root not in resolved_path.parents:
        raise RuntimeError(f"Refusing to write outside --out directory: {resolved_path}")
    return path


def export_ios(
    out_dir: Path,
    opaque_1024: Image.Image,
    dark_path: Path | None,
    tinted_path: Path | None,
) -> list[Path]:
    written: list[Path] = []

    # Modern single-size AppIcon.appiconset (Xcode 14+)
    appiconset = out_dir / "ios" / "AppIcon.appiconset"
    appiconset.mkdir(parents=True, exist_ok=True)
    main_icon = appiconset / "Icon-1024.png"
    resize_save(opaque_1024, 1024, main_icon, mode="RGB")
    written.append(main_icon)

    images_json: list[dict] = [
        {
            "filename": "Icon-1024.png",
            "idiom": "universal",
            "platform": "ios",
            "size": "1024x1024",
        }
    ]

    if dark_path is not None:
        dark_rgba, _ = load_master_rgba(dark_path, 1024)
        dark_file = appiconset / "Icon-Dark-1024.png"
        resize_save(dark_rgba, 1024, dark_file, mode="RGBA")
        written.append(dark_file)
        images_json.append(
            {
                "appearances": [{"appearance": "luminosity", "value": "dark"}],
                "filename": "Icon-Dark-1024.png",
                "idiom": "universal",
                "platform": "ios",
                "size": "1024x1024",
            }
        )

    if tinted_path is not None:
        tinted_rgba, _ = load_master_rgba(tinted_path, 1024)
        # Apple tinted icons must be opaque grayscale (composited onto black if transparent)
        tinted_rgb = flatten_opaque(tinted_rgba, (0, 0, 0)).convert("L").convert("RGB")
        tinted_file = appiconset / "Icon-Tinted-1024.png"
        resize_save(tinted_rgb, 1024, tinted_file, mode="RGB")
        written.append(tinted_file)
        images_json.append(
            {
                "appearances": [{"appearance": "luminosity", "value": "tinted"}],
                "filename": "Icon-Tinted-1024.png",
                "idiom": "universal",
                "platform": "ios",
                "size": "1024x1024",
            }
        )

    contents = {
        "images": images_json,
        "info": {"author": "xcode", "version": 1},
    }
    contents_path = appiconset / "Contents.json"
    contents_path.write_text(json.dumps(contents, indent=2) + "\n", encoding="utf-8")
    written.append(contents_path)

    # Legacy multi-size AppIcon-Legacy.appiconset for older Xcode projects
    legacy_dir = out_dir / "ios" / "AppIcon-Legacy.appiconset"
    legacy_dir.mkdir(parents=True, exist_ok=True)
    legacy_images = []
    for idiom, size_str, scale, px, filename in IOS_LEGACY_SPECS:
        dest = legacy_dir / filename
        resize_save(opaque_1024, px, dest, mode="RGB")
        written.append(dest)
        legacy_images.append(
            {
                "filename": filename,
                "idiom": idiom,
                "scale": scale,
                "size": size_str,
            }
        )
    legacy_contents = {
        "images": legacy_images,
        "info": {"author": "xcode", "version": 1},
    }
    legacy_json_path = legacy_dir / "Contents.json"
    legacy_json_path.write_text(json.dumps(legacy_contents, indent=2) + "\n", encoding="utf-8")
    written.append(legacy_json_path)

    return written


def export_macos(out_dir: Path, master_rgba: Image.Image) -> list[Path]:
    written: list[Path] = []
    mac_dir = out_dir / "macos" / "AppIcon.appiconset"
    mac_dir.mkdir(parents=True, exist_ok=True)
    images = []
    for size_str, scale, px in MACOS_SIZES:
        suffix = "" if scale == "1x" else f"@{scale}"
        filename = f"icon_{size_str}{suffix}.png"
        dest = mac_dir / filename
        resize_save(master_rgba, px, dest)
        written.append(dest)
        images.append(
            {
                "filename": filename,
                "idiom": "mac",
                "scale": scale,
                "size": size_str,
            }
        )
    contents = {
        "images": images,
        "info": {"author": "xcode", "version": 1},
    }
    contents_path = mac_dir / "Contents.json"
    contents_path.write_text(json.dumps(contents, indent=2) + "\n", encoding="utf-8")
    written.append(contents_path)
    return written


def export_android(
    out_dir: Path,
    opaque_1024: Image.Image,
    fg_1024: Image.Image,
    bg_hex: str,
) -> list[Path]:
    written: list[Path] = []
    res_dir = out_dir / "android" / "res"

    for density, legacy_px, adaptive_px in ANDROID_DENSITIES:
        mipmap = res_dir / f"mipmap-{density}"
        mipmap.mkdir(parents=True, exist_ok=True)

        legacy_file = mipmap / "ic_launcher.png"
        resize_save(opaque_1024, legacy_px, legacy_file, mode="RGB")
        written.append(legacy_file)

        round_img = make_circle_masked(opaque_1024, legacy_px)
        round_file = mipmap / "ic_launcher_round.png"
        round_img.save(round_file, format="PNG", optimize=True)
        written.append(round_file)

        fg_file = mipmap / "ic_launcher_foreground.png"
        resize_save(fg_1024, adaptive_px, fg_file, mode="RGBA")
        written.append(fg_file)

    anydpi = res_dir / "mipmap-anydpi-v26"
    anydpi.mkdir(parents=True, exist_ok=True)
    adaptive_xml = (
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
        '    <background android:drawable="@color/ic_launcher_background" />\n'
        '    <foreground android:drawable="@mipmap/ic_launcher_foreground" />\n'
        "</adaptive-icon>\n"
    )
    for xml_name in ("ic_launcher.xml", "ic_launcher_round.xml"):
        xml_path = anydpi / xml_name
        xml_path.write_text(adaptive_xml, encoding="utf-8")
        written.append(xml_path)

    values_dir = res_dir / "values"
    values_dir.mkdir(parents=True, exist_ok=True)
    bg_xml = values_dir / "ic_launcher_background.xml"
    bg_xml.write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n'
        "<resources>\n"
        f'    <color name="ic_launcher_background">{bg_hex}</color>\n'
        "</resources>\n",
        encoding="utf-8",
    )
    written.append(bg_xml)

    play_icon = out_dir / "android" / "play-store-icon-512.png"
    resize_save(opaque_1024, 512, play_icon, mode="RGB")
    if play_icon.stat().st_size > 1024 * 1024:
        print(
            f"Warning: {play_icon.name} exceeds Google Play's 1024 KB limit ({play_icon.stat().st_size} bytes).",
            file=sys.stderr,
        )
    written.append(play_icon)

    return written


def export_web(
    out_dir: Path,
    opaque_1024: Image.Image,
    master_path: Path,
    is_svg: bool,
    bg_rgb: tuple[int, int, int],
) -> list[Path]:
    written: list[Path] = []
    web_dir = out_dir / "web"
    web_dir.mkdir(parents=True, exist_ok=True)

    # Multi-size favicon.ico (16, 32, 48)
    ico_path = web_dir / "favicon.ico"
    ico_base = opaque_1024.resize((48, 48), Image.Resampling.LANCZOS)
    ico_base.save(ico_path, format="ICO", sizes=[(16, 16), (32, 32), (48, 48)])
    written.append(ico_path)

    for px, name in (
        (16, "favicon-16x16.png"),
        (32, "favicon-32x32.png"),
        (180, "apple-touch-icon.png"),
        (192, "icon-192.png"),
        (512, "icon-512.png"),
    ):
        dest = web_dir / name
        resize_save(opaque_1024, px, dest, mode="RGB")
        written.append(dest)

    maskable = build_maskable_icon(opaque_1024, bg_rgb, size=512)
    maskable_path = web_dir / "icon-maskable-512.png"
    maskable.save(maskable_path, format="PNG", optimize=True)
    written.append(maskable_path)

    svg_link = ""
    if is_svg:
        svg_dest = web_dir / "favicon.svg"
        shutil.copy2(master_path, svg_dest)
        written.append(svg_dest)
        svg_link = '<link rel="icon" type="image/svg+xml" href="/favicon.svg">\n'

    head_html = (
        '<link rel="icon" href="/favicon.ico" sizes="48x48">\n'
        f"{svg_link}"
        '<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">\n'
        '<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">\n'
        '<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">\n'
        '<link rel="manifest" href="/site.webmanifest">\n'
    )
    head_path = web_dir / "head.html"
    head_path.write_text(head_html, encoding="utf-8")
    written.append(head_path)

    manifest_icons = [
        {"src": "/icon-192.png", "type": "image/png", "sizes": "192x192", "purpose": "any"},
        {"src": "/icon-512.png", "type": "image/png", "sizes": "512x512", "purpose": "any"},
        {"src": "/icon-maskable-512.png", "type": "image/png", "sizes": "512x512", "purpose": "maskable"},
    ]
    manifest_path = web_dir / "manifest-icons.json"
    manifest_path.write_text(json.dumps(manifest_icons, indent=2) + "\n", encoding="utf-8")
    written.append(manifest_path)

    return written


def parse_platforms(raw: str) -> list[str]:
    items = [p.strip().lower() for p in raw.split(",") if p.strip()]
    invalid = [p for p in items if p not in ALL_PLATFORMS]
    if invalid:
        raise SystemExit(
            f"Unknown platform(s): {', '.join(invalid)}. Valid options: {', '.join(ALL_PLATFORMS)}"
        )
    if not items:
        raise SystemExit("At least one platform must be selected.")
    # Deduplicate preserving order
    return list(dict.fromkeys(items))


def main(argv: Iterable[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Export iOS, macOS, Android, and Web app icons from one master PNG or SVG."
    )
    parser.add_argument("input", type=Path, help="Path to master square icon (PNG, JPG, WebP, or SVG).")
    parser.add_argument("--out", type=Path, default=Path("app-icons"), help="Output directory (default: app-icons).")
    parser.add_argument(
        "--bg",
        type=str,
        default=None,
        help="Background hex color (#RRGGBB) used to flatten transparency, Android adaptive background, and maskable padding.",
    )
    parser.add_argument(
        "--platforms",
        type=str,
        default=",".join(ALL_PLATFORMS),
        help="Comma-separated platforms: ios,macos,android,web (default: all).",
    )
    parser.add_argument(
        "--foreground",
        type=Path,
        default=None,
        help="Optional transparent foreground PNG/SVG for Android adaptive icons.",
    )
    parser.add_argument(
        "--dark",
        type=Path,
        default=None,
        help="Optional 1024px dark appearance PNG/SVG for iOS 18+ AppIcon.appiconset.",
    )
    parser.add_argument(
        "--tinted",
        type=Path,
        default=None,
        help="Optional 1024px tinted (grayscale) appearance PNG/SVG for iOS 18+ AppIcon.appiconset.",
    )

    args = parser.parse_args(list(argv) if argv is not None else None)
    platforms = parse_platforms(args.platforms)

    master_rgba, is_svg = load_master_rgba(args.input, 1024)
    bg_rgb = parse_hex_color(args.bg) if args.bg else sample_edge_bg(master_rgba)
    bg_hex = rgb_to_hex(bg_rgb)
    opaque_1024 = flatten_opaque(master_rgba, bg_rgb)

    out_dir = args.out
    out_dir.mkdir(parents=True, exist_ok=True)

    all_written: list[Path] = []
    if "ios" in platforms:
        all_written.extend(export_ios(out_dir, opaque_1024, args.dark, args.tinted))
    if "macos" in platforms:
        all_written.extend(export_macos(out_dir, master_rgba))
    if "android" in platforms:
        fg_1024 = build_adaptive_foreground(master_rgba, args.foreground)
        all_written.extend(export_android(out_dir, opaque_1024, fg_1024, bg_hex))
    if "web" in platforms:
        all_written.extend(export_web(out_dir, opaque_1024, args.input, is_svg, bg_rgb))

    for p in all_written:
        safe_ensure_within(out_dir, p)

    print(f"Exported {len(all_written)} files into {out_dir.resolve()} (bg={bg_hex}, platforms={','.join(platforms)}):")
    for p in all_written:
        print(f"  - {p.relative_to(out_dir)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
