#!/usr/bin/env python3
"""Upload each day's Faceless Short (.mp4 + thumbnail) into a designated Google Drive folder.

Pure Python stdlib (zero pip dependencies).

Folder organization:
  <Designated Folder (GDRIVE_FOLDER_ID or app-owned 'BPM Unlocked Shorts')>
    └── <YYYY-MM-DD>/
          ├── <YYYY-MM-DD>_<slug>.mp4
          └── <YYYY-MM-DD>_<slug>-thumbnail.jpg

Safety & self-healing:
  - Handles bare Drive folder IDs OR full https://drive.google.com/drive/folders/<ID> URLs.
  - Verifies GDRIVE_FOLDER_ID is actually a folder AND writable (handles drive.readonly vs drive scopes).
  - If GDRIVE_FOLDER_ID is missing or not writable under the current token scope, falls back to an
    app-owned folder tagged with appProperties.bpmUnlocked='true' so uploads never collide with
    read-only manual folders.
  - Verifies every uploaded file's `parents` includes the target daily folder (explicitly moves it
    via PATCH if missing).

Required environment variables (GitHub Secrets):
  GDRIVE_CLIENT_ID
  GDRIVE_CLIENT_SECRET
  GDRIVE_REFRESH_TOKEN

Optional environment variables:
  GDRIVE_FOLDER_ID          (bare folder ID or Drive URL)
  GDRIVE_APP_FOLDER_NAME    (fallback folder name, default: "BPM Unlocked Shorts")
  GDRIVE_DAILY_SUBFOLDER    ("true" | "false", default: "true")

CLI args:
  python3 automation/upload_gdrive.py <project_dir> [base_name]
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
FOLDER_MIME = "application/vnd.google-apps.folder"
APP_TAG_KEY = "bpmUnlocked"
APP_TAG_VAL = "true"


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
    val = (raw or "").strip().strip("/")
    m = re.search(r"/folders/([a-zA-Z0-9_-]+)", val)
    if m:
        return m.group(1)
    m = re.search(r"[?&]id=([a-zA-Z0-9_-]+)", val)
    if m:
        return m.group(1)
    return val


def extract_date_prefix(base_name: str) -> str:
    """Extract YYYY-MM-DD prefix from base_name (e.g. '2026-12-24_slug' -> '2026-12-24')."""
    m = re.match(r"^(\d{4}-\d{2}-\d{2})", (base_name or "").strip())
    return m.group(1) if m else ""


def find_or_create_folder(
    token: str,
    name: str,
    parent_id: str | None = None,
    *,
    app_owned_only: bool = False,
) -> str:
    safe_name = name.replace("'", "\\'")
    clauses = [
        f"name = '{safe_name}'",
        f"mimeType = '{FOLDER_MIME}'",
        "trashed = false",
    ]
    if parent_id:
        clauses.append(f"'{parent_id}' in parents")
    if app_owned_only:
        clauses.append(f"appProperties has {{ key='{APP_TAG_KEY}' and value='{APP_TAG_VAL}' }}")

    params = urllib.parse.urlencode(
        {
            "q": " and ".join(clauses),
            "fields": "files(id,name,parents)",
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
        "mimeType": FOLDER_MIME,
        "appProperties": {APP_TAG_KEY: APP_TAG_VAL},
    }
    if parent_id:
        payload["parents"] = [parent_id]

    created = api_json(
        f"{FILES_URL}?supportsAllDrives=true&fields=id,name,parents",
        token,
        method="POST",
        payload=payload,
    )
    return created["id"]


def ensure_file_in_folder(token: str, file_info: dict, target_folder_id: str) -> dict:
    """Confirm uploaded file resides in target_folder_id; explicitly move it if not."""
    parents = file_info.get("parents") or []
    if target_folder_id in parents:
        return file_info

    file_id = file_info.get("id")
    if not file_id:
        return file_info

    log(f"  -> Moving '{file_info.get('name')}' into target folder ({target_folder_id})...")
    q: dict[str, str] = {
        "addParents": target_folder_id,
        "supportsAllDrives": "true",
        "fields": "id,name,parents,webViewLink",
    }
    if parents:
        q["removeParents"] = ",".join(parents)
    moved = api_json(
        f"{FILES_URL}/{file_id}?{urllib.parse.urlencode(q)}",
        token,
        method="PATCH",
        payload={},
    )
    return moved


def upload_file_resumable(token: str, path: Path, parent_id: str, remote_name: str | None = None) -> dict:
    upload_name = remote_name or path.name
    mime_type = mimetypes.guess_type(upload_name)[0] or "application/octet-stream"
    size = path.stat().st_size

    init_url = f"{UPLOAD_URL}?uploadType=resumable&supportsAllDrives=true&fields=id,name,parents,webViewLink"
    meta = json.dumps(
        {
            "name": upload_name,
            "parents": [parent_id],
            "appProperties": {APP_TAG_KEY: APP_TAG_VAL},
        }
    ).encode("utf-8")
    init_req = urllib.request.Request(
        init_url,
        data=meta,
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json; charset=UTF-8",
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
        raise RuntimeError(f"Drive upload init failed for {upload_name} (HTTP {exc.code}): {detail}") from exc

    if not session_url:
        raise RuntimeError(f"Drive did not return a resumable upload Location for {upload_name}")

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
        raise RuntimeError(f"Drive upload PUT failed for {upload_name} (HTTP {exc.code}): {detail}") from exc


def sanitize_filename(title: str, max_len: int = 90) -> str:
    """Turn a video title into a clean, readable Google Drive filename (no date prefix)."""
    s = (title or "").replace("*", "")
    s = re.sub(r'[\\/:?"<>|]+', " ", s)
    s = re.sub(r"\s+", " ", s).strip(" .-")
    if len(s) > max_len:
        s = s[:max_len].rstrip(" .-")
    return s


def collect_files(proj: Path, file_base_name: str) -> list[tuple[Path, str]]:
    """Return ONLY the rendered MP4 video and its thumbnail image, named cleanly after the title."""
    items: list[tuple[Path, str]] = []
    renders = proj / "renders"
    if renders.exists():
        mp4s = sorted(renders.glob("*.mp4"))
        for idx, mp4 in enumerate(mp4s):
            suffix = "" if idx == 0 else f" ({idx + 1})"
            items.append((mp4, f"{file_base_name}{suffix}.mp4"))
        cover = renders / "cover.jpg"
        if cover.exists():
            items.append((cover, f"{file_base_name} - Thumbnail.jpg"))
    return items


def resolve_target_folder(
    token: str,
    root_folder_id: str,
    app_folder_name: str,
    daily_subfolder: str,
) -> tuple[str, str, str, bool]:
    """Resolve (target_folder_id, target_label, parent_label, used_fallback)."""
    if root_folder_id:
        try:
            info = api_json(
                f"{FILES_URL}/{root_folder_id}?supportsAllDrives=true&fields=id,name,mimeType,capabilities(canAddChildren)",
                token,
            )
            if info.get("mimeType") != FOLDER_MIME:
                log(
                    f"Warning: GDRIVE_FOLDER_ID ({root_folder_id}) is not a folder "
                    f"(mimeType={info.get('mimeType')}); using app-owned folder '{app_folder_name}'."
                )
            elif (info.get("capabilities") or {}).get("canAddChildren") is False:
                log(
                    f"Warning: GDRIVE_FOLDER_ID ('{info.get('name')}') is not writable with the current OAuth scope. "
                    "Re-run `python automation/get_gdrive_token.py` once (now uses full `drive` scope) to write directly into it. "
                    f"Falling back to app-owned folder '{app_folder_name}'."
                )
            else:
                parent_id = info["id"]
                parent_label = info.get("name") or app_folder_name
                if daily_subfolder:
                    # Attempt to create/find the dated subfolder INSIDE the designated folder
                    child_id = find_or_create_folder(token, daily_subfolder, parent_id)
                    return child_id, f"{parent_label}/{daily_subfolder}", parent_label, False
                return parent_id, parent_label, parent_label, False
        except RuntimeError as exc:
            if "HTTP 404" not in str(exc) and "HTTP 403" not in str(exc):
                raise
            log(
                f"Configured GDRIVE_FOLDER_ID is not writable/accessible under the current token scope ({str(exc)[:140]}). "
                "Re-run `python automation/get_gdrive_token.py` once (now uses `drive` scope) to write directly into it. "
                f"Using app-owned folder '{app_folder_name}' in My Drive for now."
            )

    # Safe fallback: ONLY match app-owned folder created by this script (never collide with a read-only manual folder!)
    base_id = find_or_create_folder(token, app_folder_name, None, app_owned_only=True)
    if daily_subfolder:
        child_id = find_or_create_folder(token, daily_subfolder, base_id, app_owned_only=True)
        return child_id, f"{app_folder_name}/{daily_subfolder}", app_folder_name, True
    return base_id, app_folder_name, app_folder_name, True


def main() -> None:
    if len(sys.argv) < 2:
        raise SystemExit("Usage: upload_gdrive.py <project_dir> [base_name]")

    client_id = os.environ.get("GDRIVE_CLIENT_ID", "").strip()
    client_secret = os.environ.get("GDRIVE_CLIENT_SECRET", "").strip()
    refresh_token = os.environ.get("GDRIVE_REFRESH_TOKEN", "").strip()
    root_folder_id = extract_folder_id(os.environ.get("GDRIVE_FOLDER_ID", ""))
    app_folder_name = os.environ.get("GDRIVE_APP_FOLDER_NAME", "BPM Unlocked Shorts").strip() or "BPM Unlocked Shorts"
    use_daily = os.environ.get("GDRIVE_DAILY_SUBFOLDER", "true").strip().lower() not in {"0", "false", "no"}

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

    # Prefer the exact human-readable video title from meta.json for Drive filenames
    meta_title = ""
    meta_date = ""
    meta_path = proj / "meta.json"
    if meta_path.exists():
        try:
            meta = json.loads(meta_path.read_text(encoding="utf-8"))
            meta_title = str(meta.get("title") or "").strip()
            meta_date = str(meta.get("date") or "").strip()
        except Exception:
            pass

    file_base_name = sanitize_filename(meta_title) or base_name
    daily_subfolder = extract_date_prefix(meta_date or base_name) if use_daily else ""

    files = collect_files(proj, file_base_name)
    if not files:
        raise RuntimeError(f"No video or thumbnail files found to upload under {proj}")

    token = get_access_token(client_id, client_secret, refresh_token)
    folder_id, folder_label, parent_label, used_fallback = resolve_target_folder(
        token, root_folder_id, app_folder_name, daily_subfolder
    )
    folder_url = f"https://drive.google.com/drive/folders/{folder_id}"
    log(
        f"Uploading {len(files)} file(s) to Google Drive folder '{folder_label}' "
        f"({'app-owned fallback' if used_fallback else 'designated folder'}) -> {folder_url}"
    )

    uploaded: list[dict] = []
    for path, remote_name in files:
        size_mb = path.stat().st_size / (1024 * 1024)
        log(f"  -> {remote_name} ({size_mb:.2f} MB)")
        info = upload_file_resumable(token, path, folder_id, remote_name=remote_name)
        info = ensure_file_in_folder(token, info, folder_id)
        parents = info.get("parents") or []
        in_folder = folder_id in parents
        log(f"     verified in '{folder_label}': {in_folder} (id={info.get('id')})")
        uploaded.append(info)

    summary_path = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary_path:
        with open(summary_path, "a", encoding="utf-8") as f:
            f.write(
                f"\n---\n\n## Google Drive Upload\n\n"
                f"Saved to folder: [{folder_label}]({folder_url})\n\n"
            )
            for item in uploaded:
                link = item.get("webViewLink")
                name = item.get("name", "file")
                f.write(f"- [{name}]({link})\n" if link else f"- `{name}`\n")

    log(f"Google Drive upload complete: {folder_url}")
    out_path = os.environ.get("GITHUB_OUTPUT")
    if out_path:
        with open(out_path, "a", encoding="utf-8") as f:
            f.write(f"folder_url={folder_url}\n")
            f.write(f"folder_label={folder_label}\n")


if __name__ == "__main__":
    main()
