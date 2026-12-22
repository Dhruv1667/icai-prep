# ICAI PrepStudio v6.0 — CA Foundation Exam Studio

Offline-first, zero-build CA Foundation exam preparation web app tuned for **10.9" iPad**, desktop, and phone — hosted directly on GitHub Pages with offline PWA caching (`sw.js`).

## What's New in v6.0

- **Modular Zero-Build Architecture** — Slim `index.html` + `styles.css` + deferred `js/{core,sync,tools,glossary,app}.js` + `data/{builtin-paper,econ-glossary,formulas}.json` (no bundler required).
- **Adaptive iPadOS Shell & Daylight Paper Theme** — Collapsible left sidebar rail on landscape/desktop (`>= 1024px`), minimal top utility strip + floating frosted bottom tab bar on portrait/split/phone (`< 1024px`), plus a crisp warm editorial **Daylight Paper** light theme alongside the 4 dark themes.
- **Exam Readiness Dashboard** — Editable **Exam Countdown**, **Daily Question Goal ring**, smart **Next Best Action** mission card (prioritizes skipped questions when pending, then Paper 4 Economics focus), and **Weighted Projected Score `/100`** (`P4` default | `All` | `P3`).
- **Skipped-Question Mastery (`Learn Mode`)** — Never forget skipped questions again:
  - Analytics alert banner whenever questions are skipped (`Learn Skipped — Solution-First` vs `Retry Blind`).
  - Zero-penalty **Learn Mode** showing worked solutions, formulas, shortcuts, traps, and diagrams first — marking **Learned** schedules a blind test in **24h** via SM-2 spacing.
  - One-tap **Skip & Learn** button inside Practice Mode.
  - **SM-2 Triage** in Revision Lab (`Needs Learning`, `Due Today`, `All Wrong`, `Upcoming`, `Time-Traps`, `Starred`).
- **Master Economics Glossary (`661` Terms, `100%` P4 Coverage)** — `data/econ-glossary.json` covers every concept across Paper 4 Chapters 1–10 (`0 / 576` Paper 4 questions unmatched), with trigram-indexed instant search, chapter hints, 3D flashcards, and Quants-only terms tucked behind a `+ Quants` toggle.
- **Paper 4 (Economics) & Paper 3 (Quants) ROI Roadmaps** — Opens directly to **Paper 4: Business Economics** ranked by `ICAI Weight % × Gap` (with 1-tap `Drill →` and chapter-filtered `Glossary →`), plus a **Paper 3: Quantitative Aptitude** tab housing the Big-7 roadmap, interactive **30-Formula Rapid Recall Quiz**, and calculator shortcuts/exam traps inside the Formula Drawer.
- **Global Command Palette (`⌘K` / `Ctrl+K`)** — Jump instantly to papers, chapter drills, Economics glossary definitions, formulas, and quick actions.
- **Lean Cloud Auto-Sync & v6.0 AI Prompt** — Keeps `progress.json` compact (no longer copies paper glossaries into `customGlossary`), merges glossary flags safely with `{ v, t }` tombstones, debounces background sync after updates, and updates the Paper Studio prompt for optional Paper 3 `formulaRef` / `shortcut` / `trap` fields and rich Paper 4 glossaries.

## Repository Structure

```
icai-prep/
├── index.html          # Slim semantic shell
├── styles.css          # v6.0 theme tokens, iPadOS shell & components
├── sw.js               # v6.0 offline PWA service worker
├── data/
│   ├── builtin-paper.json
│   ├── econ-glossary.json
│   └── formulas.json
├── js/
│   ├── core.js         # Constants, v6.0 AI prompt, StorageDB, SM-2, FX, Utils
│   ├── sync.js         # GitHub Cloud Sync & debounced auto-sync
│   ├── tools.js        # CA Calculator (unchanged v5.3), Scratchpad, Pomodoro, Draggable, PWA
│   ├── glossary.js     # Economics-first trigram Glossary Studio
│   └── app.js          # Readiness, Learn Mode, Quants Booster, Command Palette & Runner
├── papers/             # Official ICAI PYQ / MTP / RTP JSON bank + manifest.json
└── progress.json       # Cross-device progress sync file
```

## Preserved Features

- Exact v5.3 **12-digit CA Calculator** (keyboard + `M+`/`M-`/`MRC`/`GT`, repeat `=`, `xʸ`, `x²`, `1/x`, `eˣ`).
- Strict **CBT Exam Mode** with Pause Shield, 50-50 elimination, strike-through, Confidence ROI, 4 Chart.js analytics charts, clickable Chapter Heatmap drills, Quick-Edit, and 1-tap Official ↔ AI key override.
- Local Backup/Restore `.json` and Batch `.json` Paper Studio importer.