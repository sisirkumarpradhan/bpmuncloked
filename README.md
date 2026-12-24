# BPM Unlocked — Daily Faceless Shorts Automation

Automated cloud pipeline that generates **two** original **40–45 second** vertical shorts (`9:16`, 1080×1920) every day — at **2:00 PM IST (`08:30 UTC`)** and **5:30 PM IST (`12:00 UTC`)** — using GitHub Actions, renders them entirely in code (`blueprint-bpm` SaaS/BPMN diagrams), saves the **MP4 video and thumbnail** into daily Google Drive folders, and schedules them on YouTube:

- **2:00 PM IST run** → review email → auto-publishes **`Public` same day at 5:00 PM IST (`11:30 UTC`)**
- **5:30 PM IST run** → review email → auto-publishes **`Public` next day at 8:00 AM IST (`02:30 UTC`)**

Watch published Shorts on YouTube: **[youtube.com/@BPMUnlocked](https://www.youtube.com/@BPMUnlocked)**.

## Content Pillars (Auto-Rotated Daily)

Every daily run rotates across 5 pillars so the channel stays varied and avoids repeating topics logged in `automation/history.json`:

1. **BPM** — Business Process Management, governance, KPIs, bottlenecks, process mining, and automation ROI.
2. **AI** — Agentic workflows, AI copilots, GenAI in enterprise processes, and human-in-the-loop approvals.
3. **SAP Signavio** — Process Manager, Process Intelligence, Process Insights, Governance, Value Accelerators, and Joule/AI features.
4. **Process Modeling** — BPMN 2.0 best practices, gateways, pools & lanes, boundary events, subprocesses, DMN, and common mistakes.
5. **Latest News on BPM** — Recent announcements, product releases, and process-mining / AI workflow news grounded in live Google News RSS headlines.

## How it works

1. **Schedule (2× daily in IST):** Runs at **`08:30 UTC` (`2:00 PM IST`)** and **`12:00 UTC` (`5:30 PM IST`)** even when your PC is off (also supports manual **Run workflow** triggers with optional `slot`, `topic`, `pillar`, `style`, and `allow_3d` overrides).
2. **Topic, news & script generation:** Picks the next pillar and fresh topic (fetching real recent headlines for `bpm_news` / `signavio`), auto-selects the best matching style, and generates a **40–45 s** `script.json` (11–14 lines, ~105–122 words) + post metadata via the Gemini API (`gemini-3.5-flash-lite` with automatic retry backoff and model fallbacks).
3. **Voice, duration guard & word timings:** Picks a pillar-matched **Kokoro-82M** voice (`am_michael`, `am_puck`, `af_heart`, or `bm_george`), enforces the **40–45 s** window (auto-rewriting once if outside 38–47 s), and aligns word-level timestamps with **faster-whisper** (`small.en`).
4. **Animation, branding & Vision QA:** Generates `src/shots.js` with `@BPMUnlocked` watermark and opening pillar badge (`BPM`, `AI WORKFLOWS`, `SAP SIGNAVIO`, `BPMN 2.0`, `BPM NEWS`), validates with `node tools/capture.mjs check` (auto-repairing up to 3 times), runs a **Gemini Vision QA check** on `review/all.jpg` (auto-repairing once if defects are found, and downgrading YouTube visibility to `unlisted` if defects persist), mixes audio (`mix.py`), captures frames, and encodes with `ffmpeg`.
5. **Review window & scheduled auto-publish:** Uploads only the **`.mp4` video** and **`-thumbnail.jpg`** together inside a daily dated subfolder **`<Designated Folder> / YYYY-MM-DD /`** (prefixed `2pm_` or `530pm_` so both stay clearly ordered), uploads to **YouTube** (`@BPMUnlocked`, **`Others`** playlist) as `private` **scheduled for 5:00 PM IST (afternoon run) or next day 8:00 AM IST (evening run)** (`status.publishAt`), and opens a **GitHub Issue notification (emailed to you automatically)** with direct YouTube Studio, preview, Drive folder, and script links. *(If Vision QA flags a defect, it stays `unlisted` and is NOT scheduled.)* Also emails a failure alert Issue if a run ever breaks.

## Repository structure

```text
.
├── .github/workflows/
│   └── daily-video.yml          # Daily 2 PM & 5:30 PM IST schedule + manual Run workflow
├── automation/
│   ├── generate_video.py        # Pillar rotation, news RSS, Gemini generator, render runner
│   ├── upload_gdrive.py         # Pure-stdlib Google Drive OAuth2 uploader (video + thumbnail)
│   ├── get_gdrive_token.py      # One-time local helper to generate GDRIVE_REFRESH_TOKEN
│   ├── upload_youtube.py        # Pure-stdlib YouTube Data API v3 uploader (free, direct)
│   ├── get_youtube_token.py     # One-time local helper to generate YOUTUBE_REFRESH_TOKEN
│   ├── history.json             # Log of generated topics & pillars to avoid duplicates
│   └── README.md                # Detailed setup guide (GitHub, Gemini, Google Drive)
├── faceless-shorts-skill/       # Code-rendered video engine, scripts & 6 styles
├── bpmn-ai-short/               # Sample BPMN 2.0 explainer project (source files)
├── parcel-post-bank/            # Sample Tall Tale 3D project (source files)
└── .gitignore                   # Excludes out/, rendered media, caches, and archives
```

## Available video styles

| Style | Mode | Best for |
| --- | --- | --- |
| `blueprint-bpm` *(default)* | 2D SaaS | Graphical & structural diagrams: BPMN 2.0 pools/lanes, gateways, animated flows, KPI tiles, bar charts, architecture stacks, Before/After splits, XML panels & checklists (no cartoon avatars) |
| `inside-out` | 2D | Flat avatar explainer with x-ray cutaways |
| `stick-story` | 2D | Playbooks, checklists, and "what would you do if…" steps |
| `paper-atlas` | 2D | History and evolution of BPM, standards, and processes |
| `deep-dive` | 3D | Science/engineering-style 3D deep dives *(CPU software GL; slower)* |
| `night-file` | 3D | Outage mysteries and post-mortems *(CPU software GL; slower)* |
| `tall-tale` | 3D | Clever automation stories and loopholes *(CPU software GL; slower)* |

Auto mode defaults to the fast **2D styles** on CPU-only `ubuntu-latest` runners. Select a 3D style manually or enable `allow_3d` in **Run workflow** when you want 3D renders.

## Required GitHub Secrets

Configure under **Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey) |
| `GDRIVE_CLIENT_ID` | Google Cloud Desktop OAuth Client ID |
| `GDRIVE_CLIENT_SECRET` | Google Cloud Desktop OAuth Client Secret |
| `GDRIVE_REFRESH_TOKEN` | OAuth2 refresh token (`drive.file` scope) from `python automation/get_gdrive_token.py` |
| `GDRIVE_FOLDER_ID` | *(Optional)* Drive folder ID (defaults to `1kntMqPpi9QDvwSmXD7n3m-DybZ4dokdX` in `daily-video.yml` with daily `YYYY-MM-DD/` subfolders) |
| `GDRIVE_SCRIPTS_FILE_ID` | *(Optional)* Drive file ID or URL of a `.docx` Word file / Google Doc containing queued scripts (picks the next unused script daily, falls back to auto-topics when done) |
| `YOUTUBE_REFRESH_TOKEN` | *(Optional)* Enables free auto-posting to YouTube; generated via `python automation/get_youtube_token.py` (reuses `GDRIVE_CLIENT_ID` & `GDRIVE_CLIENT_SECRET`) |

### Optional repository variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Override the primary Gemini model |
| `GEMINI_FALLBACK_MODELS` | `gemini-3.8-flash,gemini-3.6-flash,gemini-3.5-flash,gemini-3-flash` | Comma-separated fallback models for `404`/`429`/`503` spikes |
| `YOUTUBE_PRIVACY` | `scheduled` | Default visibility (`scheduled` = private until 5 PM IST auto-publish, `public`, `unlisted`, `private`, or `skip`) |
| `YOUTUBE_PUBLISH_HOUR_IST` | `17` | Auto-publish hour in IST (`17` = 5:00 PM IST) |
| `YOUTUBE_PUBLISH_MINUTE_IST` | `0` | Auto-publish minute in IST |
| `YOUTUBE_CATEGORY_ID` | `27` | YouTube category ID (`27` = Education) |
| `YOUTUBE_PLAYLIST_NAME` | `Others` | Playlist name to add every uploaded Short to (matched case-insensitively, auto-created if missing) |
| `YOUTUBE_PLAYLIST_ID` | *(blank)* | Optional exact YouTube playlist ID (overrides `YOUTUBE_PLAYLIST_NAME`) |

## Running manually

1. Open **Actions → Daily Faceless Short (2 PM & 5:30 PM IST) → Run workflow**.
2. Optionally enter a custom `topic`, pick a `pillar`, choose a `style`, or enable `allow_3d`.
3. Once complete, open the **Summary** tab for the title, caption, hashtags, narration script, and direct links to the uploaded `.mp4` and `-thumbnail.jpg` in Google Drive.

## Notes

- **OAuth token lifetime:** If your Google Auth platform app stays in *Testing* mode, `GDRIVE_REFRESH_TOKEN` expires every **7 days** (re-run `python automation/get_gdrive_token.py` and update the secret). Publishing the app removes the 7-day expiry permanently; see [`automation/README.md`](automation/README.md) for setup details.
- **No media committed to Git:** Generated MP4s, WAVs, and review frames are excluded via `.gitignore`. Only `automation/history.json` is committed back by the workflow.

## Author

Maintained by **Sisir Kumar Pradhan** ([@sisirkumarpradhan](https://github.com/sisirkumarpradhan)).
