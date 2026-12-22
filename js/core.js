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

  const AI_ENRICHER_PROMPT = `Convert the attached ICAI CA Foundation MCQ PDF(s) into validated JSON file(s) for ICAI PrepStudio v6.0.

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

  const P2_LAW_AI_PROMPT = `Convert the attached ICAI CA Foundation Paper 2 (Business Laws) PDF(s) into validated descriptive JSON file(s) for ICAI PrepStudio v6.2.

1. OUTPUT RULE:
- Do NOT paste raw JSON in chat. Use Python to build, validate with json.loads(), and export ONE .json file per PDF.
- Filename format: icai-<mon>-<yyyy>-p2-law.json (e.g., icai-jan-2026-p2-law.json).

2. LATEST ICAI SYLLABUS & STATUTORY AMENDMENTS (CRITICAL):
- MUST update every answer, statutory limit, and section reference according to the **LATEST ICAI CA Foundation New Scheme syllabus** (applicable May 2026 / Jan 2027 / May 2027 onwards) and latest notified amendments in India!
- Key active updates to check (and verify any newer amendments too):
  - Companies Act Sec 2(85) Small Company: paid-up capital ≤ ₹10 Crore AND turnover ≤ ₹100 Crore (Companies Amendment Rules, 2025, G.S.R. 880(E), w.e.f. 1 Dec 2025 — replaces old ₹4 Cr / ₹40 Cr limits!).
  - Companies Act Rule 3 OPC / Nominee: Indian citizen "whether resident in India or otherwise" (NRIs who are Indian citizens ARE eligible under 2021 Amendment; 120 days defines 'resident in India'; foreign citizens disqualified).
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
                  "updatedAt": datetime.datetime.utcnow().isoformat() + "Z"
              })
          with open("papers/manifest.json", "w", encoding="utf-8") as out:
              json.dump({"updatedAt": datetime.datetime.utcnow().isoformat() + "Z", "papers": entries}, out, indent=2)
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
      if (!allowCountUp() || !isFinite(target)) { el.textContent = `${decimals ? Number(target).toFixed(decimals) : Math.round(target)}${suffix}`; return; }
      const start = performance.now();
      const step = (now) => {
        const p = Math.min(1, (now - start) / duration);
        const cur = target * (1 - Math.pow(1 - p, 3));
        el.textContent = `${decimals ? cur.toFixed(decimals) : Math.round(cur)}${suffix}`;
        if (p < 1) el._animRaf = requestAnimationFrame(step);
        else el._animRaf = null;
      };
      el._animRaf = requestAnimationFrame(step);
    }

    let particles = [], raf = null;
    function confetti({ count = 56, spread = 1 } = {}) {
      if (!allowParticles()) return;
      const canvas = document.getElementById('confetti-canvas'); if (!canvas) return;
      const ctx = canvas.getContext('2d'), dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(window.innerWidth * dpr); canvas.height = Math.round(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const colors = ['#38bdf8', '#10b981', '#f59e0b', '#a855f7', '#818cf8', '#f43f5e'];
      const cx = window.innerWidth * 0.5, cy = window.innerHeight * 0.28;
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2, speed = (2.8 + Math.random() * 6.5) * spread;
        particles.push({ x: cx + (Math.random() - 0.5) * 90, y: cy + (Math.random() - 0.5) * 30, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 3.6, size: 4 + Math.random() * 5, rot: Math.random() * 360, vrot: (Math.random() - 0.5) * 12, color: colors[i % colors.length], alpha: 1, life: 0, maxLife: 65 + Math.random() * 45 });
      }
      if (raf) return;
      const loop = () => {
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i]; p.life++; p.x += p.vx; p.y += p.vy; p.vy += 0.16; p.vx *= 0.99; p.rot += p.vrot;
          p.alpha = Math.max(0, 1 - p.life / p.maxLife);
          if (p.life >= p.maxLife) { particles.splice(i, 1); continue; }
          ctx.save(); ctx.globalAlpha = p.alpha; ctx.translate(p.x, p.y); ctx.rotate(p.rot * Math.PI / 180);
          ctx.fillStyle = p.color; ctx.fillRect(-p.size * 0.5, -p.size * 0.3, p.size, p.size * 0.6); ctx.restore();
        }
        if (particles.length) raf = requestAnimationFrame(loop);
        else { ctx.clearRect(0, 0, window.innerWidth, window.innerHeight); raf = null; }
      };
      raf = requestAnimationFrame(loop);
    }

    function updateNavActive(view) {
      document.querySelectorAll('.side-nav-btn, .tabbar-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.view === view);
      });
    }

    return { animateNumber, confetti, updateNavActive, getMotionLevel };
  })();

  /* ---------- Persistent IndexedDB Engine (v4 non-destructive compatible) ---------- */
  const StorageDB = (() => {
    const DB_NAME = 'ICAIPrepStudioDB';
    const DB_VER = 4;
    const KEY_STORES = new Set(['mistakes', 'skipped', 'bookmarks', 'notes', 'overrides', 'meta']);
    let db = null, mode = 'idb';

    function lsKey(store) { return `icai_ps_v3_${store}`; }
    function lsRead(store) { try { return JSON.parse(localStorage.getItem(lsKey(store)) || '{}'); } catch { return {}; } }
    function lsWrite(store, map) { try { localStorage.setItem(lsKey(store), JSON.stringify(map)); } catch {} }

    async function init() {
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
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
        mode = 'idb';
      } catch (err) {
        console.warn('IndexedDB unavailable, falling back to localStorage:', err);
        mode = 'localStorage';
      }
      return mode;
    }

    async function getAll(store) {
      if (mode !== 'idb' || !db) return Object.values(lsRead(store));
      return new Promise((resolve, reject) => {
        const tx = db.transaction(store, 'readonly'); const req = tx.objectStore(store).getAll();
        req.onsuccess = () => resolve(req.result || []); req.onerror = () => reject(req.error);
      });
    }
    async function get(store, key) {
      if (mode !== 'idb' || !db) return lsRead(store)[key] || null;
      return new Promise((resolve, reject) => {
        const tx = db.transaction(store, 'readonly'); const req = tx.objectStore(store).get(key);
        req.onsuccess = () => resolve(req.result || null); req.onerror = () => reject(req.error);
      });
    }
    async function put(store, item) {
      if (mode !== 'idb' || !db) { const map = lsRead(store); map[KEY_STORES.has(store) ? item.key : item.id] = item; lsWrite(store, map); return; }
      return new Promise((resolve, reject) => {
        const tx = db.transaction(store, 'readwrite'); tx.objectStore(store).put(item);
        tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
      });
    }
    async function del(store, key) {
      if (mode !== 'idb' || !db) { const map = lsRead(store); delete map[key]; lsWrite(store, map); return; }
      return new Promise((resolve, reject) => {
        const tx = db.transaction(store, 'readwrite'); tx.objectStore(store).delete(key);
        tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
      });
    }
    async function clear(store) {
      if (mode !== 'idb' || !db) { lsWrite(store, {}); return; }
      return new Promise((resolve, reject) => {
        const tx = db.transaction(store, 'readwrite'); tx.objectStore(store).clear();
        tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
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
    function computeNext(prev, isRight, isLearnGrad = false) {
      const now = Date.now();
      if (isLearnGrad) {
        return { interval: 1, ease: (prev && prev.ease) || 2.3, stage: 'review', dueAt: new Date(now + DAY_MS).toISOString() };
      }
      const prevEase = (prev && typeof prev.ease === 'number') ? prev.ease : 2.3;
      const prevInt = (prev && typeof prev.interval === 'number') ? prev.interval : 0;
      if (isRight) {
        const nextInt = prevInt <= 0 ? 1 : prevInt === 1 ? 3 : Math.min(21, Math.round(prevInt * prevEase));
        const nextEase = Math.min(2.7, +(prevEase + 0.08).toFixed(2));
        return { interval: nextInt, ease: nextEase, stage: 'review', dueAt: new Date(now + nextInt * DAY_MS).toISOString() };
      }
      return { interval: 0, ease: Math.max(1.5, +(prevEase - 0.2).toFixed(2)), stage: 'learn', dueAt: new Date(now).toISOString() };
    }
    function isDueToday(entry) {
      if (!entry) return false;
      if (!entry.dueAt) return true; // legacy items without dueAt are ready for review!
      return new Date(entry.dueAt).getTime() <= endOfTodayMs();
    }
    function isUpcoming(entry) {
      return !!(entry && entry.dueAt && new Date(entry.dueAt).getTime() > endOfTodayMs());
    }
    function isNeedsLearn(entry) {
      return !!(entry && (entry.stage === 'learn' || !entry.stage));
    }
    function formatDueLabel(entry) {
      if (!entry || !entry.dueAt) return 'Due today';
      const diffMs = new Date(entry.dueAt).getTime() - Date.now();
      if (diffMs <= 0) return 'Due now';
      const hrs = Math.round(diffMs / 3600000);
      if (hrs < 24) return `In ${hrs}h`;
      const days = Math.round(hrs / 24);
      return `In ${days}d`;
    }
    return { computeNext, isDueToday, isUpcoming, isNeedsLearn, formatDueLabel, DAY_MS };
  })();

  /* ---------- Core Utilities ---------- */
  function escHtml(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function fmtSec(sec) { const s = Math.max(0, Math.round(sec || 0)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; }
  function fmtHMS(sec) { const s = Math.max(0, Math.round(sec || 0)); return `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; }
  function utf8ToBase64(str) { const bytes = new TextEncoder().encode(str); let bin = ''; for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]); return btoa(bin); }
  function base64ToUtf8(b64) { const bin = atob(b64.replace(/\s/g, '')); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); return new TextDecoder().decode(bytes); }
  function normalizeAnswers(ans) {
    if (Array.isArray(ans)) return ans.map(a => String(a).trim().toUpperCase()).filter(a => ['A','B','C','D'].includes(a));
    return String(ans || '').split(/[,/& ]+/).map(a => a.trim().toUpperCase()).filter(a => ['A','B','C','D'].includes(a));
  }
  function isAnswerCorrect(q, chosen) { return !!chosen && normalizeAnswers(q.correctAnswer).includes(String(chosen).toUpperCase()); }
  function slugify(s) { return String(s || 'paper').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 72) || ('paper-' + Date.now()); }
  function getLocalDateStr(d = new Date()) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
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
      Object.entries(src || {}).forEach(([k, raw]) => {
        const lk = k.trim().toLowerCase();
        const entry = { key: k, v: normFlagVal(raw), t: normFlagTime(raw) };
        const prev = keys.get(lk);
        if (!prev) { keys.set(lk, entry); return; }
        if (entry.t > prev.t || (entry.t === prev.t && (isLocal || (entry.v && !prev.v)))) {
          keys.set(lk, { key: isLocal ? entry.key : prev.key, v: entry.v, t: entry.t || prev.t });
        }
      });
    };
    ingest(remoteMap, false);
    ingest(localMap, true);
    keys.forEach(item => {
      if (item.v || item.t) out[item.key] = item.t ? { v: item.v, t: item.t } : item.v;
    });
    return out;
  }

  // Tombstone-safe text-map helpers for personal notes ({ v: string, t: iso })
  function normTextVal(raw) {
    if (raw && typeof raw === 'object') return String(raw.v ?? '').trim();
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
      Object.entries(src || {}).forEach(([k, raw]) => {
        const lk = k.trim().toLowerCase();
        const entry = { key: k, v: normTextVal(raw), t: normTextTime(raw) };
        const prev = keys.get(lk);
        if (!prev) { keys.set(lk, entry); return; }
        if (entry.t > prev.t || (entry.t === prev.t && (isLocal || (entry.v && !prev.v)))) {
          keys.set(lk, { key: isLocal ? entry.key : prev.key, v: entry.v, t: entry.t || prev.t });
        }
      });
    };
    ingest(remoteMap, false);
    ingest(localMap, true);
    keys.forEach(item => {
      if (item.v || item.t) out[item.key] = item.t ? { v: item.v, t: item.t } : item.v;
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
      if (!svg || svg.tagName.toLowerCase() !== 'svg') return '';
      const SVG_NS = 'http://www.w3.org/2000/svg';
      const forbidden = new Set(['script', 'foreignobject', 'iframe', 'object', 'embed', 'audio', 'video', 'link', 'meta', 'style']);

      const repairSubscripts = (textEl) => {
        if (textEl.children.length > 0) return;
        const txt = textEl.textContent || '';
        if (!/[A-Za-z]_[A-Za-z0-9]+/.test(txt)) return;
        const parts = txt.split(/([A-Za-z]+_[A-Za-z0-9]+)/g);
        textEl.textContent = '';
        for (const part of parts) {
          if (!part) continue;
          const m = part.match(/^([A-Za-z]+)_([A-Za-z0-9]+)$/);
          if (m) {
            textEl.appendChild(doc.createTextNode(m[1]));
            const sub = doc.createElementNS(SVG_NS, 'tspan');
            sub.setAttribute('dy', '3');
            sub.setAttribute('font-size', '72%');
            sub.textContent = m[2];
            textEl.appendChild(sub);
            const reset = doc.createElementNS(SVG_NS, 'tspan');
            reset.setAttribute('dy', '-3');
            reset.textContent = ' ';
            textEl.appendChild(reset);
          } else {
            textEl.appendChild(doc.createTextNode(part));
          }
        }
      };

      const walk = (node) => {
        [...node.children].forEach(ch => {
          const tag = ch.tagName.toLowerCase();
          if (forbidden.has(tag)) { ch.remove(); return; }
          [...ch.attributes].forEach(attr => {
            const n = attr.name.toLowerCase(), v = attr.value.trim().toLowerCase();
            if (n.startsWith('on') || v.startsWith('javascript:') || v.startsWith('data:text/html')) ch.removeAttribute(attr.name);
          });
          if (tag === 'text') repairSubscripts(ch);
          walk(ch);
        });
      };
      [...svg.attributes].forEach(a => { if (a.name.toLowerCase().startsWith('on')) svg.removeAttribute(a.name); });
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
    return `<div class="q-svg-box">
      <div class="q-svg-inner" onclick="App.openSvgZoom('${idxKey}')" role="button" tabindex="0">${clean}</div>
      <div class="q-svg-footer">
        <span>${escHtml(caption)}</span>
        <button type="button" class="btn btn-sm btn-ghost" onclick="App.openSvgZoom('${idxKey}')">🔍 Zoom</button>
      </div>
    </div>`;
  }

  function extractKeyCheck(q) {
    if (q && q.keyCheck && typeof q.keyCheck === 'object') {
      const off = normalizeAnswers(q.keyCheck.officialKey || q._origCorrectAnswer || q.correctAnswer);
      const ai = normalizeAnswers(q.keyCheck.aiSuggestedKey);
      if (ai.length) {
        return { officialKey: off.length ? off : normalizeAnswers(q.correctAnswer), aiSuggestedKey: ai, reason: String(q.keyCheck.reason || 'AI verification flagged a discrepancy with the printed key.') };
      }
    }
    const exp = String((q && q.explanation) || '');
    const m = exp.match(/^\[KEY CHECK:\s*([\s\S]*?)\]/i);
    if (m) {
      const note = m[1];
      const guessMatch = note.match(/(?:should be|correct(?: answer)? is|actually|suggests?|option)\s*\(?([A-D])\)?/i);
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
    let y = meta && meta.examYear ? String(meta.examYear).trim() : '';
    if (m && monthMap[m.toLowerCase()]) m = monthMap[m.toLowerCase()];
    if (!m || !y) {
      const src = `${(meta && meta.title) || ''} ${fallbackTitle}`;
      const match = src.match(/\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(20\d{2})\b/i);
      if (match) { if (!m) m = monthMap[match[1].toLowerCase()] || match[1]; if (!y) y = match[2]; }
    }
    return { examMonth: m, examYear: y ? Number(y) : null };
  }

  function inferSubjectBucket(paper) {
    const s = `${paper.subject || ''} ${paper.title || ''}`.toLowerCase();
    if (s.includes('econ') || s.includes('paper 4') || s.includes('p4')) return 'Economics';
    if (s.includes('quant') || s.includes('math') || s.includes('stat') || s.includes('paper 3') || s.includes('p3')) return 'Quants';
    return 'Other';
  }
  function inferPaperType(meta, fallback = 'PYQ') {
    if (meta && meta.paperType) return String(meta.paperType).toUpperCase();
    const s = `${(meta && meta.title) || ''} ${(meta && meta.id) || ''}`.toLowerCase();
    if (s.includes('mtp') || s.includes('mock')) return 'MTP';
    if (s.includes('rtp') || s.includes('revision')) return 'RTP';
    return fallback;
  }
  function getExamBadgeText(paper) {
    const { examMonth, examYear } = extractExamSession(paper, paper ? paper.title : '');
    if (examMonth && examYear) return `${examMonth} ${examYear}`;
    return examYear ? `${examYear}` : '';
  }
  function formatExplanationHtml(rawExp) {
    const txt = String(rawExp || 'Refer to ICAI CA Foundation study module.');
    const m = txt.match(/^\[KEY CHECK:\s*([\s\S]*?)\]\s*([\s\S]*)$/i);
    if (!m) return escHtml(txt);
    return `<div class="key-check-inline"><strong>⚠ Key Verification Note:</strong> ${escHtml(m[1])}</div>${escHtml(m[2])}`;
  }

  function normalizeDefObj(val) {
    if (val && typeof val === 'object') return { def: String(val.def || val.definition || '').trim(), ch: String(val.ch || val.chapter || '').trim() };
    return { def: String(val || '').trim(), ch: '' };
  }

  window.ICAI_CORE = {
    CAUSE_TAGS, CHAPTERS_P4, CHAPTERS_P3, WEIGHTS_P4, WEIGHTS_P3,
    ACTS_P2, WEIGHTS_P2, WEIGHTS_P2_RANGE,
    THEMES, AI_ENRICHER_PROMPT, P2_LAW_AI_PROMPT, GITHUB_ACTION_YAML,
    escHtml, fmtSec, fmtHMS, utf8ToBase64, base64ToUtf8,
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
