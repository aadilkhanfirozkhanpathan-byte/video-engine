#!/usr/bin/env python3
"""Generate synced word-level captions JSON (Remotion/FFmpeg compatible) and SRT.

Works efficiently on HUGE videos (500 MB - 2 GB+) by extracting only a tiny
16 kHz mono WAV audio stream via ffmpeg before running faster-whisper on CPU.

Also supports converting an existing .srt or .json captions file (`--from-srt`
or `--from-json`) without running Whisper.
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from pathlib import Path


RTL_REGEX = re.compile(r"[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]")
SRT_TIME_REGEX = re.compile(
    r"(\d{2}):(\d{2}):(\d{2})[,.](\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2})[,.](\d{3})"
)


def probe_duration_sec(video_path: Path) -> float:
    cmd = [
        "ffprobe",
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "default=noprint_wrappers=1:nokey=1",
        str(video_path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, check=True)
    duration = float(res.stdout.strip())
    return max(0.5, round(duration, 2))


def has_audio_stream(video_path: Path) -> bool:
    cmd = [
        "ffprobe",
        "-v",
        "error",
        "-select_streams",
        "a:0",
        "-show_entries",
        "stream=codec_type",
        "-of",
        "default=noprint_wrappers=1:nokey=1",
        str(video_path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    return res.returncode == 0 and "audio" in res.stdout


def extract_audio_wav(video_path: Path, wav_path: Path) -> None:
    wav_path.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        "ffmpeg",
        "-y",
        "-i",
        str(video_path),
        "-vn",
        "-ac",
        "1",
        "-ar",
        "16000",
        "-c:a",
        "pcm_s16le",
        str(wav_path),
    ]
    print(f"[Audio] Extracting 16kHz mono WAV from {video_path.name}...")
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)


def format_srt_timestamp(ms: int) -> str:
    ms = max(0, int(ms))
    hours, rem = divmod(ms, 3_600_000)
    minutes, rem = divmod(rem, 60_000)
    seconds, millis = divmod(rem, 1000)
    return f"{hours:02d}:{minutes:02d}:{seconds:02d},{millis:03d}"


def group_words_into_srt_blocks(words: list[dict], words_per_line: int = 5) -> list[tuple[int, int, str]]:
    if not words:
        return []
    blocks: list[tuple[int, int, str]] = []
    cur: list[dict] = []
    for w in words:
        prev = cur[-1] if cur else None
        gap = (w["startMs"] - prev["endMs"]) if prev else 0
        if cur and (len(cur) >= words_per_line or gap >= 550):
            text = " ".join(item["text"] for item in cur)
            blocks.append((cur[0]["startMs"], cur[-1]["endMs"], text))
            cur = []
        cur.append(w)
    if cur:
        text = " ".join(item["text"] for item in cur)
        blocks.append((cur[0]["startMs"], cur[-1]["endMs"], text))
    return blocks


def write_srt(words: list[dict], srt_path: Path, words_per_line: int = 5) -> None:
    blocks = group_words_into_srt_blocks(words, words_per_line=words_per_line)
    lines: list[str] = []
    for idx, (start_ms, end_ms, text) in enumerate(blocks, start=1):
        lines.append(str(idx))
        lines.append(f"{format_srt_timestamp(start_ms)} --> {format_srt_timestamp(end_ms)}")
        lines.append(text)
        lines.append("")
    srt_path.parent.mkdir(parents=True, exist_ok=True)
    srt_path.write_text("\n".join(lines), encoding="utf-8")


def parse_srt_to_words(srt_path: Path) -> list[dict]:
    content = srt_path.read_text(encoding="utf-8-sig")
    blocks = re.split(r"\r?\n\s*\r?\n", content.strip())
    words: list[dict] = []

    for block in blocks:
        lines = [line.strip() for line in block.splitlines() if line.strip()]
        if len(lines) < 2:
            continue
        time_idx = 0 if "-->" in lines[0] else (1 if "-->" in lines[1] else -1)
        if time_idx == -1:
            continue
        match = SRT_TIME_REGEX.search(lines[time_idx])
        if not match:
            continue
        sh, sm, ss, sms, eh, em, es, ems = map(int, match.groups())
        start_ms = ((sh * 3600 + sm * 60 + ss) * 1000) + sms
        end_ms = ((eh * 3600 + em * 60 + es) * 1000) + ems
        if end_ms <= start_ms:
            end_ms = start_ms + 300

        text = " ".join(lines[time_idx + 1 :])
        text = re.sub(r"<[^>]+>", "", text).strip()
        tokens = [t for t in text.split() if t]
        if not tokens:
            continue

        total_dur = max(1, end_ms - start_ms)
        weights = [max(1, len(tok)) for tok in tokens]
        weight_sum = sum(weights)
        cursor = start_ms
        for i, (tok, wt) in enumerate(zip(tokens, weights)):
            if i == len(tokens) - 1:
                w_end = end_ms
            else:
                w_end = cursor + max(80, round(total_dur * (wt / weight_sum)))
                w_end = min(w_end, end_ms)
            words.append({"text": tok, "startMs": int(cursor), "endMs": int(max(cursor + 40, w_end))})
            cursor = w_end

    return words


def transcribe_with_whisper(wav_path: Path, model_size: str, language: str) -> tuple[list[dict], str]:
    from faster_whisper import WhisperModel

    print(f"[Whisper] Loading faster-whisper model '{model_size}' (CPU int8)...")
    model = WhisperModel(model_size, device="cpu", compute_type="int8")

    lang_arg = None if language in ("", "auto") else language
    print(f"[Whisper] Transcribing (language={lang_arg or 'auto-detect'})...")
    segments, info = model.transcribe(
        str(wav_path),
        language=lang_arg,
        word_timestamps=True,
        vad_filter=True,
        vad_parameters={"min_silence_duration_ms": 400},
        beam_size=5,
    )

    detected_lang = getattr(info, "language", lang_arg or "unknown")
    detected_prob = getattr(info, "language_probability", 0.0)
    print(f"[Whisper] Detected language: {detected_lang} (confidence={detected_prob:.2f})")

    captions: list[dict] = []
    for seg in segments:
        seg_words = getattr(seg, "words", None) or []
        if seg_words:
            for w in seg_words:
                txt = (w.word or "").strip()
                if not txt:
                    continue
                start_ms = max(0, int(round(w.start * 1000)))
                end_ms = max(start_ms + 80, int(round(w.end * 1000)))
                captions.append({"text": txt, "startMs": start_ms, "endMs": end_ms})
        else:
            txt = (seg.text or "").strip()
            if not txt:
                continue
            tokens = txt.split()
            seg_start = max(0, int(round(seg.start * 1000)))
            seg_end = max(seg_start + 200, int(round(seg.end * 1000)))
            step = max(80, (seg_end - seg_start) // max(1, len(tokens)))
            cursor = seg_start
            for i, tok in enumerate(tokens):
                w_end = seg_end if i == len(tokens) - 1 else min(seg_end, cursor + step)
                captions.append({"text": tok, "startMs": cursor, "endMs": max(cursor + 40, w_end)})
                cursor = w_end

        if len(captions) % 40 == 0 and captions:
            print(f"[Whisper] Generated {len(captions)} caption words so far...")

    print(f"[Whisper] Finished! Total caption words: {len(captions)}")
    return captions, detected_lang


def detect_direction(captions: list[dict], explicit_direction: str = "") -> str:
    if explicit_direction in ("ltr", "rtl"):
        return explicit_direction
    for w in captions:
        if RTL_REGEX.search(w.get("text", "")):
            return "rtl"
    return "ltr"


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate synced captions JSON + SRT for large videos")
    parser.add_argument("--video", required=True, help="Path to local video file")
    parser.add_argument("--public-video-name", default="", help="Filename relative to public/ for Remotion")
    parser.add_argument("--output-json", required=True, help="Output props JSON path")
    parser.add_argument("--output-srt", required=True, help="Output SRT subtitle path")
    parser.add_argument("--from-srt", default="", help="Convert existing SRT file instead of running Whisper")
    parser.add_argument("--from-json", default="", help="Reuse existing JSON captions file instead of running Whisper")
    parser.add_argument("--model", default="small", help="Whisper model size (tiny/base/small/medium/large-v3)")
    parser.add_argument("--language", default="auto", help="Language code (auto/hi/ur/en/ar/...)")
    parser.add_argument("--accent-color", default="#f5c542", help="Highlight color hex")
    parser.add_argument("--text-color", default="#ffffff", help="Base caption text color hex")
    parser.add_argument("--words-per-page", type=int, default=5, help="Words per caption group")
    parser.add_argument("--bottom-offset", type=int, default=290, help="Bottom offset in px (at 1920h)")
    parser.add_argument("--font-size", type=int, default=48, help="Font size in px (at 1080w)")
    parser.add_argument("--direction", default="", choices=["", "ltr", "rtl"], help="Override text direction")
    args = parser.parse_args()

    video_path = Path(args.video).resolve()
    if not video_path.exists():
        print(f"[ERROR] Video file not found: {video_path}", file=sys.stderr)
        return 1

    duration_sec = probe_duration_sec(video_path)
    public_name = args.public_video_name or video_path.name
    base_props: dict = {
        "videoFile": public_name,
        "durationSec": duration_sec,
        "accentColor": args.accent_color,
        "textColor": args.text_color,
        "wordsPerPage": max(1, min(10, args.words_per_page)),
        "bottomOffset": max(40, min(900, args.bottom_offset)),
        "fontSize": max(28, min(88, args.font_size)),
        "showProgressBar": True,
        "showSafeZone": False,
        "captions": [],
    }

    if args.from_json:
        existing = json.loads(Path(args.from_json).read_text(encoding="utf-8"))
        base_props.update(existing)
        base_props["videoFile"] = public_name
        if not base_props.get("durationSec"):
            base_props["durationSec"] = duration_sec
        captions = base_props.get("captions", [])
        print(f"[OK] Loaded {len(captions)} caption words from JSON: {args.from_json}")
    elif args.from_srt:
        captions = parse_srt_to_words(Path(args.from_srt))
        base_props["captions"] = captions
        print(f"[OK] Converted {len(captions)} caption words from SRT: {args.from_srt}")
    else:
        if not has_audio_stream(video_path):
            print("[WARN] Video has no audio track; creating empty captions.")
            captions = []
        else:
            tmp_wav = Path("tmp/whisper_audio.wav")
            extract_audio_wav(video_path, tmp_wav)
            captions, _ = transcribe_with_whisper(tmp_wav, args.model, args.language)
            try:
                tmp_wav.unlink(missing_ok=True)
            except OSError:
                pass
        base_props["captions"] = captions

    base_props["direction"] = detect_direction(
        base_props.get("captions", []), args.direction or base_props.get("direction", "")
    )

    out_json = Path(args.output_json)
    out_json.parent.mkdir(parents=True, exist_ok=True)
    out_json.write_text(json.dumps(base_props, ensure_ascii=False, indent=2), encoding="utf-8")

    out_srt = Path(args.output_srt)
    write_srt(base_props.get("captions", []), out_srt, words_per_line=base_props["wordsPerPage"])

    print(f"[OK] Saved captions JSON: {out_json} (duration={base_props['durationSec']}s, dir={base_props['direction']})")
    print(f"[OK] Saved subtitles SRT: {out_srt}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
