# ICAI PrepStudio v6.6 — CA Foundation Exam Studio

Offline-first, zero-build CA Foundation exam preparation web app tuned for **10.9" iPad**, desktop, and phone — hosted directly on GitHub Pages with offline PWA caching (`sw.js`).

## What's New in v6.6

- **Smart Side-by-Side `⬆ Upload` & `⬇ Download` (Inside `☁` Cloud Button) + `⇄ Smart Sync` on Home** — Opening `☁` automatically compares **This Device** vs **GitHub Cloud** (attempts, wrong, P2 mastered, P2 ★) and highlights the recommended action on side-by-side **Upload** / **Download** buttons with exact `+N` deltas.
  - **Smart Upload** skips redundant pushes if already in sync, warns and **merges safely** if GitHub has newer items from another device, and prevents an empty device from wiping cloud progress.
  - **Smart Download** pulls only what's newer (read-only friendly, no token needed for public repos), never pushes back, and refreshes the active view immediately.
  - **`⇄ Smart Sync`** sits cleanly on the **Home library toolbar** and skips unnecessary commits when both sides already match.

## Previous Highlights (v6.4)

- **Complete Paper 2 Section Atlas (`682` Provisions across the 6 Syllabus Acts)** — Dedicated [js/law-sections.js](js/law-sections.js) module with **Act-wise tabs** (`All Acts`, `⭐ Starred`, `Contract Act`, `Sale of Goods Act`, `Partnership Act`, `LLP Act`, `Companies Act`, `Negotiable Instruments Act`), instant search, `In PYQs` filter, zero-lag pagination, and **no out-of-syllabus Acts**.
- **⭐ Star Important Sections (Cloud Synced)** — One-tap Star toggle on every section card, dedicated `⭐ Starred` tab with live count badge, and automatic cross-device sync via `lawProgress.starredSections` (`{ v, t }` tombstone merge).

## Previous Paper 2 Highlights (v6.2–v6.3)

- **Dedicated Paper 2: Business Laws Studio (`P2 Law`)** — Separate top-level section (sidebar + bottom tab bar + `law-papers/` folder) kept 100% isolated from Paper 3 & Paper 4 libraries, mocks, and Economics Glossary.
- **3-Stage Guided Practice & Auto-Correction** — Type **(1) Sections & Provisions** → **(2) Why It Applies** → **(3) Final Verdict**, with instant offline section parsing, **wrong-section explanations** powered by the full 6-Act Section Atlas, alternate ICAI answers, keyword hit/miss chips, numerical checks (`Q3(c)` co-sureties), and a **24h SM-2 Wrong-Section Review Queue**.
- **Learn / Study Mode (Direct Answers Shown)** — Zero-typing mode showing every answer immediately in the exact **3-Topic ICAI format**: **1. Provisions Used** → **2. Explanation (Why It Applies)** → **3. Final Conclusion (*"In the light of the above provisions, ..."*)**, plus Alternate Answer toggles and interactive tap-to-reveal Comparison Tables (`MOA vs AOA`, `Sale vs Hire-Purchase`).
- **Timed Exam Mode** — Hides hints/answers until submit, then builds a per-Act report card with AI review buttons.
- **AI Examiner (Gemini Interactions API v1beta)** — Optional BYO Gemini API key (`gemini-4-hydrogen` / `gemini-3.5-flash-lite`, stored **strictly in device `localStorage`**, never synced or exported!) plus zero-key 1-tap **Copy AI Review Prompt** fallback.
- **Latest ICAI Syllabus Updates** — All prompts (`P2_LAW_AI_PROMPT`, `AI_ENRICHER_PROMPT`, and the live AI Examiner) verify and update answers according to the latest ICAI New Scheme syllabus & amendments (incl. Companies Act `Sec 2(85)` Small Company `₹10 Cr / ₹100 Cr` w.e.f. 1 Dec 2025, `Rule 3` OPC NRI Indian citizen eligibility, LLP `Sec 7` `120 days`, `Sec 22` optional common seal, and `BNS 2023`).
- **Preloaded Converted Papers (`6` PYQs, `216` Sub-Questions)** — `June 2024`, `September 2024`, `January 2025`, `May 2025`, `September 2025`, and `January 2026` (all with 3-topic ICAI Suggested Answers, alternate answers, distinction tables, and latest-syllabus notes).

## Previous Highlights (v6.0 / v6.1)

- **Modular Zero-Build Architecture** — Slim `index.html` + `styles.css` + deferred `js/{core,sync,tools,glossary,law-sections,law,app}.js` + `data/{builtin-paper,econ-glossary,formulas}.json` + `law-papers/`.
- **Adaptive iPadOS Shell & Daylight Paper Theme** — Collapsible left sidebar rail on landscape/desktop (`>= 1024px`), minimal top utility strip + floating 6-tab bottom bar on portrait/split/phone (`< 1024px`), plus **Daylight Paper** light theme alongside 4 dark themes.
- **Exam Readiness Dashboard** — Editable **Exam Countdown**, **Daily Question Goal ring**, smart **Next Best Action** card, and **Weighted Projected Score `/100`** (`P4` default | `All` | `P3`).
- **Skipped-Question Mastery (`Learn Mode`)** — Solution-first rescue mode scheduling a blind test 24h later via SM-2 spacing.
- **Master Economics Glossary (`661` Terms, `100%` P4 Coverage)** — Trigram-indexed instant search, 3D flashcards, and chapter links from the Paper 4 Roadmap.
- **Global Command Palette (`⌘K` / `Ctrl+K`)** — Jump instantly to papers, P2 Law sections, Economics glossary terms, formulas, and quick actions.
- **Lean Cloud Auto-Sync** — Keeps `progress.json` compact, merges `glossaryMeta` and `lawProgress.starredSections` with `{ v, t }` tombstones, and syncs `lawProgress` cleanly without ever syncing your Gemini API key.

## Repository Structure

```
icai-prep/
├── index.html          # Slim semantic shell
├── styles.css          # Theme tokens, iPadOS shell, Glossary & P2 Law Studio styles
├── sw.js               # v6.6 offline PWA service worker
├── data/
│   ├── builtin-paper.json
│   ├── econ-glossary.json
│   └── formulas.json
├── law-papers/         # Isolated Paper 2 Business Laws JSON bank (6 PYQs) + manifest.json
│   ├── icai-jan-2026-p2-law.json
│   ├── icai-sep-2025-p2-law.json
│   ├── icai-may-2025-p2-law.json
│   ├── icai-jan-2025-p2-law.json
│   ├── icai-sep-2024-p2-law.json
│   ├── icai-jun-2024-p2-law.json
│   └── manifest.json
├── js/
│   ├── core.js         # Constants, P2/MCQ AI prompts (latest syllabus), StorageDB, SM-2, FX
│   ├── sync.js         # GitHub Cloud Sync & debounced auto-sync
│   ├── tools.js        # CA Calculator (unchanged v5.3), Scratchpad, Pomodoro, Draggable, PWA
│   ├── glossary.js     # Economics-first trigram Glossary Studio
│   ├── law-sections.js # Complete Paper 2 Section Atlas (682 provisions, 6 syllabus Acts)
│   ├── law.js          # Paper 2 Business Laws Studio (3-stage checker, Learn Mode, AI Examiner)
│   └── app.js          # Readiness, Learn Mode, Quants Booster, Command Palette & Runner
├── papers/             # Official ICAI Paper 3 & Paper 4 MCQ bank + manifest.json
└── progress.json       # Cross-device progress sync file
```

## Preserved Features

- Exact v5.3 **12-digit CA Calculator** (keyboard + `M+`/`M-`/`MRC`/`GT`, repeat `=`, `xʸ`, `x²`, `1/x`, `eˣ`).
- Strict **CBT Exam Mode** with Pause Shield, 50-50 elimination, strike-through, Confidence ROI, 4 Chart.js analytics charts, clickable Chapter Heatmap drills, Quick-Edit, and 1-tap Official ↔ AI key override.
- Local Backup/Restore `.json` and Batch `.json` Paper Studio importer.