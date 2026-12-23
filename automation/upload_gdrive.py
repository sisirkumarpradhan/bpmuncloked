#!/usr/bin/env python3
"""Upload a generated Faceless Shorts folder to Google Drive (pure Python stdlib).

Works with personal Gmail Google Drive accounts AND Google Workspace drives using
an OAuth2 refresh token (unlike Service Accounts, which have 0 GB personal quota).

Required environment variables (GitHub Secrets):
  GDRIVE_CLIENT_ID
  GDRIVE_CLIENT_SECRET
  GDRIVE_REFRESH_TOKEN
  GDRIVE_FOLDER_ID      (from https://drive.google.com/drive/folders/<FOLDER_ID>)

CLI args:
  python3 automation/upload_gdrive.py <project_dir> [subfolder_name]
"""

from __future__ import annotations

import json
import mimetypes
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

TOKEN_URL = "https://oauth2.googleapis.com/token"
FILES_URL = "https://www.googleapis.com/drive/v3/files"
UPLOAD_URL = "https://www.googleapis.com/upload/drive/v3/files"


def log(msg: str) -> None:
    print(f"[gdrive] {msg}", flush=True)


def get_access_token(client_id: str, client_secret: str, refresh_token: str) -> str:
    data = urllib.parse.urlencode(
        {
            "client_id": client_id,
            "client_secret": client_secret,
            "refresh_token": refresh_token,
            "grant_type": "refresh_token",
        }
    ).encode("utf-8")
    req = urllib.request.Request(TOKEN_URL, data=data, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            body = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"Failed to refresh Google OAuth token (HTTP {exc.code}): {detail}") from exc
    token = body.get("access_token")
    if not token:
        raise RuntimeError(f"No access_token in OAuth response: {body}")
    return token


def api_json(url: str, token: str, *, method: str = "GET", payload: dict | None = None) -> dict:
    headers = {"Authorization": f"Bearer {token}"}
    data = None
    if payload is not None:
        headers["Content-Type"] = "application/json; charset=utf-8"
        data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"Google Drive API HTTP {exc.code} on {method} {url}: {detail}") from exc


def extract_folder_id(raw: str) -> str:
    """Accept either a bare Drive folder ID or a full folders/<ID> URL."""
    val = raw.strip().strip("/")
    m = re.search(r"/folders/([a-zA-Z0-9_-]+)", val)
    if m:
        return m.group(1)
    m = re.search(r"[?&]id=([a-zA-Z0-9_-]+)", val)
    if m:
        return m.group(1)
    return val


def find_or_create_folder(token: str, name: str, parent_id: str | None = None) -> str:
    safe_name = name.replace("'", "\\'")
    parent_clause = f"and '{parent_id}' in parents " if parent_id else ""
    q = (
        f"name = '{safe_name}' and mimeType = 'application/vnd.google-apps.folder' "
        f"{parent_clause}and trashed = false"
    )
    params = urllib.parse.urlencode(
        {
            "q": q,
            "fields": "files(id,name)",
            "supportsAllDrives": "true",
            "includeItemsFromAllDrives": "true",
        }
    )
    res = api_json(f"{FILES_URL}?{params}", token)
    files = res.get("files") or []
    if files:
        return files[0]["id"]

    payload: dict = {
        "name": name,
        "mimeType": "application/vnd.google-apps.folder",
    }
    if parent_id:
        payload["parents"] = [parent_id]

    created = api_json(
        f"{FILES_URL}?supportsAllDrives=true&fields=id,name",
        token,
        method="POST",
        payload=payload,
    )
    return created["id"]


def upload_file_resumable(token: str, path: Path, parent_id: str, remote_name: str | None = None) -> dict:
    upload_name = remote_name or path.name
    mime_type = mimetypes.guess_type(upload_name)[0] or "application/octet-stream"
    size = path.stat().st_size

    init_url = f"{UPLOAD_URL}?uploadType=resumable&supportsAllDrives=true&fields=id,name,webViewLink"
    meta = json.dumps({"name": upload_name, "parents": [parent_id]}).encode("utf-8")
    init_req = urllib.request.Request(
        init_url,
        data=meta,
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json; charset=utf-8",
            "X-Upload-Content-Type": mime_type,
            "X-Upload-Content-Length": str(size),
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(init_req, timeout=60) as resp:
            session_url = resp.headers.get("Location")
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"Drive upload init failed for {path.name} (HTTP {exc.code}): {detail}") from exc

    if not session_url:
        raise RuntimeError(f"Drive did not return a resumable upload Location for {path.name}")

    content = path.read_bytes()
    put_req = urllib.request.Request(
        session_url,
        data=content,
        headers={
            "Content-Type": mime_type,
            "Content-Length": str(size),
        },
        method="PUT",
    )
    try:
        with urllib.request.urlopen(put_req, timeout=300) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"Drive upload PUT failed for {path.name} (HTTP {exc.code}): {detail}") from exc


def collect_files(proj: Path, base_name: str) -> list[tuple[Path, str]]:
    """Return ONLY the rendered MP4 video and its thumbnail image, renamed cleanly side-by-side."""
    items: list[tuple[Path, str]] = []
    renders = proj / "renders"
    if renders.exists():
        mp4s = sorted(renders.glob("*.mp4"))
        for idx, mp4 in enumerate(mp4s):
            suffix = "" if idx == 0 else f"-{idx + 1}"
            items.append((mp4, f"{base_name}{suffix}.mp4"))
        cover = renders / "cover.jpg"
        if cover.exists():
            items.append((cover, f"{base_name}-thumbnail.jpg"))
    return items


def main() -> None:
    if len(sys.argv) < 2:
        raise SystemExit("Usage: upload_gdrive.py <project_dir> [subfolder_name]")

    client_id = os.environ.get("GDRIVE_CLIENT_ID", "").strip()
    client_secret = os.environ.get("GDRIVE_CLIENT_SECRET", "").strip()
    refresh_token = os.environ.get("GDRIVE_REFRESH_TOKEN", "").strip()
    root_folder_id = extract_folder_id(os.environ.get("GDRIVE_FOLDER_ID", ""))
    app_folder_name = os.environ.get("GDRIVE_APP_FOLDER_NAME", "BPM Unlocked Shorts").strip() or "BPM Unlocked Shorts"

    missing = [
        name
        for name, val in (
            ("GDRIVE_CLIENT_ID", client_id),
            ("GDRIVE_CLIENT_SECRET", client_secret),
            ("GDRIVE_REFRESH_TOKEN", refresh_token),
        )
        if not val
    ]
    if missing:
        log(f"Skipping Google Drive upload — missing secret(s): {', '.join(missing)}")
        return

    proj = Path(sys.argv[1]).resolve()
    base_name = sys.argv[2].strip() if len(sys.argv) >= 3 and sys.argv[2].strip() else proj.name

    files = collect_files(proj, base_name)
    if not files:
        raise RuntimeError(f"No video or thumbnail files found to upload under {proj}")

    token = get_access_token(client_id, client_secret, refresh_token)
    folder_id = None
    folder_label = app_folder_name
    if root_folder_id:
        try:
            # Verify the configured folder is visible under drive.file by listing its metadata
            info = api_json(
                f"{FILES_URL}/{root_folder_id}?supportsAllDrives=true&fields=id,name",
                token,
            )
            folder_id = info["id"]
            folder_label = info.get("name") or app_folder_name
        except RuntimeError as exc:
            if "HTTP 404" not in str(exc) and "HTTP 403" not in str(exc):
                raise
            log(
                f"Configured GDRIVE_FOLDER_ID is not accessible under the drive.file scope "
                f"(manually created folders are hidden from drive.file). "
                f"Using/creating app-owned folder '{app_folder_name}' in My Drive instead."
            )
    if folder_id is None:
        folder_id = find_or_create_folder(token, app_folder_name, None)
    folder_url = f"https://drive.google.com/drive/folders/{folder_id}"
    log(f"Uploading {len(files)} file(s) directly to Google Drive folder '{folder_label}' ({folder_url})")

    uploaded: list[dict] = []
    for path, remote_name in files:
        size_mb = path.stat().st_size / (1024 * 1024)
        log(f"  -> {remote_name} ({size_mb:.2f} MB)")
        info = upload_file_resumable(token, path, folder_id, remote_name=remote_name)
        uploaded.append(info)

    summary_path = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary_path:
        with open(summary_path, "a", encoding="utf-8") as f:
            f.write(f"\n---\n\n## Google Drive Upload\n\nSaved to folder: [{folder_label}]({folder_url})\n\n")
            for item in uploaded:
                link = item.get("webViewLink")
                name = item.get("name", "file")
                f.write(f"- [{name}]({link})\n" if link else f"- `{name}`\n")

    log(f"Google Drive upload complete: {folder_url}")
    out_path = os.environ.get("GITHUB_OUTPUT")
    if out_path:
        with open(out_path, "a", encoding="utf-8") as f:
            f.write(f"folder_url={folder_url}\n")


if __name__ == "__main__":
    main()
