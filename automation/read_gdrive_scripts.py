#!/usr/bin/env python3
"""Read and parse queued video scripts from a Word (.docx) or Google Doc file on Google Drive.

Pure Python stdlib (zipfile + xml.etree.ElementTree — zero pip dependencies).

Environment variables:
  GDRIVE_CLIENT_ID
  GDRIVE_CLIENT_SECRET
  GDRIVE_REFRESH_TOKEN
  GDRIVE_SCRIPTS_FILE_ID   (bare Drive file ID OR full Google Drive / Docs URL)

Requires OAuth scope `drive.readonly` (or `drive`) to read manually uploaded files.
When configured with only `drive.file`, logs a clear hint and returns None gracefully.
"""

from __future__ import annotations

import datetime as dt
import hashlib
import io
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

TOKEN_URL = "https://oauth2.googleapis.com/token"
FILES_URL = "https://www.googleapis.com/drive/v3/files"
W_NS = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
GDOC_MIME = "application/vnd.google-apps.document"


def extract_file_id(raw: str) -> str:
    """Accept a bare Drive file ID, a /file/d/<ID>/ URL, a /document/d/<ID>/ URL, or ?id=<ID>."""
    val = (raw or "").strip()
    if not val:
        return ""
    for pat in (
        r"/document/d/([a-zA-Z0-9_-]+)",
        r"/file/d/([a-zA-Z0-9_-]+)",
        r"/d/([a-zA-Z0-9_-]+)",
        r"[?&]id=([a-zA-Z0-9_-]+)",
    ):
        m = re.search(pat, val)
        if m:
            return m.group(1)
    return val.strip("/")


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
    with urllib.request.urlopen(req, timeout=60) as resp:
        body = json.loads(resp.read().decode("utf-8"))
    return body["access_token"]


def extract_text_from_docx_bytes(raw_bytes: bytes) -> str:
    """Extract paragraph text from a .docx Word file using stdlib zipfile + ElementTree."""
    with zipfile.ZipFile(io.BytesIO(raw_bytes)) as zf:
        xml_bytes = zf.read("word/document.xml")
    root = ET.fromstring(xml_bytes)
    paragraphs: list[str] = []
    for p in root.iter(f"{W_NS}p"):
        runs = [t.text or "" for t in p.iter(f"{W_NS}t")]
        line = "".join(runs).strip()
        if line:
            paragraphs.append(line)
        else:
            # Preserve blank lines between paragraphs/sections
            if paragraphs and paragraphs[-1] != "":
                paragraphs.append("")
    return "\n".join(paragraphs).strip()


def parse_date_iso(raw: str) -> str:
    """Normalize common human date strings to YYYY-MM-DD, or '' if unrecognized."""
    s = (raw or "").strip()
    if not s:
        return ""
    s = re.sub(r"(\d+)(?:st|nd|rd|th)\b", r"\1", s, flags=re.I)
    s = re.sub(r"\s+", " ", s.replace(",", " ")).strip()
    for fmt in (
        "%Y-%m-%d",
        "%Y/%m/%d",
        "%d-%m-%Y",
        "%d/%m/%Y",
        "%d-%m-%y",
        "%d/%m/%y",
        "%d %b %Y",
        "%d %B %Y",
        "%b %d %Y",
        "%B %d %Y",
    ):
        try:
            return dt.datetime.strptime(s, fmt).strftime("%Y-%m-%d")
        except ValueError:
            continue
    return ""


def _extract_leading_date(line: str) -> tuple[str, str]:
    """Check if a line contains an explicit date marker; return (iso_date, remaining_text)."""
    m_kv = re.match(r"^date\s*[:\-]\s*(.+)$", line, flags=re.I)
    if m_kv:
        d = parse_date_iso(m_kv.group(1))
        if d:
            return d, ""
    m_hdr = re.match(
        r"^(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4}|\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]+\s+\d{4}|[A-Za-z]+\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4})\s*(?:[:\-|—]\s*(.*))?$",
        line,
        flags=re.I,
    )
    if m_hdr:
        d = parse_date_iso(m_hdr.group(1))
        if d:
            return d, (m_hdr.group(2) or "").strip()
    return "", line


def split_scripts(full_text: str) -> list[dict]:
    """Split a Word/Doc document into ordered script entries (supports date-wise headers!).

    Supports:
      - `---` or `===` separator lines between scripts (recommended)
      - Optional metadata lines at the top of each block: `Date:`, `Title:`, `Pillar:`, `Style:`, `Script:`
      - Date headings directly like `2026-12-24` or `24 Dec 2026: Title`
      - Fallback: blocks starting with `Script 1:` / `Day 1:` if no `---` separator is used
    """
    text = (full_text or "").replace("\r\n", "\n").replace("\r", "\n").strip()
    if not text:
        return []

    date_hdr_pat = (
        r"^\s*(?:date\s*[:\-]\s*)?"
        r"(?:\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4}|"
        r"\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+\d{4}|"
        r"(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4})"
    )

    if re.search(r"^\s*(?:-{3,}|={3,})\s*$", text, flags=re.M):
        raw_blocks = re.split(r"^\s*(?:-{3,}|={3,})\s*$", text, flags=re.M)
    elif re.search(date_hdr_pat, text, flags=re.I | re.M):
        raw_blocks = re.split(rf"(?={date_hdr_pat})", text, flags=re.I | re.M)
    elif re.search(r"^\s*(?:script|day|video)\s*#?\d+\s*[:\-]", text, flags=re.I | re.M):
        raw_blocks = re.split(r"(?=^\s*(?:script|day|video)\s*#?\d+\s*[:\-])", text, flags=re.I | re.M)
    else:
        raw_blocks = [text]

    entries: list[dict] = []
    for idx, block in enumerate(raw_blocks, start=1):
        b = block.strip()
        if not b:
            continue
        title = ""
        pillar = ""
        style = ""
        script_date = ""
        body_lines: list[str] = []
        in_script = False

        for line in b.splitlines():
            s = line.strip()
            if not s:
                if body_lines and body_lines[-1] != "":
                    body_lines.append("")
                continue
            if not in_script:
                iso_d, rem = _extract_leading_date(s)
                if iso_d and not script_date:
                    script_date = iso_d
                    if rem and not title:
                        title = rem
                    continue
                m_title = re.match(r"^(?:title|topic)\s*:\s*(.+)$", s, flags=re.I)
                m_pillar = re.match(r"^pillar\s*:\s*(.+)$", s, flags=re.I)
                m_style = re.match(r"^style\s*:\s*(.+)$", s, flags=re.I)
                m_script = re.match(r"^script\s*:\s*(.*)$", s, flags=re.I)
                m_hdr = re.match(r"^(?:script|day|video)\s*#?\d+\s*[:\-]\s*(.*)$", s, flags=re.I)
                if m_title:
                    title = m_title.group(1).strip()
                    continue
                if m_pillar:
                    pillar = m_pillar.group(1).strip().lower().replace(" ", "_")
                    continue
                if m_style:
                    style = m_style.group(1).strip().lower()
                    continue
                if m_script:
                    in_script = True
                    if m_script.group(1).strip():
                        body_lines.append(m_script.group(1).strip())
                    continue
                if m_hdr and not title:
                    title = m_hdr.group(1).strip()
                    continue
                in_script = True
            body_lines.append(s)

        script_text = "\n".join(body_lines).strip()
        if len(script_text.split()) < 15:
            continue
        norm_for_hash = re.sub(r"\s+", " ", f"{script_date}|{title}|{script_text}".lower()).strip()
        digest = hashlib.sha256(norm_for_hash.encode("utf-8")).hexdigest()[:16]
        entries.append(
            {
                "index": idx,
                "date": script_date,
                "hash": digest,
                "title": title,
                "pillar": pillar,
                "style": style,
                "script_text": script_text,
            }
        )
    return entries


def download_drive_scripts_text(token: str, file_id: str) -> tuple[str, str]:
    """Download a .docx, .txt, or native Google Doc from Google Drive and return (filename, text)."""
    meta_url = f"{FILES_URL}/{file_id}?supportsAllDrives=true&fields=id,name,mimeType"
    req = urllib.request.Request(meta_url, headers={"Authorization": f"Bearer {token}"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        meta = json.loads(resp.read().decode("utf-8"))

    name = meta.get("name") or file_id
    mime = meta.get("mimeType") or ""

    if mime == GDOC_MIME:
        dl_url = f"{FILES_URL}/{file_id}/export?mimeType=text/plain"
        dl_req = urllib.request.Request(dl_url, headers={"Authorization": f"Bearer {token}"})
        with urllib.request.urlopen(dl_req, timeout=60) as resp:
            return name, resp.read().decode("utf-8", errors="replace")

    dl_url = f"{FILES_URL}/{file_id}?alt=media&supportsAllDrives=true"
    dl_req = urllib.request.Request(dl_url, headers={"Authorization": f"Bearer {token}"})
    with urllib.request.urlopen(dl_req, timeout=60) as resp:
        raw = resp.read()

    if mime == DOCX_MIME or name.lower().endswith(".docx"):
        return name, extract_text_from_docx_bytes(raw)
    return name, raw.decode("utf-8", errors="replace")


def download_public_gdoc_text(file_id: str) -> tuple[str, str]:
    """Download a link-shared Google Doc as plain text without requiring drive.readonly OAuth scope."""
    url = f"https://docs.google.com/document/d/{file_id}/export?format=txt"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 BPMUnlockedBot/1.0"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        raw = resp.read()
    # Google redirects to an HTML login page if the Doc is NOT shared publicly
    ct = (resp.headers.get("Content-Type") or "").lower()
    if "text/html" in ct:
        raise PermissionError("Google Doc is not link-shared (returned HTML login page).")
    return f"gdoc-{file_id}", raw.decode("utf-8-sig", errors="replace")


def pick_next_script_from_gdrive(
    history: list[dict],
    target_date: str | None = None,
    logger=print,
) -> dict | None:
    """Pick today's date-matched script (preferred) or first unused undated script from GDRIVE_SCRIPTS_FILE_ID."""
    file_id = extract_file_id(os.environ.get("GDRIVE_SCRIPTS_FILE_ID", ""))
    if not file_id:
        return None

    today_iso = target_date or dt.datetime.now(dt.timezone(dt.timedelta(hours=5, minutes=30))).strftime("%Y-%m-%d")
    fname = ""
    text = ""

    # 1) Try authenticated Drive API download first (works for private Docs & .docx files if drive.readonly is granted)
    client_id = os.environ.get("GDRIVE_CLIENT_ID", "").strip()
    client_secret = os.environ.get("GDRIVE_CLIENT_SECRET", "").strip()
    refresh_token = os.environ.get("GDRIVE_REFRESH_TOKEN", "").strip()
    if client_id and client_secret and refresh_token:
        try:
            token = get_access_token(client_id, client_secret, refresh_token)
            fname, text = download_drive_scripts_text(token, file_id)
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf-8", errors="replace")
            logger(f"[scripts] Authenticated Drive read failed (HTTP {exc.code}); trying link-shared Google Doc export...")
        except Exception as exc:
            logger(f"[scripts] Authenticated Drive read failed ({exc}); trying link-shared Google Doc export...")

    # 2) Fallback: public link-shared Google Docs plain-text export (no extra OAuth scope required!)
    if not text:
        try:
            fname, text = download_public_gdoc_text(file_id)
        except Exception as exc:
            logger(
                f"[scripts] Could not read scripts doc ({exc}). "
                "Either set the Google Doc to 'Anyone with the link can view' OR re-run "
                "`python automation/get_gdrive_token.py` once (drive.readonly scope) and update GDRIVE_REFRESH_TOKEN. "
                "Falling back to auto mode."
            )
            return None

    entries = split_scripts(text)
    if not entries:
        logger(f"[scripts] File '{fname}' had no scripts (>= 15 words each); falling back to auto mode.")
        return None

    used_hashes = {str(h.get("source_script_hash") or "") for h in history if h.get("source_script_hash")}

    # Priority 1: exact date match for today (IST)
    for entry in entries:
        if entry.get("date") == today_iso and entry["hash"] not in used_hashes:
            entry["source_file"] = fname
            logger(
                f"[scripts] Picked DATE-MATCHED script for {today_iso} "
                f"(#{entry['index']}/{len(entries)} from '{fname}', title='{entry['title'] or 'auto'}')."
            )
            return entry

    # Priority 2: first unused undated script
    for entry in entries:
        if not entry.get("date") and entry["hash"] not in used_hashes:
            entry["source_file"] = fname
            logger(
                f"[scripts] No unused script dated {today_iso}; picked undated script "
                f"#{entry['index']}/{len(entries)} from '{fname}' (title='{entry['title'] or 'auto'}')."
            )
            return entry

    logger(
        f"[scripts] No unused script matching {today_iso} (or undated) in '{fname}' "
        f"({len(entries)} total entries) — falling back to auto mode."
    )
    return None


if __name__ == "__main__":
    import sys

    if len(sys.argv) < 2:
        raise SystemExit("Usage: python automation/read_gdrive_scripts.py <local_file.docx|txt>")
    p = Path(sys.argv[1])
    raw = p.read_bytes()
    content = extract_text_from_docx_bytes(raw) if p.suffix.lower() == ".docx" else raw.decode("utf-8", errors="replace")
    parsed = split_scripts(content)
    print(f"Found {len(parsed)} script(s):")
    for e in parsed:
        print(f"  #{e['index']} [{e['hash']}] title={e['title']!r} pillar={e['pillar']!r} words={len(e['script_text'].split())}")
