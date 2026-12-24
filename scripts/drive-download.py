#!/usr/bin/env python3
"""Download large video or caption files from Google Drive.

Supports two modes:
1. Private / Authenticated mode (recommended for private files & huge videos):
   Set env var GDRIVE_SERVICE_ACCOUNT_JSON to the raw JSON (or file path) of a
   Google Cloud Service Account key that has access to the file/folder.
   Uses Drive API v3 resumable chunked download (50 MB chunks).

2. Zero-setup Public Link mode:
   Share the file in Google Drive as "Anyone with the link" (Viewer).
   Uses `gdown` which handles Google Drive's large-file virus-scan confirmation
   prompt automatically.
"""

from __future__ import annotations

import argparse
import io
import json
import os
import re
import sys
import urllib.parse
from pathlib import Path


DRIVE_ID_PATTERNS = [
    re.compile(r"/file/d/([a-zA-Z0-9_-]{10,})"),
    re.compile(r"/d/([a-zA-Z0-9_-]{10,})"),
    re.compile(r"[?&]id=([a-zA-Z0-9_-]{10,})"),
    re.compile(r"^[a-zA-Z0-9_-]{15,}$"),
]


def extract_file_id(value: str) -> str:
    raw = value.strip()
    if not raw:
        raise ValueError("Google Drive URL or File ID is empty.")

    for pattern in DRIVE_ID_PATTERNS:
        match = pattern.search(raw)
        if match:
            return match.group(1) if match.groups() else match.group(0)

    # Check parsed query parameters as fallback
    parsed = urllib.parse.urlparse(raw)
    qs = urllib.parse.parse_qs(parsed.query)
    if "id" in qs and qs["id"]:
        return qs["id"][0]

    raise ValueError(
        f"Could not extract Google Drive File ID from: {raw}\n"
        "Expected a URL like https://drive.google.com/file/d/<FILE_ID>/view "
        "or a bare File ID."
    )


def format_size(num_bytes: int) -> str:
    if num_bytes >= 1024**3:
        return f"{num_bytes / (1024**3):.2f} GB"
    if num_bytes >= 1024**2:
        return f"{num_bytes / (1024**2):.2f} MB"
    if num_bytes >= 1024:
        return f"{num_bytes / 1024:.2f} KB"
    return f"{num_bytes} B"


def verify_not_html(path: Path, expect_text: bool = False) -> None:
    if not path.exists() or path.stat().st_size == 0:
        raise RuntimeError(f"Downloaded file is missing or empty: {path}")

    if expect_text:
        return

    with path.open("rb") as fh:
        head = fh.read(512).lstrip().lower()

    if head.startswith(b"<!doctype html") or head.startswith(b"<html"):
        raise RuntimeError(
            "Google Drive returned an HTML page instead of the video file.\n"
            "Please check:\n"
            "  1. In Google Drive, set file sharing to 'Anyone with the link' (Viewer), OR\n"
            "  2. Share the file with your Service Account email and configure GDRIVE_SERVICE_ACCOUNT_JSON.\n"
            "  3. Ensure the link is a file link (not a folder link) and has not hit Drive's daily download quota."
        )


def load_service_account_info(raw_value: str) -> dict:
    raw = raw_value.strip()
    candidate = Path(raw)
    if len(raw) < 512 and candidate.exists() and candidate.is_file():
        return json.loads(candidate.read_text(encoding="utf-8"))
    return json.loads(raw)


def download_via_service_account(file_id: str, output_path: Path, sa_env: str) -> str:
    from google.oauth2 import service_account
    from googleapiclient.discovery import build
    from googleapiclient.http import MediaIoBaseDownload

    info = load_service_account_info(sa_env)
    creds = service_account.Credentials.from_service_account_info(
        info, scopes=["https://www.googleapis.com/auth/drive.readonly"]
    )
    service = build("drive", "v3", credentials=creds, cache_discovery=False)

    meta = (
        service.files()
        .get(fileId=file_id, fields="id,name,mimeType,size", supportsAllDrives=True)
        .execute()
    )
    name = meta.get("name", file_id)
    total_size = int(meta.get("size") or 0)
    print(f"[Drive API] File: {name} ({format_size(total_size) if total_size else 'unknown size'})")

    request = service.files().get_media(fileId=file_id, supportsAllDrives=True)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    chunk_size = 50 * 1024 * 1024  # 50 MB chunks for fast large-file downloads

    with output_path.open("wb") as fh:
        downloader = MediaIoBaseDownload(fh, request, chunksize=chunk_size)
        done = False
        last_pct = -1
        while not done:
            status, done = downloader.next_chunk(num_retries=5)
            if status:
                pct = int(status.progress() * 100)
                if pct >= last_pct + 5 or done:
                    last_pct = pct
                    print(f"[Drive API] Download progress: {pct}%")

    return name


def download_via_gdown(file_id: str, output_path: Path) -> str:
    import gdown

    url = f"https://drive.google.com/uc?id={file_id}"
    output_path.parent.mkdir(parents=True, exist_ok=True)
    print(f"[gdown] Downloading Google Drive file ID: {file_id}")
    result = gdown.download(url=url, output=str(output_path), quiet=False, fuzzy=True)
    if not result:
        raise RuntimeError(
            "gdown failed to download the file from Google Drive.\n"
            "Make sure the file sharing is set to 'Anyone with the link' (Viewer), "
            "or configure GDRIVE_SERVICE_ACCOUNT_JSON for private files."
        )
    return Path(result).name


def main() -> int:
    parser = argparse.ArgumentParser(description="Download large files from Google Drive")
    parser.add_argument("source", help="Google Drive share URL or File ID")
    parser.add_argument("output", help="Local destination file path")
    parser.add_argument(
        "--expect-text",
        action="store_true",
        help="Skip binary/HTML check (use for .srt or .json caption files)",
    )
    parser.add_argument(
        "--meta-json",
        help="Optional path to write download metadata JSON (file_id, name, path, size_bytes)",
    )
    args = parser.parse_args()

    file_id = extract_file_id(args.source)
    output_path = Path(args.output).resolve()
    sa_env = os.environ.get("GDRIVE_SERVICE_ACCOUNT_JSON", "").strip()

    original_name = output_path.name
    used_mode = "gdown"

    if sa_env:
        try:
            used_mode = "service_account"
            original_name = download_via_service_account(file_id, output_path, sa_env)
        except Exception as exc:
            print(f"[WARN] Service Account download failed ({exc}). Trying public link fallback...", file=sys.stderr)
            used_mode = "gdown"
            original_name = download_via_gdown(file_id, output_path)
    else:
        original_name = download_via_gdown(file_id, output_path)

    verify_not_html(output_path, expect_text=args.expect_text)
    size_bytes = output_path.stat().st_size
    print(f"[OK] Downloaded ({used_mode}): {output_path} ({format_size(size_bytes)})")

    if args.meta_json:
        meta_path = Path(args.meta_json)
        meta_path.parent.mkdir(parents=True, exist_ok=True)
        meta_path.write_text(
            json.dumps(
                {
                    "file_id": file_id,
                    "original_name": original_name,
                    "local_path": str(output_path),
                    "size_bytes": size_bytes,
                    "mode": used_mode,
                },
                indent=2,
            ),
            encoding="utf-8",
        )

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
