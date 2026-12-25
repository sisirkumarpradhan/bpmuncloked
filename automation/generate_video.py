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

import base64
import datetime as dt
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from read_gdrive_scripts import pick_next_script_from_gdrive

ROOT = Path(__file__).resolve().parent.parent
SKILL = ROOT / "faceless-shorts-skill" / "faceless-shorts"
SCRIPTS = SKILL / "scripts"
HISTORY_FILE = ROOT / "automation" / "history.json"
OUT_ROOT = ROOT / "out"

FAST_2D_STYLES = ["blueprint-bpm", "inside-out", "stick-story", "paper-atlas"]
AUTO_DEFAULT_STYLES = ["blueprint-bpm"]
SLOW_3D_STYLES = ["deep-dive", "night-file", "tall-tale"]
ALL_STYLES = FAST_2D_STYLES + SLOW_3D_STYLES

CONTENT_PILLARS: list[tuple[str, str]] = [
    (
        "bpm",
        "BPM (Business Process Management): process governance, KPIs, bottlenecks, process mining, end-to-end orchestration, Centers of Excellence, or ROI.",
    ),
    (
        "ai",
        "AI in workflows & BPM: AI agents, agentic orchestration, GenAI copilots, RAG in approvals, human-in-the-loop controls, or intelligent document processing.",
    ),
    (
        "signavio",
        "SAP Signavio: Process Manager, Process Intelligence, Process Insights, Process Governance, Value Accelerators, BPMN collaboration, Joule/AI capabilities, or ERP transformation.",
    ),
    (
        "process_modeling",
        "Process Modeling & BPMN 2.0: exclusive/parallel/inclusive/event-based gateways, pools & lanes, boundary events, subprocesses, exception handling, DMN, or common modeling mistakes.",
    ),
    (
        "bpm_news",
        "Latest news on BPM: recent announcements, product updates, process mining releases, SAP Signavio/ARIS/Celonis/Camunda news, or enterprise AI automation trends.",
    ),
]
PILLAR_MAP = dict(CONTENT_PILLARS)
TARGET_DURATION_RANGE = (40, 45)
DURATION_REWRITE_BOUNDS = (38.0, 47.0)

PILLAR_BADGES = {
    "bpm": "BPM",
    "ai": "AI WORKFLOWS",
    "signavio": "SAP SIGNAVIO",
    "process_modeling": "BPMN 2.0",
    "bpm_news": "BPM NEWS",
}

PILLAR_VOICES = {
    "bpm": "am_michael",
    "ai": "am_puck",
    "signavio": "af_heart",
    "process_modeling": "am_michael",
    "bpm_news": "bm_george",
}
STYLE_GUIDE = {
    "blueprint-bpm": "DEFAULT flagship style — crisp SaaS / Blueprint structural motion graphics with BPMN 2.0 pools, swimlanes, gateways, animated flows/tokens, architecture stacks, KPI tiles, bar charts, Before/After splits, checklists, and XML/code panels. NO cartoon avatars.",
    "inside-out": "Flat 2D avatar explainer with x-ray cutaways.",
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


def call_gemini(
    prompt: str,
    *,
    json_mode: bool = False,
    temperature: float = 0.7,
    image_path: Path | None = None,
) -> str:
    if not GEMINI_API_KEY:
        raise RuntimeError(
            "GEMINI_API_KEY is not set. Add it in GitHub: Settings -> Secrets and variables -> Actions -> New repository secret."
        )
    gen_cfg: dict = {"temperature": temperature}
    if json_mode:
        gen_cfg["responseMimeType"] = "application/json"
    parts_in: list[dict] = [{"text": prompt}]
    if image_path is not None and image_path.exists():
        b64 = base64.b64encode(image_path.read_bytes()).decode("ascii")
        mime = "image/png" if image_path.suffix.lower() == ".png" else "image/jpeg"
        parts_in.append({"inline_data": {"mime_type": mime, "data": b64}})
    payload = {
        "contents": [{"parts": parts_in}],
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


def fetch_bpm_news(history: list[dict], pillar: str, max_items: int = 8) -> list[dict]:
    """Fetch recent BPM / SAP Signavio / Process Mining / AI workflow headlines from Google News RSS."""
    if pillar == "signavio":
        queries = ['"SAP Signavio" when:45d', '"Signavio" "process" when:60d']
    else:
        queries = [
            '("Business Process Management" OR "BPMN" OR "process mining" OR "SAP Signavio") when:14d',
            '("agentic workflow" OR "ARIS" OR "Camunda" OR "Celonis") "process" when:14d',
        ]

    past_text = " ".join(
        f"{h.get('title', '')} {h.get('topic', '')}".lower() for h in history[-40:]
    )
    seen_titles: set[str] = set()
    items: list[dict] = []

    for query in queries:
        url = (
            "https://news.google.com/rss/search?"
            + urllib.parse.urlencode({"q": query, "hl": "en-US", "gl": "US", "ceid": "US:en"})
        )
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 BPMUnlockedBot/1.0"})
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                xml_bytes = resp.read()
            root = ET.fromstring(xml_bytes)
        except Exception as exc:
            log(f"News RSS fetch skipped for query ({exc})")
            continue

        for elem in root.findall("./channel/item"):
            raw_title = (elem.findtext("title") or "").strip()
            pub_date = (elem.findtext("pubDate") or "").strip()
            source_elem = elem.find("source")
            source = (source_elem.text or "").strip() if source_elem is not None else ""
            link = (elem.findtext("link") or "").strip()
            if not raw_title:
                continue
            norm = re.sub(r"[^a-z0-9]+", " ", raw_title.lower()).strip()
            if not norm or norm in seen_titles:
                continue
            # Skip headlines whose main phrasing already appeared in recent history
            short_key = " ".join(norm.split()[:6])
            if short_key and len(short_key) > 18 and short_key in past_text:
                continue
            seen_titles.add(norm)
            items.append(
                {
                    "title": raw_title,
                    "source": source or "News",
                    "pub_date": pub_date,
                    "link": link,
                }
            )
            if len(items) >= max_items:
                return items
    return items


def choose_pillar(history: list[dict], forced_pillar: str) -> str:
    if forced_pillar in PILLAR_MAP:
        return forced_pillar
    # Rotate evenly across pillars by picking whichever pillar has been used least recently
    recent = [h.get("pillar") for h in history[-len(CONTENT_PILLARS) * 2 :] if h.get("pillar") in PILLAR_MAP]
    if not recent:
        return CONTENT_PILLARS[len(history) % len(CONTENT_PILLARS)][0]
    counts = {key: recent.count(key) for key, _ in CONTENT_PILLARS}
    last_pillar = recent[-1]
    min_count = min(counts.values())
    candidates = [key for key, _ in CONTENT_PILLARS if counts[key] == min_count and key != last_pillar]
    if not candidates:
        candidates = [key for key, _ in CONTENT_PILLARS if counts[key] == min_count]
    return candidates[0]


def plan_topic_and_script(
    history: list[dict],
    forced_topic: str,
    forced_style: str,
    allow_3d: bool,
    forced_pillar: str = "auto",
    drive_script: dict | None = None,
) -> dict:
    if drive_script and drive_script.get("style") in ALL_STYLES and forced_style not in ALL_STYLES:
        forced_style = drive_script["style"]
    if drive_script and drive_script.get("pillar") in PILLAR_MAP and forced_pillar == "auto":
        forced_pillar = drive_script["pillar"]

    if forced_style in ALL_STYLES:
        allowed_styles = [forced_style]
    elif allow_3d:
        allowed_styles = AUTO_DEFAULT_STYLES + SLOW_3D_STYLES
    else:
        allowed_styles = AUTO_DEFAULT_STYLES

    pillar = choose_pillar(history, forced_pillar)
    pillar_desc = PILLAR_MAP[pillar]

    news_items: list[dict] = []
    if not forced_topic and not drive_script and pillar in ("bpm_news", "signavio"):
        log(f"Fetching recent headlines for pillar '{pillar}'...")
        news_items = fetch_bpm_news(history, pillar)
        log(f"Fetched {len(news_items)} fresh headline(s).")

    news_block = ""
    if news_items:
        lines_news = [
            f"- {n['title']} (Source: {n['source']}, Date: {n['pub_date']})"
            for n in news_items
        ]
        if pillar == "bpm_news":
            news_block = (
                "\nToday's real BPM / Process Mining / AI news headlines (pick ONE headline as the basis of this video):\n"
                + "\n".join(lines_news)
                + "\nSTRICT ACCURACY RULE: Stick ONLY to facts present in the chosen headline/context — do NOT invent statistics, prices, quotes, or unverified launch details. Include the exact headline source and date in `script.sources`.\n"
            )
        else:
            news_block = (
                "\nRecent SAP Signavio headlines (optional inspiration if relevant; cite source & date if used):\n"
                + "\n".join(lines_news)
                + "\n"
            )

    past_topics = [
        f"- {h.get('date', '')} [{h.get('pillar', 'general')}]: {h.get('title', '')} ({h.get('topic', '')})"
        for h in history[-40:]
    ]
    past_block = "\n".join(past_topics) if past_topics else "(none yet)"
    styles_block = "\n".join(f"- {s}: {STYLE_GUIDE[s]}" for s in allowed_styles)

    if drive_script:
        title_hint = f'Suggested title: "{drive_script["title"]}".' if drive_script.get("title") else ""
        src_hint = f'Source reference to include in `script.sources`: "{drive_script["source"]}".' if drive_script.get("source") else ""
        topic_rule = (
            "USE THE USER'S EXACT SCRIPT BELOW (from their Google Drive Google Doc). "
            "Preserve their exact words and meaning — ONLY split the narration into 2.0-4.0s visual CUT lines, "
            "space out acronyms slightly inside `text` if needed for Kokoro TTS (e.g. 'B P M N', 'S A P', 'A I'), "
            "expand dotted abbreviations in spoken `text` so TTS never says 'point' (e.g. 'Ltd.' -> 'Limited', 'Inc.' -> 'Incorporated', 'vs.' -> 'versus'), "
            "and create matching `*highlighted` captions, title, description, hashtags, and `sources`.\n"
            f"{title_hint}\n{src_hint}\n\n"
            f"USER SCRIPT:\n\"\"\"\n{drive_script['script_text']}\n\"\"\""
        )
    elif forced_topic:
        topic_rule = f'Use this exact topic: "{forced_topic}".'
    elif pillar == "bpm_news" and not news_items:
        topic_rule = (
            "Focus on a timely, widely recognized trend in modern BPM (such as agentic AI orchestration, "
            "process mining meeting LLMs, or continuous process transformation). Never invent fake breaking news, dates, or announcements."
        )
    else:
        topic_rule = (
            f"Focus this video on the content pillar **{pillar}** — {pillar_desc} "
            "Invent ONE fresh, specific, high-value topic (or pick ONE real headline if listed below). "
            "Never repeat or closely rephrase the past topics listed below."
        )

    length_rules = (
        "- Preserve the user's exact script words — do NOT trim, expand, or rewrite their core message. Keep total spoken duration strictly **under 58 seconds** (suitable for YouTube Shorts)."
        if drive_script
        else "- TARGET DURATION: **40 to 45 seconds** spoken (do NOT write a short 25-30s script!).\n- Total length: **11 to 14 lines** and **105 to 122 spoken words** total (at speed 1.03 with natural pauses, this lands right around 40-45 seconds)."
    )

    prompt = f"""You are a senior short-form video writer for the YouTube channel "BPM Unlocked" (@BPMUnlocked), covering BPM, AI, SAP Signavio, Process Modeling (BPMN 2.0), and the latest BPM news.

{topic_rule}
{news_block}
Allowed styles (pick the BEST match):
{styles_block}

Already covered topics (do NOT repeat):
{past_block}

Return ONLY valid JSON with this exact schema:
{{
  "pillar": "{pillar}",
  "topic": "concise topic description",
  "slug": "short-kebab-case-slug",
  "style": "one of {allowed_styles}",
  "why_style": "one sentence explaining why this style fits",
  "title": "YouTube Shorts title (punchy, under 70 chars)",
  "caption": "2-3 sentence social media description ending with #shorts",
  "hashtags": ["#BPM", "#SAPSignavio", "#BPMN", "#AIAutomation", "#ProcessModeling", "#Shorts"],
  "cover_line_index": 0,
  "script": {{
    "title": "short internal title",
    "voice": "am_michael",
    "speed": 1.03,
    "lead": 0.35,
    "outro": 0.85,
    "gap": 0.28,
    "music": "bed",
    "sources": ["brief accurate source, standard, or news publication + date"],
    "lines": [
      {{
        "text": "Natural spoken line. Write acronyms spaced out if Kokoro pronounces them better (e.g. 'B P M N', 'B P M', 'S O P', 'A P I', 'X M L', 'S A P', 'D M N') and numbers as words ('two point oh', 'seven').",
        "caps": "1-3 word chunks separated by | with EXACTLY one *highlighted word per chunk, e.g. *BPMN 2.0 | IS *NOT | A FLOWCHART"
      }}
    ]
  }}
}}

Script quality & length rules:
{length_rules}
- Write conversationally like talking to a smart colleague — flowing sentences with connectors ("Wait,", "so", "which means", "and here's why that matters").
- Each line is a visual CUT (2.0 to 3.8 seconds). Split long sentences across 2 lines at commas or natural pauses.
- Shape: punchy hook question or bold claim -> concrete real-world example or mechanism -> common mistake/myth or nuance -> why it matters (for Signavio/BPM/AI/modeling teams) -> crisp final line that loops back to the hook.
- Every caption chunk in `caps` MUST have 1-3 words and at most/exactly one `*` marker on the emphasized word. Use normal readable acronyms in `caps` (`BPM`, `BPMN`, `SAP`, `Signavio`, `SOP`, `API`, `XML`, `AI`).
- `hashtags` must contain 5 to 8 relevant tags.
"""
    raw = call_gemini(prompt, json_mode=True, temperature=0.8)
    plan = parse_json_response(raw)

    plan["pillar"] = pillar if pillar in PILLAR_MAP else "bpm"
    if plan.get("style") not in allowed_styles:
        plan["style"] = allowed_styles[0]
    script = plan.get("script") or {}
    if not script.get("lines") or len(script["lines"]) < 6:
        raise RuntimeError(f"Generated script has too few lines: {json.dumps(script)[:600]}")
    # Enforce pillar-matched Kokoro voice & safe pacing/music defaults
    default_voice = PILLAR_VOICES.get(plan["pillar"], "am_michael")
    forced_voice = os.environ.get("INPUT_VOICE", "").strip()
    script["voice"] = forced_voice or default_voice
    # User-supplied scripts are often ~130-160 spoken words; use 1.16 so they stay comfortably under YouTube's 60s Short limit
    script["speed"] = 1.16 if drive_script else 1.03
    script["lead"] = 0.35
    script["outro"] = 0.85
    script["gap"] = 0.25 if drive_script else 0.28
    script["music"] = "bed"
    if not drive_script:
        script["lines"] = script.get("lines") or []
    plan["source_script_hash"] = drive_script["hash"] if drive_script else ""
    plan["source_script_file"] = drive_script.get("source_file", "") if drive_script else ""
    plan["beats"] = drive_script.get("beats") or [] if drive_script else []
    plan["cheat_sheet_title"] = drive_script.get("cheat_sheet_title", "") if drive_script else ""
    plan["cheat_sheet"] = drive_script.get("cheat_sheet") or [] if drive_script else []
    plan["script"] = script
    plan["slug"] = slugify(plan.get("slug") or plan.get("title") or "bpm-short")
    return plan


def adjust_script_duration(plan: dict, actual_dur: float) -> bool:
    """Rewrite script once if Kokoro narration landed outside 38-47s."""
    lo, hi = DURATION_REWRITE_BOUNDS
    if lo <= actual_dur <= hi:
        return False
    script = plan["script"]
    lines = script.get("lines") or []
    cur_words = sum(len(ln.get("text", "").split()) for ln in lines)
    target_sec = 42.5
    wps = max(1.8, cur_words / max(1.0, actual_dur))
    target_words = max(85, min(145, round(target_sec * wps)))
    action = "EXPAND" if actual_dur < lo else "TIGHTEN"

    log(
        f"Duration {actual_dur:.2f}s outside {lo:.0f}-{hi:.0f}s — asking Gemini to {action} "
        f"from {cur_words} words toward ~{target_words} words..."
    )
    prompt = f"""You are tightening/expanding a short-form narration script so its spoken duration hits 40 to 45 seconds.

Current measured duration: {actual_dur:.1f} seconds ({cur_words} words across {len(lines)} lines) at speed {script.get('speed', 1.03)}.
Goal: {action} the script to roughly **{target_words} spoken words** across **11 to 14 lines** so it lands cleanly at **40 to 45 seconds**.

Keep the exact same topic ("{plan.get('topic')}"), pillar ("{plan.get('pillar')}"), facts, tone, and sources. Do NOT invent new statistics or unverified facts.
Keep acronyms spaced out in `text` for Kokoro TTS ('B P M N', 'S A P', 'A P I', 'X M L') and readable in `caps` (`BPMN`, `SAP`, `API`, `XML`).
Every caption chunk in `caps` must have 1-3 words separated by `|` with one `*highlighted` word.

Current script.json:
{json.dumps(script, indent=2)}

Return ONLY valid JSON with this exact schema:
{{
  "lines": [
    {{ "text": "...", "caps": "..." }}
  ]
}}
"""
    raw = call_gemini(prompt, json_mode=True, temperature=0.4)
    updated = parse_json_response(raw)
    new_lines = updated.get("lines") or []
    if len(new_lines) < 6 or not all(isinstance(x, dict) and x.get("text") and x.get("caps") for x in new_lines):
        log("Warning: duration rewrite returned malformed lines; keeping original script.")
        return False
    script["lines"] = new_lines
    plan["script"] = script
    new_words = sum(len(ln.get("text", "").split()) for ln in new_lines)
    log(f"Rewrote script to {len(new_lines)} lines / {new_words} words.")
    return True


def run_vision_qa(sheet_path: Path, plan: dict) -> dict:
    """Inspect contact sheet review/all.jpg with Gemini Vision before posting publicly."""
    fallback = {
        "pass": True,
        "score": None,
        "issues": [],
        "summary": "Vision QA skipped (contact sheet missing or unavailable).",
    }
    if not sheet_path.exists():
        return fallback

    prompt = f"""You are a strict video QA reviewer checking a contact sheet (`review/all.jpg`) of a 1080x1920 YouTube Short titled "{plan.get('title')}" (style: {plan.get('style')}, pillar: {plan.get('pillar')}).
Each tile is a frame from the video with a small timestamp in the corner.

Inspect carefully for SEVERE defects that would look broken to viewers:
1. Blank, black, solid-color, or missing scene frames.
2. Major text overlap / colliding labels / unreadable garbled text.
3. Graphics or labels heavily colliding with the caption area (lower-middle third).
4. Completely broken drawings or cut-off main subjects.

Ignore minor stylistic imperfection or the small contact-sheet timestamp label itself.

Return ONLY valid JSON:
{{
  "pass": true,
  "score": 8,
  "issues": ["list concrete visual bugs to fix, empty if pass is true"],
  "summary": "one short sentence summarizing visual quality"
}}
Set `pass` to `false` ONLY if there is a real viewer-visible defect (score < 6).
"""
    try:
        raw = call_gemini(prompt, json_mode=True, temperature=0.2, image_path=sheet_path)
        result = parse_json_response(raw)
        score = result.get("score")
        issues = [str(i) for i in (result.get("issues") or [])][:6]
        passed = bool(result.get("pass", True))
        if isinstance(score, (int, float)) and score < 6:
            passed = False
        return {
            "pass": passed,
            "score": int(score) if isinstance(score, (int, float)) else None,
            "issues": issues,
            "summary": str(result.get("summary") or "").strip()[:300],
        }
    except Exception as exc:
        log(f"Warning: Vision QA call failed ({exc}); keeping default pass=True.")
        return {
            "pass": True,
            "score": None,
            "issues": [],
            "summary": f"Vision QA unavailable: {str(exc)[:160]}",
        }


def build_shots_code(
    style: str,
    proj: Path,
    plan: dict,
    previous_code: str = "",
    error_log: str = "",
    visual_critique: str = "",
) -> str:
    style_dir = SKILL / "styles" / style
    style_md = read_truncated(style_dir / "STYLE.md", 14000)
    example_shots = read_truncated(style_dir / "example" / "src" / "shots.js", 12000)
    kit_js = read_truncated(style_dir / "example" / "src" / "core" / "kit.js", 12000)
    lib_js = read_truncated(style_dir / "example" / "src" / "core" / "lib.js", 5000)
    timing_js = read_truncated(style_dir / "example" / "src" / "core" / "timing.js", 3000)
    words_txt = read_truncated(proj / "data" / "words.txt", 6000)
    lines_json = (proj / "data" / "lines.json").read_text(encoding="utf-8")
    script_json = (proj / "script.json").read_text(encoding="utf-8")
    pillar_badge = PILLAR_BADGES.get(plan.get("pillar", "bpm"), "BPM")
    is_2d = style in FAST_2D_STYLES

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
    elif visual_critique:
        repair_section = f"""
IMPORTANT — VISUAL QA INSPECTED `review/all.jpg` AND FOUND DEFECTS!
Fix EVERY visual issue below while preserving valid exports, timings, and zero console errors.

VISUAL QA ISSUES:
{visual_critique}

PREVIOUS src/shots.js:
{previous_code}
"""

    branding_rule = (
        f"""8. Channel branding & rich structural visuals (blueprint-bpm SaaS style):
   - Start shot 0 (`S01`) visually rich and in motion immediately at `t = 0` (NO fade from black!).
   - NO cartoon avatars or stick figures anywhere! Build rich, detailed, multi-element structural visuals on EVERY shot using `K.*`:
     - Alternate layouts across consecutive shots so the video feels dynamic and executive-grade: BPMN 2.0 `K.pool` + swimlanes + `K.task` + `K.gateway` + `K.flow` with animated tokens, `K.compareSplit`, `K.stackLayers`, `K.kpiCard` + `K.barChart`, `K.codeBox`, `K.checklist`, and `K.card`.
     - Alternate crisp light dot-grid (`dark=false`) and occasional deep slate (`dark=true`) shots for rhythm.
     - Keep main diagrams strictly inside `x = 48..1032`, `y = 310..1460` so nothing collides with the header (`y 125..290`) or caption pill (`y = 1665`).
   - Call `K.channelChrome('{pillar_badge}', i === 0, dark)` at the END of every shot's `draw(lt, d, t)`."""
        if style == "blueprint-bpm"
        else f"""8. Channel branding & hook polish (2D canvas):
   - Start shot 0 (`S01`) in motion immediately at `t = 0` (NO fade from black/blank!).
   - Define a tiny helper `drawChannelChrome(showPillar)` and call it at the END of every shot's `draw(lt, d, t)`:
     - Subtle top-right pill/watermark `@BPMUnlocked` around `(x: W - 56, y: 92)` right-aligned, small clean font (`600 28px Inter, sans-serif`), subtle translucent pill so it stays legible without distracting.
     - On shot 0 (and optionally briefly on shot 1), show a crisp top-left pillar badge **`{pillar_badge}`** around `(x: 56, y: 92)` styled in the palette.
     - Keep both safe inside the top margin (`y <= 150`) and NEVER touch the caption zone (`y 1250–1550`) or Shorts bottom/right buttons."""
        if is_2d
        else f"8. Keep shot 0 in motion immediately at `t = 0` with no slow fade from black, matching `{pillar_badge}` topic aesthetics."
    )

    visual_guide_section = ""
    if plan.get("beats") or plan.get("cheat_sheet"):
        parts = ["\nAUTHOR'S VISUAL & DIAGRAM CUES (follow these closely on screen!):"]
        for b in plan.get("beats") or []:
            parts.append(f"- {b.get('beat', '')}: {b.get('visual', '')}  (Narration: \"{b.get('narration', '')}\")")
        if plan.get("cheat_sheet"):
            parts.append(f"\nFINAL SAVEABLE CHEAT-SHEET FRAME ({plan.get('cheat_sheet_title') or 'Summary'}):")
            for left, right in plan["cheat_sheet"]:
                parts.append(f"- {left}  ->  {right}")
        parts.append("Render the cheat-sheet cleanly as a structured summary card/checklist on the final CTA shot.\n")
        visual_guide_section = "\n".join(parts)

    prompt = f"""You are writing `src/shots.js` for a Faceless Shorts vertical 1080x1920 video in the `{style}` style.
Return ONLY raw JavaScript code for `src/shots.js` (no markdown fences, no commentary).

Topic: {plan.get('topic')}
Title: {plan.get('title')}
{visual_guide_section}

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
3. Only call functions that genuinely exist in `./core/lib.js`, `./core/timing.js`, `./core/kit.js`, or functions you define inside `src/shots.js`. Do NOT invent missing `K.*` helpers! ALWAYS import `ctx` from `./core/lib.js` (`import {{ ctx, W, H, TAU, seg, eo, eio, eob, clamp, lerp }} from './core/lib.js';`) whenever calling `ctx.save()`, `ctx.fillText()`, etc. — never assume `ctx` is undefined.
4. Guard all `seg(...)`, `Math.sqrt(...)`, `arc(...)` radii (always >= 1), and time math so NO frame throws or produces NaN at ANY timestamp from `t = 0` to `T.dur`.
5. Only use sound cue names documented in STYLE.md.
6. Visually represent BPM, AI agents, SAP Signavio, process modeling (BPMN 2.0 flows, gateways, pools/lanes, dashboards), or BPM news headlines clearly and cleanly in this style's palette, and keep the caption zone (y 1250–1550) clear of critical labels.
7. Output ONLY valid ES module JavaScript.
{branding_rule}
"""
    raw = call_gemini(prompt, json_mode=False, temperature=0.35 if (error_log or visual_critique) else 0.55)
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
    forced_pillar = os.environ.get("INPUT_PILLAR", "auto").strip() or "auto"
    allow_3d = os.environ.get("ALLOW_3D", "false").lower() == "true"

    history = load_history()
    log(f"Loaded {len(history)} previous topic(s) from history.")

    drive_script = None
    if not forced_topic:
        drive_script = pick_next_script_from_gdrive(history, target_date=today, logger=log)

    plan = plan_topic_and_script(history, forced_topic, forced_style, allow_3d, forced_pillar, drive_script=drive_script)
    style = plan["style"]
    pillar = plan.get("pillar", "bpm")
    slug = f"{today}-{plan['slug']}"
    word_count = sum(len(ln.get("text", "").split()) for ln in plan["script"]["lines"])
    log(
        f"Selected pillar: {pillar} | topic: {plan['topic']} | style: {style} "
        f"| lines: {len(plan['script']['lines'])} | words: {word_count} | slug: {slug}"
    )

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

    # Voice synthesis + Whisper word timings (+ 1 automatic duration-guard rewrite if outside 38-47s)
    py = str(SCRIPTS / "py")
    run(["bash", py, str(SCRIPTS / "voice.py"), str(proj)])
    voiced_dur = float(json.loads((proj / "data" / "lines.json").read_text(encoding="utf-8")).get("duration") or 0.0)
    log(
        f"Spoken duration after voice.py: {voiced_dur:.2f} s "
        f"(target {TARGET_DURATION_RANGE[0]}-{TARGET_DURATION_RANGE[1]} s, voice={plan['script']['voice']})"
    )
    if not plan.get("source_script_hash") and adjust_script_duration(plan, voiced_dur):
        (proj / "script.json").write_text(json.dumps(plan["script"], indent=2) + "\n", encoding="utf-8")
        run(["bash", py, str(SCRIPTS / "voice.py"), str(proj)])
        voiced_dur = float(json.loads((proj / "data" / "lines.json").read_text(encoding="utf-8")).get("duration") or 0.0)
        log(f"Spoken duration after rewrite: {voiced_dur:.2f} s")
    elif plan.get("source_script_hash"):
        log("Using user-supplied Google Drive Word script — skipping automatic duration rewrite to preserve exact wording.")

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
    sheet_path = proj / "review" / "all.jpg"
    run(["node", "tools/capture.mjs", "sheet", "review/all.jpg", sheet_step, "10"], cwd=proj, env=cap_env)

    # Gemini Vision QA gate — auto-repairs once if severe visual defects are found
    qa = run_vision_qa(sheet_path, plan)
    log(f"Vision QA pass 1: pass={qa['pass']} score={qa['score']} | {qa['summary']}")
    if not qa["pass"] and qa.get("issues"):
        critique = "\n".join(f"- {iss}" for iss in qa["issues"])
        log("Visual QA flagged defects — running 1 targeted repair pass on src/shots.js...")
        repaired_code = build_shots_code(style, proj, plan, previous_code=code, visual_critique=critique)
        shots_path.write_text(repaired_code, encoding="utf-8")
        check_res = run(["node", "tools/capture.mjs", "check"], cwd=proj, env=cap_env, check=False)
        if check_res.returncode == 0 and "CHECK OK" in check_res.stdout and "CHECK FAILED" not in check_res.stdout:
            code = repaired_code
            run(["node", "tools/capture.mjs", "cues"], cwd=proj, env=cap_env)
            run(["bash", py, "tools/mix.py", "."], cwd=proj)
            run(["node", "tools/capture.mjs", "sheet", "review/all.jpg", sheet_step, "10"], cwd=proj, env=cap_env)
            qa = run_vision_qa(sheet_path, plan)
            log(f"Vision QA pass 2: pass={qa['pass']} score={qa['score']} | {qa['summary']}")
        else:
            log("Visual repair failed capture.mjs check — restoring previous verified src/shots.js.")
            shots_path.write_text(code, encoding="utf-8")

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
        "pillar": pillar,
        "voice": plan["script"]["voice"],
        "topic": plan.get("topic"),
        "style": style,
        "why_style": plan.get("why_style", ""),
        "title": plan.get("title"),
        "caption": plan.get("caption"),
        "hashtags": hashtags,
        "duration_sec": duration,
        "qa": qa,
        "video_file": f"renders/{mp4_name}",
        "cover_file": "renders/cover.jpg",
        "sources": plan["script"].get("sources", []),
    }
    (proj / "meta.json").write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")

    qa_line = f"{'PASS' if qa['pass'] else 'FAIL (downgraded to unlisted)'} — score {qa['score']}/10: {qa['summary']}"
    post_copy = f"""# {meta['title']}

- **Date (IST):** {today}
- **Pillar:** `{pillar}`
- **Style:** `{style}` ({meta['why_style']})
- **Voice:** `{plan['script']['voice']}`
- **Topic:** {meta['topic']}
- **Duration:** {duration} s
- **Vision QA:** {qa_line}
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

    # Record in history so future daily runs rotate pillars and avoid repeating topics or Word scripts
    entry = {
        "date": today,
        "slug": slug,
        "pillar": pillar,
        "title": meta["title"],
        "topic": meta["topic"],
        "style": style,
        "duration_sec": duration,
    }
    if plan.get("source_script_hash"):
        entry["source_script_hash"] = plan["source_script_hash"]
        entry["source_script_file"] = plan.get("source_script_file", "")
    history.append(entry)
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
