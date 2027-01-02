# ICAI PrepStudio — Motion & Animations Guide (`v7.12`)

A single reference for the springy, bouncy iOS-style motion system shipped in **`v7.11`** (`c2e5371`) and expanded in **`v7.12`**, grounded in the principles from Hostinger's *How to prompt web animations* guide.

> **Core rule:** Every animation must have a clear job (spatial continuity, confirmation, hierarchy, or calm depth), run strictly on GPU-composited properties (`transform`, `opacity`, `clip-path`, SVG `stroke-dashoffset`), feel great on a **10.9" iPad** (`1180×820` / `820×1180`) and Android touch screens (`384×733`), and respect motion-tier preferences.

---

## 1. CSS Motion Tokens (`styles.css`)

Entrances, active pills, and confirmations use springy iOS overshoot curves. Dismissals and exits use a fast non-bouncy **ease-in** curve so closing feels crisp rather than sluggish.

| Token | Value | Use for |
| --- | --- | --- |
| `--spring-ios` | `cubic-bezier(0.32, 1.56, 0.50, 1)` | Tactile overshoot: sliding pill travel, modals, toasts, dropdowns, `.star-pop`, `.chip-pop`, `.stage-pass-pop`, `.sync-done` |
| `--spring-soft` | `cubic-bezier(0.22, 1.24, 0.36, 1)` | Silky gliding settle: pill width/height, view & card entrances, drawer reveals, flashcard flips, SVG rings & bar fills |
| `--spring-snap` | `cubic-bezier(0.28, 1.38, 0.42, 1)` | Ultra-snappy micro-bounce: `:active` press release (`scale(0.96)` / `0.94`), chevrons, chip taps |
| `--spring` | `var(--spring-ios)` | Default spring alias |
| `--ease-out` | `cubic-bezier(0.22, 1, 0.36, 1)` | Non-overshooting glides and `[data-motion="subtle"]` fallback |
| `--ease-exit` | `cubic-bezier(0.4, 0, 1, 1)` | Exits and dismissals: `.law-sec-card.is-closing .law-sec-drawer`, `.flash-exit-left`, `.flash-exit-right` |

---

## 2. Motion Tiers & Exam Restraint

Controlled via `data-motion` on `<html>`, OS `prefers-reduced-motion: reduce`, and `body.exam-restraint` during strict CBT Exam Mode.

| Mode | Behavior |
| --- | --- |
| `data-motion="full"` *(default)* | Full springy iOS curves, confetti particles, ambient orbs, `.star-pop`, `.chip-pop`, `.shake-soft`, `.word-reveal`, `.goal-complete-pulse`, Pomodoro halo. Explicitly overrides OS `prefers-reduced-motion`. |
| `data-motion="subtle"` | Neutralizes spring overshoot (`--spring-*` → `--ease-out`); keeps calm glides/fades/rings. Disables bounce/shake/pulse/burst/halo animations and renders `.word-reveal` immediately visible. |
| `data-motion="reduced"` *(or OS reduced when not `full`)* | Enforces instant `0.01ms` animations/transitions (including `::view-transition-*`), pauses orbs, skips JS slide/delay gates, and immediately reveals `.reveal-on-scroll` and `.word-reveal`. |
| `body.exam-restraint` | Pauses ambient/celebratory FX (`.aurora-orb`, Pomodoro halo, `.goal-complete-pulse`, `.star-pop`, `.syncing`/`.sync-done` pulses, confetti particles) while keeping study UI responsive. |

---

## 3. `FX` JavaScript API (`js/core.js`)

All motion helpers are exported from `FX`:

| Function | Signature / Options | Purpose & Key Guarantees |
| --- | --- | --- |
| `FX.getMotionLevel()` | `() => 'full' \| 'subtle' \| 'reduced'` | Reads `document.documentElement.getAttribute('data-motion') \|\| 'full'`. |
| `FX.moveActivePill()` | `(container, activeBtn, { cls = 'nav-slide-pill', instant = false, variant = '' })` | Maintains a single `<span class="nav-slide-pill" aria-hidden="true">` under active nav buttons and adds `.has-slide-pill` to `container`. Hides cleanly when hidden/zero-rect. Snaps instantly on first paint, re-reveal, `instant: true`, or `reduced`. **Scale-invariant:** detects active CSS transform scaling (`sx = cr.width / container.offsetWidth`); uses unscaled `offsetLeft/Top/Width/Height` for direct children (or `rect / scale` fallback) so pills never shrink mid-morph. |
| `FX.triggerClassAnim()` | `(el, cls, cleanupMs = 450, { fullOnly, respectExam } = {})` | Restarts CSS class animations cleanly on rapid re-taps via per-class timers stored on `el._animTimers` (`Map`). Respects `reduced`, `fullOnly`, and `exam-restraint`. |
| `FX.runThemeTransition()` | `(fn)` | Wraps theme DOM changes in `document.startViewTransition` outside `reduced` motion (`220ms` root cross-fade). Safely swallows abort rejections and falls back to calling `fn()` directly if unsupported or thrown before invocation. |
| `FX.confetti()` | `({ count = 56, spread = 1, originEl = null, x = null, y = null })` | Canvas particle burst capped at `220` particles, DPR-capped at `2`. Targets `originEl`'s center rect or explicit numeric `(x, y)`. Runs only when `full` and not `exam-restraint`. |
| `FX.animateNumber()` | `(el, target, { suffix = '', decimals = 0, duration = 520 })` | Smooth cubic ease-out counter (instant in `reduced` mode). |
| `FX.observeScrollReveals()` | `(root = document)` | Single lazy `IntersectionObserver` (`threshold: 0.08`) + `WeakSet` guard. Adds `.is-revealed` once and unobserves. Reveals immediately under `reduced` or when `IntersectionObserver` is unavailable. |
| `FX.initScrollProgress()` | `()` | Singleton passive `scroll` + `resize` listener throttled via `requestAnimationFrame`. Lazily creates `#scroll-progress-bar` (`2px` fixed top hairline) and drives `transform: scaleX(ratio)` (`opacity: 0` when `maxScroll <= 40`). |
| `FX.updateNavActive()` | `(view)` | Syncs active nav state across topbar/bottom/sidebar nav controls. |

---

## 4. Component & Feature Motion Map

### Chrome, Navigation & Ambient Layer
- **Floating 3-island topbar:** Symmetric `1fr auto 1fr` grid with true viewport centering (`cx ≈ 589.99px` on `1180px` width).
- **Sliding "liquid" active pills (`.nav-slide-pill`):** Used on `#topbar-quick-nav`, `#ref-switch-bar .ref-seg-tabs` (`.is-law` purple / `.is-econ` green tints), and `.bottom-tabbar`.
- **Center island morph (`.topbar-center-morph`):** `scale(0.90) → 1` (`280ms var(--spring-ios)`) when swapping between primary quick-nav and the Reference switcher. Pills measure scale-invariantly so `.nav-slide-pill` stays exact (`≤ 0.2px` delta).
- **Tools dropdown & left sidebar:** `#tools-dropdown` pops from `top right` (`280ms var(--spring-ios)`) with `22ms` `.tools-menu-item` staggers; sidebar drawer slides in with `22ms` `.side-nav-btn` staggers and springy `<details class="sb-tools-drop">` chevron/reveal.
- **Scroll-tracking hairline (`.scroll-progress-bar`):** `2px` fixed top gradient bar (`transform-origin: 0 50%`, zero vertical layout height).
- **Cloud Sync micro-interaction:** `.cloud-status-btn.syncing` spins/pulses while active; on success, morphs to green `✓` with `.sync-done` (`360ms var(--spring-ios)`) and restores `☁` after `1200ms` (guarded per button against overlapping syncs).
- **Pomodoro live cue:** Subtle expanding halo ring (`::after`) on `#btn-tools-menu .tools-active-dot` while running.
- **Zero-blur ambient orbs (`.aurora-orb`):** Pure multi-stop `radial-gradient` layers (`opacity: 0.65`, **no** `filter: blur(...)`) drifting via `transform` only.

### Home, Dashboard & Analytics (`js/app.js`)
- **Hero greeting word reveal (`.word-reveal`):** Short plain-text headline (`≤ 8` words, escaped via `escHtml`) drifts up `12px → 0` with `55ms` per-word stagger (`460ms var(--spring-soft)`).
- **Staggered entrances (`.stagger-in`):** `translateY(14px) scale(0.96) → rest` (`380ms var(--spring-soft)`, `38ms` steps, `--stagger-i` capped at `5`), applied to Hero (`0`), 3 subject cards (`1..3`), Quick Strip (`4`), KPI tiles (`0..4`), and only the first `6` Paper Library cards.
- **One-shot viewport reveals (`.reveal-on-scroll`):** Used strictly on low-count sections (Home KPI wrapper, Review Queue card, Roadmap rows) — never on large Paper/Glossary/Law lists.
- **Daily Goal SVG ring & completion celebration:** `.goal-ring-fg` draws via double-`rAF` `stroke-dashoffset` (`780ms var(--spring-soft)`). Newly crossing `< 100% → ≥ 100%` (never on initial boot!) triggers `.goal-complete-pulse` + `FX.confetti({ originEl, count: 32, spread: 0.78 })`.
- **Report & heatmap fills:** Double-`rAF` transitions on `#an-gauge-fg`, `#rev-cause-bars`, and `#master-heatmap` bars (`--spring-soft`).

### Study Micro-Interactions (`js/law.js`, `js/glossary.js`, `js/app.js`)
- **Law Section expandable drawers:** `.law-chev` rotates `180deg` with `--spring-ios` without destroying the icon node. Opening cancels any pending close timer (`sectionCloseTimers`), removes `.is-closing`, and expands with `content-visibility: visible`. Closing fades/lifts out via `.is-closing` (`--ease-exit`) and clears `slot.innerHTML` after `175ms` (instant in `reduced`). `jumpToSectionCard()` preserves `v7.10.1` instant `behavior: 'auto'` scroll + second-`rAF` alignment.
- **Star-pop (`.star-pop`):** Newly starred Law sections and Econ Glossary cards/popovers bounce (`scale` spring + amber radial `::after` ring, `420–440ms`). Targets are resolved safely via `dataset` equality (zero selector string interpolation).
- **P2 Law 3-Stage Runner:** Directional stage slides (`.law-stage-enter-next` / `.law-stage-enter-prev`, `280ms var(--spring-ios)`), verdict chip pop (`.chip-pop`), wrong-section damped shake (`.shake-soft`), and pass pop (`.stage-pass-pop`).
- **MCQs & Flashcards:** `.q-card.slide-next/prev`, `.opt-btn.correct` / `.wrong`, SVG checkmark draw, 50-50 elimination dim/scale (`.eliminated-5050`), bouncy `560ms var(--spring-soft)` flashcard flip, and directional tilt-slide (`.flash-exit-right` / `.flash-exit-left` with `--ease-exit` for `165ms` under `gradingLock`, followed by `.flash-enter-in` with `--spring-ios`).

---

## 5. Performance & Mobile/Touch Guardrails

Lessons applied from the *How to prompt web animations* pre-publish checklist:

1. **No scroll hijacking:** Standard native vertical scrolling everywhere (especially long Reference lists of `1,214` Law sections and `607` Glossary terms).
2. **GPU-composited properties only:** No `width`/`height`/`margin`/`padding` keyframe loops, no layout transitions on `.law-sec-card`/`.gloss-card` lists, and no runtime `filter: blur(...)` animation on `.aurora-orb`.
3. **Touch-first hover gating:** All `:hover` transform/lift/scale rules live strictly inside `@media (hover: hover) and (pointer: fine)` so iPad/phone taps never stay stuck lifted; touch feedback comes from `:active` spring presses instead.
4. **Capped staggers & lazy reveals:** `.stagger-in` caps `--stagger-i` at `5` (first `6` paper cards only), keeping large lists instantaneous.
5. **Transform-safe measurement:** `FX.moveActivePill()` ignores active parent `scale()` transforms so sliding pills always match button bounds.

---

## 6. Prompting Framework & Ready Templates (for Future Tweaks)

When requesting a new animation or adjustment, use the 3-part **Context · Feeling · Behaviour** framework with **exact numbers** (`ms`, `px`, `scale`), not vague adjectives:

1. **Context:** Where it lives (view, element selector, trigger event).
2. **Feeling:** Intended mood (`springy iOS bounce`, `calm subtle glide`, `crisp instant exit`).
3. **Behaviour:** Exact properties (`transform`, `opacity`, `stroke-dashoffset`), direction, curve token (`--spring-ios` / `--spring-soft` / `--spring-snap` / `--ease-exit`), exact duration in `ms`, stagger step, and motion-tier behavior (`full` / `subtle` / `reduced` / `exam-restraint`).

**Template — Micro-interaction:**
> On `[component/button selector]` when the user `[clicks / submits / toggles]`, animate `[state A]` into `[state B]` over `[240ms]` using `[var(--spring-ios)]` (`transform` + `opacity` only). On dismissal/exit, use `var(--ease-exit)` over `[160ms]`. Guard with `FX.triggerClassAnim` (`{ fullOnly: true, respectExam: true }`) and disable motion under `[data-motion="subtle"]` and `[data-motion="reduced"]`.

**Template — Entrance / Reveal:**
> Inside `[low-count view section]`, fade in from `opacity: 0` and `translateY(14px) scale(0.96)` to rest over `380ms var(--spring-soft)`. Stagger items by `38ms`, capped at `6` visible items. Use `FX.observeScrollReveals` (`threshold: 0.08`, one-shot) only below the fold; never apply to dense 100+ item lists.

---

## 7. `v7.12` Seamless iOS Motion Additions

All `v7.12` additions strictly preserve GPU-only compositing (`transform`, `opacity`, `clip-path`, SVG `stroke-dashoffset`), zero `filter: blur(...)` animation loops, touch-safe hover gating (`@media (hover: hover) and (pointer: fine)`), and zero layout thrashing on the `607` Glossary / `1,214` Law card lists.

| Category | Key Classes / Selectors | Motion Spec |
| --- | --- | --- |
| **Directional View Transitions** | `html[data-vt-dir="next" \| "prev" \| "fade"]`, `.view-section.view-enter-next/prev` | `next`: old slides `-18px` (`190ms var(--ease-exit)`), new enters `+20px → 0` (`320ms var(--spring-soft)`). `prev` mirrors direction. `fade`: `220ms var(--ease-out)`. CSS fallback `0.34s var(--spring-soft)`. |
| **Smooth Ease-In Closes** | `.modal-overlay.is-closing` (`.modal-backdrop`), `.cmdk-overlay.is-closing` (`.cmdk-backdrop`), `.tools-dropdown.is-closing`, `.gloss-popover.is-closing`, `.tool-drawer.is-closing` | Backdrop `160ms var(--ease-exit)` + `.modal-box` `scale(0.94) translateY(12px)`; CmdK `150ms`; Tools dropdown `140ms` (`translateY(-8px) scale(0.90)`); Glossary popover `140ms` (`glossPopOut`); Tool drawers `160ms` (`translateY(20px) scale(0.94)`). |
| **Expanded Gliding Pills** | `.nav-slide-pill` inside `.subj-switcher` / `.score-switch` / `.proj-switch`, `.law-act-tabs` / `.law-act-bar`, `.law-sec-mode-bar` / `.law-sub-bar`, `.ref-sub-toggle`, `.law-stepper` / `.law-stage-tabs` + `.law-stage-prog-fill`, `#rev-triage-pills`, `#review-filters`, `#notes-filter-bar`, `#gl-filter-pills`, `.az-rail`, `#pad-mode-bar` / `#pad-drawer .drawer-head .flex` | Single sliding pill with semantic tints (`.is-law`/`.is-purple`, `.is-econ`/`.is-green`, `.is-star`/`.is-amber`), matching container radii, and cleared static active fill/border/shadow with theme-adaptive WCAG AA active text colors. `.law-stage-prog-fill` drives `scaleX` over `0.38s var(--spring-soft)`. |
| **Tap Ripple & Spotlight** | `.tap-ripple-layer`, `.tap-ripple`, `.has-spot` | Non-clipping `.tap-ripple-layer` runs `0.52s var(--ease-out)` radial burst (`scale 0 → 2.4`, `opacity 0.22 → 0`). `.has-spot` radial `280px` pointer glow is strictly gated inside `@media (hover: hover) and (pointer: fine)` + `[data-motion="full"]` (`opacity 0.12` dark / `0.07` daylight; uses `::after` on `.paper-card`/`.ex-card` to preserve their left accent stripe and `z-index: -1` inside `isolation: isolate`). |
| **Swipe-to-Grade & Filter Settle** | `.is-swiping`, `.flash-inner.flipped.is-swiping`, `[data-swipe-dir="right" \| "left"]`, `.filter-settle` | Drag disables transition and applies `translate3d(var(--swipe-x), var(--swipe-y), 0) rotate(var(--swipe-rot))` (preserving `rotateY(180deg)` when flipped). Live emerald/amber inset edge glow scales by `abs(--swipe-ratio)`. `.filter-settle` lifts the list wrapper `translateY(8px) → 0` (`0.24s var(--spring-soft)`) without touching individual cards. |
| **Chrome, Tools & Feedback** | `body.topbar-scrolled`, `.scroll-top-fab`, `.toast`, `.pomo-ring-*`, `.calc-display-pop`/`.calc-display-err`, `.pad-clear-flash`, `.jump-arrive-glow`, `.btn-morph-done`, `.card-saved-pulse`, `.theme-icon-spin`, `.known-pop`, `.check-svg-pop`, `.chip-pop`, `#q-num-pill::before`, `.cmdk-item.is-active` | Elevated topbar glass on scroll; `38px` circular `#scroll-top-fab` (`0.32s var(--spring-ios)`); dynamic-island toast pop + hairline progress bar; Pomodoro `156px` SVG ring with stacked `.pomo-phase-lbl` + `.pomo-time-val` (`stroke-dashoffset 0.9s linear`, pulse when running, burst when done); Calc LCD pop/shake; Pad clear wipe; `Sec 32(2)` emerald/violet arrival glow (`1.1s`); button checkmark morph & green card save pulse; theme icon `360°` spin; Economics Known pop; leading runner dot shimmer. |
| **Strict Motion Tiers** | `[data-motion="subtle"]`, `body.exam-restraint`, `[data-motion="reduced"]`, `@media (prefers-reduced-motion: reduce)` | All `v7.12` ripples, spotlights, swipe edge glows, progress hairlines, shimmers, pulses, and bounce morphs neutralize in `subtle`, collapse to `0.01ms` (including `html[data-vt-dir]::view-transition-*`) in `reduced`/OS reduced, and pause celebratory/ambient FX (incl. swipe edge glow) in `exam-restraint`. |

---

## 8. Verification Snapshot

### `v7.11` (`c2e5371`)
- **Static & Node `vm` QA:** `8/8` JS/SW files syntax-checked, CSS braces balanced (`depth=0`), `0` undefined custom properties (`62` defined), `15/15` `dvh` declarations paired with `vh` fallbacks, `0` blur filters on `.aurora-orb`, `5/5` `:hover` transforms gated, `243` unique HTML IDs, `3/3` SW caches on `icai-prepstudio-v7.11-{shell,cdn,data}`, `0` secrets in diff, and `15/15` Node `vm` integration checks passing.
- **Live Playwright QA:** Checked at `1180×820` (`dpr=2`, dark & Daylight Paper), `820×1180`, `721×800`, and `384×733` (`has_touch=True`). `0` console/page errors, `0` HTTP `>=400`, `0` horizontal overflow, center island `cx: 589.99px` (`Δ -0.01px`), Law drawer open/close & `Sec 32(2)` jump (`top: 111.52px`), star-pop, Cloud Sync `✓` morph & revert, flashcard tilt-slide, motion tiers, SW `v7.11` activated, and post-fix `.nav-slide-pill` bounds (`ΔW -0.19px`, `ΔH 0`, `Δleft 0`, zero clipping on `1214`).

### `v7.12` Target
- All `3` `sw.js` caches bumped to `icai-prepstudio-v7.12-{shell,cdn,data}`, `index.html` title & `.v-chip` bumped to `v7.12`, CSS braces balanced (`depth=0`), `0` undefined custom properties, all `15/15` `dvh` paired with `vh`, `0` ungated `:hover` transforms, `0` `.aurora-orb` blurs, `242` unique HTML IDs (`0` dupes) & `6/6` valid `for=` labels, and `sw.js` `vm.Script` passing.

---

*Reference:* Hostinger — *How to prompt web animations* (5 animation types, motion vocabulary, exact-number tuning, 3-part prompting framework, and pre-publish mobile/performance checklist).
