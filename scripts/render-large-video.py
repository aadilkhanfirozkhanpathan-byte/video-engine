#!/usr/bin/env python3
"""Render captioned video at ANY file size (supports both FFmpeg fast mode and Remotion).

Engines:
  - `auto`     : Uses Remotion for short/compact clips (<= 90s and <= 150 MB) to keep
                 the animated React pill highlight, and automatically switches to
                 FFmpeg ASS burn-in for longer or larger MB videos so renders stay fast
                 and never hit memory/timeout limits.
  - `ffmpeg`   : Blazing-fast H.264 render with styled word-by-word ASS subtitles,
                 Devanagari (Hindi) + Arabic/Urdu RTL shaping, optional progress bar,
                 and smart 9:16 crop/pad/keep fit modes. Easily handles 500 MB - 2 GB+.
  - `remotion` : Pre-normalizes oversized/HEVC/high-bitrate sources into fast-seekable
                 1080x1920 H.264 30fps before rendering with Remotion CaptionedVideo.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path


DEVANAGARI_RE = re.compile(r"[\u0900-\u097F]")
ARABIC_RE = re.compile(r"[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]")


def format_size(num_bytes: int) -> str:
    if num_bytes >= 1024**3:
        return f"{num_bytes / (1024**3):.2f} GB"
    if num_bytes >= 1024**2:
        return f"{num_bytes / (1024**2):.2f} MB"
    return f"{num_bytes / 1024:.2f} KB"


def probe_video(path: Path) -> dict:
    cmd = [
        "ffprobe",
        "-v",
        "error",
        "-select_streams",
        "v:0",
        "-show_entries",
        "stream=width,height,codec_name,r_frame_rate,pix_fmt:stream_side_data=rotation:format=duration,size",
        "-of",
        "json",
        str(path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, check=True)
    data = json.loads(res.stdout)
    stream = (data.get("streams") or [{}])[0]
    fmt = data.get("format") or {}

    width = int(stream.get("width") or 1080)
    height = int(stream.get("height") or 1920)
    rotation = 0
    for sd in stream.get("side_data_list") or []:
        if "rotation" in sd:
            rotation = int(sd["rotation"])
            break
    if abs(rotation) in (90, 270):
        width, height = height, width

    fps_raw = stream.get("r_frame_rate", "30/1")
    try:
        num, den = fps_raw.split("/")
        fps = float(num) / max(1.0, float(den))
    except Exception:
        fps = 30.0

    duration = float(fmt.get("duration") or 0.0)
    size_bytes = int(fmt.get("size") or path.stat().st_size)

    return {
        "width": width,
        "height": height,
        "codec": stream.get("codec_name", ""),
        "pix_fmt": stream.get("pix_fmt", ""),
        "fps": fps,
        "duration": duration,
        "size_bytes": size_bytes,
    }


def has_audio_stream(path: Path) -> bool:
    res = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-select_streams",
            "a:0",
            "-show_entries",
            "stream=codec_type",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(path),
        ],
        capture_output=True,
        text=True,
    )
    return res.returncode == 0 and "audio" in res.stdout


def hex_to_ass_color(hex_color: str, alpha: int = 0) -> str:
    """Convert #RRGGBB to ASS &HAABBGGRR format (alpha: 0=opaque, 255=transparent)."""
    c = hex_color.strip().lstrip("#")
    if len(c) != 6:
        c = "f5c542"
    r, g, b = c[0:2], c[2:4], c[4:6]
    return f"&H{alpha:02X}{b.upper()}{g.upper()}{r.upper()}"


def ass_time(ms: int) -> str:
    ms = max(0, int(ms))
    hours, rem = divmod(ms, 3_600_000)
    minutes, rem = divmod(rem, 60_000)
    seconds, millis = divmod(rem, 1000)
    centis = millis // 10
    return f"{hours}:{minutes:02d}:{seconds:02d}.{centis:02d}"


def escape_ass_text(text: str) -> str:
    return text.replace("\\", "\\\\").replace("{", "\\{").replace("}", "\\}").replace("\n", " ")


def pick_font_family(captions: list[dict]) -> str:
    joined = " ".join(w.get("text", "") for w in captions)
    if ARABIC_RE.search(joined):
        return "Noto Sans Arabic"
    if DEVANAGARI_RE.search(joined):
        return "Noto Sans Devanagari"
    return "Noto Sans"


def compute_output_dimensions(info: dict, fit_mode: str) -> tuple[int, int]:
    if fit_mode == "keep":
        # Ensure even dimensions for H.264 yuv420p; cap huge 4K widths if desired? Keep native!
        w = info["width"] if info["width"] % 2 == 0 else info["width"] + 1
        h = info["height"] if info["height"] % 2 == 0 else info["height"] + 1
        return w, h
    return 1080, 1920


def group_pages(captions: list[dict], words_per_page: int) -> list[dict]:
    pages: list[dict] = []
    current: list[dict] = []
    for w in captions:
        prev = current[-1] if current else None
        gap = (w["startMs"] - prev["endMs"]) if prev else 0
        if current and (len(current) >= words_per_page or gap >= 450):
            pages.append(
                {
                    "words": current,
                    "startMs": current[0]["startMs"],
                    "endMs": current[-1]["endMs"],
                }
            )
            current = []
        current.append(w)
    if current:
        pages.append(
            {
                "words": current,
                "startMs": current[0]["startMs"],
                "endMs": current[-1]["endMs"],
            }
        )
    return pages


def build_ass_file(props: dict, out_w: int, out_h: int, ass_path: Path) -> None:
    captions: list[dict] = props.get("captions") or []
    words_per_page = int(props.get("wordsPerPage") or 5)
    accent_hex = props.get("accentColor") or "#f5c542"
    text_hex = props.get("textColor") or "#ffffff"
    direction = props.get("direction") or "ltr"
    is_rtl = direction == "rtl"

    # Scale font size & margins relative to output dimensions so both 1080x1920 and 1920x1080 look crisp
    scale = min(out_w / 1080.0, out_h / 1080.0)
    raw_font_size = float(props.get("fontSize") or 48)
    font_size = max(32, int(round(raw_font_size * (1.15 if out_h > out_w else 0.95) * scale)))

    if out_h >= out_w:
        margin_v = int(round(float(props.get("bottomOffset") or 290) * (out_h / 1920.0)))
    else:
        margin_v = int(round(out_h * 0.08))
    margin_lr = max(36, int(round(out_w * 0.06)))

    font_name = pick_font_family(captions)
    base_color = hex_to_ass_color(text_hex, alpha=0)
    accent_color = hex_to_ass_color(accent_hex, alpha=0)
    outline_color = "&H00000000"
    back_color = "&H96081611"  # translucent dark green-black box behind text

    header = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {out_w}
PlayResY: {out_h}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,{font_name},{font_size},{base_color},{accent_color},{outline_color},{back_color},-1,0,0,0,100,100,0,0,3,14,0,2,{margin_lr},{margin_lr},{margin_v},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    events: list[str] = []
    pages = group_pages(captions, words_per_page)

    for p_idx, page in enumerate(pages):
        words = page["words"]
        next_start = pages[p_idx + 1]["startMs"] if p_idx + 1 < len(pages) else 10**12
        hold_until = min(page["endMs"] + 420, next_start - 20)

        # Emit one timed Dialogue line per active word so the active word pops in gold accent!
        for w_idx, active_word in enumerate(words):
            seg_start = page["startMs"] - 60 if w_idx == 0 else active_word["startMs"]
            seg_end = (
                hold_until
                if w_idx == len(words) - 1
                else max(active_word["endMs"], words[w_idx + 1]["startMs"])
            )
            seg_start = max(0, seg_start)
            if seg_end <= seg_start:
                seg_end = seg_start + 80

            rendered_tokens: list[str] = []
            for j, word in enumerate(words):
                clean = escape_ass_text(word["text"])
                if j == w_idx:
                    rendered_tokens.append(f"{{\\c{accent_color}\\b1}}{clean}{{\\c{base_color}}}")
                else:
                    rendered_tokens.append(clean)

            text = " ".join(rendered_tokens)
            if is_rtl:
                # Wrap with Unicode RLE/PDF so HarfBuzz/FriBidi maintains proper RTL word order
                text = f"\u202b{text}\u202c"

            events.append(f"Dialogue: 0,{ass_time(seg_start)},{ass_time(seg_end)},Default,,0,0,0,,{text}")

    ass_path.parent.mkdir(parents=True, exist_ok=True)
    ass_path.write_text(header + "\n".join(events) + "\n", encoding="utf-8")


def escape_ffmpeg_filter_path(path: Path) -> str:
    s = str(path.resolve())
    s = s.replace("\\", "/")
    s = s.replace(":", "\\:")
    s = s.replace("'", "\\'")
    return s


def render_with_ffmpeg(
    input_video: Path,
    props: dict,
    output_mp4: Path,
    info: dict,
    fit_mode: str,
    crf: int,
    preset: str,
) -> None:
    out_w, out_h = compute_output_dimensions(info, fit_mode)
    ass_path = Path("tmp/captions.ass")
    build_ass_file(props, out_w, out_h, ass_path)

    filters: list[str] = []
    if fit_mode == "cover":
        filters.append(
            f"scale={out_w}:{out_h}:force_original_aspect_ratio=increase,crop={out_w}:{out_h},setsar=1"
        )
    elif fit_mode == "pad":
        filters.append(
            f"scale={out_w}:{out_h}:force_original_aspect_ratio=decrease,"
            f"pad={out_w}:{out_h}:(ow-iw)/2:(oh-ih)/2:black,setsar=1"
        )
    else:
        # Keep original resolution, ensuring even pixels
        filters.append(f"scale={out_w}:{out_h},setsar=1")

    if props.get("captions"):
        filters.append(f"ass='{escape_ffmpeg_filter_path(ass_path)}'")

    # Optional subtle bottom progress bar matching video-engine style
    if props.get("showProgressBar", True) and info["duration"] > 0:
        accent_hex = (props.get("accentColor") or "#f5c542").lstrip("#")
        bar_h = max(6, int(round(out_h * 0.006)))
        dur = max(0.1, info["duration"])
        filters.append(
            f"drawbox=x=0:y={out_h - bar_h}:w={out_w}:h={bar_h}:color=white@0.22:t=fill"
        )
        filters.append(
            f"drawbox=x=0:y={out_h - bar_h}:w='min({out_w},{out_w}*t/{dur:.3f})':h={bar_h}:color=0x{accent_hex}@0.95:t=fill"
        )

    vf = ",".join(filters)
    output_mp4.parent.mkdir(parents=True, exist_ok=True)

    cmd = [
        "ffmpeg",
        "-y",
        "-i",
        str(input_video),
        "-vf",
        vf,
        "-c:v",
        "libx264",
        "-preset",
        preset,
        "-crf",
        str(crf),
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
    ]
    if has_audio_stream(input_video):
        cmd.extend(["-c:a", "aac", "-b:a", "192k", "-ac", "2"])
    else:
        cmd.append("-an")
    cmd.append(str(output_mp4))

    print(f"[FFmpeg] Rendering {out_w}x{out_h} (fit={fit_mode}, crf={crf}, preset={preset})...")
    start = time.time()
    subprocess.run(cmd, check=True)
    print(f"[FFmpeg] Completed in {time.time() - start:.1f}s -> {output_mp4} ({format_size(output_mp4.stat().st_size)})")


def normalize_for_remotion(input_video: Path, target_path: Path, info: dict, fit_mode: str) -> Path:
    needs_transcode = (
        info["size_bytes"] > 80 * 1024 * 1024
        or info["codec"] not in ("h264",)
        or info["pix_fmt"] not in ("yuv420p",)
        or info["width"] != 1080
        or info["height"] != 1920
        or info["fps"] > 31
    )
    if not needs_transcode:
        if input_video.resolve() != target_path.resolve():
            target_path.parent.mkdir(parents=True, exist_ok=True)
            subprocess.run(["cp", str(input_video), str(target_path)], check=True)
        return target_path

    if fit_mode == "pad":
        vf = "scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:black,setsar=1"
    else:
        vf = "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1"

    print(f"[Normalize] Transcoding {format_size(info['size_bytes'])} source -> 1080x1920 30fps H.264 for Remotion...")
    target_path.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        "ffmpeg",
        "-y",
        "-i",
        str(input_video),
        "-vf",
        vf,
        "-r",
        "30",
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "20",
        "-g",
        "30",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
    ]
    if has_audio_stream(input_video):
        cmd.extend(["-c:a", "aac", "-b:a", "192k"])
    else:
        cmd.append("-an")
    cmd.append(str(target_path))
    subprocess.run(cmd, check=True)
    print(f"[Normalize] Ready: {format_size(target_path.stat().st_size)}")
    return target_path


def render_with_remotion(input_video: Path, props: dict, props_path: Path, output_mp4: Path, info: dict, fit_mode: str) -> None:
    public_video_name = props.get("videoFile") or "_drive_remotion.mp4"
    if not public_video_name.startswith("_drive_"):
        public_video_name = "_drive_remotion.mp4"
    public_video_path = Path("public") / public_video_name

    normalize_for_remotion(input_video, public_video_path, info, fit_mode)

    props = dict(props)
    props["videoFile"] = public_video_name
    props["durationSec"] = round(max(0.5, info["duration"] or float(props.get("durationSec") or 10.0)), 2)
    props_path.write_text(json.dumps(props, ensure_ascii=False, indent=2), encoding="utf-8")

    output_mp4.parent.mkdir(parents=True, exist_ok=True)
    start = time.time()
    print(f"[Remotion] Rendering CaptionedVideo -> {output_mp4}...")
    subprocess.run(
        ["npm", "run", "render", "--", str(props_path), str(output_mp4)],
        check=True,
    )
    print(f"[Remotion] Completed in {time.time() - start:.1f}s -> {output_mp4} ({format_size(output_mp4.stat().st_size)})")


def render_preview_png(output_mp4: Path, preview_png: Path, duration: float) -> None:
    preview_sec = min(max(1.0, duration * 0.2), max(0.5, duration - 0.5))
    preview_png.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-ss",
            f"{preview_sec:.2f}",
            "-i",
            str(output_mp4),
            "-frames:v",
            "1",
            "-q:v",
            "2",
            str(preview_png),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
    )


def main() -> int:
    parser = argparse.ArgumentParser(description="Render large captioned videos via FFmpeg or Remotion")
    parser.add_argument("--video", required=True, help="Local input video path")
    parser.add_argument("--props", required=True, help="Caption props JSON path")
    parser.add_argument("--output", required=True, help="Output MP4 path")
    parser.add_argument("--preview", default="", help="Optional preview PNG path")
    parser.add_argument("--engine", default="auto", choices=["auto", "ffmpeg", "remotion"])
    parser.add_argument("--fit-mode", default="cover", choices=["cover", "pad", "keep"])
    parser.add_argument("--crf", type=int, default=22, help="x264 CRF quality (lower=better/bigger, 22=balanced)")
    parser.add_argument("--preset", default="veryfast", help="x264 speed preset")
    parser.add_argument("--result-json", default="", help="Optional JSON summary output path")
    args = parser.parse_args()

    input_video = Path(args.video).resolve()
    props_path = Path(args.props).resolve()
    output_mp4 = Path(args.output).resolve()

    info = probe_video(input_video)
    props = json.loads(props_path.read_text(encoding="utf-8"))

    size_mb = info["size_bytes"] / (1024 * 1024)
    print(
        f"[Probe] Input: {info['width']}x{info['height']} | {info['codec']} | "
        f"{info['fps']:.2f} fps | {info['duration']:.1f}s | {format_size(info['size_bytes'])}"
    )

    chosen_engine = args.engine
    if chosen_engine == "auto":
        # Use Remotion for short/compact Shorts so existing pill animation shines;
        # auto-switch to FFmpeg for longer (>90s) or larger (>150MB) videos.
        if info["duration"] <= 90 and size_mb <= 150:
            chosen_engine = "remotion"
        else:
            chosen_engine = "ffmpeg"
        print(f"[Engine] Auto-selected: {chosen_engine} (duration={info['duration']:.1f}s, size={size_mb:.1f} MB)")

    if chosen_engine == "remotion":
        render_with_remotion(input_video, props, props_path, output_mp4, info, args.fit_mode)
    else:
        render_with_ffmpeg(input_video, props, output_mp4, info, args.fit_mode, args.crf, args.preset)

    if args.preview:
        render_preview_png(output_mp4, Path(args.preview), max(1.0, info["duration"]))

    out_info = probe_video(output_mp4)
    result = {
        "engine": chosen_engine,
        "fit_mode": args.fit_mode,
        "input_size_bytes": info["size_bytes"],
        "input_size_human": format_size(info["size_bytes"]),
        "input_resolution": f"{info['width']}x{info['height']}",
        "output_size_bytes": out_info["size_bytes"],
        "output_size_human": format_size(out_info["size_bytes"]),
        "output_resolution": f"{out_info['width']}x{out_info['height']}",
        "duration_sec": round(out_info["duration"], 2),
        "codec": out_info["codec"],
    }
    print(f"[OK] Render summary: {json.dumps(result)}")

    if args.result_json:
        res_path = Path(args.result_json)
        res_path.parent.mkdir(parents=True, exist_ok=True)
        res_path.write_text(json.dumps(result, indent=2), encoding="utf-8")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
