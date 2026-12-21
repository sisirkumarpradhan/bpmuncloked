#!/usr/bin/env python3
"""Generate one daily BPM / BPMN / AI workflow faceless short in GitHub Actions.

Uses only Python stdlib (no pip dependencies) plus the repo's faceless-shorts skill:
  1. Picks a fresh BPM / BPMN / AI workflow topic (skipping automation/history.json)
     and auto-selects the best style (defaults to fast 2D styles on CPU runners).
  2. Calls Gemini API (GEMINI_API_KEY) to write script.json + post metadata.
  3. Runs Kokoro TTS (voice.py) and Whisper word alignment (words.py).
  4. Calls Gemini API with real word timings + style STYLE.md/kit.js to write src/shots.js.
  5. Validates with `node tools/capture.mjs check` and auto-repairs up to 3 times.
  6. Renders cues, soundtrack (mix.py), contact sheet, cover frame, and final MP4.
  7. Writes POST_COPY.md, meta.json, updates automation/history.json, and sets GitHub outputs.
"""

from __future__ import annotations

import datetime as dt
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SKILL = ROOT / "faceless-shorts-skill" / "faceless-shorts"
SCRIPTS = SKILL / "scripts"
HISTORY_FILE = ROOT / "automation" / "history.json"
OUT_ROOT = ROOT / "out"

FAST_2D_STYLES = ["inside-out", "stick-story", "paper-atlas"]
SLOW_3D_STYLES = ["deep-dive", "night-file", "tall-tale"]
ALL_STYLES = FAST_2D_STYLES + SLOW_3D_STYLES

STYLE_GUIDE = {
    "inside-out": "Best for 'what happens inside a workflow / AI agent / BPMN engine' explainers with x-ray cutaways.",
    "stick-story": "Best for 'what would you do if...' survival/playbook steps, incident handling, and process checklists.",
    "paper-atlas": "Best for history/evolution of BPM, BPMN standards, workflows, or enterprise process milestones.",
    "deep-dive": "Best for dramatic 3D science/engineering-style deep dives (slow on CPU runners).",
    "night-file": "Best for 'process horror stories', mysterious outages, or compliance failure post-mortems (slow on CPU runners).",
    "tall-tale": "Best for funny or clever true stories about automation loopholes and clever fixes (slow on CPU runners).",
}

GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite").strip() or "gemini-3.5-flash-lite"
FALLBACK_MODELS = ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash", "gemini-3-flash"]
RETRYABLE_HTTP_CODES = {429, 500, 502, 503, 504}


def log(msg: str) -> None:
    print(f"[daily-video] {msg}", flush=True)


def set_output(key: str, value: str) -> None:
    out_path = os.environ.get("GITHUB_OUTPUT")
    if not out_path:
        return
    clean = str(value).replace("\r", " ").replace("\n", " ").strip()
    with open(out_path, "a", encoding="utf-8") as f:
        f.write(f"{key}={clean}\n")


def slugify(text: str, max_len: int = 42) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return (s[:max_len].rstrip("-")) or "daily-short"


def run(cmd: list[str], cwd: Path | None = None, env: dict[str, str] | None = None, check: bool = True) -> subprocess.CompletedProcess:
    log("$ " + " ".join(cmd))
    res = subprocess.run(cmd, cwd=str(cwd) if cwd else None, env=env, text=True, capture_output=True)
    if res.stdout:
        print(res.stdout, end="" if res.stdout.endswith("\n") else "\n", flush=True)
    if res.stderr:
        print(res.stderr, end="" if res.stderr.endswith("\n") else "\n", file=sys.stderr, flush=True)
    if check and res.returncode != 0:
        raise RuntimeError(f"Command failed ({res.returncode}): {' '.join(cmd)}")
    return res


def _gemini_candidates() -> list[str]:
    env_fallbacks = [m.strip() for m in os.environ.get("GEMINI_FALLBACK_MODELS", "").split(",") if m.strip()]
    pool = [GEMINI_MODEL] + (env_fallbacks or FALLBACK_MODELS)
    seen: set[str] = set()
    ordered: list[str] = []
    for m in pool:
        if m and m not in seen:
            seen.add(m)
            ordered.append(m)
    return ordered


def call_gemini(prompt: str, *, json_mode: bool = False, temperature: float = 0.7) -> str:
    if not GEMINI_API_KEY:
        raise RuntimeError(
            "GEMINI_API_KEY is not set. Add it in GitHub: Settings -> Secrets and variables -> Actions -> New repository secret."
        )
    gen_cfg: dict = {"temperature": temperature}
    if json_mode:
        gen_cfg["responseMimeType"] = "application/json"
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": gen_cfg,
    }
    data = json.dumps(payload).encode("utf-8")
    errors: list[str] = []

    for model_idx, model in enumerate(_gemini_candidates()):
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={GEMINI_API_KEY}"
        delays = [5, 15, 30] if model_idx == 0 else [8]
        for attempt in range(len(delays) + 1):
            req = urllib.request.Request(
                url,
                data=data,
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            try:
                log(f"Calling Gemini model '{model}' (attempt {attempt + 1}/{len(delays) + 1})...")
                with urllib.request.urlopen(req, timeout=180) as resp:
                    body = json.loads(resp.read().decode("utf-8"))
                candidates = body.get("candidates") or []
                if not candidates:
                    raise RuntimeError(f"Gemini '{model}' returned no candidates: {json.dumps(body)[:800]}")
                parts = (candidates[0].get("content") or {}).get("parts") or []
                text = "".join(p.get("text", "") for p in parts).strip()
                if not text:
                    raise RuntimeError(f"Gemini '{model}' returned empty text: {json.dumps(body)[:800]}")
                return text
            except urllib.error.HTTPError as exc:
                detail = exc.read().decode("utf-8", errors="replace")
                msg = f"{model} HTTP {exc.code}: {detail.strip()[:400]}"
                errors.append(msg)
                if exc.code == 404:
                    log(f"Model '{model}' unavailable (404); trying next fallback...")
                    break
                if exc.code in RETRYABLE_HTTP_CODES and attempt < len(delays):
                    wait = delays[attempt]
                    log(f"Transient error on '{model}' (HTTP {exc.code}); retrying in {wait}s...")
                    time.sleep(wait)
                    continue
                if exc.code in RETRYABLE_HTTP_CODES:
                    log(f"Model '{model}' still overloaded (HTTP {exc.code}); trying next fallback...")
                    break
                raise RuntimeError(f"Gemini API HTTP {exc.code}: {detail}") from exc
            except (urllib.error.URLError, TimeoutError) as exc:
                errors.append(f"{model} network/timeout: {exc}")
                if attempt < len(delays):
                    wait = delays[attempt]
                    log(f"Network/timeout calling '{model}'; retrying in {wait}s...")
                    time.sleep(wait)
                    continue
                log(f"Giving up on '{model}' after network errors; trying next fallback...")
                break

    raise RuntimeError("All Gemini model attempts failed:\n" + "\n".join(errors))


def strip_code_fences(text: str) -> str:
    t = text.strip()
    m = re.match(r"^```[a-zA-Z0-9_-]*\s*\n(.*?)\n```\s*$", t, flags=re.S)
    if m:
        return m.group(1).strip()
    return t


def parse_json_response(raw: str) -> dict:
    cleaned = strip_code_fences(raw)
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        start = cleaned.find("{")
        end = cleaned.rfind("}")
        if start != -1 and end > start:
            return json.loads(cleaned[start : end + 1])
        raise


def load_history() -> list[dict]:
    if not HISTORY_FILE.exists():
        return []
    try:
        data = json.loads(HISTORY_FILE.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except json.JSONDecodeError:
        return []


def save_history(items: list[dict]) -> None:
    HISTORY_FILE.parent.mkdir(parents=True, exist_ok=True)
    HISTORY_FILE.write_text(json.dumps(items, indent=2) + "\n", encoding="utf-8")


def read_truncated(path: Path, limit: int = 16000) -> str:
    if not path.exists():
        return ""
    txt = path.read_text(encoding="utf-8", errors="replace")
    if len(txt) <= limit:
        return txt
    return txt[:limit] + f"\n/* ... truncated ({len(txt) - limit} chars omitted) ... */\n"


def plan_topic_and_script(history: list[dict], forced_topic: str, forced_style: str, allow_3d: bool) -> dict:
    allowed_styles = ALL_STYLES if (allow_3d or forced_style in SLOW_3D_STYLES) else FAST_2D_STYLES
    if forced_style in ALL_STYLES:
        allowed_styles = [forced_style]

    past_topics = [f"- {h.get('date', '')}: {h.get('title', '')} ({h.get('topic', '')})" for h in history[-40:]]
    past_block = "\n".join(past_topics) if past_topics else "(none yet)"
    styles_block = "\n".join(f"- {s}: {STYLE_GUIDE[s]}" for s in allowed_styles)

    topic_rule = (
        f'Use this exact topic: "{forced_topic}".'
        if forced_topic
        else "Invent ONE fresh, specific, engaging topic in Business Process Management (BPM), BPMN 2.0, AI agents, workflow automation, SOPs, gateways, pools/lanes, human-in-the-loop approvals, or enterprise orchestration. Never repeat or closely rephrase the past topics listed below."
    )

    prompt = f"""You are a senior short-form video writer for a channel called "BPM Unlocked" covering BPM, BPMN 2.0, and AI workflow automation.

{topic_rule}

Allowed styles (pick the BEST match):
{styles_block}

Already covered topics (do NOT repeat):
{past_block}

Return ONLY valid JSON with this exact schema:
{{
  "topic": "concise topic description",
  "slug": "short-kebab-case-slug",
  "style": "one of {allowed_styles}",
  "why_style": "one sentence explaining why this style fits",
  "title": "YouTube Shorts title (punchy, under 70 chars)",
  "caption": "2-3 sentence social media description ending with #shorts",
  "hashtags": ["#BPMN", "#BPM", "#AIAutomation", "#Workflows", "#ProcessAutomation", "#Shorts"],
  "cover_line_index": 0,
  "script": {{
    "title": "short internal title",
    "voice": "am_michael",
    "speed": 1.06,
    "lead": 0.35,
    "outro": 0.85,
    "gap": 0.26,
    "music": "bed",
    "sources": ["brief accurate source or standard reference, e.g. OMG BPMN 2.0.2 Specification"],
    "lines": [
      {{
        "text": "Natural spoken line. Write acronyms spaced out if Kokoro pronounces them better (e.g. 'B P M N', 'S O P', 'A P I', 'X M L') and numbers as words ('two point oh', 'seven').",
        "caps": "1-3 word chunks separated by | with EXACTLY one *highlighted word per chunk, e.g. *BPMN 2.0 | IS *NOT | A FLOWCHART"
      }}
    ]
  }}
}}

Script quality rules:
- Total length: 8 to 11 lines (~85 to 110 words total, ~30 to 40 seconds spoken).
- Write conversationally like talking to a smart colleague — flowing sentences with connectors ("Wait,", "so", "which means", "but here's the catch").
- Each line is a visual CUT (1.5 to 3.5 seconds). Split long sentences across 2 lines at commas or natural pauses.
- Shape: punchy hook question or bold claim -> concrete visual mechanism -> common mistake/myth -> twist -> crisp final line that loops back to the start.
- Every caption chunk in `caps` MUST have 1-3 words and at most/exactly one `*` marker on the emphasized word. Use normal readable acronyms in `caps` (`BPMN`, `SOP`, `API`, `XML`).
- `hashtags` must contain 5 to 8 tags.
"""
    raw = call_gemini(prompt, json_mode=True, temperature=0.8)
    plan = parse_json_response(raw)

    if plan.get("style") not in allowed_styles:
        plan["style"] = allowed_styles[0]
    script = plan.get("script") or {}
    if not script.get("lines") or len(script["lines"]) < 4:
        raise RuntimeError(f"Generated script has too few lines: {json.dumps(script)[:600]}")
    # Enforce safe voice/music defaults recognized by the skill's built-in mix.py
    script.setdefault("voice", "am_michael")
    script.setdefault("speed", 1.06)
    script.setdefault("lead", 0.35)
    script.setdefault("outro", 0.85)
    script.setdefault("gap", 0.26)
    script["music"] = "bed"
    plan["script"] = script
    plan["slug"] = slugify(plan.get("slug") or plan.get("title") or "bpm-short")
    return plan


def build_shots_code(style: str, proj: Path, plan: dict, previous_code: str = "", error_log: str = "") -> str:
    style_dir = SKILL / "styles" / style
    style_md = read_truncated(style_dir / "STYLE.md", 14000)
    example_shots = read_truncated(style_dir / "example" / "src" / "shots.js", 12000)
    kit_js = read_truncated(style_dir / "example" / "src" / "core" / "kit.js", 12000)
    lib_js = read_truncated(style_dir / "example" / "src" / "core" / "lib.js", 5000)
    timing_js = read_truncated(style_dir / "example" / "src" / "core" / "timing.js", 3000)
    words_txt = read_truncated(proj / "data" / "words.txt", 6000)
    lines_json = (proj / "data" / "lines.json").read_text(encoding="utf-8")
    script_json = (proj / "script.json").read_text(encoding="utf-8")

    repair_section = ""
    if error_log:
        repair_section = f"""
IMPORTANT — YOUR PREVIOUS src/shots.js FAILED `node tools/capture.mjs check`!
Fix EVERY error below without breaking the animation or exports.

ERROR OUTPUT:
{error_log}

PREVIOUS src/shots.js:
{previous_code}
"""

    prompt = f"""You are writing `src/shots.js` for a Faceless Shorts vertical 1080x1920 video in the `{style}` style.
Return ONLY raw JavaScript code for `src/shots.js` (no markdown fences, no commentary).

Topic: {plan.get('topic')}
Title: {plan.get('title')}

STYLE.md (rules & API):
{style_md}

src/core/timing.js:
{timing_js}

src/core/lib.js:
{lib_js}

src/core/kit.js:
{kit_js}

REFERENCE example/src/shots.js (follow its exact import paths, exports, and conventions!):
{example_shots}

THIS VIDEO'S script.json:
{script_json}

EXACT data/lines.json (use L(i) safely for line indices 0..{len(plan['script']['lines']) - 1}):
{lines_json}

EXACT data/words.txt (only pass words to Wd('word', lineIdx) that actually appear on that line!):
{words_txt}
{repair_section}

Strict technical rules:
1. Keep the EXACT imports and `export function buildShots()` signature used in the reference `example/src/shots.js`.
2. Create one shot per line (lines 0 through {len(plan['script']['lines']) - 1}), starting at `cut(i) = i === 0 ? 0 : L(i) - 0.08`.
3. Only call functions that genuinely exist in `./core/lib.js`, `./core/timing.js`, `./core/kit.js`, or functions you define inside `src/shots.js`. Do NOT invent missing `K.*` helpers!
4. Guard all `seg(...)`, `Math.sqrt(...)`, `arc(...)` radii (always >= 1), and time math so NO frame throws or produces NaN at ANY timestamp from `t = 0` to `T.dur`.
5. Only use sound cue names documented in STYLE.md.
6. Visually represent BPM / BPMN / AI workflow concepts clearly and cleanly in this style's palette (flow boxes, gateways, lanes, checklists, documents, arrows, icons, character reactions), and keep the caption zone (y 1250–1550) clear of critical labels.
7. Output ONLY valid ES module JavaScript.
"""
    raw = call_gemini(prompt, json_mode=False, temperature=0.35 if error_log else 0.55)
    return strip_code_fences(raw) + "\n"


def choose_cover_time(proj: Path, cover_line_idx: int) -> float:
    lines_data = json.loads((proj / "data" / "lines.json").read_text(encoding="utf-8"))
    lines = lines_data.get("lines") or []
    dur = float(lines_data.get("duration") or 10.0)
    if not lines:
        return round(min(2.0, dur * 0.25), 2)
    idx = max(0, min(len(lines) - 1, int(cover_line_idx)))
    s = float(lines[idx]["start"])
    e = float(lines[idx]["end"])
    t = s + (e - s) * 0.55
    return round(max(0.2, min(dur - 0.2, t)), 2)


def main() -> None:
    today = dt.datetime.now(dt.timezone(dt.timedelta(hours=5, minutes=30))).strftime("%Y-%m-%d")
    forced_topic = os.environ.get("INPUT_TOPIC", "").strip()
    forced_style = os.environ.get("INPUT_STYLE", "auto").strip() or "auto"
    allow_3d = os.environ.get("ALLOW_3D", "false").lower() == "true"

    history = load_history()
    log(f"Loaded {len(history)} previous topic(s) from history.")

    plan = plan_topic_and_script(history, forced_topic, forced_style, allow_3d)
    style = plan["style"]
    slug = f"{today}-{plan['slug']}"
    log(f"Selected topic: {plan['topic']} | style: {style} | slug: {slug}")

    # Create project directory from the style's working example
    OUT_ROOT.mkdir(parents=True, exist_ok=True)
    proj = OUT_ROOT / slug
    if proj.exists():
        # Handle same-day re-runs cleanly
        n = 2
        while (OUT_ROOT / f"{slug}-{n}").exists():
            n += 1
        slug = f"{slug}-{n}"
        proj = OUT_ROOT / slug

    run(["bash", str(SCRIPTS / "new_video.sh"), style, slug, "--dir", str(OUT_ROOT)])

    # Write script.json
    (proj / "script.json").write_text(json.dumps(plan["script"], indent=2) + "\n", encoding="utf-8")

    # Voice synthesis + Whisper word timings
    py = str(SCRIPTS / "py")
    run(["bash", py, str(SCRIPTS / "voice.py"), str(proj)])
    run(["bash", py, str(SCRIPTS / "words.py"), str(proj)])

    # Configure CPU software WebGL automatically for 3D styles
    cap_env = os.environ.copy()
    if style in SLOW_3D_STYLES:
        cap_env["SOFTWARE_GL"] = "1"
        cap_env["QS"] = "&res=0.6&aa=0&shadow=1024"
        cap_env["FPS"] = "24"
        log(f"3D style '{style}' selected — enabling SOFTWARE_GL=1, res=0.6, FPS=24.")

    # Generate src/shots.js + self-healing verification loop
    shots_path = proj / "src" / "shots.js"
    code = ""
    err_log = ""
    passed = False
    for attempt in range(1, 4):
        log(f"Generating src/shots.js (attempt {attempt}/3)...")
        code = build_shots_code(style, proj, plan, previous_code=code, error_log=err_log)
        shots_path.write_text(code, encoding="utf-8")
        res = run(["node", "tools/capture.mjs", "check"], cwd=proj, env=cap_env, check=False)
        combined = (res.stdout or "") + "\n" + (res.stderr or "")
        if res.returncode == 0 and "CHECK OK" in res.stdout and "CHECK FAILED" not in res.stdout:
            passed = True
            log("capture.mjs check passed!")
            break
        err_log = combined[-4000:]
        log(f"Attempt {attempt} failed check; feeding errors back to Gemini.")

    if not passed:
        raise RuntimeError(f"src/shots.js failed validation after 3 attempts.\nLast error:\n{err_log}")

    # Generate sound cues, mix audio, contact sheet, cover frame, and final MP4
    run(["node", "tools/capture.mjs", "cues"], cwd=proj, env=cap_env)
    run(["bash", py, "tools/mix.py", "."], cwd=proj)

    sheet_step = "1.0" if style in SLOW_3D_STYLES else "0.5"
    run(["node", "tools/capture.mjs", "sheet", "review/all.jpg", sheet_step, "10"], cwd=proj, env=cap_env)

    cover_t = choose_cover_time(proj, plan.get("cover_line_index", 0))
    run(["node", "tools/capture.mjs", "frames", "review/cover_tmp", str(cover_t)], cwd=proj, env=cap_env)
    cover_candidates = sorted((proj / "review" / "cover_tmp").glob("*.jpg"))
    renders_dir = proj / "renders"
    renders_dir.mkdir(parents=True, exist_ok=True)
    if cover_candidates:
        (renders_dir / "cover.jpg").write_bytes(cover_candidates[0].read_bytes())

    mp4_name = f"{slug}.mp4"
    run(["node", "tools/capture.mjs", "video", f"renders/{mp4_name}"], cwd=proj, env=cap_env)

    lines_data = json.loads((proj / "data" / "lines.json").read_text(encoding="utf-8"))
    duration = round(float(lines_data.get("duration") or 0.0), 2)
    hashtags = plan.get("hashtags") or ["#BPM", "#BPMN", "#AIAutomation", "#Workflows", "#Shorts"]
    hashtags_str = " ".join(t if str(t).startswith("#") else f"#{t}" for t in hashtags)

    meta = {
        "date": today,
        "slug": slug,
        "topic": plan.get("topic"),
        "style": style,
        "why_style": plan.get("why_style", ""),
        "title": plan.get("title"),
        "caption": plan.get("caption"),
        "hashtags": hashtags,
        "duration_sec": duration,
        "video_file": f"renders/{mp4_name}",
        "cover_file": "renders/cover.jpg",
        "sources": plan["script"].get("sources", []),
    }
    (proj / "meta.json").write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")

    post_copy = f"""# {meta['title']}

- **Date (IST):** {today}
- **Style:** `{style}` ({meta['why_style']})
- **Topic:** {meta['topic']}
- **Duration:** {duration} s
- **Video:** `renders/{mp4_name}`
- **Cover:** `renders/cover.jpg`

## Caption
{meta['caption']}

## Hashtags
{hashtags_str}

## Narration Script
""" + "\n".join(f"{i + 1}. {ln['text']}" for i, ln in enumerate(plan["script"]["lines"])) + "\n"

    post_copy_path = proj / "POST_COPY.md"
    post_copy_path.write_text(post_copy, encoding="utf-8")

    # Record in history so future daily runs avoid repeating this topic
    history.append(
        {
            "date": today,
            "slug": slug,
            "title": meta["title"],
            "topic": meta["topic"],
            "style": style,
        }
    )
    save_history(history)

    rel_proj = proj.relative_to(ROOT).as_posix()
    rel_post = post_copy_path.relative_to(ROOT).as_posix()
    set_output("date", today)
    set_output("slug", plan["slug"])
    set_output("title", meta["title"] or slug)
    set_output("style", style)
    set_output("project_dir", rel_proj)
    set_output("post_copy", rel_post)
    log(f"DONE! Video ready at {rel_proj}/renders/{mp4_name}")


if __name__ == "__main__":
    main()
