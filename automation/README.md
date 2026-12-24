# Automation Setup Guide (`BPM Unlocked`)

Reference guide for configuring and maintaining the **2× daily** GitHub Actions pipeline (**2:00 PM IST → 5:00 PM IST publish** and **5:30 PM IST → next day 8:00 AM IST publish**).

> **Privacy rule:** Never commit API keys, client secrets, refresh tokens, or private document/folder IDs into public files or chat. Store credentials strictly in **GitHub Repository Secrets**.

## Scripts overview
- `generate_video.py` — Checks the date-wise Google Doc script queue first, otherwise rotates across the 5 content pillars (**BPM, AI, SAP Signavio, Process modeling, Latest BPM news**), selects pillar-matched Kokoro voices, enforces **40–45 s** length, renders **`blueprint-bpm`** diagrams, and runs **Gemini Vision QA** before upload.
- `read_gdrive_scripts.py` — Parses daily date-matched scripts from a Google Doc or `.docx` Word file (pure Python stdlib, zero pip packages).
- `upload_gdrive.py` — Uploads only `<date>_<slot>_<slug>.mp4` and `<date>_<slot>_<slug>-thumbnail.jpg` into `<Designated Folder> / YYYY-MM-DD /` and verifies parent placement.
- `upload_youtube.py` — Uploads to YouTube via Data API v3 with native `status.publishAt` scheduling (`5:00 PM IST` / `next day 8:00 AM IST`), best-effort thumbnail, and playlist assignment (`Others`).
- `get_gdrive_token.py` / `get_youtube_token.py` — One-time local helpers to mint OAuth2 refresh tokens on your PC.
- `history.json` — Tracks generated topics, pillars, and used Google Doc script hashes so nothing repeats.

## 1. Google Cloud OAuth setup (Drive + YouTube)
1. Open [Google Cloud Console](https://console.cloud.google.com/) and enable:
   - **Google Drive API**
   - **YouTube Data API v3**
2. Under **Google Auth platform → Clients**, create an **OAuth client ID** of type **Desktop app** and save the Client ID and Client Secret in GitHub Secrets (`GDRIVE_CLIENT_ID`, `GDRIVE_CLIENT_SECRET`).
3. Mint both refresh tokens locally (do not paste them into commits or chat):
   ```powershell
   python automation/get_gdrive_token.py     # scope: drive  -> save as GDRIVE_REFRESH_TOKEN
   python automation/get_youtube_token.py    # scope: youtube.force-ssl -> save as YOUTUBE_REFRESH_TOKEN
   ```
4. **Optional (stop 7-day token expiry forever):** Under **Google Auth platform → Branding / Audience**, add a free GitHub Pages Home & Privacy Policy URL and click **Publish app** (no Google verification required for single-user personal use), then re-run both token helpers once.

## 2. GitHub Secrets
Add these under **Settings → Secrets and variables → Actions → New repository secret**:
- `GEMINI_API_KEY` (from [Google AI Studio](https://aistudio.google.com/apikey))
- `GDRIVE_CLIENT_ID`
- `GDRIVE_CLIENT_SECRET`
- `GDRIVE_REFRESH_TOKEN`
- `YOUTUBE_REFRESH_TOKEN`
- *(Optional)* `GDRIVE_FOLDER_ID`, `GDRIVE_SCRIPTS_FILE_ID`

## 3. Daily Google Doc / Word script format
Separate each day's script with **`---`** (date formats supported: `YYYY-MM-DD`, `DD-MM-YYYY`, `DD/MM/YYYY`, `24 Dec 2026`, `Dec 24, 2026`):

```text
Date: 2026-12-24
Title: Your Short Title
Pillar: signavio
Style: blueprint-bpm
Script:
Your exact spoken script here (about 105-122 words for 40-45 seconds).
```

- At **2:00 PM IST**, picks the 1st unused script dated today (IST).
- At **5:30 PM IST**, picks the 2nd unused script dated today (IST), or falls back to an undated script / auto-generated topic.
- User-supplied scripts are preserved word-for-word (automatic duration rewriting is skipped).

## 4. Email notifications & safety checks
- Turn on **Watch → All Activity** on your GitHub repository so GitHub emails you when the workflow opens:
  - `[Review before <time>] <Title>` (with YouTube Studio review/cancel, preview, Drive folder, and playlist links)
  - `[QA Hold - Unlisted] <Title>` (when Gemini Vision QA flags a defect and cancels auto-publishing)
  - `[FAILED] Daily Faceless Short (<date>)` (if a run fails)
- Note: GitHub Actions scheduled crons can start a few minutes after the configured UTC minute during peak load.
