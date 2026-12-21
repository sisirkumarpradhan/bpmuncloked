# Daily Remote Video Automation (GitHub Actions)

This setup generates one original **BPM / BPMN / AI workflow** vertical short every day at **2:00 PM IST (`Asia/Kolkata`)** (`08:30 UTC`) — completely in the cloud, even when your PC is off.

## What was created
- [`.github/workflows/daily-video.yml`](../.github/workflows/daily-video.yml) — Scheduled daily workflow (`cron: '30 8 * * *'`) + manual **Run workflow** button with optional `topic`, `style`, and `allow_3d` overrides.
- [`automation/generate_video.py`](generate_video.py) — Picks a fresh topic (avoiding `history.json`), auto-selects the best fast 2D style (`inside-out`, `stick-story`, or `paper-atlas`), generates `script.json` and `src/shots.js` via the Gemini API, validates with `capture.mjs check` (auto-repairing up to 3 times), renders the MP4 + cover image + soundtrack, and packages `POST_COPY.md` (title, caption, hashtags).
- [`automation/history.json`](history.json) — Tracks previously generated topics so daily runs don't repeat them. (Seeded with `bpmn-ai-short`.)
- [`.gitignore`](../.gitignore) — Keeps large generated videos and audio out of git.

## One-time setup (about 5 minutes)

### 1. Install Git (not currently installed on this PC)
```powershell
winget install --id Git.Git -e --source winget
```
Restart your terminal afterwards so `git` is on your `PATH`.

### 2. Create a private GitHub repository and push this folder
Create a new **private** repository on https://github.com/new (for example: `faceless-shorts-automation`), then run in this folder:

```powershell
git init
git add .
git commit -m "Set up daily 2 PM IST Faceless Shorts automation"
git branch -M main
git remote add origin https://github.com/<YOUR-USERNAME>/<YOUR-REPO>.git
git push -u origin main
```

### 3. Add your Gemini API key as a GitHub Secret
1. Get a free API key from https://aistudio.google.com/apikey.
2. In your GitHub repo, go to **Settings → Secrets and variables → Actions → New repository secret**.
3. Name: `GEMINI_API_KEY`
4. Value: paste your Gemini API key.

*(Optional)* To change the Gemini model later, add a repository **Variable** named `GEMINI_MODEL` (default is `gemini-3.5-flash-lite`).

### 4. Test it once manually
1. Open the **Actions** tab in your GitHub repo.
2. Click **Daily Faceless Short (2 PM IST)** → **Run workflow**.
3. Once it finishes, open the run:
   - The **Summary** shows the title, caption, hashtags, and script.
   - Under **Artifacts**, download `faceless-short-YYYY-MM-DD-<slug>.zip` containing:
     - `renders/<slug>.mp4`
     - `renders/cover.jpg`
     - `review/all.jpg` (contact sheet)
     - `POST_COPY.md` (title, caption, hashtags)
     - `meta.json` and `script.json`

## Notes
- **Schedule:** `08:30 UTC` = `14:00 IST` (2:00 PM daily). GitHub Actions scheduled crons can start a few minutes after the exact minute during peak load.
- **2D vs 3D styles:** Auto mode defaults to the fast 2D styles (`inside-out`, `stick-story`, `paper-atlas`) because GitHub-hosted `ubuntu-latest` runners have no GPU. To allow 3D styles (`deep-dive`, `night-file`, `tall-tale`), pass `allow_3d: true` (or choose one explicitly) in **Run workflow**; they render via CPU software WebGL (`SOFTWARE_GL=1`) and take noticeably longer.
- **Keep your repo active:** GitHub automatically pauses scheduled workflows in repos with no activity for 60 days — committing `automation/history.json` on each daily run keeps it active automatically.
- **Artifact retention:** Each generated bundle is saved for 30 days. Change `retention-days` in `.github/workflows/daily-video.yml` if you want longer (up to 90 days on free private repos).
