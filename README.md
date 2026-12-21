# BPM Unlocked — BPMN Shorts Automation

Automated pipeline for creating faceless YouTube Shorts on Business Process Management and BPMN for the **[BPM Unlocked](https://www.youtube.com/@BPMUnlocked)** YouTube channel.

## Overview

This repository houses the workflows, automation records, and project assets used to run a daily **2:00 PM IST** Faceless Shorts pipeline via GitHub Actions. The pipeline supports end-to-end production for BPM explainers—from topic research and script generation to video rendering and optional Google Drive syncing for publishing.

## Repository Structure

| Path | Description |
| :--- | :--- |
| `.github/workflows/` | GitHub Actions workflows for the daily 2:00 PM IST automation and optional Google Drive auto-upload via OAuth2. |
| `automation/` | Daily run logs and video tracking records updated by `github-actions[bot]` (for example, `aris-ai-features`). |
| `bpmn-ai-short/` | Project directory for BPMN and AI-focused Shorts assets. |
| `faceless-shorts-skill/faceless-shorts/` | Faceless Shorts skill files used in the Shorts generation workflow. |
| `parcel-post-bank/` | Project directory included as part of the daily Faceless Shorts automation setup. |
| `.gitignore` | Git ignore rules for local and generated files. |
| `README.md` | Project documentation. |

## How the Automation Works

1. **Scheduled trigger:** GitHub Actions initiates the Shorts generation workflow daily at **2:00 PM IST**.
2. **Research, scripting & rendering:** Uses the included Faceless Shorts skill and project assets to produce short-form BPMN explainer content.
3. **Run recording:** Commits the generated video entry back into `automation/` under `github-actions[bot]` with `[skip ci]` in the commit message so recording commits do not re-trigger push-based workflows.
4. **Optional Drive sync:** Uploads generated output to Google Drive via OAuth2 when configured in the workflow.

## Content Focus

Videos produced through this repository focus on practical, short-form explainers covering:

* **BPMN 2.0 fundamentals & modeling** — Gateways, escalation flows, and everyday business process patterns.
* **AI-assisted BPM** — Applying AI to process modeling, documentation, and automation.
* **Process intelligence & tooling** — Feature breakdowns and updates across platforms such as ARIS (including ARIS AI features) and SAP Signavio.

## Getting Started

1. **Clone the repository**
   ```bash
   git clone [https://github.com/sisirkumarpradhan/bpmuncloked.git](https://github.com/sisirkumarpradhan/bpmuncloked.git)
   cd bpmuncloked
   ```
2. **Review the workflow configuration**
   Check the workflow files inside `.github/workflows/` for the required runtime dependencies, schedule settings, and expected secret variable names.
3. **Configure secrets (for optional Google Drive auto-upload)**
   In GitHub, navigate to **Settings → Security and quality → Secrets and variables → Actions** and add the OAuth2 credentials referenced by the workflow. Never commit raw client secrets, tokens, or credential files to the repository.
4. **Monitor runs**
   Open the **Actions** tab to inspect scheduled executions, manual runs, and upload logs.

## Author

Maintained by **Sisir Kumar Pradhan** ([@sisirkumarpradhan](https://github.com/sisirkumarpradhan)).

Watch the published Shorts on YouTube: **[youtube.com/@BPMUnlocked](https://www.youtube.com/@BPMUnlocked)**.
