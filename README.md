# ICAI PrepStudio v7.12 — CA Foundation Exam Studio

Offline-first, zero-build CA Foundation exam preparation **installable PWA** tuned for **10.9" iPad**, desktop, and **Android Chrome** — hosted directly on GitHub Pages with offline PWA caching (`sw.js`).

## What's New in v7.1–v7.12

- **Seamless iOS Motion Upgrade (`v7.12`)** — Upgraded the motion system with directional View Transitions (`next` / `prev` / `fade` + CSS fallbacks), smooth ease-in closing transitions (modals, Command Palette, Tools dropdown, Glossary popover, floating tool drawers), expanded gliding `.nav-slide-pill` segmented indicators (Home Projected Score switcher, Law Act/sub-filter/Atlas tabs, 3-stage stepper + animated `.law-stage-prog-fill` connector, Review/Notes/Glossary/A–Z bars, Scratchpad mode bar), non-clipping `.tap-ripple` feedback & desktop-only `.has-spot` radial pointer spotlights, touch swipe-to-grade flashcards with live emerald/amber edge tints, `.filter-settle` crossfades, scroll-reactive topbar glass + `#scroll-top-fab` floating pill, dynamic-island toast hairline progress, Pomodoro SVG countdown ring + completion pulse, Calculator LCD pop/error shake, Scratchpad clear flash, `Sec 32(2)` `.jump-arrive-glow`, button checkmark morphs (`.btn-morph-done`) & card save pulse (`.card-saved-pulse`), theme icon spin, `.known-pop` / `.check-svg-pop`, strict motion-tier/exam-restraint guards, and `v7.12` cache bump across all 3 `sw.js` caches.
- **Springy iOS-Style Motion System (`v7.11`)** — Added GPU-composited spring tokens (`--spring-ios`, `--spring-soft`, `--spring-snap`, `--ease-exit`), gliding liquid active pill (`.nav-slide-pill` in top quick-nav, Reference switcher with Law purple / Econ green tints, and mobile bottom bar), floating island morph (`.topbar-center-morph`), bouncy `#tools-dropdown` & sidebar drawer staggers, animated `<details>` disclosure reveal, zero-blur multi-stop radial aurora gradients, `2px` scroll-tracking hairline (`.scroll-progress-bar`), one-shot `.reveal-on-scroll` & hero `.word-reveal`, Cloud Sync spin/pulse + `✓` morph (`.sync-done`), Pomodoro halo dot, Daily Goal SVG ring sweep + completion burst, View Transition theme cross-fade, `.star-pop` amber ring burst, Law expandable `.law-chev` rotation & smooth `--ease-exit` close, 3-stage runner directional slides / `.chip-pop` / `.shake-soft` / `.stage-pass-pop`, MCQ 50-50 shrink-fade, tilted directional flashcard exit/enter, hover-lift touch guards (`@media (hover: hover) and (pointer: fine)`), strict `subtle` / `reduced` / `prefers-reduced-motion` / `exam-restraint` tiers, and `v7.11` cache bump across all 3 `sw.js` caches.
- **Expandable Detailed Law Section Cards & Natural Sorting (`v7.10`)** — Sorted Paper 2 Law Sections in exact **statutory order** (`30`, `30(1)`, `30(2)`… `30(10)`, `32`, `32(1)`, `32(2)`, `25 Explanation 1`, `Rule 3`, `Schedule`); added tap-to-expand **Detailed Provision Drawers** (showing Bare Act `LAW_SECTION_DETAILS`, lazily harvested & deduplicated PYQ `modelAnswer.provision` & `syllabusNote` with clearly labeled parent fallback, clickable parent/child sub-section jump pills, linked PYQs with 1-tap `Practice Q →`, amber `commonWrongSections` exam traps, and quick Note / `⚡ Drill Card` / Collapse actions); upgraded search to index exact sub-sections, `LAW_SECTION_DETAILS`, and concise PYQ provisions with debounced caching; and bumped all 3 `sw.js` caches to `v7.10`.
- **Floating 3-Island Topbar & Hardening (`v7.9`)** — Replaced the full-width top bar strip with **3 compact frosted-glass floating islands** on a symmetric 3-column grid so the enlarged center pill nav (`Home | Law | MCQs | Review | Ref`) and docked Reference switcher (`← All | ⚖ Law Sections | 📖 Econ Glossary | 📝`) sit **dead-center** across viewports and themes (`cobalt`, `amoled`, `emerald`, `warm`, `daylight`), with compact `☰ CA` and `☁ ⋯` side capsules, tighter top spacing, `.lock-in-exam` on remaining nav buttons, updated `600+` Economics glossary copy, and `v7.9` service worker cache bump.
- **Hardening, Accessibility & Visual Polish (`v7.8`)** — Hardened offline Service Worker caching (`status === 200`, non-redirected, `Promise.all` shell install, navigate-only fallback, normalized `/` ↔ `index.html` keys, scope-anchored `/data/` & `/papers/` matching, precached P3/P4 papers & core KaTeX `.woff2` fonts), refreshed maskable icon to stay strictly within the adaptive `r ≤ 204px` safe circle, improved keyboard/ARIA accessibility & cross-theme WCAG AA contrast, fixed Zen Mode palette/header & `.flash-face-back` sizing, scaled Law question text via `--q-font-scale`, and tightened sticky/responsive layout polish across iPad and phone viewports.
- **Centered Question Selector Strip (`v7.7`)** — The Paper 2 Law runner question bar now includes **pinned far-left `‹` / far-right `›` Previous & Next buttons**, soft edge fades, hidden scrollbar, **smooth auto-centering** on the active question pill (with reduced-motion support & zero snap-back flash across actions), and **automatic reset to Q1** whenever a new paper or drill is selected.
- **Visual QA Polish (`v7.6`)** — Made the **Reference** segmented switcher **sticky & solid-backed** on iPad/desktop (`overflow-x: clip`) so flipping `Law Sections` ↔ `Econ Glossary` from deep scroll preserves exact scroll offset; wrapped **all 6 syllabus Act tabs** cleanly on iPad (no clipping or scrollbar); aligned **P2 Law paper card** progress bars & single-row buttons (`Practice | Learn | Exam | Q1 Only`); and fixed `.ref-switch-bar` into a clean zero-overlap 2-row layout on narrow (`384×733`) phones.
- **Tab State & Scroll Memory (`v7.5`)** — Switching between tabs (`Home`, `P2 Law`, `MCQs`, `Review`, `Reference`, `My Notes`, `Heatmap`, `Studio`), `P2 Law` subtabs, or **`Reference`** panels (`Law Sections` ↔ `Act Cards` ↔ `Econ Glossary`) now **remembers exactly where you were** — preserving the last open `Reference` panel, exact scroll position per tab/subtab, search filters, pagination, and mounted `P2 Law` runner drafts/cursor with zero re-render flicker. Tapping the already-active tab never resets you to the top.

- **Clean Solve vs Reference Split (`v7.4`)** — Moved **P2 Law Sections & Act Flashcards/Quiz** out of `P2 Law` and combined them with **Economics Glossary** inside a new **`📖 Reference`** tab! Opening `Reference` presents a calm **2-card picker** (`⚖ Law Sections & Acts` vs `📖 Economics Glossary`) with live counts, and once inside keeps a slim 1-tap segmented switcher + `← All` button. Meanwhile, **`P2 Law`** is streamlined to **4 paper-solving tabs** (`Papers & Drills`, `Roadmap`, `Queue`, `AI & Import`) with a subtle `⚖ Sections ↗` link — zero clutter or information overload!
- **Full & Local-Only Backup Snapshots (`v7.3`)** — **💾 Backup & Restore** now lets you choose **📦 Full Snapshot** (all 9 IndexedDB stores incl. custom `lawPapers`, `githubSyncConfig`, active paused session & all `meta` keys + `localStorage` prefs & `icai_ps_gemini_key`) or **🔑 Local-Only** (only unsynced offline papers, paused session, prefs & keys — ideal alongside `⇄ Smart Sync`), with live data counts and a toggleable secret warning checkbox. Restoring a secret-free or older backup never wipes existing local tokens or API keys, and **GitHub Cloud Sync (`progress.json`) never uploads keys or tokens**.
- **Full Android PWA Compatibility (`v7.2`)** — Added `manifest.webmanifest`, crisp raster PNG icons (`192×192`, `512×512`, `maskable 512×512` adaptive icon, `180×180` Apple touch icon in `icons/`), **4 Android home-screen app shortcuts** (`P2 Law Studio`, `Act Cards & Quiz`, `P3/P4 MCQs`, `Econ Term Quiz`), in-app **`📲 Install App`** button (`⋯ More` sheet & `⌘K` via `beforeinstallprompt`), **Android Back button / swipe-back support** (closes overlays/drawers and exits runners before returning to `Home`), `overscroll-behavior-y: contain` (prevents accidental pull-to-refresh wiping typed answers), theme-matched `color-scheme` for native Android dropdowns/date pickers, and `360px` compact phone safety rules.
- **Unified `FULL QUESTION` Box (`v7.1`)** — Paper 2 Law shows single-part `facts` + `question` together in one block and auto-expands shared-case multi-part questions (`25` groups across all `6` PYQs) with chronological setup facts + all sub-parts highlighted (`Answering now`) and clickable sibling jumps.

## Previous Highlights (v7.0)

- **Unified `Home` Hub + Separate `P3/P4 MCQs` Tab** — `Home` now brings **all 3 papers** (`P2 Business Laws`, `P3 Quants`, `P4 Economics`) together in one clean dashboard with readiness ring, exam countdown, resume banner, quick-launch strip (`Act Cards`, `Econ Quiz`, `My Notes`, `Smart Sync`, `Heatmap`, `Studio`), and combined KPIs. The Paper 3 & 4 library moved cleanly into its own dedicated **`P3/P4 MCQs`** tab!
- **Mobile 6-Slot Bottom Bar + `⋯ More` Sheet** — Clean `< 1024px` tabs (`Home`, `P2 Law`, `MCQs`, `Review`, `Reference`, `More`) tuned for `384×733` phones; `More` opens instant access to `My Notes`, `Act Cards`, `Econ Quiz`, `Heatmap`, `Paper Studio`, `Cloud Sync`, `Backup`, and `Appearance`.
- **Personal Notes for Glossary Terms, P2 Acts & P2 Sections** — Tap **`📝`** on any Glossary term card (or inline popover), any P2 Section card, or at the top of any Act tab (`Ch 2`–`Ch 7`) to add memory hooks, exceptions, or exam traps. Notes appear automatically inside Act Flashcards, Practice/Learn answers, and are searchable + synced across devices (`glossaryMeta.notes`, `lawProgress.sectionNotes`, `lawProgress.actNotes` via tombstone-safe `mergeTextMaps`).
- **Unified `My Notes` Hub** — Browse, filter (`All`, `Acts`, `Sections`, `Glossary`), search, edit, and **`📋 Copy All`** personal notes in one Markdown-exportable view.
- **P2 Act & Section 3D Flashcards + 4-Option Quiz (`⚡ Act Cards`)** — Study any syllabus Act, `★ Starred`, `Asked in PYQs`, `📝 Noted`, or `🆕 Updated` provisions in **`Sec → Law`**, reverse **`Law → Sec`**, or fast **`4-Option Quiz`** (same-Act distractors, auto-starring missed flip cards, keyboard shortcuts `Space`/`1`/`2`/`A`–`D`).
- **Economics 4-Option Term Quiz (`🎲 Option Quiz`)** — Inside Glossary Studio, drill `Def → Term` or `Term → Def` with 4 real options (matching real Paper 4 MCQ exam format) using same-chapter distractors.
- **Updated/Amended Provision Filter** — Filter the 682-provision Section Atlas by `🆕 Updated` to quickly revise amended limits (`Sec 2(85)` ₹10 Cr/₹100 Cr, `Rule 3`, `Sec 22`, `LLP Sec 7` 120d, `BNS 2023`, omitted sections).

## Previous Highlights (v6.6–v6.7)

- **Smart Side-by-Side `⬆ Upload` & `⬇ Download` (Inside `☁` Cloud Button) + `⇄ Smart Sync` on Home** — Opening `☁` automatically compares **This Device** vs **GitHub Cloud** (attempts, wrong, P2 mastered, P2 ★, personal notes) and highlights the recommended action on side-by-side **Upload** / **Download** buttons with exact `+N` deltas.
  - **Smart Upload** skips redundant pushes if already in sync, warns and **merges safely** if GitHub has newer items from another device, and prevents an empty device from wiping cloud progress.
  - **Smart Download** pulls only what's newer (read-only friendly, no token needed for public repos), never pushes back, and refreshes the active view immediately.
  - **Compact `384×733` Phone Layout (`v6.7`)** — Zero horizontal overflow on 1080p DPR 2.81 Android Chrome with height-aware drawers, modals, calculator, and scratchpad.

## Previous Highlights (v6.4)

- **Complete Paper 2 Section Atlas (`682` Provisions across the 6 Syllabus Acts)** — Dedicated [js/law-sections.js](js/law-sections.js) module with **Act-wise tabs** (`All Acts`, `⭐ Starred`, `Contract Act`, `Sale of Goods Act`, `Partnership Act`, `LLP Act`, `Companies Act`, `Negotiable Instruments Act`), instant search, `In PYQs` filter, zero-lag pagination, and **no out-of-syllabus Acts**.
- **⭐ Star Important Sections (Cloud Synced)** — One-tap Star toggle on every section card, dedicated `⭐ Starred` tab with live count badge, and automatic cross-device sync via `lawProgress.starredSections` (`{ v, t }` tombstone merge).

## Previous Paper 2 Highlights (v6.2–v6.3)

- **Dedicated Paper 2: Business Laws Studio (`P2 Law`)** — Separate top-level section (sidebar + bottom tab bar + `law-papers/` folder) kept 100% isolated from Paper 3 & Paper 4 libraries, mocks, and Economics Glossary.
- **3-Stage Guided Practice & Auto-Correction** — Type **(1) Sections & Provisions** → **(2) Why It Applies** → **(3) Final Verdict**, with instant offline section parsing, **wrong-section explanations** powered by the full 6-Act Section Atlas, alternate ICAI answers, keyword hit/miss chips, numerical checks (`Q3(c)` co-sureties), and a **24h SM-2 Wrong-Section Review Queue**.
- **Learn / Study Mode (Direct Answers Shown)** — Zero-typing mode showing every answer immediately in the exact **3-Topic ICAI format**: **1. Provisions Used** → **2. Explanation (Why It Applies)** → **3. Final Conclusion (*"In the light of the above provisions, ..."*)**, plus Alternate Answer toggles and interactive tap-to-reveal Comparison Tables (`MOA vs AOA`, `Sale vs Hire-Purchase`).
- **Timed Exam Mode** — Hides hints/answers until submit, then builds a per-Act report card with AI review buttons.
- **AI Examiner (Gemini Interactions API v1beta)** — Optional BYO Gemini API key (`gemini-4-hydrogen` / `gemini-3.5-flash-lite`, stored **in device `localStorage`**, never synced to GitHub Cloud — only included in local Backup `.json` when 'Include secrets' is checked) plus zero-key 1-tap **Copy AI Review Prompt** fallback.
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
├── manifest.webmanifest # Android/iOS installable PWA manifest & 4 launcher shortcuts
├── icons/              # 192px, 512px, maskable-512px & 180px Apple touch PNG icons
├── sw.js               # v7.12 offline PWA service worker (shortcut-safe nav caching)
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
│   ├── core.js         # Constants, P2/MCQ AI prompts (latest syllabus), StorageDB, SM-2, FX, mergeTextMaps
│   ├── sync.js         # GitHub Cloud Sync & debounced auto-sync
│   ├── tools.js        # CA Calculator (unchanged v5.3), Scratchpad, Pomodoro, Draggable, PWA
│   ├── glossary.js     # Economics-first trigram Glossary Studio (notes & 4-option quiz)
│   ├── law-sections.js # Complete Paper 2 Section Atlas (682 provisions, 6 syllabus Acts)
│   ├── law.js          # Paper 2 Business Laws Studio (3-stage checker, Learn Mode, Act/Sec notes, Act Cards/Quiz, AI Examiner)
│   └── app.js          # Unified Home Hub, P3/P4 MCQs, My Notes, Readiness, Command Palette & Runner
├── papers/             # Official ICAI Paper 3 & Paper 4 MCQ bank + manifest.json
└── progress.json       # Cross-device progress sync file
```

## Preserved Features

- Exact v5.3 **12-digit CA Calculator** (keyboard + `M+`/`M-`/`MRC`/`GT`, repeat `=`, `xʸ`, `x²`, `1/x`, `eˣ`).
- Strict **CBT Exam Mode** with Pause Shield, 50-50 elimination, strike-through, Confidence ROI, 4 Chart.js analytics charts, clickable Chapter Heatmap drills, Quick-Edit, and 1-tap Official ↔ AI key override.
- Local Backup/Restore `.json` and Batch `.json` Paper Studio importer.