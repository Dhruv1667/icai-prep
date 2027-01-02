/* ICAI PrepStudio v7.0 — Core Constants, StorageDB, SM-2 Scheduler, Motion FX & Utilities */
(() => {
  'use strict';

  const CAUSE_TAGS = ['Concept Gap', 'Formula Slip', 'Silly / Misread', 'Time Crunch'];

  const CHAPTERS_P4 = [
    'Ch 1: Nature & Scope',
    'Ch 2: Demand & Supply',
    'Ch 3: Production & Cost',
    'Ch 4: Price Determination',
    'Ch 5: Business Cycles',
    'Ch 6: National Income',
    'Ch 7: Public Finance',
    'Ch 8: Money Market',
    'Ch 9: International Trade',
    'Ch 10: Indian Economy'
  ];

  const CHAPTERS_P3 = [
    'Ch 1: Ratio, Proportion, Indices & Logarithms',
    'Ch 2: Equations',
    'Ch 3: Linear Inequalities',
    'Ch 4: Mathematics of Finance',
    'Ch 5: Permutations & Combinations',
    'Ch 6: Sequence & Series',
    'Ch 7: Sets, Relations, Functions & Limits',
    'Ch 8: Differential & Integral Calculus',
    'Ch 9: Number Series, Coding & Odd Man Out',
    'Ch 10: Direction Sense Tests',
    'Ch 11: Seating Arrangements',
    'Ch 12: Blood Relations',
    'Ch 13: Statistical Description & Sampling',
    'Ch 14: Central Tendency & Dispersion',
    'Ch 15: Probability',
    'Ch 16: Theoretical Distributions',
    'Ch 17: Correlation & Regression',
    'Ch 18: Index Numbers'
  ];

  // Official ICAI CA Foundation New Scheme Chapter Weightages (%)
  const WEIGHTS_P4 = {
    'Ch 1: Nature & Scope': 5,
    'Ch 2: Demand & Supply': 10,
    'Ch 3: Production & Cost': 10,
    'Ch 4: Price Determination': 15,
    'Ch 5: Business Cycles': 5,
    'Ch 6: National Income': 15,
    'Ch 7: Public Finance': 10,
    'Ch 8: Money Market': 10,
    'Ch 9: International Trade': 10,
    'Ch 10: Indian Economy': 10
  };

  const WEIGHTS_P3 = {
    'Ch 1: Ratio, Proportion, Indices & Logarithms': 4,
    'Ch 2: Equations': 4,
    'Ch 3: Linear Inequalities': 2,
    'Ch 4: Mathematics of Finance': 14,
    'Ch 5: Permutations & Combinations': 5,
    'Ch 6: Sequence & Series': 4,
    'Ch 7: Sets, Relations, Functions & Limits': 4,
    'Ch 8: Differential & Integral Calculus': 3,
    'Ch 9: Number Series, Coding & Odd Man Out': 5,
    'Ch 10: Direction Sense Tests': 5,
    'Ch 11: Seating Arrangements': 5,
    'Ch 12: Blood Relations': 5,
    'Ch 13: Statistical Description & Sampling': 7,
    'Ch 14: Central Tendency & Dispersion': 12,
    'Ch 15: Probability': 6,
    'Ch 16: Theoretical Distributions': 5,
    'Ch 17: Correlation & Regression': 5,
    'Ch 18: Index Numbers': 5
  };

  // Official ICAI CA Foundation New Scheme Paper 2 (Business Laws) Acts & Midpoint Weightages (%)
  const ACTS_P2 = [
    'Ch 1: Indian Regulatory Framework',
    'Ch 2: The Indian Contract Act, 1872',
    'Ch 3: The Sale of Goods Act, 1930',
    'Ch 4: The Indian Partnership Act, 1932',
    'Ch 5: The Limited Liability Partnership Act, 2008',
    'Ch 6: The Companies Act, 2013',
    'Ch 7: The Negotiable Instruments Act, 1881'
  ];

  const WEIGHTS_P2 = {
    'Ch 1: Indian Regulatory Framework': 3,
    'Ch 2: The Indian Contract Act, 1872': 25,
    'Ch 3: The Sale of Goods Act, 1930': 17.5,
    'Ch 4: The Indian Partnership Act, 1932': 17.5,
    'Ch 5: The Limited Liability Partnership Act, 2008': 7.5,
    'Ch 6: The Companies Act, 2013': 17.5,
    'Ch 7: The Negotiable Instruments Act, 1881': 12
  };

  const WEIGHTS_P2_RANGE = {
    'Ch 1: Indian Regulatory Framework': '0–5%',
    'Ch 2: The Indian Contract Act, 1872': '20–30%',
    'Ch 3: The Sale of Goods Act, 1930': '15–20%',
    'Ch 4: The Indian Partnership Act, 1932': '15–20%',
    'Ch 5: The Limited Liability Partnership Act, 2008': '5–10%',
    'Ch 6: The Companies Act, 2013': '15–20%',
    'Ch 7: The Negotiable Instruments Act, 1881': '10–15%'
  };

  const THEMES = [
    { id: 'cobalt', name: 'Midnight Cobalt', desc: 'Deep obsidian with electric sky & indigo accents', swatch: 'linear-gradient(135deg,#050811 40%,#38bdf8 100%)', metaColor: '#050811' },
    { id: 'amoled', name: 'AMOLED Stealth', desc: 'Pure #000000 canvas for crisp iPad OLED contrast', swatch: 'linear-gradient(135deg,#000000 50%,#a855f7 100%)', metaColor: '#000000' },
    { id: 'emerald', name: 'Emerald Focus', desc: 'Calm forest-slate with emerald & teal highlights', swatch: 'linear-gradient(135deg,#040c09 40%,#10b981 100%)', metaColor: '#040c09' },
    { id: 'warm', name: 'Warm Night', desc: 'Low-blue-light charcoal with warm amber accents', swatch: 'linear-gradient(135deg,#0e0a07 40%,#f59e0b 100%)', metaColor: '#0e0a07' },
    { id: 'daylight', name: 'Daylight Paper', desc: 'Crisp warm editorial paper theme for bright daytime reading', swatch: 'linear-gradient(135deg,#f6f4ef 45%,#0284c7 100%)', metaColor: '#f6f4ef' }
  ];

  const AI_ENRICHER_PROMPT = `Convert the attached ICAI CA Foundation MCQ PDF(s) into validated JSON file(s) for ICAI PrepStudio v7.0.

1. FILE OUTPUT & MULTI-PDF BATCH RULE (CRITICAL):
- Do NOT print or paste raw JSON inside the chat response.
- Use Python / code execution to assemble, validate with json.loads(), and export downloadable .json file(s).
- MULTIPLE PDFs RULE: If MORE THAN ONE PDF is attached in this prompt, you MUST export a SEPARATE, individually validated .json file for EACH PDF (NEVER merge multiple papers into one JSON).
- Filename format per PDF: icai-<mon>-<yyyy>-p<3|4>-<qa|be>.json (e.g., icai-sep-2026-p4-be.json or icai-may-2026-p3-qa-mtp1.json).
- In your chat reply, provide ONLY the downloadable .json file(s) plus ONE concise Verification Report table (Paper filename, Qs extracted, tables/stem-SVGs/explanation-SVGs count, Paper 3 shortcut/trap coverage, and any flagged keyCheck Q#s).

2. CONSISTENT EXAM MONTH, YEAR, TYPE & METADATA:
- Detect exact exam session (Month: January, May, or September; Year: YYYY) and Paper Type ("PYQ", "MTP", or "RTP").
- "meta": { "id", "title": "ICAI <Month> <Year> — Paper <3|4>: <Subject>", "subject": "CA Foundation • Paper 4" or "CA Foundation • Paper 3", "paperType": "PYQ"|"MTP"|"RTP", "examMonth", "examYear", "durationMinutes": 120, "positiveMarks": 1, "negativeMarks": 0.25 }

3. ANSWER VALIDITY, STRUCTURED keyCheck & INDEPENDENT VERIFICATION:
- Extract the official Answer Key from each PDF first.
- Independently verify EVERY question: re-solve every numerical step-by-step and verify every theory answer against ICAI CA Foundation study material.
- If the PDF official key accepts two options (e.g., C & D), set "correctAnswer": ["C", "D"].
- If your independent check DISAGREES with the PDF's printed Answer Key (possible ICAI typo or ambiguous wording), keep the official PDF key in "correctAnswer", AND add a structured "keyCheck" object so the app provides a 1-tap Official <-> AI Key toggle:
  "keyCheck": { "officialKey": "C", "aiSuggestedKey": "B", "reason": "Concise 1-2 sentence math/ICAI proof of why B is correct." }
- Run Python assertions before saving EVERY file: zero skipped Q IDs, all options A-D present, valid correctAnswer, valid JSON, zero odd $ delimiters, and 100% locked chapter names.

4. LOCKED CHAPTER NAMES (EXACT STRINGS ONLY):
Paper 4 (Business Economics):
- "Ch 1: Nature & Scope" | "Ch 2: Demand & Supply" | "Ch 3: Production & Cost" | "Ch 4: Price Determination" | "Ch 5: Business Cycles" | "Ch 6: National Income" | "Ch 7: Public Finance" | "Ch 8: Money Market" | "Ch 9: International Trade" | "Ch 10: Indian Economy"

Paper 3 (Quantitative Aptitude):
- "Ch 1: Ratio, Proportion, Indices & Logarithms" | "Ch 2: Equations" | "Ch 3: Linear Inequalities" | "Ch 4: Mathematics of Finance" | "Ch 5: Permutations & Combinations" | "Ch 6: Sequence & Series" | "Ch 7: Sets, Relations, Functions & Limits" | "Ch 8: Differential & Integral Calculus" | "Ch 9: Number Series, Coding & Odd Man Out" | "Ch 10: Direction Sense Tests" | "Ch 11: Seating Arrangements" | "Ch 12: Blood Relations" | "Ch 13: Statistical Description & Sampling" | "Ch 14: Central Tendency & Dispersion" | "Ch 15: Probability" | "Ch 16: Theoretical Distributions" | "Ch 17: Correlation & Regression" | "Ch 18: Index Numbers"

5. LATEX MATH (KaTeX) FOR PAPER 3 & NUMERICALS:
- Wrap mathematical formulas, fractions, powers, integrals, combinations, and statistics equations in inline $...$ or display $$...$$ LaTeX (e.g., $\\frac{dQ}{dP}$, $^nC_r$, $\\int x^2 dx$, $\\sigma = \\sqrt{\\frac{\\sum x^2}{n} - \\bar{x}^2}$).
- Use ₹ for Indian Rupees (never unescaped $ for currency).

6. NON-SPOILING SVGs & CLEAN TYPOGRAPHY (CRITICAL):
- ONLY put a diagram in "svg" / "svgCaption" if that diagram is ACTUALLY PRINTED inside the official ICAI question stem!
- NEVER put an explanatory diagram that reveals the answer into "svg" — instead put helpful visual explanation graphs into "explanationSvg" and "explanationSvgCaption" so they ONLY appear AFTER the user submits an answer (or reveals the solution in Learn Mode).
- Inside SVG <text> nodes, NEVER write raw underscores like Q_d, Q_s, P_1, P_e, or IC_1. Always use proper SVG <tspan> subscripts: e.g. <text x="140" y="236">Q<tspan dy="3" font-size="9">d</tspan></text>.
- Offset point/curve labels at least 12px clear of curves and gridlines so text never collides with lines.
- Palette: viewBox="0 0 420 265", bg #0b1220, grid #1e293b, axes #94a3b8, primary #38bdf8, secondary #f59e0b, highlights #10b981 / #f43f5e, text #f8fafc. No script tags, no inline event handlers.
- Data tables / Match-the-Following grids go in "table": { "caption", "headers", "rows" } (or "tables": [...]).

7. HINTS, EXPLANATIONS, LATEST ICAI SYLLABUS CHECK, PAPER 3 EXAM BOOSTERS & PAPER 4 GLOSSARY (v6.2):
- LATEST SYLLABUS CHECK: Always verify every answer and explanation against the LATEST ICAI CA Foundation New Scheme syllabus, amendments, and updated official data (e.g., May 2026 / Jan 2027 / May 2027 editions). If a printed past-paper PDF uses an outdated statistic, limit, or superseded rule, keep the printed key in "correctAnswer", note the update inside "explanation" starting with "[SYLLABUS UPDATE: ...]", and add a "keyCheck" flag if the answer letter changes.
- "hint": Concise conceptual/formula nudge WITHOUT revealing the option letter.
- "explanation": Clear step-by-step worked math (with LaTeX where helpful) or crisp ICAI reasoning (used directly in Learn Mode for skipped questions!).
- OPTIONAL PAPER 3 (QUANTS) SPEED FIELDS — strongly recommended on Paper 3 numericals so students score faster:
  - "formulaRef": exact short formula name/expression (e.g., "PVAF = [1 - (1+i)^-n] / i").
  - "shortcut": 1-sentence calculator or MCQ option-elimination trick (e.g., "Type 1 ÷ 1.08, press = 5 times, then GT, multiply by A.").
  - "trap": 1-sentence common ICAI mistake to watch for (e.g., "Quarterly compounding: divide rate by 4 AND multiply years by 4.").
- "glossary":
  - For **Paper 4 (Business Economics)** PDFs: include a RICH glossary of **40–70** economic terms, theorists, acts, institutions, curves, and ratios appearing in the paper (concise 1-sentence exam definitions; the app's master Economics dictionary also auto-links 660+ terms).
  - For **Paper 3 (Quantitative Aptitude)** PDFs: keep "glossary" minimal/optional (0–15 key stat/math terms only; the app hides Quants terms from the Economics Glossary Hub by default).

REQUIRED JSON SCHEMA (ONE FILE PER PDF):
{
  "meta": { "id": "icai-sep-2026-p3-qa", "title": "ICAI September 2026 — Paper 3: Quantitative Aptitude", "subject": "CA Foundation • Paper 3", "paperType": "PYQ", "examMonth": "September", "examYear": 2026, "durationMinutes": 120, "positiveMarks": 1, "negativeMarks": 0.25 },
  "glossary": { "Term Name": "Concise 1-sentence exam definition." },
  "questions": [
    {
      "id": 1, "ch": "Ch 4: Mathematics of Finance",
      "text": "Question stem with optional $LaTeX$...",
      "table": { "caption": "Optional", "headers": ["Col 1", "Col 2"], "rows": [["A", "B"]] },
      "svg": "<svg ...>ONLY if printed in the official question</svg>",
      "svgCaption": "Optional stem diagram caption",
      "explanationSvg": "<svg ...>Optional diagram shown ONLY after answering</svg>",
      "explanationSvgCaption": "Optional explanation diagram caption",
      "options": { "A": "...", "B": "...", "C": "...", "D": "..." },
      "correctAnswer": "A",
      "keyCheck": { "officialKey": "A", "aiSuggestedKey": "B", "reason": "Optional — include ONLY when official PDF key appears wrong." },
      "hint": "Conceptual nudge.",
      "explanation": "Step-by-step worked solution.",
      "formulaRef": "Optional Paper 3 formula key.",
      "shortcut": "Optional Paper 3 calculator / elimination trick.",
      "trap": "Optional Paper 3 exam trap warning."
    }
  ]
}`;

  const P2_LAW_AI_PROMPT = `Convert the attached ICAI CA Foundation Paper 2 (Business Laws) PDF(s) into validated descriptive JSON file(s) for ICAI PrepStudio v7.0.

1. OUTPUT RULE:
- Do NOT paste raw JSON in chat. Use Python to build, validate with json.loads(), and export ONE .json file per PDF.
- Filename format: icai-<mon>-<yyyy>-p2-law.json (e.g., icai-jan-2026-p2-law.json).

2. LATEST ICAI SYLLABUS & STATUTORY AMENDMENTS (CRITICAL):
- MUST update every answer, statutory limit, and section reference according to the **LATEST ICAI CA Foundation New Scheme syllabus** (applicable May 2026 / Jan 2027 / May 2027 onwards) and latest notified amendments in India!
- Key active updates to check (and verify any newer amendments too):
  - Companies Act Sec 2(85) Small Company: paid-up capital ≤ ₹10 Crore AND turnover ≤ ₹100 Crore (Companies Amendment Rules, 2025, G.S.R. 880(E), w.e.f. 1 Dec 2025 — replaces old ₹4 Cr / ₹40 Cr limits!).
  - Companies Act Rule 3 OPC / Nominee: Indian citizen "whether resident in India or otherwise" (NRIs who are Indian citizens ARE eligible under 2021 Amendment; 120 days during the immediately preceding financial year defines 'resident in India'; foreign citizens disqualified).
  - Companies Act Sec 22: common seal is optional (without seal: 2 directors OR 1 director + CS, if appointed).
  - LLP Act Sec 7: resident in India = stayed ≥ 120 days during the financial year (LLP Amendment Act, 2021 — replaces 182 days).
  - Bharatiya Nyaya Sanhita (BNS), 2023 replaced IPC (note wherever IPC offenses are referenced).
- Whenever a past-paper PDF prints an outdated limit/answer or imprecise section citation, UPDATE "modelAnswer" to the latest law, add a concise "syllabusNote" explaining the update, and preserve the old printed answer inside "alternateAnswer" if helpful for exam reference.

3. STRUCTURE EVERY SUB-PART SEPARATELY (INCLUDING "OR" QUESTIONS):
- Split composite questions like Q1(a)(i), Q1(a)(ii), Q1(c)(i)-(iii), Q6(b), Q6(b-OR) into individual scorable items so the 3-stage checker can grade each section and verdict accurately.
- Repeat shared case background inside each sub-part's "facts" field so every card is self-contained.

4. LOCKED ACT NAMES (EXACT STRINGS ONLY):
- "Ch 1: Indian Regulatory Framework"
- "Ch 2: The Indian Contract Act, 1872"
- "Ch 3: The Sale of Goods Act, 1930"
- "Ch 4: The Indian Partnership Act, 1932"
- "Ch 5: The Limited Liability Partnership Act, 2008"
- "Ch 6: The Companies Act, 2013"
- "Ch 7: The Negotiable Instruments Act, 1881"

5. MANDATORY 3-TOPIC ANSWER STRUCTURE (modelAnswer):
- "provision": Topic 1 — exact Act, Section(s), and latest statutory legal rule(s).
- "explanation": Topic 2 — WHY those provisions apply, mapped directly to names, dates, amounts, and facts in the question.
- "conclusion": Topic 3 — MUST start with "In the light of the above provisions, ..." and give the crisp final verdict.

6. AUTO-CORRECTION & ALTERNATE ANSWERS:
- "sections": canonical array like ["Sec 202"] or ["Sec 157", "Sec 160", "Sec 161"] (empty [] only if pure Ch 1 theory).
- "sectionNote": optional clarification when bare Act section differs from printed ICAI citation.
- "syllabusNote": optional alert whenever updated to reflect latest ICAI syllabus / statutory amendments.
- "alternateSections": any alternate sections accepted by ICAI Suggested Answers.
- "commonWrongSections": { "201": "Concise explanation of why Sec 201 is wrong vs Sec 202." }
- "keywords": 5-14 must-write legal phrases for Stage 1 & full answer scoring.
- "reasonKeywords": 3-8 fact-mapping terms for Stage 2.
- "verdictPrompt", "verdictOptions" (quick-tap chips), "verdictAnswers" (array of synonym groups).
- "numericChecks": optional for numerical/threshold Qs: [{ "label": "Case (i) B & C = ₹1,50,000", "patterns": ["1,50,000", "150000", "1.5 lakh"] }].
- "alternateAnswer": optional { "label", "sections", "provision", "explanation", "conclusion" } whenever ICAI prints an alternate answer (or legacy printed answer differs from amended law).
- "comparisonTable": optional { "caption", "headers", "rows" } for distinguish questions (e.g., MOA vs AOA, Sale vs Hire-Purchase).
- Use ₹ for Rupees (never unescaped $).

REQUIRED SCHEMA:
{
  "paperKind": "descriptive",
  "meta": { "id": "icai-jan-2026-p2-law", "title": "ICAI January 2026 — Paper 2: Business Laws", "subject": "CA Foundation • Paper 2", "paperType": "PYQ", "examMonth": "January", "examYear": 2026, "durationMinutes": 180, "totalMarks": 100, "syllabusEdition": "ICAI New Scheme (Updated for 2026/2027 Amendments)" },
  "questions": [
    {
      "id": "1(a)(i)", "parentQ": 1, "marks": 3, "act": "Ch 2: The Indian Contract Act, 1872", "type": "case-study",
      "facts": "Shared case facts...", "question": "Exact question asked...",
      "sections": ["Sec 202"], "alternateSections": [],
      "syllabusNote": "Optional — include if updated for latest ICAI syllabus / statutory amendment.",
      "commonWrongSections": { "201": "Why Sec 201 is wrong here..." },
      "keywords": ["agency coupled with interest", "irrevocable"],
      "reasonKeywords": ["Mr. PG", "Mr. VG"],
      "verdictPrompt": "Was revocation lawful?", "verdictOptions": ["Not lawful", "Lawful"],
      "verdictAnswers": [["not lawful", "invalid", "no"]],
      "hint": "Non-spoiling nudge.",
      "modelAnswer": {
        "provision": "Exact statutory provision & section.",
        "explanation": "Why the provision applies to these exact facts.",
        "conclusion": "In the light of the above provisions, ..."
      }
    }
  ]
}`;

  const GITHUB_ACTION_YAML = `name: Auto-Update Papers Manifest
on:
  push:
    paths:
      - 'papers/*.json'
      - '!papers/manifest.json'
  workflow_dispatch:

permissions:
  contents: write

jobs:
  build-manifest:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Rebuild papers/manifest.json
        run: |
          python3 - << 'EOF'
          import glob, json, os, datetime
          os.makedirs("papers", exist_ok=True)
          entries = []
          for path in sorted(glob.glob("papers/*.json")):
              fname = os.path.basename(path)
              if fname == "manifest.json":
                  continue
              with open(path, "r", encoding="utf-8") as f:
                  data = json.load(f)
              meta = data.get("meta", {})
              entries.append({
                  "id": meta.get("id") or os.path.splitext(fname)[0],
                  "title": meta.get("title") or os.path.splitext(fname)[0],
                  "subject": meta.get("subject") or "CA Foundation",
                  "paperType": meta.get("paperType") or "PYQ",
                  "examMonth": meta.get("examMonth") or "",
                  "examYear": meta.get("examYear"),
                  "questionCount": len(data.get("questions", [])),
                  "file": f"papers/{fname}",
                  "updatedAt": datetime.datetime.now(datetime.timezone.utc).isoformat().replace("+00:00", "Z")
              })
          with open("papers/manifest.json", "w", encoding="utf-8") as out:
              json.dump({"updatedAt": datetime.datetime.now(datetime.timezone.utc).isoformat().replace("+00:00", "Z"), "papers": entries}, out, indent=2)
          EOF
      - name: Commit updated manifest
        run: |
          git config user.name "github-actions[bot]"
          git config user.email "github-actions[bot]@users.noreply.github.com"
          git add papers/manifest.json
          git diff --staged --quiet || git commit -m "chore: auto-update papers/manifest.json"
          git push
`;

  /* ---------- Motion & Visual FX Engine ---------- */
  const FX = (() => {
    function getMotionLevel() { return document.documentElement.getAttribute('data-motion') || 'full'; }
    function allowParticles() { return getMotionLevel() === 'full' && !document.body.classList.contains('exam-restraint'); }
    function allowCountUp() { return getMotionLevel() !== 'reduced'; }

    function animateNumber(el, target, { suffix = '', decimals = 0, duration = 520 } = {}) {
      if (!el) return;
      if (el._animRaf) { cancelAnimationFrame(el._animRaf); el._animRaf = null; }
      const num = Number(target);
      const safeTarget = Number.isFinite(num) ? num : 0;
      const fmt = (v) => `${decimals ? v.toFixed(decimals) : Math.round(v)}${suffix}`;
      if (!allowCountUp() || !Number.isFinite(num) || duration <= 0) { el.textContent = fmt(safeTarget); return; }
      const start = performance.now();
      const step = (now) => {
        const p = Math.min(1, Math.max(0, (now - start) / duration));
        const cur = safeTarget * (1 - Math.pow(1 - p, 3));
        el.textContent = fmt(cur);
        if (p < 1) el._animRaf = requestAnimationFrame(step);
        else el._animRaf = null;
      };
      el._animRaf = requestAnimationFrame(step);
    }

    let particles = [], raf = null, lastNow = 0, canvasW = 0, canvasH = 0;
    const MAX_PARTICLES = 220;
    function confetti({ count = 56, spread = 1, originEl = null, x = null, y = null } = {}) {
      if (!allowParticles()) return;
      const canvas = document.getElementById('confetti-canvas'); if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth, h = window.innerHeight;
      if (!particles.length || canvasW !== w || canvasH !== h || canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvasW = w; canvasH = h;
        canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      const colors = ['#38bdf8', '#10b981', '#f59e0b', '#a855f7', '#818cf8', '#f43f5e'];
      let cx = canvasW * 0.5, cy = canvasH * 0.28;
      let hasCustomOrigin = false;
      if (originEl && typeof originEl.getBoundingClientRect === 'function') {
        const r = originEl.getBoundingClientRect();
        if (r && Number.isFinite(r.left) && Number.isFinite(r.top) && (r.width > 0 || r.height > 0)) {
          cx = r.left + r.width / 2;
          cy = r.top + r.height / 2;
          hasCustomOrigin = true;
        }
      }
      if (typeof x === 'number' && Number.isFinite(x)) { cx = x; hasCustomOrigin = true; }
      if (typeof y === 'number' && Number.isFinite(y)) { cy = y; hasCustomOrigin = true; }
      const jitterX = hasCustomOrigin ? 32 : 90;
      const jitterY = hasCustomOrigin ? 18 : 30;
      const room = Math.max(0, MAX_PARTICLES - particles.length);
      const toSpawn = Math.min(Math.max(0, count), room);
      for (let i = 0; i < toSpawn; i++) {
        const angle = Math.random() * Math.PI * 2, speed = (2.8 + Math.random() * 6.5) * spread;
        particles.push({ x: cx + (Math.random() - 0.5) * jitterX, y: cy + (Math.random() - 0.5) * jitterY, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 3.6, size: 4 + Math.random() * 5, rot: Math.random() * 360, vrot: (Math.random() - 0.5) * 12, color: colors[i % colors.length], alpha: 1, life: 0, maxLife: 65 + Math.random() * 45 });
      }
      if (raf || !particles.length) return;
      lastNow = performance.now();
      const loop = (now) => {
        if (!allowParticles()) {
          particles = [];
          ctx.clearRect(0, 0, canvasW, canvasH);
          raf = null;
          return;
        }
        const dt = Math.min(3, Math.max(0.25, (now - lastNow) / 16.667));
        lastNow = now;
        ctx.clearRect(0, 0, canvasW, canvasH);
        const drag = Math.pow(0.99, dt);
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.life += dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vy += 0.16 * dt;
          p.vx *= drag;
          p.rot += p.vrot * dt;
          p.alpha = Math.max(0, 1 - p.life / p.maxLife);
          if (p.life >= p.maxLife) { particles.splice(i, 1); continue; }
          ctx.save(); ctx.globalAlpha = p.alpha; ctx.translate(p.x, p.y); ctx.rotate(p.rot * Math.PI / 180);
          ctx.fillStyle = p.color; ctx.fillRect(-p.size * 0.5, -p.size * 0.3, p.size, p.size * 0.6); ctx.restore();
        }
        if (particles.length) raf = requestAnimationFrame(loop);
        else { ctx.clearRect(0, 0, canvasW, canvasH); raf = null; }
      };
      raf = requestAnimationFrame(loop);
    }

    function moveActivePill(container, activeBtn, opts = {}) {
      if (!container) return;
      const { cls = 'nav-slide-pill', instant = false, variant = '', pillRadius = '' } = opts || {};
      let pill = null;
      if (container.children) {
        for (let i = 0; i < container.children.length; i++) {
          const ch = container.children[i];
          if (ch && ch.classList && ch.classList.contains(cls)) { pill = ch; break; }
        }
      }
      if (!pill && typeof container.querySelector === 'function') {
        pill = container.querySelector(`.${cls}`);
      }
      if (!pill) {
        pill = document.createElement('span');
        pill.className = cls;
        if (typeof pill.setAttribute === 'function') pill.setAttribute('aria-hidden', 'true');
        if (typeof container.insertBefore === 'function') {
          container.insertBefore(pill, container.firstChild || null);
        } else if (typeof container.appendChild === 'function') {
          container.appendChild(pill);
        }
      }

      const hidePill = () => {
        pill.style.opacity = '0';
        if (pill.dataset) delete pill.dataset.placed;
        container.classList?.remove('has-slide-pill');
        container._slidePillActive = null;
      };

      const isHidden = (el) => !el || !!el.classList?.contains('hidden');
      if (isHidden(container) || isHidden(activeBtn) || typeof container.getBoundingClientRect !== 'function' || typeof activeBtn.getBoundingClientRect !== 'function') {
        hidePill();
        return;
      }

      const cr = container.getBoundingClientRect();
      const br = activeBtn.getBoundingClientRect();
      if (!cr || !br || cr.width <= 0 || cr.height <= 0 || br.width <= 0 || br.height <= 0) {
        hidePill();
        return;
      }

      const cw = container.offsetWidth;
      const ch = container.offsetHeight;
      const sx = cw > 0 ? cr.width / cw : 1;
      const sy = ch > 0 ? cr.height / ch : 1;
      const isScaled = (cw > 0 && ch > 0) && (Math.abs(sx - 1) > 0.002 || Math.abs(sy - 1) > 0.002);
      const r2 = (v) => Math.round(v * 100) / 100;
      let rawX, rawY, rawW, rawH;
      if (isScaled && activeBtn.offsetParent === container && activeBtn.offsetWidth > 0 && activeBtn.offsetHeight > 0) {
        rawX = activeBtn.offsetLeft || 0;
        rawY = activeBtn.offsetTop || 0;
        rawW = activeBtn.offsetWidth;
        rawH = activeBtn.offsetHeight;
      } else if (isScaled) {
        rawX = (br.left - cr.left) / sx - (container.clientLeft || 0) + (container.scrollLeft || 0);
        rawY = (br.top - cr.top) / sy - (container.clientTop || 0) + (container.scrollTop || 0);
        rawW = br.width / sx;
        rawH = br.height / sy;
      } else {
        rawX = br.left - cr.left - (container.clientLeft || 0) + (container.scrollLeft || 0);
        rawY = br.top - cr.top - (container.clientTop || 0) + (container.scrollTop || 0);
        rawW = br.width;
        rawH = br.height;
      }
      const x = r2(rawX);
      const y = r2(rawY);
      const w = r2(rawW);
      const h = r2(rawH);

      const prevVar = String(pill._slideVariant || '').split(/\s+/).filter(Boolean);
      const nextVar = String(variant || '').split(/\s+/).filter(Boolean);
      prevVar.forEach(c => { if (!nextVar.includes(c)) pill.classList.remove(c); });
      nextVar.forEach(c => pill.classList.add(c));
      pill._slideVariant = nextVar.join(' ');
      if (pill.dataset) {
        if (nextVar.length) pill.dataset.variant = pill._slideVariant;
        else delete pill.dataset.variant;
      }

      if (pillRadius !== '' && pillRadius !== null && pillRadius !== undefined) {
        pill.style.borderRadius = typeof pillRadius === 'number' ? `${pillRadius}px` : String(pillRadius);
        pill._hasCustomRadius = true;
      } else if (pill._hasCustomRadius) {
        pill.style.borderRadius = '';
        pill._hasCustomRadius = false;
      }

      const apply = () => {
        pill.style.width = `${w}px`;
        pill.style.height = `${h}px`;
        pill.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        pill.style.opacity = '1';
      };

      container.classList?.add('has-slide-pill');
      const isInstant = !(pill.dataset && pill.dataset.placed) || !!instant || getMotionLevel() === 'reduced';
      if (isInstant) {
        pill.style.transition = 'none';
        apply();
        void pill.offsetWidth;
        pill.style.transition = '';
        if (pill.dataset) pill.dataset.placed = '1';
      } else {
        apply();
      }
      container._slidePillActive = activeBtn;
    }

    function triggerClassAnim(el, cls, cleanupMs = 450, opts = {}) {
      if (!el || !cls || getMotionLevel() === 'reduced') return;
      if (opts && opts.fullOnly && getMotionLevel() !== 'full') return;
      if (opts && opts.respectExam && document.body && document.body.classList && document.body.classList.contains('exam-restraint')) return;
      if (!el._animTimers) el._animTimers = new Map();
      const prevTimer = el._animTimers.get(cls);
      if (prevTimer) {
        clearTimeout(prevTimer);
        el._animTimers.delete(cls);
      }
      el.classList.remove(cls);
      void el.offsetWidth;
      el.classList.add(cls);
      if (cleanupMs > 0) {
        const tid = setTimeout(() => {
          el.classList.remove(cls);
          if (el._animTimers && el._animTimers.get(cls) === tid) el._animTimers.delete(cls);
        }, cleanupMs);
        el._animTimers.set(cls, tid);
      }
    }

    function runThemeTransition(fn) {
      if (typeof fn !== 'function') return null;
      if (typeof document.startViewTransition === 'function' && getMotionLevel() !== 'reduced') {
        let ran = false;
        try {
          const vt = document.startViewTransition(() => { ran = true; fn(); });
          if (vt && vt.ready && typeof vt.ready.catch === 'function') vt.ready.catch(() => {});
          if (vt && vt.finished && typeof vt.finished.catch === 'function') vt.finished.catch(() => {});
          return vt;
        } catch (err) {
          if (!ran) { fn(); return null; }
          throw err;
        }
      }
      fn();
      return null;
    }

    let vtSeq = 0;
    function runDirectionalViewTransition(fn, dir = 'fade') {
      if (typeof fn !== 'function') return null;
      const safeDir = (dir === 'next' || dir === 'prev' || dir === 'fade') ? dir : 'fade';
      const root = document.documentElement;
      if (typeof document.startViewTransition === 'function' && getMotionLevel() !== 'reduced') {
        const mySeq = ++vtSeq;
        const cleanup = () => {
          if (mySeq === vtSeq && root && root.dataset) delete root.dataset.vtDir;
        };
        if (root && root.dataset) root.dataset.vtDir = safeDir;
        let ran = false;
        try {
          const vt = document.startViewTransition(() => { ran = true; fn(); });
          if (vt && vt.ready && typeof vt.ready.catch === 'function') vt.ready.catch(() => {});
          if (vt && vt.finished && typeof vt.finished.finally === 'function') {
            vt.finished.finally(cleanup).catch(() => {});
          } else if (vt && vt.finished && typeof vt.finished.then === 'function') {
            vt.finished.then(cleanup, cleanup);
          } else {
            cleanup();
          }
          return vt;
        } catch (err) {
          cleanup();
          if (!ran) { fn(); return null; }
          throw err;
        }
      }
      if (root && root.dataset && root.dataset.vtDir) {
        ++vtSeq;
        delete root.dataset.vtDir;
      }
      fn();
      return null;
    }

    function cancelClose(el, closingCls = 'is-closing') {
      if (!el) return;
      if (el._closeTimer) {
        clearTimeout(el._closeTimer);
        el._closeTimer = null;
      }
      if (closingCls) el.classList?.remove(closingCls);
      if (el._closeCls && el._closeCls !== closingCls) {
        el.classList?.remove(el._closeCls);
      }
      el._closeCls = null;
    }

    function animateClose(el, closingCls = 'is-closing', durationMs = 175, onDone = null) {
      if (!el) {
        if (typeof onDone === 'function') onDone();
        return;
      }
      cancelClose(el, closingCls);
      if (getMotionLevel() === 'reduced' || durationMs <= 0) {
        if (typeof onDone === 'function') onDone();
        return;
      }
      if (closingCls) {
        el._closeCls = closingCls;
        el.classList?.add(closingCls);
      }
      const tid = setTimeout(() => {
        if (el._closeTimer !== tid) return;
        el._closeTimer = null;
        if (closingCls) el.classList?.remove(closingCls);
        el._closeCls = null;
        if (typeof onDone === 'function') onDone();
      }, durationMs);
      el._closeTimer = tid;
    }

    const RIPPLE_SEL = '.btn, .topbar-icon-btn, .topbar-qnav-btn, .ref-seg-btn, .tabbar-btn, .law-act-pill, .law-sub-pill, .paper-filter-chip, .theme-card, .c-btn, .home-subj-card, .law-stage-tab, .tools-menu-item';
    let tapRippleInit = false;
    function initTapRipple() {
      if (tapRippleInit || typeof document.addEventListener !== 'function') return;
      tapRippleInit = true;
      document.addEventListener('pointerdown', (e) => {
        if (getMotionLevel() !== 'full' || (document.body && document.body.classList?.contains('exam-restraint'))) return;
        if (e && e.pointerType === 'mouse' && typeof e.button === 'number' && e.button !== 0) return;
        const src = e && e.target;
        const target = src && typeof src.closest === 'function' ? src.closest(RIPPLE_SEL) : null;
        if (!target || target.disabled || target.getAttribute?.('aria-disabled') === 'true') return;
        const r = typeof target.getBoundingClientRect === 'function' ? target.getBoundingClientRect() : null;
        if (!r || r.width <= 0 || r.height <= 0) return;

        let layer = null;
        if (target.children) {
          for (let i = 0; i < target.children.length; i++) {
            const ch = target.children[i];
            if (ch && ch.classList?.contains('tap-ripple-layer')) { layer = ch; break; }
          }
        }
        if (!layer) {
          layer = document.createElement('span');
          layer.className = 'tap-ripple-layer';
          if (typeof layer.setAttribute === 'function') layer.setAttribute('aria-hidden', 'true');
          const cs = typeof window.getComputedStyle === 'function' ? window.getComputedStyle(target) : null;
          if (cs && cs.position === 'static' && target.style && !target.style.position) {
            target.style.position = 'relative';
            target._rippleSetPos = true;
          }
          target.classList?.add('ripple-host');
          target.appendChild?.(layer);
        }
        if (target._rippleTimer) {
          clearTimeout(target._rippleTimer);
          target._rippleTimer = null;
        }
        if (layer.children) {
          for (let i = layer.children.length - 1; i >= 0; i--) {
            layer.children[i]?.remove?.();
          }
        } else {
          layer.textContent = '';
        }

        const rip = document.createElement('span');
        rip.className = 'tap-ripple';
        if (typeof rip.setAttribute === 'function') rip.setAttribute('aria-hidden', 'true');
        const size = Math.max(r.width, r.height) * 1.15;
        const hasPoint = typeof e.clientX === 'number' && typeof e.clientY === 'number' && !(e.clientX === 0 && e.clientY === 0 && e.detail === 0);
        const x = hasPoint ? e.clientX - r.left : r.width / 2;
        const y = hasPoint ? e.clientY - r.top : r.height / 2;
        if (rip.style) {
          rip.style.width = `${Math.round(size * 100) / 100}px`;
          rip.style.height = `${Math.round(size * 100) / 100}px`;
          rip.style.left = `${Math.round(x * 100) / 100}px`;
          rip.style.top = `${Math.round(y * 100) / 100}px`;
        }
        layer.appendChild?.(rip);
        target._rippleTimer = setTimeout(() => {
          target._rippleTimer = null;
          rip.remove?.();
          const remaining = layer.children ? layer.children.length : 0;
          if (!remaining) {
            layer.remove?.();
            target.classList?.remove('ripple-host');
            if (target._rippleSetPos) {
              if (target.style) target.style.position = '';
              target._rippleSetPos = false;
            }
          }
        }, 520);
      }, { passive: true });
    }

    const SPOT_SEL = '.readiness-hero, .home-subj-card, .stat-card, .paper-card, .ex-card, .ref-picker-card';
    let cardSpotlightInit = false;
    function initCardSpotlight() {
      if (cardSpotlightInit || typeof document.addEventListener !== 'function') return;
      const mql = typeof window.matchMedia === 'function' ? window.matchMedia('(hover: hover) and (pointer: fine)') : null;
      if (!mql || !mql.matches) return;
      cardSpotlightInit = true;
      let activeCard = null;
      let spotRaf = null;
      let pending = null;

      const clearActive = () => {
        if (spotRaf !== null) {
          if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(spotRaf);
          spotRaf = null;
        }
        pending = null;
        if (activeCard) {
          activeCard.classList?.remove('has-spot');
          activeCard = null;
        }
      };

      const flush = () => {
        spotRaf = null;
        if (getMotionLevel() !== 'full' || (document.body && document.body.classList?.contains('exam-restraint'))) {
          clearActive();
          return;
        }
        const p = pending;
        pending = null;
        if (!p || !p.card) return;
        if (activeCard && activeCard !== p.card) activeCard.classList?.remove('has-spot');
        activeCard = p.card;
        const r = typeof activeCard.getBoundingClientRect === 'function' ? activeCard.getBoundingClientRect() : null;
        if (!r || r.width <= 0 || r.height <= 0) return;
        const mx = Math.round((p.clientX - r.left) * 10) / 10;
        const my = Math.round((p.clientY - r.top) * 10) / 10;
        activeCard.style?.setProperty?.('--mx', `${mx}px`);
        activeCard.style?.setProperty?.('--my', `${my}px`);
        activeCard.classList?.add('has-spot');
      };

      document.addEventListener('pointermove', (e) => {
        if (getMotionLevel() !== 'full' || (document.body && document.body.classList?.contains('exam-restraint'))) {
          clearActive();
          return;
        }
        if (e && e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
        const src = e && e.target;
        const card = src && typeof src.closest === 'function' ? src.closest(SPOT_SEL) : null;
        if (!card) {
          clearActive();
          return;
        }
        pending = { card, clientX: e.clientX || 0, clientY: e.clientY || 0 };
        if (spotRaf === null) spotRaf = requestAnimationFrame(flush);
      }, { passive: true });

      document.addEventListener('pointerout', (e) => {
        if (!activeCard && !pending) return;
        const targetCard = activeCard || (pending && pending.card);
        if (!targetCard) return;
        const rel = e && e.relatedTarget;
        if (!rel || (typeof targetCard.contains === 'function' ? !targetCard.contains(rel) : rel !== targetCard)) {
          clearActive();
        }
      }, { passive: true });

      document.addEventListener('pointerleave', (e) => {
        const tgt = e && e.target;
        if (!tgt) return;
        if (tgt === activeCard || (pending && tgt === pending.card)) {
          clearActive();
        } else if (tgt.classList?.contains('has-spot')) {
          tgt.classList.remove('has-spot');
        }
      }, true);

      document.addEventListener('pointercancel', clearActive, { passive: true });
    }

    const morphBtnState = typeof WeakMap === 'function' ? new WeakMap() : new Map();
    function morphButtonLabel(btn, nextHtmlOrText, ms = 1200, cls = 'btn-morph-done', opts = {}) {
      if (!btn) return;
      const useHtml = !!(opts && opts.html);
      const dur = Number.isFinite(ms) ? Math.max(0, ms) : 1200;
      if (dur <= 0) return;
      let st = morphBtnState.get(btn);
      if (!st) {
        st = { origText: btn.textContent, origHtml: btn.innerHTML, useHtml, timer: null, cls: '' };
        morphBtnState.set(btn, st);
      } else {
        if (st.timer) { clearTimeout(st.timer); st.timer = null; }
        if (st.cls && st.cls !== cls) btn.classList?.remove(st.cls);
        if (useHtml) st.useHtml = true;
      }
      st.cls = cls || '';
      const val = String(nextHtmlOrText ?? '');
      if (useHtml) btn.innerHTML = val;
      else btn.textContent = val;
      if (cls) triggerClassAnim(btn, cls, dur, { respectExam: true });
      const tid = setTimeout(() => {
        const cur = morphBtnState.get(btn);
        if (!cur || cur.timer !== tid) return;
        cur.timer = null;
        if (cur.useHtml) btn.innerHTML = cur.origHtml;
        else btn.textContent = cur.origText;
        if (cur.cls) btn.classList?.remove(cur.cls);
        morphBtnState.delete(btn);
      }, dur);
      st.timer = tid;
    }

    const SWIPE_IGNORE_SEL = 'button, input, textarea, select, a, label, [contenteditable="true"], [data-no-swipe]';
    function attachSwipeCard(el, opts = {}) {
      if (!el || typeof el.addEventListener !== 'function') return { destroy() {} };
      const { onSwipeLeft = null, onSwipeRight = null, threshold = 88, disabledFn = null } = opts || {};
      const safeThreshold = Number.isFinite(threshold) && threshold > 0 ? threshold : 88;
      let destroyed = false;
      let active = false;
      let pointerId = null;
      let startX = 0, startY = 0, lastDx = 0;
      let locked = null; // null | 'x' | 'y'

      const clearSwipeVisual = () => {
        el.classList?.remove('is-swiping');
        if (el.style) {
          el.style.transform = '';
          el.style.removeProperty?.('--swipe-x');
          el.style.removeProperty?.('--swipe-y');
          el.style.removeProperty?.('--swipe-rot');
          el.style.removeProperty?.('--swipe-ratio');
        }
        if (el.dataset) delete el.dataset.swipeDir;
      };

      const resetState = (pid) => {
        if (pid !== null && pid !== undefined && typeof el.releasePointerCapture === 'function') {
          try { el.releasePointerCapture(pid); } catch {}
        }
        active = false;
        pointerId = null;
        locked = null;
        lastDx = 0;
        clearSwipeVisual();
      };

      const isIgnoredTarget = (target) => {
        if (!target || typeof target.closest !== 'function') return false;
        const hit = target.closest(SWIPE_IGNORE_SEL);
        return !!(hit && hit !== el);
      };

      const onDown = (e) => {
        if (destroyed || !e) return;
        if (e.isPrimary === false) return;
        if (e.pointerType === 'mouse' && typeof e.button === 'number' && e.button !== 0) return;
        if (typeof disabledFn === 'function' && disabledFn()) return;
        if (isIgnoredTarget(e.target)) return;
        active = true;
        pointerId = e.pointerId !== undefined ? e.pointerId : null;
        startX = Number(e.clientX) || 0;
        startY = Number(e.clientY) || 0;
        lastDx = 0;
        locked = null;
      };

      const onMove = (e) => {
        if (destroyed || !active || !e) return;
        if (pointerId !== null && e.pointerId !== undefined && e.pointerId !== pointerId) return;
        const dx = (Number(e.clientX) || 0) - startX;
        const dy = (Number(e.clientY) || 0) - startY;
        if (!locked) {
          if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
          if (Math.abs(dx) > Math.abs(dy) * 1.15) {
            locked = 'x';
            try {
              if (typeof el.setPointerCapture === 'function' && e.pointerId !== undefined) {
                el.setPointerCapture(e.pointerId);
              }
            } catch {}
          } else {
            locked = 'y';
            return;
          }
        }
        if (locked !== 'x') return;
        if (e.cancelable && typeof e.preventDefault === 'function') e.preventDefault();
        lastDx = dx;
        if (getMotionLevel() === 'reduced') return;
        const dragY = dy * 0.18;
        const rot = dx * 0.045;
        const ratio = Math.max(-1, Math.min(1, dx / safeThreshold));
        el.classList?.add('is-swiping');
        if (el.style) {
          const flipped = !!el.classList?.contains('flipped');
          const base = `translate3d(${dx.toFixed(1)}px, ${dragY.toFixed(1)}px, 0) rotate(${rot.toFixed(2)}deg)`;
          el.style.transform = flipped ? `${base} rotateY(180deg)` : base;
          el.style.setProperty?.('--swipe-x', `${dx.toFixed(1)}px`);
          el.style.setProperty?.('--swipe-y', `${dragY.toFixed(1)}px`);
          el.style.setProperty?.('--swipe-rot', `${rot.toFixed(2)}deg`);
          el.style.setProperty?.('--swipe-ratio', `${ratio.toFixed(3)}`);
        }
        if (el.dataset) {
          if (dx >= 8) el.dataset.swipeDir = 'right';
          else if (dx <= -8) el.dataset.swipeDir = 'left';
          else delete el.dataset.swipeDir;
        }
      };

      const onUp = (e) => {
        if (destroyed || !active) return;
        if (pointerId !== null && e && e.pointerId !== undefined && e.pointerId !== pointerId) return;
        const dx = locked === 'x' ? lastDx : 0;
        const wasHorizontal = locked === 'x';
        const isDisabled = typeof disabledFn === 'function' && disabledFn();
        const pid = pointerId;
        resetState(pid);
        if (wasHorizontal && !isDisabled && Math.abs(dx) >= safeThreshold) {
          if (dx > 0 && typeof onSwipeRight === 'function') onSwipeRight();
          else if (dx < 0 && typeof onSwipeLeft === 'function') onSwipeLeft();
        }
      };

      const onCancel = (e) => {
        if (!active) return;
        if (pointerId !== null && e && e.pointerId !== undefined && e.pointerId !== pointerId) return;
        resetState(pointerId);
      };

      el.addEventListener('pointerdown', onDown, { passive: true });
      el.addEventListener('pointermove', onMove, { passive: false });
      el.addEventListener('pointerup', onUp, { passive: true });
      el.addEventListener('pointercancel', onCancel, { passive: true });

      return {
        destroy() {
          if (destroyed) return;
          destroyed = true;
          resetState(pointerId);
          el.removeEventListener?.('pointerdown', onDown);
          el.removeEventListener?.('pointermove', onMove);
          el.removeEventListener?.('pointerup', onUp);
          el.removeEventListener?.('pointercancel', onCancel);
        }
      };
    }

    let revealObserver = null;
    const observedRevealEls = typeof WeakSet === 'function' ? new WeakSet() : null;
    function observeScrollReveals(root = document) {
      const scope = root && typeof root.querySelectorAll === 'function' ? root : document;
      if (!scope || typeof scope.querySelectorAll !== 'function') return;
      const list = [];
      if (scope.classList && scope.classList.contains('reveal-on-scroll') && !scope.classList.contains('is-revealed')) {
        list.push(scope);
      }
      const found = scope.querySelectorAll('.reveal-on-scroll:not(.is-revealed)');
      if (found) {
        for (let i = 0; i < found.length; i++) {
          if (found[i]) list.push(found[i]);
        }
      }
      if (!list.length) return;
      const IO = typeof IntersectionObserver === 'function'
        ? IntersectionObserver
        : (typeof window !== 'undefined' && typeof window.IntersectionObserver === 'function' ? window.IntersectionObserver : null);
      if (getMotionLevel() === 'reduced' || !IO) {
        list.forEach(el => {
          el.classList?.add('is-revealed');
          if (revealObserver) {
            try { revealObserver.unobserve(el); } catch {}
          }
        });
        return;
      }
      if (!revealObserver) {
        revealObserver = new IO((entries, obs) => {
          for (let i = 0; i < entries.length; i++) {
            const ent = entries[i];
            if (ent && ent.isIntersecting) {
              ent.target?.classList?.add('is-revealed');
              try { obs.unobserve(ent.target); } catch {}
            }
          }
        }, { threshold: 0.08 });
      }
      list.forEach(el => {
        if (el.classList?.contains('is-revealed')) return;
        if (observedRevealEls && observedRevealEls.has(el)) return;
        if (observedRevealEls) observedRevealEls.add(el);
        revealObserver.observe(el);
      });
    }

    let scrollProgressInit = false;
    function initScrollProgress() {
      if (scrollProgressInit || !document.body) return;
      scrollProgressInit = true;
      let bar = document.getElementById('scroll-progress-bar');
      if (!bar) {
        bar = document.createElement('div');
        bar.id = 'scroll-progress-bar';
        bar.className = 'scroll-progress-bar';
        if (typeof bar.setAttribute === 'function') bar.setAttribute('aria-hidden', 'true');
        document.body.appendChild(bar);
      }
      let fab = null;
      const ensureScrollTopFab = () => {
        if (fab) return fab;
        fab = document.getElementById('scroll-top-fab');
        if (!fab) {
          fab = document.createElement('button');
          fab.type = 'button';
          fab.id = 'scroll-top-fab';
          fab.className = 'scroll-top-fab';
          if (typeof fab.setAttribute === 'function') {
            fab.setAttribute('aria-label', 'Scroll to top');
            fab.setAttribute('title', 'Back to top');
          }
          fab.textContent = '↑';
          fab.addEventListener?.('click', () => {
            window.scrollTo?.({ top: 0, behavior: getMotionLevel() === 'reduced' ? 'auto' : 'smooth' });
          });
          document.body.appendChild(fab);
        }
        return fab;
      };
      let rafId = null;
      const update = () => {
        rafId = null;
        const docEl = document.documentElement;
        const body = document.body;
        const scrollHeight = Math.max(
          docEl ? (docEl.scrollHeight || 0) : 0,
          body ? (body.scrollHeight || 0) : 0
        );
        const innerH = window.innerHeight || (docEl ? (docEl.clientHeight || 0) : 0) || 0;
        const maxScroll = Math.max(0, scrollHeight - innerH);
        const scrollY = window.scrollY ?? window.pageYOffset ?? (docEl ? docEl.scrollTop : 0) ?? 0;
        body?.classList?.toggle('topbar-scrolled', scrollY > 12);
        const showFab = scrollY > 480 && !body?.classList?.contains('in-runner');
        if (showFab) {
          ensureScrollTopFab().classList?.add('is-visible');
        } else if (fab || (fab = document.getElementById('scroll-top-fab'))) {
          fab.classList?.remove('is-visible');
        }
        if (maxScroll <= 40) {
          bar.style.transform = 'scaleX(0)';
          bar.style.opacity = '0';
          return;
        }
        const ratio = Math.min(1, Math.max(0, scrollY / maxScroll));
        bar.style.transform = `scaleX(${Number(ratio.toFixed(4))})`;
        bar.style.opacity = '1';
      };
      const schedule = () => {
        if (rafId !== null) return;
        rafId = requestAnimationFrame(update);
      };
      if (typeof window.addEventListener === 'function') {
        window.addEventListener('scroll', schedule, { passive: true });
        window.addEventListener('resize', schedule, { passive: true });
      }
      update();
    }

    function updateNavActive(view) {
      document.querySelectorAll('.side-nav-btn, .tabbar-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.view === view);
      });
    }

    return {
      animateNumber, confetti, updateNavActive, getMotionLevel,
      moveActivePill, triggerClassAnim, runThemeTransition,
      runDirectionalViewTransition, animateClose, cancelClose,
      initTapRipple, initCardSpotlight, morphButtonLabel, attachSwipeCard,
      observeScrollReveals, initScrollProgress
    };
  })();

  /* ---------- Persistent IndexedDB Engine (v4 non-destructive compatible) ---------- */
  const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  function isUnsafeKey(k) { return UNSAFE_KEYS.has(String(k)); }

  const StorageDB = (() => {
    const DB_NAME = 'ICAIPrepStudioDB';
    const DB_VER = 4;
    const KEY_STORES = new Set(['mistakes', 'skipped', 'bookmarks', 'notes', 'overrides', 'meta']);
    let db = null, mode = 'idb', initPromise = null;
    const corruptStores = new Set();

    function lsKey(store) { return `icai_ps_v3_${store}`; }
    function lsRead(store) {
      const out = Object.create(null);
      let raw = null;
      try { raw = localStorage.getItem(lsKey(store)); } catch { return out; }
      if (!raw) return out;
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          corruptStores.add(store);
          console.error(`Corrupt localStorage store "${store}" (not an object); preserving raw value.`);
          return out;
        }
        Object.keys(parsed).forEach(k => {
          if (!isUnsafeKey(k) && Object.prototype.hasOwnProperty.call(parsed, k)) out[k] = parsed[k];
        });
        return out;
      } catch (err) {
        corruptStores.add(store);
        console.error(`Corrupt localStorage JSON in "${store}"; refusing to overwrite:`, err);
        return out;
      }
    }
    function lsWrite(store, map) {
      if (corruptStores.has(store)) {
        throw new Error(`Refusing to overwrite corrupt localStorage store "${store}". Export/repair data first.`);
      }
      const plain = {};
      Object.keys(map || {}).forEach(k => {
        if (!isUnsafeKey(k) && Object.prototype.hasOwnProperty.call(map, k)) plain[k] = map[k];
      });
      localStorage.setItem(lsKey(store), JSON.stringify(plain));
    }

    function txErr(tx, req, ev) {
      return (tx && tx.error) || (req && req.error) || (ev && ev.target && ev.target.error) || new DOMException('Transaction aborted', 'AbortError');
    }

    async function init() {
      if (initPromise) return initPromise;
      initPromise = (async () => {
        if (!('indexedDB' in window)) { mode = 'localStorage'; return mode; }
        try {
          db = await new Promise((resolve, reject) => {
            const req = indexedDB.open(DB_NAME, DB_VER);
            req.onupgradeneeded = (e) => {
              const d = e.target.result;
              ['papers', 'attempts', 'sessions', 'mistakes', 'skipped', 'bookmarks', 'notes', 'overrides', 'meta'].forEach(name => {
                if (!d.objectStoreNames.contains(name)) {
                  d.createObjectStore(name, { keyPath: KEY_STORES.has(name) ? 'key' : 'id' });
                }
              });
            };
            req.onblocked = () => {
              console.warn('IndexedDB open blocked by another tab/window.');
              reject(new DOMException('IndexedDB upgrade blocked by another open tab.', 'AbortError'));
            };
            req.onsuccess = () => {
              const res = req.result;
              res.onversionchange = () => {
                console.warn('IndexedDB version changed in another tab; closing stale handle.');
                try { res.close(); } catch {}
                if (db === res) { db = null; initPromise = null; }
              };
              res.onclose = () => {
                if (db === res) { db = null; initPromise = null; }
              };
              resolve(res);
            };
            req.onerror = () => reject(req.error || new DOMException('IndexedDB open failed', 'UnknownError'));
          });
          mode = 'idb';
        } catch (err) {
          console.warn('IndexedDB unavailable, falling back to localStorage:', err);
          db = null;
          mode = 'localStorage';
        }
        return mode;
      })();
      return initPromise;
    }

    async function ensureDb() {
      if (mode !== 'idb') return null;
      if (db) return db;
      await init();
      return (mode === 'idb' && db) ? db : null;
    }

    async function getAll(store) {
      const conn = await ensureDb();
      if (!conn) return Object.values(lsRead(store));
      return new Promise((resolve, reject) => {
        const tx = conn.transaction(store, 'readonly');
        const req = tx.objectStore(store).getAll();
        let settled = false;
        const fail = (ev) => { if (!settled) { settled = true; reject(txErr(tx, req, ev)); } };
        req.onsuccess = () => { if (!settled) { settled = true; resolve(req.result || []); } };
        req.onerror = fail;
        tx.onerror = fail;
        tx.onabort = fail;
      });
    }
    async function get(store, key) {
      if (isUnsafeKey(key)) return null;
      const conn = await ensureDb();
      if (!conn) {
        const map = lsRead(store);
        return Object.prototype.hasOwnProperty.call(map, key) ? (map[key] ?? null) : null;
      }
      return new Promise((resolve, reject) => {
        const tx = conn.transaction(store, 'readonly');
        const req = tx.objectStore(store).get(key);
        let settled = false;
        const fail = (ev) => { if (!settled) { settled = true; reject(txErr(tx, req, ev)); } };
        req.onsuccess = () => { if (!settled) { settled = true; resolve(req.result || null); } };
        req.onerror = fail;
        tx.onerror = fail;
        tx.onabort = fail;
      });
    }
    async function put(store, item) {
      if (!item || typeof item !== 'object') throw new DOMException('Invalid item for StorageDB.put', 'DataError');
      const k = KEY_STORES.has(store) ? item.key : item.id;
      if (k === undefined || k === null || k === '' || isUnsafeKey(k)) {
        throw new DOMException(`Invalid or missing key for store "${store}"`, 'DataError');
      }
      const conn = await ensureDb();
      if (!conn) {
        const map = lsRead(store);
        map[String(k)] = item;
        lsWrite(store, map);
        return;
      }
      return new Promise((resolve, reject) => {
        const tx = conn.transaction(store, 'readwrite');
        const req = tx.objectStore(store).put(item);
        let settled = false;
        const fail = (ev) => { if (!settled) { settled = true; reject(txErr(tx, req, ev)); } };
        tx.oncomplete = () => { if (!settled) { settled = true; resolve(); } };
        req.onerror = fail;
        tx.onerror = fail;
        tx.onabort = fail;
      });
    }
    async function del(store, key) {
      if (isUnsafeKey(key)) return;
      const conn = await ensureDb();
      if (!conn) {
        const map = lsRead(store);
        if (Object.prototype.hasOwnProperty.call(map, key)) delete map[key];
        lsWrite(store, map);
        return;
      }
      return new Promise((resolve, reject) => {
        const tx = conn.transaction(store, 'readwrite');
        const req = tx.objectStore(store).delete(key);
        let settled = false;
        const fail = (ev) => { if (!settled) { settled = true; reject(txErr(tx, req, ev)); } };
        tx.oncomplete = () => { if (!settled) { settled = true; resolve(); } };
        req.onerror = fail;
        tx.onerror = fail;
        tx.onabort = fail;
      });
    }
    async function clear(store) {
      const conn = await ensureDb();
      if (!conn) {
        corruptStores.delete(store);
        lsWrite(store, {});
        return;
      }
      return new Promise((resolve, reject) => {
        const tx = conn.transaction(store, 'readwrite');
        const req = tx.objectStore(store).clear();
        let settled = false;
        const fail = (ev) => { if (!settled) { settled = true; reject(txErr(tx, req, ev)); } };
        tx.oncomplete = () => { if (!settled) { settled = true; resolve(); } };
        req.onerror = fail;
        tx.onerror = fail;
        tx.onabort = fail;
      });
    }
    return { init, getAll, get, put, del, clear, getMode: () => mode };
  })();

  /* ---------- Lightweight SM-2 Spaced Repetition Helper ---------- */
  const SM2 = (() => {
    const DAY_MS = 86400000;
    function endOfTodayMs() {
      const d = new Date(); d.setHours(23, 59, 59, 999); return d.getTime();
    }
    function clampEase(raw) {
      const n = (typeof raw === 'number' && Number.isFinite(raw)) ? raw : 2.3;
      return Math.min(2.7, Math.max(1.5, n));
    }
    function clampInterval(raw) {
      return (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) ? raw : 0;
    }
    function addCalendarDaysIso(days) {
      const d = new Date();
      d.setDate(d.getDate() + days);
      return d.toISOString();
    }
    function computeNext(prev, isRight, isLearnGrad = false) {
      const prevEase = clampEase(prev && prev.ease);
      if (isLearnGrad) {
        return { interval: 1, ease: prevEase, stage: 'review', dueAt: addCalendarDaysIso(1) };
      }
      const prevInt = clampInterval(prev && prev.interval);
      if (isRight) {
        const nextInt = prevInt <= 0 ? 1 : prevInt === 1 ? 3 : Math.min(21, Math.round(prevInt * prevEase));
        const nextEase = Math.min(2.7, +(prevEase + 0.08).toFixed(2));
        return { interval: nextInt, ease: nextEase, stage: 'review', dueAt: addCalendarDaysIso(nextInt) };
      }
      return { interval: 0, ease: Math.max(1.5, +(prevEase - 0.2).toFixed(2)), stage: 'learn', dueAt: new Date().toISOString() };
    }
    function parseDueMs(entry) {
      if (!entry || !entry.dueAt) return NaN;
      return new Date(entry.dueAt).getTime();
    }
    function isDueToday(entry) {
      if (!entry) return false;
      if (!entry.dueAt) return true; // legacy items without dueAt are ready for review!
      const ms = parseDueMs(entry);
      if (Number.isNaN(ms)) return true;
      return ms <= endOfTodayMs();
    }
    function isUpcoming(entry) {
      const ms = parseDueMs(entry);
      return Number.isFinite(ms) && ms > endOfTodayMs();
    }
    function isNeedsLearn(entry) {
      return !!(entry && (entry.stage === 'learn' || !entry.stage));
    }
    function formatDueLabel(entry) {
      if (!entry || !entry.dueAt) return 'Due today';
      const ms = parseDueMs(entry);
      if (Number.isNaN(ms)) return 'Due today';
      const diffMs = ms - Date.now();
      if (diffMs <= 0) return 'Due now';
      if (diffMs < 3600000) return 'In <1h';
      if (diffMs < DAY_MS) return `In ${Math.max(1, Math.round(diffMs / 3600000))}h`;
      return `In ${Math.max(1, Math.round(diffMs / DAY_MS))}d`;
    }
    return { computeNext, isDueToday, isUpcoming, isNeedsLearn, formatDueLabel, DAY_MS };
  })();

  /* ---------- Core Utilities ---------- */
  function escHtml(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function escJsAttr(s) {
    const js = String(s ?? '')
      .replace(/\\/g, '\\\\')
      .replace(/'/g, "\\'")
      .replace(/"/g, '\\"')
      .replace(/\r/g, '\\r')
      .replace(/\n/g, '\\n')
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029');
    return escHtml(js);
  }
  function fmtSec(sec) { const s = Math.max(0, Math.round(sec || 0)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; }
  function fmtHMS(sec) { const s = Math.max(0, Math.round(sec || 0)); return `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; }
  function utf8ToBase64(str) {
    if (str === null || str === undefined) return '';
    const bytes = new TextEncoder().encode(String(str));
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  function base64ToUtf8(b64) {
    if (b64 === null || b64 === undefined) return '';
    let clean = String(b64).replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/');
    if (!clean) return '';
    const pad = clean.length % 4;
    if (pad) clean += '='.repeat(4 - pad);
    const bin = atob(clean);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes);
  }
  function normalizeAnswers(ans) {
    const raw = Array.isArray(ans)
      ? ans.map(a => String(a).trim().toUpperCase())
      : String(ans || '').split(/[,/& ]+/).map(a => a.trim().toUpperCase());
    return Array.from(new Set(raw.filter(a => ['A','B','C','D'].includes(a))));
  }
  function isAnswerCorrect(q, chosen) { return !!chosen && normalizeAnswers(q.correctAnswer).includes(String(chosen).toUpperCase()); }
  function slugify(s) { return String(s || 'paper').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 72) || ('paper-' + Date.now()); }
  function getLocalDateStr(d = new Date()) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function compareTimestampStrings(a, b) {
    const aStr = String(a || ''), bStr = String(b || '');
    if (aStr === bStr) return 0;
    const aMs = aStr ? Date.parse(aStr) : NaN;
    const bMs = bStr ? Date.parse(bStr) : NaN;
    const aValid = Number.isFinite(aMs), bValid = Number.isFinite(bMs);
    if (aValid && bValid) return aMs === bMs ? 0 : (aMs > bMs ? 1 : -1);
    if (aValid !== bValid) return aValid ? 1 : -1;
    return aStr > bStr ? 1 : -1;
  }

  // Tombstone-safe flag helpers (compatible with legacy boolean true entries AND { v: bool, t: iso })
  function normFlagVal(raw) {
    if (raw && typeof raw === 'object') return !!raw.v;
    return !!raw;
  }
  function normFlagTime(raw) {
    if (raw && typeof raw === 'object' && raw.t) return String(raw.t);
    return '';
  }
  function mergeFlagMaps(localMap = {}, remoteMap = {}) {
    const out = {};
    const keys = new Map();
    const ingest = (src, isLocal) => {
      if (!src || typeof src !== 'object' || Array.isArray(src)) return;
      Object.entries(src).forEach(([k, raw]) => {
        if (isUnsafeKey(k)) return;
        const lk = k.trim().toLowerCase();
        if (!lk || isUnsafeKey(lk)) return;
        const entry = { key: k, v: normFlagVal(raw), t: normFlagTime(raw) };
        const prev = keys.get(lk);
        if (!prev) { keys.set(lk, entry); return; }
        const cmp = compareTimestampStrings(entry.t, prev.t);
        if (cmp > 0 || (cmp === 0 && (isLocal || (entry.v && !prev.v)))) {
          keys.set(lk, { key: isLocal ? entry.key : prev.key, v: entry.v, t: entry.t || prev.t });
        }
      });
    };
    ingest(remoteMap, false);
    ingest(localMap, true);
    keys.forEach(item => {
      if (!isUnsafeKey(item.key) && (item.v || item.t)) {
        out[item.key] = item.t ? { v: item.v, t: item.t } : item.v;
      }
    });
    return out;
  }

  // Tombstone-safe text-map helpers for personal notes ({ v: string, t: iso })
  function normTextVal(raw) {
    if (raw && typeof raw === 'object') return typeof raw.v === 'string' ? raw.v.trim() : '';
    return typeof raw === 'string' ? raw.trim() : '';
  }
  function normTextTime(raw) {
    if (raw && typeof raw === 'object' && raw.t) return String(raw.t);
    return '';
  }
  function mergeTextMaps(localMap = {}, remoteMap = {}) {
    const out = {};
    const keys = new Map();
    const ingest = (src, isLocal) => {
      if (!src || typeof src !== 'object' || Array.isArray(src)) return;
      Object.entries(src).forEach(([k, raw]) => {
        if (isUnsafeKey(k)) return;
        const lk = k.trim().toLowerCase();
        if (!lk || isUnsafeKey(lk)) return;
        const entry = { key: k, v: normTextVal(raw), t: normTextTime(raw) };
        const prev = keys.get(lk);
        if (!prev) { keys.set(lk, entry); return; }
        const cmp = compareTimestampStrings(entry.t, prev.t);
        if (cmp > 0 || (cmp === 0 && (isLocal || (entry.v && !prev.v)))) {
          keys.set(lk, { key: isLocal ? entry.key : prev.key, v: entry.v, t: entry.t || prev.t });
        }
      });
    };
    ingest(remoteMap, false);
    ingest(localMap, true);
    keys.forEach(item => {
      if (!isUnsafeKey(item.key) && (item.v || item.t)) {
        out[item.key] = item.t ? { v: item.v, t: item.t } : item.v;
      }
    });
    return out;
  }

  // Safe KaTeX rendering on any container
  function renderMathInEl(el) {
    if (!el || typeof renderMathInElement !== 'function') return;
    try {
      renderMathInElement(el, {
        delimiters: [
          { left: '$$', right: '$$', display: true },
          { left: '\\[', right: '\\]', display: true },
          { left: '$', right: '$', display: false },
          { left: '\\(', right: '\\)', display: false }
        ],
        ignoredTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code', 'svg'],
        throwOnError: false,
        strict: false
      });
    } catch {}
  }

  // Strict client-side SVG sanitizer + automatic subscript repair
  function sanitizeSVG(raw) {
    if (!raw || typeof raw !== 'string') return '';
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(raw.trim(), 'image/svg+xml');
      if (doc.querySelector('parsererror')) return '';
      const svg = doc.documentElement;
      if (!svg || (svg.localName || svg.tagName || '').toLowerCase() !== 'svg') return '';
      const SVG_NS = 'http://www.w3.org/2000/svg';
      const forbidden = new Set([
        'script', 'foreignobject', 'iframe', 'object', 'embed', 'audio', 'video',
        'link', 'meta', 'style', 'set', 'animate', 'animatemotion', 'animatetransform'
      ]);
      const urlAttrs = new Set(['href', 'src', 'action', 'formaction', 'poster', 'background']);

      const isSafeSvgUrl = (val) => {
        const cleaned = String(val || '').replace(/[\u0000-\u0020]+/g, '').toLowerCase();
        if (!cleaned) return true;
        if (cleaned.startsWith('#')) return true;
        if (/^data:image\/(?:png|jpe?g|webp|gif);base64,/.test(cleaned)) return true;
        return false;
      };

      const sanitizeAttrs = (el) => {
        [...el.attributes].forEach(attr => {
          const fullName = attr.name.toLowerCase();
          const localName = (attr.localName || attr.name).toLowerCase();
          if (fullName.startsWith('on') || localName.startsWith('on') || fullName === 'style' || localName === 'style') {
            el.removeAttribute(attr.name);
            return;
          }
          if (urlAttrs.has(localName) || fullName === 'xlink:href') {
            if (!isSafeSvgUrl(attr.value)) el.removeAttribute(attr.name);
          }
        });
      };

      const repairSubscripts = (textEl) => {
        if (textEl.children.length > 0) return;
        const txt = textEl.textContent || '';
        if (!/[A-Za-z]_[A-Za-z0-9]+/.test(txt)) return;
        const parts = txt.split(/([A-Za-z]+_[A-Za-z0-9]+)/g);
        textEl.textContent = '';
        let needReset = false;
        for (const part of parts) {
          if (!part) continue;
          const m = part.match(/^([A-Za-z]+)_([A-Za-z0-9]+)$/);
          if (m) {
            if (needReset) {
              const base = doc.createElementNS(SVG_NS, 'tspan');
              base.setAttribute('dy', '-3');
              base.textContent = m[1];
              textEl.appendChild(base);
            } else {
              textEl.appendChild(doc.createTextNode(m[1]));
            }
            const sub = doc.createElementNS(SVG_NS, 'tspan');
            sub.setAttribute('dy', '3');
            sub.setAttribute('font-size', '72%');
            sub.textContent = m[2];
            textEl.appendChild(sub);
            needReset = true;
          } else {
            if (needReset) {
              const reset = doc.createElementNS(SVG_NS, 'tspan');
              reset.setAttribute('dy', '-3');
              reset.textContent = part;
              textEl.appendChild(reset);
              needReset = false;
            } else {
              textEl.appendChild(doc.createTextNode(part));
            }
          }
        }
      };

      const walk = (node) => {
        [...node.children].forEach(ch => {
          const tag = (ch.localName || ch.tagName || '').toLowerCase();
          if (forbidden.has(tag)) { ch.remove(); return; }
          sanitizeAttrs(ch);
          if (tag === 'text') repairSubscripts(ch);
          walk(ch);
        });
      };
      sanitizeAttrs(svg);
      walk(svg);
      if (!svg.getAttribute('viewBox')) {
        svg.setAttribute('viewBox', `0 0 ${parseFloat(svg.getAttribute('width')) || 420} ${parseFloat(svg.getAttribute('height')) || 265}`);
      }
      svg.removeAttribute('width'); svg.removeAttribute('height');
      return new XMLSerializer().serializeToString(svg);
    } catch { return ''; }
  }

  function renderTablesHtml(q) {
    const list = [];
    if (q.table && typeof q.table === 'object') list.push(q.table);
    if (Array.isArray(q.tables)) q.tables.forEach(t => { if (t && typeof t === 'object') list.push(t); });
    if (!list.length) return '';
    return list.map(tbl => {
      const cap = tbl.caption || tbl.title || '';
      const headers = Array.isArray(tbl.headers) ? tbl.headers : [];
      const rows = Array.isArray(tbl.rows) ? tbl.rows : [];
      return `<div class="q-table-wrap"><table class="styled-table">
        ${cap ? `<caption>${escHtml(cap)}</caption>` : ''}
        ${headers.length ? `<thead><tr>${headers.map(h => `<th>${escHtml(h)}</th>`).join('')}</tr></thead>` : ''}
        <tbody>${rows.map(r => `<tr>${(Array.isArray(r) ? r : [r]).map(c => `<td>${escHtml(c)}</td>`).join('')}</tr>`).join('')}</tbody>
      </table></div>`;
    }).join('');
  }

  function renderSvgHtml(svgRaw, captionText, idxKey) {
    if (!svgRaw) return '';
    const clean = sanitizeSVG(svgRaw);
    if (!clean) return '';
    const caption = captionText || 'Diagram (Tap to zoom)';
    const safeKey = escHtml(idxKey);
    return `<div class="q-svg-box">
      <div class="q-svg-inner" data-svg-key="${safeKey}" onclick="App.openSvgZoom(this.dataset.svgKey)" role="button" tabindex="0">${clean}</div>
      <div class="q-svg-footer">
        <span>${escHtml(caption)}</span>
        <button type="button" class="btn btn-sm btn-ghost" data-svg-key="${safeKey}" onclick="App.openSvgZoom(this.dataset.svgKey)">🔍 Zoom</button>
      </div>
    </div>`;
  }

  function extractLeadingCallout(rawTxt) {
    const txt = String(rawTxt || '').trim();
    const head = txt.match(/^\[(KEY CHECK|SYLLABUS UPDATE):\s*/i);
    if (!head) return null;
    let depth = 1;
    for (let i = head[0].length; i < txt.length; i++) {
      const ch = txt[i];
      if (ch === '[') depth++;
      else if (ch === ']') {
        depth--;
        if (depth === 0) {
          return {
            kind: head[1].toUpperCase(),
            note: txt.slice(head[0].length, i).trim(),
            rest: txt.slice(i + 1).trim()
          };
        }
      }
    }
    return null;
  }

  function extractKeyCheck(q) {
    if (q && q.keyCheck && typeof q.keyCheck === 'object') {
      const off = normalizeAnswers(q.keyCheck.officialKey || q._origCorrectAnswer || q.correctAnswer);
      const ai = normalizeAnswers(q.keyCheck.aiSuggestedKey);
      if (ai.length) {
        return { officialKey: off.length ? off : normalizeAnswers(q.correctAnswer), aiSuggestedKey: ai, reason: String(q.keyCheck.reason || 'AI verification flagged a discrepancy with the printed key.') };
      }
    }
    const callout = extractLeadingCallout((q && q.explanation) || '');
    if (callout && callout.kind === 'KEY CHECK') {
      const note = callout.note;
      let guessMatch = note.match(/(?:[Ss]hould [Bb]e|[Cc]orrect(?: [Aa]nswer)? [Ii]s|[Aa]ctually|[Ss]uggests?|[Oo]ption)\s*\(?([A-D])\)?(?=[\s.,;:!?)\]]|$)/);
      if (!guessMatch) guessMatch = note.match(/\b(?:is|as|defines?)\s*\(([A-D])\)/i);
      return {
        officialKey: normalizeAnswers(q._origCorrectAnswer || q.correctAnswer),
        aiSuggestedKey: guessMatch ? [guessMatch[1].toUpperCase()] : [],
        reason: note.trim()
      };
    }
    return null;
  }

  function extractExamSession(meta, fallbackTitle = '') {
    const monthMap = {
      jan:'January', january:'January', feb:'February', february:'February', mar:'March', march:'March',
      apr:'April', april:'April', may:'May', jun:'June', june:'June', jul:'July', july:'July',
      aug:'August', august:'August', sep:'September', sept:'September', september:'September',
      oct:'October', october:'October', nov:'November', november:'November', dec:'December', december:'December'
    };
    let m = meta && meta.examMonth ? String(meta.examMonth).trim() : '';
    let y = meta && meta.examYear !== undefined && meta.examYear !== null ? String(meta.examYear).trim() : '';
    if (m && monthMap[m.toLowerCase()]) m = monthMap[m.toLowerCase()];
    if (!m || !/^\d{4}$/.test(y)) {
      const src = `${(meta && meta.title) || ''} ${fallbackTitle}`;
      const match = src.match(/\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(20\d{2})\b/i);
      if (match) {
        if (!m) m = monthMap[match[1].toLowerCase()] || match[1];
        if (!/^\d{4}$/.test(y)) y = match[2];
      }
    }
    const parsedY = /^\d{4}$/.test(y) ? Number(y) : NaN;
    return { examMonth: m, examYear: Number.isFinite(parsedY) ? parsedY : null };
  }

  const ECON_RE = /\becon(?:omics)?\b|\bpaper\s*4\b|\bp4\b|\bbusiness\s+econ/;
  const QUANTS_RE = /\bquant(?:s|itative)?\b|\bmath(?:s|ematics)?\b|\bstat(?:s|istics)?\b|\bpaper\s*3\b|\bp3\b/;
  function inferSubjectBucket(paper) {
    if (!paper || typeof paper !== 'object') return 'Other';
    const subj = String(paper.subject || '').toLowerCase();
    if (ECON_RE.test(subj)) return 'Economics';
    if (QUANTS_RE.test(subj)) return 'Quants';
    const title = String(paper.title || '').toLowerCase();
    if (ECON_RE.test(title)) return 'Economics';
    if (QUANTS_RE.test(title)) return 'Quants';
    return 'Other';
  }
  function inferPaperType(meta, fallback = 'PYQ') {
    if (meta && meta.paperType) return String(meta.paperType).toUpperCase();
    const s = `${(meta && meta.title) || ''} ${(meta && meta.id) || ''}`.toLowerCase();
    if (/\bmtp\b|\bmock\b/.test(s)) return 'MTP';
    if (/\brtp\b/.test(s)) return 'RTP';
    if (/\bpyq\b/.test(s)) return 'PYQ';
    if (/\brevision\s+test\b/.test(s)) return 'RTP';
    return fallback;
  }
  function getExamBadgeText(paper) {
    const { examMonth, examYear } = extractExamSession(paper, paper ? paper.title : '');
    if (examMonth && examYear) return `${examMonth} ${examYear}`;
    return examYear ? `${examYear}` : '';
  }

  function formatInlineMarkdownSafe(raw) {
    const src = String(raw ?? '');
    let openTok = '\uE000';
    let closeTok = '\uE001';
    while (src.includes(openTok) || src.includes(closeTok)) {
      openTok += '\uE002';
      closeTok += '\uE003';
    }
    const tokens = [];
    const tokenRe = /(`[^`\n]+`|\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\$[^$\n]+\$)/g;
    const tokenized = src.replace(tokenRe, (seg) => {
      const id = tokens.length;
      if (seg.startsWith('`') && seg.endsWith('`') && seg.length >= 2) {
        tokens.push(`<code>${escHtml(seg.slice(1, -1))}</code>`);
      } else {
        tokens.push(escHtml(seg)); // preserve LaTeX delimiters intact for KaTeX
      }
      return `${openTok}${id}${closeTok}`;
    });
    let h = escHtml(tokenized);
    h = h.replace(/\*\*([^*\n]+?)\*\*/g, '<strong>$1</strong>');
    h = h.replace(/(?<![*\w)])\*([^*\s](?:[^*\n]*?[^*\s])?)\*(?![*\w(])/g, '<em>$1</em>');
    if (tokens.length) {
      const escOpen = openTok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const escClose = closeTok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      h = h.replace(new RegExp(`${escOpen}(\\d+)${escClose}`, 'g'), (_, idx) => tokens[Number(idx)] ?? '');
    }
    return h;
  }

  function formatExplanationHtml(rawExp) {
    const txt = String(rawExp || 'Refer to ICAI CA Foundation study module.').trim();
    const callout = extractLeadingCallout(txt);
    if (!callout) return formatInlineMarkdownSafe(txt);
    const label = callout.kind === 'SYLLABUS UPDATE' ? 'Syllabus Update Note:' : '⚠ Key Verification Note:';
    return `<div class="key-check-inline"><strong>${label}</strong> ${formatInlineMarkdownSafe(callout.note)}</div>${formatInlineMarkdownSafe(callout.rest)}`;
  }

  function normalizeDefObj(val) {
    if (val && typeof val === 'object') return { def: String(val.def || val.definition || '').trim(), ch: String(val.ch || val.chapter || '').trim() };
    return { def: String(val || '').trim(), ch: '' };
  }

  window.ICAI_CORE = {
    CAUSE_TAGS, CHAPTERS_P4, CHAPTERS_P3, WEIGHTS_P4, WEIGHTS_P3,
    ACTS_P2, WEIGHTS_P2, WEIGHTS_P2_RANGE,
    THEMES, AI_ENRICHER_PROMPT, P2_LAW_AI_PROMPT, GITHUB_ACTION_YAML,
    escHtml, escJsAttr, fmtSec, fmtHMS, utf8ToBase64, base64ToUtf8,
    normalizeAnswers, isAnswerCorrect, slugify, getLocalDateStr,
    normFlagVal, normFlagTime, mergeFlagMaps,
    normTextVal, normTextTime, mergeTextMaps,
    renderMathInEl, sanitizeSVG, renderTablesHtml, renderSvgHtml,
    extractKeyCheck, extractExamSession, inferSubjectBucket, inferPaperType,
    getExamBadgeText, formatExplanationHtml, normalizeDefObj
  };
  window.FX = FX;
  window.StorageDB = StorageDB;
  window.SM2 = SM2;
})();
