#!/usr/bin/env python3
"""Upload large rendered MP4/SRT/JSON files back to Google Drive.

Requires:
  - Env var GDRIVE_SERVICE_ACCOUNT_JSON (raw JSON or file path of a Service Account key)
  - A target folder ID (via --folder-id or env var GDRIVE_OUTPUT_FOLDER_ID) shared
    with the Service Account email as "Editor".

Uses resumable chunked upload (25 MB chunks) so multi-GB videos upload safely.
Note: Personal Google Drive accounts give Service Accounts 0 GB personal quota unless
uploaded into a Shared Drive (Google Workspace) OR via OAuth/rclone. This script
automatically supports BOTH:
  1. rclone (env var RCLONE_CONFIG_GDRIVE_BASE64) — works with personal Gmail Drive (15 GB+)!
  2. Google Drive API Service Account (GDRIVE_SERVICE_ACCOUNT_JSON) — works with Shared Drives!
"""

from __future__ import annotations

import argparse
import base64
import json
import mimetypes
import os
import re
import subprocess
import sys
from pathlib import Path


def extract_folder_id(value: str) -> str:
    raw = value.strip()
    if not raw:
        return ""
    match = re.search(r"/folders/([a-zA-Z0-9_-]{10,})", raw)
    if match:
        return match.group(1)
    return raw


def format_size(num_bytes: int) -> str:
    if num_bytes >= 1024**3:
        return f"{num_bytes / (1024**3):.2f} GB"
    if num_bytes >= 1024**2:
        return f"{num_bytes / (1024**2):.2f} MB"
    if num_bytes >= 1024:
        return f"{num_bytes / 1024:.2f} KB"
    return f"{num_bytes} B"


def load_service_account_info(raw_value: str) -> dict:
    raw = raw_value.strip()
    candidate = Path(raw)
    if len(raw) < 512 and candidate.exists() and candidate.is_file():
        return json.loads(candidate.read_text(encoding="utf-8"))
    return json.loads(raw)


def upload_via_rclone(file_path: Path, folder_id: str, rclone_b64: str, remote_name: str) -> dict:
    cfg_path = Path("tmp/rclone.conf")
    cfg_path.parent.mkdir(parents=True, exist_ok=True)
    decoded = base64.b64decode(rclone_b64.strip()).decode("utf-8")
    cfg_path.write_text(decoded, encoding="utf-8")
    os.chmod(cfg_path, 0o600)

    dest = f"{remote_name}:{file_path.name}"
    cmd = ["rclone", "copyto", str(file_path), dest, "--config", str(cfg_path), "--progress"]
    if folder_id:
        cmd.extend(["--drive-root-folder-id", folder_id])

    print(f"[rclone] Uploading {file_path.name} ({format_size(file_path.stat().st_size)}) -> {remote_name}")
    subprocess.run(cmd, check=True)

    link_cmd = ["rclone", "link", dest, "--config", str(cfg_path)]
    if folder_id:
        link_cmd.extend(["--drive-root-folder-id", folder_id])
    link_res = subprocess.run(link_cmd, capture_output=True, text=True)
    share_url = link_res.stdout.strip() if link_res.returncode == 0 else ""

    return {
        "mode": "rclone",
        "name": file_path.name,
        "size_bytes": file_path.stat().st_size,
        "web_view_link": share_url,
    }


def upload_via_service_account(file_path: Path, folder_id: str, sa_env: str) -> dict:
    from google.oauth2 import service_account
    from googleapiclient.discovery import build
    from googleapiclient.http import MediaFileUpload

    info = load_service_account_info(sa_env)
    creds = service_account.Credentials.from_service_account_info(
        info, scopes=["https://www.googleapis.com/auth/drive.file", "https://www.googleapis.com/auth/drive"]
    )
    service = build("drive", "v3", credentials=creds, cache_discovery=False)

    mime_type, _ = mimetypes.guess_type(str(file_path))
    if not mime_type:
        mime_type = "application/octet-stream"

    body: dict = {"name": file_path.name}
    if folder_id:
        body["parents"] = [folder_id]

    media = MediaFileUpload(
        str(file_path),
        mimetype=mime_type,
        chunksize=25 * 1024 * 1024,  # 25 MB chunks
        resumable=True,
    )
    request = service.files().create(
        body=body,
        media_body=media,
        fields="id,name,webViewLink,webContentLink",
        supportsAllDrives=True,
    )

    print(f"[Drive API] Uploading {file_path.name} ({format_size(file_path.stat().st_size)})...")
    response = None
    last_pct = -1
    while response is None:
        status, response = request.next_chunk(num_retries=5)
        if status:
            pct = int(status.progress() * 100)
            if pct >= last_pct + 5:
                last_pct = pct
                print(f"[Drive API] Upload progress: {pct}%")

    file_id = response["id"]
    web_view = response.get("webViewLink", f"https://drive.google.com/file/d/{file_id}/view")
    print(f"[OK] Uploaded to Google Drive: {web_view}")
    return {
        "mode": "service_account",
        "id": file_id,
        "name": response.get("name", file_path.name),
        "size_bytes": file_path.stat().st_size,
        "web_view_link": web_view,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Upload large files to Google Drive")
    parser.add_argument("files", nargs="+", help="Local file(s) to upload")
    parser.add_argument("--folder-id", default="", help="Google Drive destination folder ID or URL")
    parser.add_argument("--rclone-remote", default=os.environ.get("RCLONE_GDRIVE_REMOTE", "gdrive"))
    parser.add_argument("--result-json", help="Optional path to write upload results JSON")
    args = parser.parse_args()

    folder_id = extract_folder_id(args.folder_id or os.environ.get("GDRIVE_OUTPUT_FOLDER_ID", ""))
    rclone_b64 = os.environ.get("RCLONE_CONFIG_GDRIVE_BASE64", "").strip()
    sa_env = os.environ.get("GDRIVE_SERVICE_ACCOUNT_JSON", "").strip()

    if not rclone_b64 and not sa_env:
        print(
            "[SKIP] No Google Drive upload credentials configured "
            "(RCLONE_CONFIG_GDRIVE_BASE64 or GDRIVE_SERVICE_ACCOUNT_JSON). "
            "Your rendered video will still be available in GitHub Actions Artifacts."
        )
        return 0

    results = []
    for raw_path in args.files:
        path = Path(raw_path)
        if not path.exists():
            print(f"[WARN] Skipping missing file: {path}", file=sys.stderr)
            continue

        if rclone_b64:
            res = upload_via_rclone(path, folder_id, rclone_b64, args.rclone_remote)
        else:
            if not folder_id:
                print("[SKIP] GDRIVE_OUTPUT_FOLDER_ID is required for Service Account uploads.")
                return 0
            res = upload_via_service_account(path, folder_id, sa_env)
        results.append(res)

    if args.result_json:
        out_path = Path(args.result_json)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(json.dumps(results, indent=2), encoding="utf-8")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
