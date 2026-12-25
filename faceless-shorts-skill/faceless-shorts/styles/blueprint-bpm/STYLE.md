# Blueprint BPM (`blueprint-bpm`)

Modern SaaS / Blueprint **graphical & structural** motion graphics style for **BPM Unlocked** (`1080×1920`, `9:16`, 30 fps).
Designed specifically for **BPM, AI workflows, SAP Signavio, BPMN 2.0 process modeling, and BPM news** — **NO cartoon avatars or stick figures!**

## Look & Rules
- **NO avatars / characters:** Every shot is built from clean structural diagrams: BPMN 2.0 pools & swimlanes, gateways, tasks, animated orthogonal sequence flows, glowing data tokens, architecture stacks, KPI metric tiles, bar charts, Before/After comparison splits, checklists, and dark slate XML/JSON code panels.
- **High visual density & detail:** Every shot should combine a header (`K.header`), **2–4 structured visual elements** (e.g., diagram + toolbar, 2 KPI cards + bar chart, comparison split + callout), and smooth staggered motion synchronized to `lt` and `Wd('word', i)`.
- **Light & dark rhythm:** Alternate crisp light studio dot-grid shots (`dark=false`) with occasional deep slate shots (`dark=true`) for architecture/AI/news beats to keep retention high.
- **Immediate frame 0 motion:** Shot 0 starts visibly populated at `t = 0` (no slow fade from empty background).

## Palette (`K.P`)
- Light background `#F4F7FB`, Dark background `#0F172A`
- Ink `#0F172A`, Muted `#475569`, Border `#CBD5E1`
- Primary Blue `#2563EB`, Cyan `#0EA5E9`, Emerald `#10B981`, Amber `#F59E0B`, Rose `#E11D48`, Violet `#7C3AED`

## Safe Zones (`1080×1920`)
- Top channel chrome (`K.channelChrome`): `y = 62..104`
- Header (`K.header`): `y = 125..290`
- **Main graphical diagram zone:** **`y = 310..1460`** (use `x = 48..1032` for clean horizontal margins!)
- Caption pill (`drawCaption` in `src/core/captions.js`): **`y = 1665`** — keep `y = 1520..1820` clear!

## Reusable Kit API (`import * as K from './core/kit.js'`)
Always import `ctx` from `./core/lib.js` (`import { ctx, W, H, TAU, seg, eo, eio, eob, clamp, lerp } from './core/lib.js'`) if doing custom canvas drawing (`K.ctx` is also re-exported as a safety alias).
- `K.studioBg(t, dark)`
- `K.header(tag, title, enter, accent, dark)`
- `K.channelChrome(pillarLabel, showPillar, dark)`
- `K.toolbar(filename, statusText, accent, dark, y)`
- `K.gear(cx, cy, r, teeth, rot, color)`
- `K.pool(x, y, w, h, title, lanes, enter, dark)` → returns array of lane center Y values `[cy0, cy1, ...]`
- `K.startEvent(cx, cy, r, p, col)`
- `K.endEvent(cx, cy, r, p, col)`
- `K.task(x, y, w, h, linesArray, kind, p, active, accent, t)` — `kind`: `'plain' | 'user' | 'service' | 'ai' | 'warn'`
- `K.gateway(cx, cy, r, sym, label, p, active, col)` — `sym`: `'X' | '+' | 'O' | 'AI'`
- `K.flow(pts, p, col, label, lx, ly, dashed, tokenT)` — orthogonal arrow + optional animated token (`tokenT` in `0..1`)
- `K.card(x, y, w, h, title, subtitle, accent, enter, dark)`
- `K.kpiCard(x, y, w, h, value, label, delta, accent, enter, dark)`
- `K.barChart(x, y, w, h, bars, p, dark)` — `bars`: `[{ label, value: 0..100, text, color }]`
- `K.stackLayers(x, y, w, layers, p, dark)` — `layers`: `[{ title, sub, color }]`
- `K.compareSplit(y, h, leftTitle, leftItems, rightTitle, rightItems, p, dark)`
- `K.checklist(x, y, w, items, p, dark)`
- `K.codeBox(x, y, w, h, title, lines, p)`
- `K.callout(x, y, w, text, accent, enter)`

## Sound Cues (`tools/mix.py`)
ONLY use these exact cue names:
`snap`, `click`, `key`, `whoosh`, `ping`, `ping_hi`, `warn`, `resolve`

## Shot Anatomy
- Every shot uses `cut(i) = i === 0 ? 0 : L(i) - 0.08` and `draw(lt, d, t)`.
- Call `K.channelChrome(pillarLabel, i === 0, dark)` at the END of every shot.
- Never overlap labels, arrowheads, KPI tiles, or the caption pill (`y = 1665`).
