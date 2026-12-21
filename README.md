# ICAI PrepStudio

Offline-first, single-file CA Foundation exam prep studio for **Paper 3 (Quantitative Aptitude)** and **Paper 4 (Business Economics)**, built to run on GitHub Pages, desktop browsers, and iPadOS Safari PWA.

## Highlights

- **Guided Practice & Strict CBT Exam Modes** — ICAI `+1 / −0.25` negative marking, per-question pacing rings (`72s` target), live Practice Mode score tracker, `Skip → Left` quick jump, option strikethrough, confidence tags (`Sure / 50-50 / Guess`) for negative-marking ROI analytics, and a pause shield that freezes timers.
- **iPad 10.9" Tuned Responsive Layout (v5.3)** — Crisp 1-row landscape / 2-row portrait header, balanced bento KPI grids with zero orphan slots, 2-column Library & Glossary in both landscape (`1180×820`) and portrait (`820×1180`), single-row Runner bar above the fold in landscape, and non-overlapping side-by-side floating tools (Formulas/Scratchpad docked left, Calculator docked right).
- **Revision Lab** — Leitner 2-streak mistake mastery queue, skipped queue, time-trap (`>72s`) tracker, 3D active-recall flashcards, 50-50 elimination trainer, 45s speed blitz, and practical numerical/table/SVG lab.
- **Glossary Studio** — Case-insensitive deduplicated concept dictionary backed by a cached trigram inverted index, progressive rendering (`48` terms per batch with `Show More` / `Show All`), selective KaTeX rendering, `Practice These Qs →` drill launch from any term's MCQ matches, and filter-aware 3D term recall flashcards.
- **Built-in Draggable Study Tools** — 12-digit CA calculator with physical keyboard routing, constant repeat `=`, `xʸ` (`^`), `x²`, `1/x`, and `eˣ` (for Paper 3 TVM, variance, and Poisson numericals), rough scratchpad (4 ink colors, mouse/touch/Apple Pencil), and searchable KaTeX formula sheet (locked in Exam Mode).
- **Analytics & Clickable Master Heatmap** — Chapter accuracy, pacing charts, speed vs. accuracy quadrants, score trends, and a cross-paper chapter heatmap where every tile (plus a `Practice Weakest` button) launches a targeted chapter drill.
- **Paper Studio & Cloud Sync** — Batch `.json` importer, basic client-side PDF extractor, GitHub-backed `papers/manifest.json` catalog sync, cross-device `progress.json` merge sync (same repo or separate private repo), and full JSON backup/restore.

## Included Paper Bank

- **Paper 4 (Business Economics):** Built-in January 2026 PYQ (100 Qs) + January/May/September 2026 RTPs + January/May 2026 MTP Series 1 & 2 (`papers/`)
- **Paper 3 (Quantitative Aptitude):** January/May/September 2026 RTPs (`papers/`)

## Repository Structure

```text
index.html        Single-file app shell, styles, built-in data, and engine
sw.js             Offline PWA service worker (cache-first CDN, network-first shell/papers)
papers/           Imported paper JSON files and manifest.json catalog
progress.json     Cross-device synced study progress (managed via Cloud Sync)
```

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `A` / `B` / `C` / `D` | Select option (when Calculator is closed) |
| `←` / `→` | Previous / Next question |
| `P` | Pause / Resume session & freeze timers |
| `C` | Toggle 12-digit CA Calculator |
| `F` | Toggle Formula Sheet (Practice Mode) |
| `S` | Toggle Rough Scratchpad |
| `H` / `M` | Toggle Hint (Practice) / Mark for Review (Exam) |
| `Space` | Flip 3D Flashcard (Revision Lab & Glossary Drill) |
| `1` / `→`, `2` / `←` | Grade flipped Glossary card (Know It / Still Shaky) |
| `/` | Focus search box on Library or Glossary |
| `Esc` | Resume if paused, or close active drawers/modals |

## Local Development

Serve the directory over HTTP (recommended so the service worker and `./papers/manifest.json` load cleanly):

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000`.