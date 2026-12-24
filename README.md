# BPM Unlocked — Daily Faceless Shorts Automation

Automated cloud pipeline that generates **two** original **40–45 second** vertical shorts (`9:16`, 1080×1920) every day using GitHub Actions, renders them entirely in code (`blueprint-bpm` SaaS/BPMN graphical motion style), saves only the **MP4 video and thumbnail** into daily Google Drive folders, and schedules them automatically on YouTube:

| Run (IST) | Cron (UTC) | Review Notification | YouTube Auto-Publish (`Public`) |
| --- | --- | --- | --- |
| **2:00 PM IST** | `30 8 * * *` | Email via GitHub Issue (`~2:05 PM IST`) | **Same day 5:00 PM IST** (`11:30 UTC`) |
| **5:30 PM IST** | `0 12 * * *` | Email via GitHub Issue (`~5:35 PM IST`) | **Next day 8:00 AM IST** (`02:30 UTC`) |

Watch published Shorts on YouTube: **[youtube.com/@BPMUnlocked](https://www.youtube.com/@BPMUnlocked)**.

## Content Pillars (Auto-Rotated)

When no date-matched script is found in the Google Doc queue, each run rotates across 5 pillars and skips topics recorded in `automation/history.json`:

1. **BPM** — Business Process Management, governance, KPIs, bottlenecks, process mining, and automation ROI.
2. **AI** — Agentic workflows, AI copilots, GenAI in enterprise processes, and human-in-the-loop approvals.
3. **SAP Signavio** — Process Manager, Process Intelligence, Process Insights, Governance, Value Accelerators, and Joule/AI features.
4. **Process Modeling** — BPMN 2.0 best practices, gateways, pools & lanes, boundary events, subprocesses, DMN, and common mistakes.
5. **Latest News on BPM** — Recent announcements, product releases, and process-mining / AI workflow news grounded in live Google News RSS headlines.

## How it works

1. **Schedule (2× daily in IST):** Runs at **`08:30 UTC` (`2:00 PM IST`)** and **`12:00 UTC` (`5:30 PM IST`)** even when your PC is off (also supports manual **Run workflow** triggers with `slot`, `topic`, `pillar`, `style`, `allow_3d`, and `youtube_privacy` overrides).
2. **Script source (Google Doc first, auto fallback):** Checks the configured date-wise Google Doc / Word (`.docx`) file first — matching today's IST date (`YYYY-MM-DD`, skipping used script hashes in `automation/history.json`). Preserves user-supplied narration word-for-word, or falls back to Gemini topic/news generation when no unused script matches.
3. **Voice, duration guard & word timings:** Picks a pillar-matched **Kokoro-82M** voice (`am_michael`, `am_puck`, `af_heart`, or `bm_george`), enforces **40–45 s** on auto-generated scripts (auto-rewriting once if outside 38–47 s), and aligns word-level timestamps with **faster-whisper** (`small.en`).
4. **Animation, branding & Vision QA:** Generates `src/shots.js` in the flagship **`blueprint-bpm`** style (BPMN 2.0 pools/lanes, gateways, animated flows/tokens, KPI cards, bar charts, architecture stacks, Before/After splits, XML panels, checklists — zero cartoon avatars) with `@BPMUnlocked` watermark and opening pillar badge. Validates with `node tools/capture.mjs check` (up to 3 auto-repairs), runs **Gemini Vision QA** on `review/all.jpg` (1 auto-repair pass; downgrades YouTube visibility to `unlisted` if defects remain), mixes audio (`mix.py`), captures frames, and encodes with `ffmpeg`.
5. **Google Drive organization:** Uploads **only** the `.mp4` video and `- Thumbnail.jpg` named cleanly after the **video title** inside a daily subfolder **`<Designated Folder> / YYYY-MM-DD /`** (no `.zip`, no extra metadata files), verifying both files reside inside that folder.
6. **YouTube scheduling & review email:** Uploads the Short to **YouTube** (`@BPMUnlocked`, **`Others`** playlist) as `private` with YouTube's native `status.publishAt` (**5:00 PM IST** or **next day 8:00 AM IST**), and opens a **GitHub Issue mentioning the repo owner** (triggering an email alert) with YouTube Studio review/cancel, preview, Drive folder, playlist, and script links. Also opens a `[FAILED]` alert Issue if a run ever breaks.

## Repository structure

```text
.
├── .github/workflows/
│   └── daily-video.yml          # 2x daily IST schedule + manual Run workflow + email Issues
├── automation/
│   ├── generate_video.py        # Script queue hook, pillar rotation, news RSS, Gemini & Vision QA
│   ├── read_gdrive_scripts.py   # Date-wise Google Doc / .docx script parser (pure stdlib)
│   ├── upload_gdrive.py         # Google Drive OAuth2 uploader (daily YYYY-MM-DD/ folders)
│   ├── get_gdrive_token.py      # One-time local helper to generate GDRIVE_REFRESH_TOKEN
│   ├── upload_youtube.py        # YouTube Data API v3 uploader + publishAt + playlist assignment
│   ├── get_youtube_token.py     # One-time local helper to generate YOUTUBE_REFRESH_TOKEN
│   ├── history.json             # Log of generated topics, pillars & used script hashes
│   └── README.md                # Setup guide (GitHub Secrets, Google Drive, YouTube, Doc queue)
├── faceless-shorts-skill/       # Code-rendered video engine, scripts & styles (incl. blueprint-bpm)
├── bpmn-ai-short/               # Sample BPMN 2.0 explainer project (source files)
├── parcel-post-bank/            # Sample Tall Tale 3D project (source files)
└── .gitignore                   # Excludes out/, rendered media, caches, and archives
```

## Available video styles

| Style | Mode | Best for |
| --- | --- | --- |
| `blueprint-bpm` *(default)* | 2D SaaS | Graphical & structural diagrams: BPMN 2.0 pools/lanes, gateways, animated flows, KPI tiles, bar charts, architecture stacks, Before/After splits, XML panels & checklists |
| `inside-out` | 2D | Flat avatar explainer with x-ray cutaways |
| `stick-story` | 2D | Playbooks, checklists, and "what would you do if…" steps |
| `paper-atlas` | 2D | History and evolution of BPM, standards, and processes |
| `deep-dive` | 3D | Science/engineering-style 3D deep dives *(CPU software GL; slower)* |
| `night-file` | 3D | Outage mysteries and post-mortems *(CPU software GL; slower)* |
| `tall-tale` | 3D | Clever automation stories and loopholes *(CPU software GL; slower)* |

## Configuration (Privacy-Safe)

Never commit API keys, OAuth tokens, client secrets, or private credentials to Git. Configure them under **Settings → Secrets and variables → Actions**:

### Repository Secrets
| Secret | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey) |
| `GDRIVE_CLIENT_ID` | Google Cloud Desktop OAuth Client ID |
| `GDRIVE_CLIENT_SECRET` | Google Cloud Desktop OAuth Client Secret |
| `GDRIVE_REFRESH_TOKEN` | Google Drive OAuth2 refresh token (`drive` scope) from `python automation/get_gdrive_token.py` |
| `YOUTUBE_REFRESH_TOKEN` | YouTube OAuth2 refresh token (`youtube.force-ssl` scope) from `python automation/get_youtube_token.py` |
| `GDRIVE_FOLDER_ID` | *(Optional)* Override designated Google Drive parent folder ID |
| `GDRIVE_SCRIPTS_FILE_ID` | *(Optional)* Override Google Doc / `.docx` scripts file ID |

### Optional Repository Variables
| Variable | Default | Purpose |
| --- | --- | --- |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Primary Gemini model |
| `GEMINI_FALLBACK_MODELS` | `gemini-3.8-flash,gemini-3.6-flash,gemini-3.5-flash,gemini-3-flash` | Fallback models for `404`/`429`/`503` spikes |
| `YOUTUBE_PRIVACY` | `scheduled` | `scheduled` (`5 PM IST` / `next day 8 AM IST`), `public`, `unlisted`, `private`, or `skip` |
| `YOUTUBE_PUBLISH_HOUR_IST` | `17` | Afternoon slot publish hour (IST) |
| `YOUTUBE_PUBLISH_MINUTE_IST` | `0` | Afternoon slot publish minute (IST) |
| `YOUTUBE_CATEGORY_ID` | `27` | YouTube category ID (`27` = Education) |
| `YOUTUBE_PLAYLIST_NAME` | `Others` | Target playlist name (auto-created if missing) |
| `YOUTUBE_PLAYLIST_ID` | *(blank)* | Optional exact playlist ID (overrides name) |

## Running manually

1. Open **Actions → Daily Faceless Short (2 PM & 5:30 PM IST) → Run workflow**.
2. Optionally choose `slot` (`auto` | `afternoon` | `evening`), `topic`, `pillar`, `style`, `allow_3d`, or `youtube_privacy`.
3. Once complete, check your email (GitHub Issue) or the run **Summary** for the review links, Drive folder, playlist status, and full script.

## Privacy & Security Notes

- **No secrets or media in Git:** All tokens/keys stay encrypted in GitHub Secrets; generated MP4s, WAVs, and review frames are excluded via `.gitignore`.
- **Keep the repo private:** Personal Drive folder/Doc references stay inside a private repository and should never be posted publicly.
- **OAuth token lifetime:** In Google Auth platform *Testing* mode, refresh tokens expire every **7 days** — publishing the app removes that expiry permanently (see [`automation/README.md`](automation/README.md)).

## Author

Maintained by **Sisir Kumar Pradhan** ([@sisirkumarpradhan](https://github.com/sisirkumarpradhan)).

Watch Shorts on YouTube: **[youtube.com/@BPMUnlocked](https://www.youtube.com/@BPMUnlocked)**.
