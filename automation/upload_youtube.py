#!/usr/bin/env python3
"""Upload a generated Faceless Short MP4 directly to YouTube via Data API v3 (pure Python stdlib).

Reuses the same Google Cloud Desktop OAuth client as Google Drive (falls back to
GDRIVE_CLIENT_ID / GDRIVE_CLIENT_SECRET when YOUTUBE_CLIENT_ID / YOUTUBE_CLIENT_SECRET
are not explicitly set).

Required environment variable (GitHub Secret):
  YOUTUBE_REFRESH_TOKEN    (from `python automation/get_youtube_token.py`)

Optional environment variables:
  YOUTUBE_CLIENT_ID        (defaults to GDRIVE_CLIENT_ID)
  YOUTUBE_CLIENT_SECRET    (defaults to GDRIVE_CLIENT_SECRET)
  YOUTUBE_PRIVACY          ("public" | "unlisted" | "private" | "skip", default: "public")
  YOUTUBE_CATEGORY_ID      (default: "27" = Education)

CLI args:
  python3 automation/upload_youtube.py <project_dir>
"""

from __future__ import annotations

import datetime as dt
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
VIDEO_UPLOAD_URL = "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status"
THUMB_UPLOAD_URL = "https://www.googleapis.com/upload/youtube/v3/thumbnails/set"
PLAYLISTS_URL = "https://www.googleapis.com/youtube/v3/playlists"
PLAYLIST_ITEMS_URL = "https://www.googleapis.com/youtube/v3/playlistItems"


def log(msg: str) -> None:
    print(f"[youtube] {msg}", flush=True)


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
        raise RuntimeError(f"Failed to refresh YouTube OAuth token (HTTP {exc.code}): {detail}") from exc
    token = body.get("access_token")
    if not token:
        raise RuntimeError(f"No access_token in YouTube OAuth response: {body}")
    return token


def clean_tags(raw_tags: list[str], max_total_chars: int = 450) -> list[str]:
    tags: list[str] = []
    seen: set[str] = set()
    used = 0
    for item in raw_tags:
        tag = re.sub(r"^#+", "", str(item).strip())
        tag = re.sub(r"[<>]", "", tag).strip()
        if not tag or tag.lower() in seen:
            continue
        if len(tag) > 80:
            continue
        if used + len(tag) + 1 > max_total_chars:
            break
        seen.add(tag.lower())
        tags.append(tag)
        used += len(tag) + 1
    return tags


def set_output(key: str, value: str) -> None:
    out_path = os.environ.get("GITHUB_OUTPUT")
    if not out_path:
        return
    clean = str(value).replace("\r", " ").replace("\n", " ").strip()
    with open(out_path, "a", encoding="utf-8") as f:
        f.write(f"{key}={clean}\n")


def compute_publish_at(
    hour_ist: int = 17,
    minute_ist: int = 0,
    *,
    force_next_day: bool = False,
) -> tuple[str, str]:
    """Return (UTC ISO-8601 timestamp ending in 'Z', human-readable IST string)."""
    ist = dt.timezone(dt.timedelta(hours=5, minutes=30))
    now_ist = dt.datetime.now(ist)
    target_ist = now_ist.replace(hour=hour_ist, minute=minute_ist, second=0, microsecond=0)
    if force_next_day or now_ist >= target_ist - dt.timedelta(minutes=10):
        target_ist += dt.timedelta(days=1)
    target_utc = target_ist.astimezone(dt.timezone.utc)
    label = target_ist.strftime("%Y-%m-%d %I:%M %p IST")
    return target_utc.strftime("%Y-%m-%dT%H:%M:%SZ"), label


def resolve_publish_slot(slot: str, default_hour: int = 17, default_minute: int = 0) -> tuple[int, int, bool, str]:
    """Return (hour_ist, minute_ist, force_next_day, slot_name).

    Slots:
      - 'afternoon': same day 5:00 PM IST (falls to next day only if already past 4:50 PM IST)
      - 'evening':   next day 8:00 AM IST
      - 'auto':      afternoon (5:00 PM IST) before 4:50 PM IST, else evening (next day 8:00 AM IST)
    """
    s = (slot or "auto").strip().lower()
    if s in {"evening", "evening_530pm", "530pm", "8am"}:
        return 8, 0, True, "evening"
    if s in {"afternoon", "afternoon_2pm", "2pm", "5pm"}:
        return default_hour, default_minute, False, "afternoon"
    ist = dt.timezone(dt.timedelta(hours=5, minutes=30))
    now_ist = dt.datetime.now(ist)
    cutoff = now_ist.replace(hour=default_hour, minute=default_minute, second=0, microsecond=0) - dt.timedelta(minutes=10)
    if now_ist >= cutoff:
        return 8, 0, True, "evening"
    return default_hour, default_minute, False, "afternoon"


def build_metadata(
    meta: dict,
    privacy: str,
    category_id: str,
    publish_at_utc: str | None = None,
) -> dict:
    raw_title = (meta.get("title") or meta.get("slug") or "BPM Unlocked Short").replace("*", "").strip()
    title = raw_title[:100].strip()

    caption = (meta.get("caption") or "").strip()
    hashtags_list = meta.get("hashtags") or ["#BPM", "#BPMN", "#AIAutomation", "#Shorts"]
    hashtags_str = " ".join(t if str(t).startswith("#") else f"#{t}" for t in hashtags_list)

    desc_parts = [p for p in (caption, hashtags_str) if p]
    description = "\n\n".join(desc_parts)
    if "#shorts" not in description.lower():
        description = (description + "\n\n#shorts").strip()
    description = description[:4900]

    tags = clean_tags(list(hashtags_list) + ["BPM", "BPMN", "SAP Signavio", "shorts"])

    status: dict = {
        "privacyStatus": privacy,
        "selfDeclaredMadeForKids": False,
        "embeddable": True,
        "license": "youtube",
    }
    if publish_at_utc and privacy == "private":
        status["publishAt"] = publish_at_utc

    return {
        "snippet": {
            "title": title,
            "description": description,
            "tags": tags,
            "categoryId": category_id,
            "defaultLanguage": "en",
            "defaultAudioLanguage": "en",
        },
        "status": status,
    }


def upload_video_resumable(token: str, video_path: Path, body: dict) -> dict:
    size = video_path.stat().st_size
    payload = json.dumps(body).encode("utf-8")

    init_req = urllib.request.Request(
        VIDEO_UPLOAD_URL,
        data=payload,
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json; charset=UTF-8",
            "X-Upload-Content-Type": "video/mp4",
            "X-Upload-Content-Length": str(size),
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(init_req, timeout=60) as resp:
            session_url = resp.headers.get("Location")
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"YouTube upload init failed (HTTP {exc.code}): {detail}") from exc

    if not session_url:
        raise RuntimeError("YouTube did not return a resumable upload Location header.")

    content = video_path.read_bytes()
    put_req = urllib.request.Request(
        session_url,
        data=content,
        headers={
            "Content-Type": "video/mp4",
            "Content-Length": str(size),
        },
        method="PUT",
    )
    try:
        with urllib.request.urlopen(put_req, timeout=600) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"YouTube upload PUT failed (HTTP {exc.code}): {detail}") from exc


def upload_thumbnail_best_effort(token: str, video_id: str, cover_path: Path) -> bool:
    if not cover_path.exists():
        return False
    mime_type = mimetypes.guess_type(cover_path.name)[0] or "image/jpeg"
    url = f"{THUMB_UPLOAD_URL}?videoId={urllib.parse.quote(video_id)}&uploadType=media"
    content = cover_path.read_bytes()
    req = urllib.request.Request(
        url,
        data=content,
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": mime_type,
            "Content-Length": str(len(content)),
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            resp.read()
        log("Custom thumbnail uploaded.")
        return True
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        log(f"Warning: could not set custom thumbnail (HTTP {exc.code}): {detail[:300]}")
        return False


def _yt_api_json(url: str, token: str, *, method: str = "GET", payload: dict | None = None) -> dict:
    headers = {"Authorization": f"Bearer {token}"}
    data = None
    if payload is not None:
        headers["Content-Type"] = "application/json; charset=UTF-8"
        data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read().decode("utf-8"))


def find_or_create_playlist(token: str, playlist_name: str, playlist_id: str = "") -> tuple[str, str]:
    """Return (playlist_id, playlist_title). Reuses exact ID if given, else matches title case-insensitively."""
    if playlist_id.strip():
        return playlist_id.strip(), playlist_name or playlist_id.strip()

    target = playlist_name.strip().lower()
    page_token = ""
    while True:
        params = {"part": "snippet", "mine": "true", "maxResults": "50"}
        if page_token:
            params["pageToken"] = page_token
        res = _yt_api_json(f"{PLAYLISTS_URL}?{urllib.parse.urlencode(params)}", token)
        for item in res.get("items") or []:
            title = ((item.get("snippet") or {}).get("title") or "").strip()
            if title.lower() == target:
                return item["id"], title
        page_token = res.get("nextPageToken") or ""
        if not page_token:
            break

    created = _yt_api_json(
        f"{PLAYLISTS_URL}?part=snippet,status",
        token,
        method="POST",
        payload={
            "snippet": {
                "title": playlist_name.strip(),
                "description": f"BPM Unlocked Shorts — {playlist_name.strip()}",
            },
            "status": {"privacyStatus": "public"},
        },
    )
    return created["id"], playlist_name.strip()


def add_video_to_playlist_best_effort(
    token: str,
    video_id: str,
    playlist_name: str,
    playlist_id: str = "",
) -> tuple[bool, str]:
    """Add uploaded video to the target YouTube playlist without failing the upload if scope is missing."""
    if not playlist_name.strip() and not playlist_id.strip():
        return False, ""
    try:
        pid, ptitle = find_or_create_playlist(token, playlist_name, playlist_id)
        _yt_api_json(
            f"{PLAYLIST_ITEMS_URL}?part=snippet",
            token,
            method="POST",
            payload={
                "snippet": {
                    "playlistId": pid,
                    "resourceId": {
                        "kind": "youtube#video",
                        "videoId": video_id,
                    },
                }
            },
        )
        log(f"Added video to YouTube playlist '{ptitle}' ({pid}).")
        return True, ptitle
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        if exc.code == 403 and "insufficient" in detail.lower():
            log(
                "Warning: YOUTUBE_REFRESH_TOKEN does not have playlist permission yet. "
                "Re-run `python automation/get_youtube_token.py` once (now uses youtube.force-ssl scope) "
                "and update YOUTUBE_REFRESH_TOKEN in GitHub Secrets."
            )
        else:
            log(f"Warning: could not add video to playlist '{playlist_name}' (HTTP {exc.code}): {detail[:300]}")
        return False, playlist_name
    except Exception as exc:
        log(f"Warning: playlist assignment failed for '{playlist_name}': {exc}")
        return False, playlist_name


def main() -> None:
    if len(sys.argv) < 2:
        raise SystemExit("Usage: upload_youtube.py <project_dir>")

    privacy = os.environ.get("YOUTUBE_PRIVACY", "scheduled").strip().lower() or "scheduled"
    if privacy == "skip":
        log("Skipping YouTube upload (YOUTUBE_PRIVACY=skip).")
        return
    if privacy not in {"scheduled", "public", "unlisted", "private"}:
        log(f"Unknown YOUTUBE_PRIVACY='{privacy}', defaulting to 'scheduled'.")
        privacy = "scheduled"

    publish_hour = int(os.environ.get("YOUTUBE_PUBLISH_HOUR_IST", "17") or "17")
    publish_minute = int(os.environ.get("YOUTUBE_PUBLISH_MINUTE_IST", "0") or "0")
    publish_slot = os.environ.get("YOUTUBE_SLOT", "auto").strip().lower() or "auto"

    client_id = (
        os.environ.get("YOUTUBE_CLIENT_ID", "").strip()
        or os.environ.get("GDRIVE_CLIENT_ID", "").strip()
    )
    client_secret = (
        os.environ.get("YOUTUBE_CLIENT_SECRET", "").strip()
        or os.environ.get("GDRIVE_CLIENT_SECRET", "").strip()
    )
    refresh_token = os.environ.get("YOUTUBE_REFRESH_TOKEN", "").strip()
    category_id = os.environ.get("YOUTUBE_CATEGORY_ID", "27").strip() or "27"
    playlist_name = os.environ.get("YOUTUBE_PLAYLIST_NAME", "Others").strip()
    playlist_id = os.environ.get("YOUTUBE_PLAYLIST_ID", "").strip()

    missing = [
        name
        for name, val in (
            ("YOUTUBE_CLIENT_ID (or GDRIVE_CLIENT_ID)", client_id),
            ("YOUTUBE_CLIENT_SECRET (or GDRIVE_CLIENT_SECRET)", client_secret),
            ("YOUTUBE_REFRESH_TOKEN", refresh_token),
        )
        if not val
    ]
    if missing:
        log(f"Skipping YouTube upload — missing secret(s): {', '.join(missing)}")
        return

    proj = Path(sys.argv[1]).resolve()
    meta_path = proj / "meta.json"
    if not meta_path.exists():
        raise RuntimeError(f"meta.json not found in {proj}")
    meta = json.loads(meta_path.read_text(encoding="utf-8"))

    # Safety gate: if Vision QA flagged serious defects, hold back from auto/public posting
    qa = meta.get("qa") or {}
    qa_downgraded = False
    publish_at_utc: str | None = None
    publish_at_label = ""

    if privacy in {"scheduled", "public"} and qa.get("pass") is False:
        log(
            f"Vision QA failed (score={qa.get('score')}): {qa.get('summary')} "
            "— downgrading YouTube visibility to 'unlisted' (not scheduled for 5 PM) for manual review."
        )
        privacy = "unlisted"
        qa_downgraded = True
    elif privacy == "scheduled":
        h_ist, m_ist, force_next, slot_name = resolve_publish_slot(publish_slot, publish_hour, publish_minute)
        publish_at_utc, publish_at_label = compute_publish_at(h_ist, m_ist, force_next_day=force_next)
        log(f"Resolved publish slot '{slot_name}' -> {publish_at_label} ({publish_at_utc})")
        privacy = "private"  # Required by YouTube Data API v3 when status.publishAt is set

    video_rel = meta.get("video_file") or ""
    video_path = proj / video_rel if video_rel else next(iter(sorted((proj / "renders").glob("*.mp4"))), Path())
    if not video_path.exists():
        raise RuntimeError(f"MP4 video file not found under {proj / 'renders'}")
    cover_path = proj / (meta.get("cover_file") or "renders/cover.jpg")

    body = build_metadata(meta, privacy=privacy, category_id=category_id, publish_at_utc=publish_at_utc)
    sched_note = f" scheduled for {publish_at_label}" if publish_at_label else ""
    log(
        f"Uploading '{body['snippet']['title']}' ({video_path.stat().st_size / (1024 * 1024):.2f} MB) "
        f"to YouTube as '{privacy}'{sched_note} (category {category_id})..."
    )

    token = get_access_token(client_id, client_secret, refresh_token)
    result = upload_video_resumable(token, video_path, body)
    video_id = result.get("id")
    if not video_id:
        raise RuntimeError(f"YouTube upload returned no video id: {result}")

    actual_privacy = (result.get("status") or {}).get("privacyStatus", privacy)
    shorts_url = f"https://youtube.com/shorts/{video_id}"
    watch_url = f"https://www.youtube.com/watch?v={video_id}"
    studio_url = f"https://studio.youtube.com/video/{video_id}/edit"
    log(f"YouTube upload complete! id={video_id} | visibility={actual_privacy}{sched_note} | {shorts_url}")

    thumb_ok = upload_thumbnail_best_effort(token, video_id, cover_path)
    playlist_ok, playlist_label = add_video_to_playlist_best_effort(
        token, video_id, playlist_name=playlist_name, playlist_id=playlist_id
    )

    set_output("video_id", video_id)
    set_output("shorts_url", shorts_url)
    set_output("watch_url", watch_url)
    set_output("studio_url", studio_url)
    set_output("visibility", actual_privacy)
    set_output("publish_at_ist", publish_at_label)
    set_output("qa_downgraded", "true" if qa_downgraded else "false")
    set_output("playlist_added", "true" if playlist_ok else "false")
    set_output("playlist_name", playlist_label)

    summary_path = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary_path:
        sched_line = f"- **Scheduled publish:** `{publish_at_label}` *(review/cancel in YouTube Studio before then)*\n" if publish_at_label else ""
        pl_line = (
            f"- **Playlist:** `{playlist_label}`\n"
            if playlist_ok
            else f"- **Playlist:** Not added yet *(re-run `get_youtube_token.py` once if missing playlist scope)*\n"
            if playlist_label
            else ""
        )
        with open(summary_path, "a", encoding="utf-8") as f:
            f.write(
                f"\n---\n\n## YouTube Upload\n\n"
                f"- **Title:** {body['snippet']['title']}\n"
                f"- **Visibility:** `{actual_privacy}`"
                f"{' *(downgraded from scheduled/public by Vision QA)*' if qa_downgraded else ''}\n"
                f"{sched_line}"
                f"{pl_line}"
                f"- **YouTube Studio (review/cancel):** {studio_url}\n"
                f"- **Shorts link:** {shorts_url}\n"
                f"- **Watch link:** {watch_url}\n"
                f"- **Thumbnail set:** {'Yes' if thumb_ok else 'Skipped / unavailable'}\n"
            )


if __name__ == "__main__":
    main()
