/* ICAI PrepStudio v7.0 — Dedicated Paper 2: Business Laws Studio
 * Features:
 * - Completely isolated from Paper 3 & Paper 4 libraries, mocks, and Economics Glossary
 * - 3-Stage Guided Practice (Provisions & Sections -> Why It Applies -> Final Verdict)
 * - Instant Offline Rule-Based Auto-Correction (wrong-section explainer + alt answers + keywords + numbers)
 * - Learn / Study Mode (direct 3-topic ICAI answers shown immediately, zero typing)
 * - Timed Exam Simulation Mode (hides answers until submit, full report card)
 * - BYO-Key Gemini Interactions API Examiner (v1beta/interactions, gemini-4-hydrogen / gemini-3.5-flash-lite)
 *   Key stays STRICTLY in device localStorage — never synced or exported!
 * - Zero-key 1-tap Copy AI Review Prompt fallback
 * - 7-Act ICAI Weightage Roadmap, Full 6-Act Section Atlas (682 provisions), Personal Act & Section Notes
 * - Act & Section 3D Flashcards (Sec→Law / Law→Sec) + 4-Option Quiz Mode, Wrong-Section Review Queue
 */
(() => {
  'use strict';

  const {
    ACTS_P2, WEIGHTS_P2, WEIGHTS_P2_RANGE, P2_LAW_AI_PROMPT,
    escHtml, fmtHMS, slugify, mergeFlagMaps, normFlagVal, normFlagTime,
    mergeTextMaps, normTextVal, normTextTime
  } = window.ICAI_CORE;

  const GEMINI_KEY_LS = 'icai_ps_gemini_key';
  const GEMINI_MODEL_LS = 'icai_ps_gemini_model';
  const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';
  const GEMINI_MODELS = [
    { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (Recommended — fast & accurate)' },
    { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (Fastest & lowest cost)' }
  ];

  // Full Section Atlas loaded from js/law-sections.js (strictly the 6 ICAI CA Foundation Paper 2 syllabus Acts)
  const SECTION_DICT = window.LAW_SECTION_DICT || {};

  const YEAR_OR_NOISE_NUMS = new Set(['1872', '1881', '1930', '1932', '1950', '1972', '2008', '2013', '2014', '2015', '2021', '2022', '2023', '2024', '2025', '2026', '2027']);

  const LAW_AI_SCHEMA = {
    type: 'object',
    properties: {
      estimatedMarks: { type: 'number', description: 'Marks awarded out of totalMarks (can use 0.5 increments).' },
      outOf: { type: 'number', description: 'Total marks for this sub-question.' },
      sectionStatus: { type: 'string', enum: ['correct', 'partial', 'wrong', 'missing', 'not_required'] },
      sectionFeedback: { type: 'string', description: 'Explicitly flag any WRONG section typed (explain what it actually covers) vs the RIGHT section(s).' },
      verdictCorrect: { type: 'boolean', description: 'Whether student reached the legally correct final verdict.' },
      whatWasGood: { type: 'array', items: { type: 'string' } },
      missingPoints: { type: 'array', items: { type: 'string' } },
      syllabusUpdate: { type: 'string', description: 'Note any update required under the latest ICAI CA Foundation New Scheme syllabus & statutory amendments (e.g. Small Company ₹10 Cr/₹100 Cr, Rule 3 OPC NRI eligibility, LLP 120 days, BNS 2023), or empty string if unchanged.' },
      correctedAnswer: {
        type: 'object',
        properties: {
          provision: { type: 'string', description: 'Topic 1: exact Act, sections & latest legal rule.' },
          explanation: { type: 'string', description: 'Topic 2: why the rule applies to the facts.' },
          conclusion: { type: 'string', description: 'Topic 3: starts with In the light of the above provisions, ...' }
        },
        required: ['provision', 'explanation', 'conclusion']
      },
      examinerTip: { type: 'string', description: 'One concise tip to score full ICAI marks next time.' }
    },
    required: ['estimatedMarks', 'outOf', 'sectionStatus', 'sectionFeedback', 'verdictCorrect', 'whatWasGood', 'missingPoints', 'syllabusUpdate', 'correctedAnswer', 'examinerTip']
  };

  function normalizeSecToken(raw) {
    let s = String(raw || '').trim();
    if (!s) return '';
    if (/^rule\s*\d+/i.test(s)) return 'Rule ' + s.replace(/^rule\s*/i, '').trim();
    if (/hire[- ]?purchase\s+act/i.test(s)) return 'Hire-purchase Act, 1972';
    if (/^(first|second|third|fourth|seventh)\s+schedule$/i.test(s)) {
      const w = s.split(/\s+/)[0];
      return `${w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()} Schedule`;
    }
    if (/^schedule\s+[ivxlcdm\d]+$/i.test(s)) {
      const p = s.split(/\s+/)[1].toUpperCase();
      return `Schedule ${p}`;
    }
    s = s.replace(/^(?:sections?|secs?\.?|s\.?)\s*/i, '').trim();
    if (/^\d+[A-Za-z]?(?:\([^)]+\))*\s+Explanation\s+\d+$/i.test(s)) {
      return s.replace(/\s+Explanation\s+/i, ' Explanation ').replace(/\s+/g, ' ').trim();
    }
    s = s.replace(/\s+/g, '');
    // Uppercase trailing capital like 75a -> 75A, 178a -> 178A; keep (a),(d),(e) lowercase
    s = s.replace(/^(\d+)([a-z])$/, (_, n, l) => n + l.toUpperCase());
    return s;
  }

  function formatSecBadge(norm) {
    if (!norm) return '';
    if (/^(?:Rule|Art|Schedule|First|Second|Third|Fourth|Seventh|Sec)\s/i.test(norm) || /Act/i.test(norm)) return norm;
    return `Sec ${norm}`;
  }

  function parseSectionsFromText(rawText) {
    const txt = String(rawText || '');
    if (!txt.trim()) return [];
    const found = [];
    const seen = new Set();
    const push = (tok) => {
      const n = normalizeSecToken(tok);
      if (!n) return;
      if (/^\d+$/.test(n) && YEAR_OR_NOISE_NUMS.has(n)) return;
      if (/^\d{4,}$/.test(n)) return; // ignore large amounts/years
      const key = n.toLowerCase();
      if (!seen.has(key)) { seen.add(key); found.push(n); }
    };

    // Named rules / Acts
    for (const m of txt.matchAll(/\bRule\s+(\d+[A-Za-z]?)\b/gi)) push('Rule ' + m[1]);
    if (/hire[- ]?purchase\s+act/i.test(txt)) push('Hire-purchase Act, 1972');

    // Explicit section references: Sec 202, Section 16(1), s. 69(2), secs 157, 160 & 161
    const secBlockRe = /\b(?:sections?|secs?\.?|s\.)\s*([0-9]+[A-Za-z]?(?:\([0-9a-zA-Z]+\))*(?:\s*(?:,|&|and|\/|to|-)\s*[0-9]+[A-Za-z]?(?:\([0-9a-zA-Z]+\))*)*)/gi;
    const withoutExplicit = txt.replace(secBlockRe, (full, chunk) => {
      for (const part of chunk.split(/\s*(?:,|&|\band\b|\/)\s*/i)) {
        const clean = part.trim().match(/^(\d+[A-Za-z]?(?:\([0-9a-zA-Z]+\))*)/);
        if (clean) push(clean[1]);
      }
      return ' ';
    });

    // Bare tokens (useful in dedicated Section # box: "202", "157, 160, 161", "69(2)", "2(1)(e)", "75A")
    // Strip currency amounts, "Rule N", and "120 days" / "40 lakh" before matching bare numbers
    const stripped = withoutExplicit
      .replace(/\bRule\s+\d+[A-Za-z]?\b/gi, ' ')
      .replace(/₹\s*[\d,]+(?:\.\d+)?/g, ' ')
      .replace(/\b[\d,]+\s*(?:lakhs?|crores?|days?|months?|years?|kg|items?|%)\b/gi, ' ');
    for (const m of stripped.matchAll(/(?:^|[\s,;/&])(\d{1,3}[A-Za-z]?(?:\([0-9a-zA-Z]+\))*)(?=$|[\s,;/&.;:])/g)) {
      const candidate = m[1];
      if (!candidate) continue;
      push(candidate);
    }

    return found;
  }

  function lookupSectionMeaning(act, norm) {
    const clean = normalizeSecToken(norm);
    const actMap = SECTION_DICT[act] || {};
    if (actMap[clean]) return actMap[clean];
    // Case-insensitive check inside act
    for (const [k, v] of Object.entries(actMap)) {
      if (k.toLowerCase() === clean.toLowerCase()) return v;
    }
    // Check parent section (e.g., 69(1) -> 69)
    const parent = clean.replace(/\([^)]*\).*$/, '');
    if (parent && parent !== clean && actMap[parent]) {
      return `${actMap[parent]} (Sub-section ${clean})`;
    }
    return '';
  }

  function extractBaseSec(norm) {
    return normalizeSecToken(norm).replace(/\([^)]*\).*$/, '').toLowerCase();
  }

  function buildExpectedSet(arr) {
    return (arr || []).map(x => normalizeSecToken(x)).filter(Boolean);
  }

  function evaluateSectionsOnly(q, sectionInputText, provisionText = '') {
    const expected = buildExpectedSet(q.sections);
    const altExpected = buildExpectedSet(q.alternateSections);
    // Combine dedicated section input + any explicit "Sec/Section ..." inside provision textarea
    const parsedDed = parseSectionsFromText(sectionInputText);
    const explicitInProv = [];
    for (const m of String(provisionText || '').matchAll(/\b(?:sections?|secs?\.?|s\.)\s*(\d+[A-Za-z]?(?:\([0-9a-zA-Z]+\))*)/gi)) {
      explicitInProv.push(normalizeSecToken(m[1]));
    }
    const typed = [];
    const seen = new Set();
    [...parsedDed, ...explicitInProv].forEach(s => {
      const k = s.toLowerCase();
      if (k && !seen.has(k)) { seen.add(k); typed.push(s); }
    });

    if (!expected.length && !altExpected.length) {
      return {
        status: 'not_required',
        typed,
        matched: [],
        matchedAlt: [],
        partial: [],
        missing: [],
        wrong: [],
        score: 1,
        note: 'No specific section number is required for this Chapter 1 conceptual question.'
      };
    }

    const expLower = new Set(expected.map(x => x.toLowerCase()));
    const altLower = new Set(altExpected.map(x => x.toLowerCase()));
    const expBases = new Map();
    expected.forEach(e => expBases.set(extractBaseSec(e), e));
    const altBases = new Map();
    altExpected.forEach(e => altBases.set(extractBaseSec(e), e));

    const matched = [], matchedAlt = [], partial = [], wrong = [];
    const coveredExp = new Set();
    const coveredAlt = new Set();

    typed.forEach(t => {
      const tl = t.toLowerCase();
      const tb = extractBaseSec(t);
      if (expLower.has(tl)) {
        matched.push(t);
        coveredExp.add(tl);
      } else if (altLower.has(tl)) {
        matchedAlt.push(t);
        coveredAlt.add(tl);
      } else if (expBases.has(tb)) {
        const expExact = expBases.get(tb);
        // Typing 69 when 69(1) expected OR typing 69(1) when 69 expected
        partial.push({
          typed: t,
          expected: expExact,
          reason: t.includes('(')
            ? `Close! Main answer cites ${formatSecBadge(expExact)} (you wrote ${formatSecBadge(t)}).`
            : `Close! Specify the exact sub-section: ${formatSecBadge(expExact)} instead of just ${formatSecBadge(t)}.`
        });
        coveredExp.add(expExact.toLowerCase());
      } else if (altBases.has(tb)) {
        const altExact = altBases.get(tb);
        matchedAlt.push(t);
        coveredAlt.add(altExact.toLowerCase());
      } else {
        const customWrong = (q.commonWrongSections && (q.commonWrongSections[t] || q.commonWrongSections[t.toUpperCase()] || q.commonWrongSections[tb])) || '';
        const dictMeaning = lookupSectionMeaning(q.act, t);
        wrong.push({
          typed: t,
          reason: customWrong || (dictMeaning
            ? `${formatSecBadge(t)} actually covers: ${dictMeaning}`
            : `${formatSecBadge(t)} does not match the ICAI answer for this question (expected ${expected.map(formatSecBadge).join(', ')}).`)
        });
      }
    });

    const missing = expected.filter(e => !coveredExp.has(e.toLowerCase()));
    const usedAlternateOnly = matched.length === 0 && matchedAlt.length > 0 && wrong.length === 0;

    let status = 'correct';
    let score = 1;
    if (!typed.length) {
      status = 'missing';
      score = 0;
    } else if (usedAlternateOnly) {
      status = 'correct';
      score = 1;
    } else if (wrong.length > 0 && matched.length === 0 && matchedAlt.length === 0 && partial.length === 0) {
      status = 'wrong';
      score = 0;
    } else if (wrong.length > 0 || missing.length > 0 || partial.length > 0) {
      status = 'partial';
      const hitFrac = Math.min(1, (matched.length + matchedAlt.length * 0.9 + partial.length * 0.65) / Math.max(1, expected.length));
      score = Math.max(0.2, Math.min(0.9, +(hitFrac - wrong.length * 0.15).toFixed(2)));
    }

    return { status, typed, matched, matchedAlt, partial, missing, wrong, usedAlternateOnly, score };
  }

  function normText(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9₹.,\s()-]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function evaluateLawAnswer(q, draft = {}) {
    const secText = String(draft.sections || '');
    const provText = String(draft.provision || '');
    const reasonText = String(draft.reason || '');
    const verdictText = String(draft.verdict || '');
    const fullLower = normText(`${secText} ${provText} ${reasonText} ${verdictText}`);
    const reasonLower = normText(`${reasonText} ${verdictText}`);
    const verdictLower = normText(verdictText);

    const secEval = evaluateSectionsOnly(q, secText, provText);

    // Legal keywords across entire draft
    const keywords = Array.isArray(q.keywords) ? q.keywords : [];
    const hitKeywords = [], missKeywords = [];
    keywords.forEach(kw => {
      const kNorm = normText(kw);
      if (kNorm && fullLower.includes(kNorm)) hitKeywords.push(kw);
      else missKeywords.push(kw);
    });
    const kwRatio = keywords.length ? (hitKeywords.length / keywords.length) : 1;

    // Case-fact reasoning keywords (Stage 2)
    const rKeywords = Array.isArray(q.reasonKeywords) ? q.reasonKeywords : [];
    const hitReasonKw = [], missReasonKw = [];
    rKeywords.forEach(kw => {
      const kNorm = normText(kw);
      if (kNorm && reasonLower.includes(kNorm)) hitReasonKw.push(kw);
      else missReasonKw.push(kw);
    });
    const reasonRatio = rKeywords.length ? (hitReasonKw.length / rKeywords.length) : (reasonText.trim().length > 20 ? 0.7 : 0);

    // Verdict check (Stage 3)
    let verdictOk = false;
    const verdictGroups = Array.isArray(q.verdictAnswers) ? q.verdictAnswers : [];
    if (!verdictGroups.length) {
      verdictOk = verdictText.trim().length >= 8;
    } else if (verdictLower) {
      verdictOk = verdictGroups.some(group => {
        if (Array.isArray(group)) return group.some(p => verdictLower.includes(normText(p)));
        return verdictLower.includes(normText(group));
      });
    }

    // Special guard: if verdict says "lawful" when answer expects "not lawful"
    if (verdictOk && q.id === '1(a)(i)' && /\blawful\b/.test(verdictLower) && !/\bnot\s+lawful\b|\bunlawful\b|\binvalid\b|\bnot\b/.test(verdictLower)) {
      verdictOk = false;
    }

    // Numerical checks (e.g., Q3(c) co-sureties, 120 days, ₹100 set-off)
    const numericResults = (Array.isArray(q.numericChecks) ? q.numericChecks : []).map(nc => {
      const hit = (nc.patterns || []).some(p => fullLower.includes(normText(p)));
      return { label: nc.label, hit };
    });
    const numRatio = numericResults.length ? (numericResults.filter(r => r.hit).length / numericResults.length) : null;

    // Weighted ICAI-style mark estimate
    const split = q.marksSplit || { provisions: q.marks * 0.4, explanation: q.marks * 0.35, conclusion: q.marks * 0.25 };
    const provScore = (secEval.status === 'not_required' ? kwRatio : (secEval.score * 0.6 + kwRatio * 0.4));
    const explScore = reasonText.trim().length < 8 ? 0 : Math.min(1, reasonRatio * 0.75 + kwRatio * 0.25 + (reasonText.trim().length > 45 ? 0.15 : 0));
    let concScore = verdictOk ? 1 : (verdictText.trim().length > 10 ? 0.15 : 0);
    if (numRatio !== null) concScore = concScore * 0.5 + numRatio * 0.5;

    const rawMarks = provScore * split.provisions + explScore * split.explanation + concScore * split.conclusion;
    const estMarks = Math.round(Math.min(q.marks, Math.max(0, rawMarks)) * 2) / 2;
    const pct = q.marks > 0 ? Math.round((estMarks / q.marks) * 100) : 0;

    return {
      estMarks,
      outOf: q.marks,
      pct,
      sections: secEval,
      hitKeywords,
      missKeywords,
      kwRatio,
      hitReasonKw,
      missReasonKw,
      verdictOk,
      numericResults,
      needsQueue: pct < 75 || secEval.wrong.length > 0 || !verdictOk
    };
  }

  function buildGeminiPrompt(q, draft = {}) {
    const model = q.modelAnswer || {};
    const alt = q.alternateAnswer ? `\nALTERNATE ICAI ANSWER (${q.alternateAnswer.label}):\n- Sections: ${(q.alternateAnswer.sections || []).join(', ')}\n- Provision: ${q.alternateAnswer.provision}\n- Explanation: ${q.alternateAnswer.explanation}\n- Conclusion: ${q.alternateAnswer.conclusion}` : '';
    return `You are a strict yet encouraging ICAI CA Foundation Paper 2 (Business Laws) examiner.
Evaluate the student's 3-stage answer against the official ICAI Suggested Answer.

QUESTION (${q.id}, ${q.marks} Marks — ${q.act}):
${q.facts ? `Facts: ${q.facts}\n` : ''}Ask: ${q.question}

OFFICIAL ICAI MODEL ANSWER:
- Expected Sections: ${(q.sections || []).join(', ') || 'None required'}${(q.alternateSections || []).length ? ` (Alternates: ${q.alternateSections.join(', ')})` : ''}
- Topic 1 (Provisions Used): ${model.provision || ''}
- Topic 2 (Explanation): ${model.explanation || ''}
- Topic 3 (Final Conclusion): ${model.conclusion || ''}${alt}

STUDENT'S 3-STAGE DRAFT:
- Stage 1 (Sections typed): ${draft.sections || '(blank)'}
- Stage 1 (Provisions typed): ${draft.provision || '(blank)'}
- Stage 2 (Why it applies / Reasoning): ${draft.reason || '(blank)'}
- Stage 3 (Final Verdict / Conclusion): ${draft.verdict || '(blank)'}

GRADING RULES:
1. Explicitly catch and correct EVERY wrong section number the student wrote (explain briefly what that wrong section actually covers vs the right section).
2. LATEST ICAI SYLLABUS CHECK (IMPORTANT): Verify every provision, monetary limit, residency rule, and section against the **latest ICAI CA Foundation New Scheme syllabus and active Indian statutory amendments** (May 2026 / Jan 2027 / May 2027 onwards — including Companies Act Sec 2(85) Small Company ₹10 Cr / ₹100 Cr w.e.f. 1 Dec 2025, Rule 3 OPC NRI Indian citizen eligibility under 2021 Amendment, LLP Act Sec 7 120-day resident rule, Companies Act Sec 22 optional common seal, and BNS 2023 replacing IPC). Populate "syllabusUpdate" if anything in the question or printed past-paper key differs from current law, and write "correctedAnswer" strictly according to the latest syllabus!
3. Accept any valid ICAI alternate answer printed above.
4. For "correctedAnswer.conclusion", ALWAYS start with "In the light of the above provisions, ...".
5. Return concise, practical, exam-scoring feedback.`;
  }

  function buildGeminiRequestPayload(q, draft, model = DEFAULT_GEMINI_MODEL) {
    return {
      model: model || DEFAULT_GEMINI_MODEL,
      input: buildGeminiPrompt(q, draft),
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: LAW_AI_SCHEMA
      }
    };
  }

  function extractInteractionJsonText(resp) {
    if (!resp || !Array.isArray(resp.steps)) return '';
    // Find last consecutive run of step.type === 'model_output'
    let end = resp.steps.length - 1;
    while (end >= 0 && resp.steps[end]?.type !== 'model_output') end--;
    if (end < 0) return '';
    let start = end;
    while (start > 0 && resp.steps[start - 1]?.type === 'model_output') start--;
    const chunks = [];
    for (let i = start; i <= end; i++) {
      const content = resp.steps[i]?.content;
      if (Array.isArray(content)) {
        content.forEach(c => { if (c && c.type === 'text' && c.text) chunks.push(c.text); });
      }
    }
    return chunks.join('').trim();
  }

  function buildCopyReviewPrompt(q, draft = {}) {
    return `${buildGeminiPrompt(q, draft)}

Please reply with:
1. **Estimated Marks** (out of ${q.marks})
2. **Section Check** (flag any wrong section and what it actually covers vs the right one)
3. **Latest ICAI Syllabus & Amendment Check** (confirm or update answer according to latest May 2026 / Jan 2027 / May 2027 syllabus & amendments)
4. **Missing ICAI Keywords / Legal Points**
5. **Improved 3-Topic ICAI Answer** (Topic 1: Provisions Used → Topic 2: Why It Applies → Topic 3: "In the light of the above provisions, ...")`;
  }

  function getGeminiKey() {
    try { return localStorage.getItem(GEMINI_KEY_LS) || ''; } catch { return ''; }
  }
  function setGeminiKey(key) {
    try {
      const k = String(key || '').trim();
      if (k) localStorage.setItem(GEMINI_KEY_LS, k);
      else localStorage.removeItem(GEMINI_KEY_LS);
    } catch {}
  }
  function getGeminiModel() {
    try {
      const m = localStorage.getItem(GEMINI_MODEL_LS) || DEFAULT_GEMINI_MODEL;
      return GEMINI_MODELS.some(x => x.id === m) ? m : DEFAULT_GEMINI_MODEL;
    } catch { return DEFAULT_GEMINI_MODEL; }
  }
  function setGeminiModel(model) {
    try { localStorage.setItem(GEMINI_MODEL_LS, model); } catch {}
  }

  function createLawStudio(hooks) {
    // hooks: { toast, openModal, closeModal, scheduleAutoSync, onNotesChanged, onOpenReference, onOpenRunner, onRefStatsChanged }
    let builtinLawPaper = null;
    let customLawPapers = []; // stored in StorageDB meta 'lawPapers'
    let lawProgress = { mastered: {}, starred: {}, starredSections: {}, sectionNotes: {}, actNotes: {}, queue: {}, stats: {}, attempts: [] };

    let subTab = 'papers'; // 'papers' | 'roadmap' | 'queue' | 'ai' (solving only)
    let refMode = 'browse'; // 'browse' | 'cards' (inside unified Reference Library)
    let runner = null; // active P2 runner state
    let secQuery = '';
    let secActFilter = 'ALL'; // 'ALL' | 'STARRED' | exact Act name from SECTION_DICT
    let secModeFilter = 'all'; // 'all' | 'starred' | 'noted' | 'updated' | 'pyq'
    let secVisibleLimit = 80;
    let tickTimer = null;

    // Personal note editor active target
    let activeNoteTarget = null; // { kind: 'section'|'act', act, sec }

    // Act & Section 3D Flashcards + 4-Option Quiz state
    let cardsDeckKey = 'ALL'; // 'ALL' | 'STARRED' | 'PYQ' | 'NOTED' | 'UPDATED' | exact Act name
    let cardsMode = 'sec2law'; // 'sec2law' | 'law2sec' | 'quiz'
    let cardsSize = 10; // 10 | 20 | 999
    let cardsSession = null; // { items, idx, flipped, score, missed, done }

    const UPDATED_PROVISION_RE = /G\.S\.R\.\s*880|2025\b|2021\s+Amendment|120\s+days|common\s+seal\s+optional|BNS\s+2023|₹\s*10\s*Cr|₹\s*100\s*Cr|\bomitted\b|\breplaced\b|amendment/i;
    function isUpdatedProvision(desc) {
      return UPDATED_PROVISION_RE.test(String(desc || ''));
    }

    const MONTH_ORD = { January: 1, May: 5, June: 6, September: 9, November: 11, December: 12 };
    function sortPapersNewestFirst(list) {
      return [...list].sort((a, b) => ((Number(b.examYear) || 0) - (Number(a.examYear) || 0)) || ((MONTH_ORD[b.examMonth] || 0) - (MONTH_ORD[a.examMonth] || 0)));
    }

    function getAllPapers() {
      const seen = new Set();
      const out = [];
      if (builtinLawPaper) { seen.add(builtinLawPaper.id); out.push(builtinLawPaper); }
      customLawPapers.forEach(p => { if (p && !seen.has(p.id)) { seen.add(p.id); out.push(p); } });
      return sortPapersNewestFirst(out);
    }

    function qKey(paperId, qId) { return `${paperId}::${qId}`; }
    function secStarKey(act, sec) { return `${act}::${normalizeSecToken(sec).toLowerCase()}`; }
    function isSecStarred(act, sec) {
      return normFlagVal((lawProgress.starredSections || {})[secStarKey(act, sec)]);
    }
    function countStarredSections() {
      let n = 0;
      Object.entries(SECTION_DICT).forEach(([act, map]) => {
        Object.keys(map).forEach(sec => { if (isSecStarred(act, sec)) n++; });
      });
      return n;
    }

    function getSectionNote(act, sec) {
      const k = secStarKey(act, sec);
      const map = lawProgress.sectionNotes || {};
      if (map[k] !== undefined) return normTextVal(map[k]);
      const kl = k.toLowerCase();
      for (const [ek, ev] of Object.entries(map)) {
        if (ek.trim().toLowerCase() === kl) return normTextVal(ev);
      }
      return '';
    }
    function getActNote(act) {
      const map = lawProgress.actNotes || {};
      if (map[act] !== undefined) return normTextVal(map[act]);
      const al = String(act || '').trim().toLowerCase();
      for (const [ek, ev] of Object.entries(map)) {
        if (ek.trim().toLowerCase() === al) return normTextVal(ev);
      }
      return '';
    }
    function countNotedSections() {
      let n = 0;
      Object.entries(SECTION_DICT).forEach(([act, map]) => {
        Object.keys(map).forEach(sec => { if (getSectionNote(act, sec)) n++; });
      });
      return n;
    }
    function countNotedActs() {
      let n = 0;
      Object.keys(SECTION_DICT).forEach(act => { if (getActNote(act)) n++; });
      return n;
    }
    function getAllNotes() {
      const actNotes = [];
      const sectionNotes = [];
      Object.keys(SECTION_DICT).forEach(act => {
        const raw = (lawProgress.actNotes || {})[act];
        const note = getActNote(act);
        if (note) actNotes.push({ act, shortAct: shortActLabel(act), note, updatedAt: normTextTime(raw) });
        const map = SECTION_DICT[act] || {};
        Object.entries(map).forEach(([sec, desc]) => {
          const sNote = getSectionNote(act, sec);
          if (sNote) {
            const sRaw = (lawProgress.sectionNotes || {})[secStarKey(act, sec)];
            sectionNotes.push({ act, shortAct: shortActLabel(act), sec, badge: formatSecBadge(sec), desc, note: sNote, updatedAt: normTextTime(sRaw) });
          }
        });
      });
      actNotes.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')) || a.act.localeCompare(b.act));
      sectionNotes.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')) || a.act.localeCompare(b.act));
      return { actNotes, sectionNotes };
    }

    async function load() {
      // Load custom imported P2 papers + progress from IndexedDB (keeps DB_VER=4!)
      const [lpMeta, progMeta] = await Promise.all([
        StorageDB.get('meta', 'lawPapers'),
        StorageDB.get('meta', 'lawProgress')
      ]);
      customLawPapers = (lpMeta && Array.isArray(lpMeta.value)) ? lpMeta.value : [];
      if (progMeta && progMeta.value && typeof progMeta.value === 'object') {
        lawProgress = Object.assign({ mastered: {}, starred: {}, starredSections: {}, sectionNotes: {}, actNotes: {}, queue: {}, stats: {}, attempts: [] }, progMeta.value);
        if (!lawProgress.starredSections || typeof lawProgress.starredSections !== 'object') lawProgress.starredSections = {};
        if (!lawProgress.sectionNotes || typeof lawProgress.sectionNotes !== 'object') lawProgress.sectionNotes = {};
        if (!lawProgress.actNotes || typeof lawProgress.actNotes !== 'object') lawProgress.actNotes = {};
      }
      if (location.protocol !== 'file:') {
        try {
          const bust = `?t=${Date.now()}`;
          const manifestRes = await fetch(`./law-papers/manifest.json${bust}`, { cache: 'no-store' });
          if (manifestRes.ok) {
            const manifest = await manifestRes.json();
            const entries = Array.isArray(manifest.papers) ? manifest.papers : [];
            const fetched = await Promise.allSettled(
              entries.filter(e => e && e.file).map(e =>
                fetch(`./${e.file}${bust}`, { cache: 'no-store' })
                  .then(r => r.ok ? r.json() : null)
                  .then(j => (j && Array.isArray(j.questions)) ? Object.assign({ id: j.meta?.id || e.id, builtIn: true }, j.meta || {}, { questions: j.questions }) : null)
              )
            );
            const builtInList = fetched
              .filter(r => r.status === 'fulfilled' && r.value)
              .map(r => r.value);
            if (builtInList.length) {
              const sortedBuiltIns = sortPapersNewestFirst(builtInList);
              builtinLawPaper = sortedBuiltIns[0];
              const builtIds = new Set(sortedBuiltIns.map(p => p.id));
              const userOnly = customLawPapers.filter(cp => cp && !cp.builtIn && !builtIds.has(cp.id));
              customLawPapers = [...sortedBuiltIns.slice(1), ...userOnly];
            }
          }
        } catch {}
      }
      updateNavBadge();
    }

    async function saveProgress() {
      await StorageDB.put('meta', { key: 'lawProgress', value: lawProgress });
      updateNavBadge();
      if (hooks.scheduleAutoSync) hooks.scheduleAutoSync();
    }

    function getProgress() { return lawProgress; }

    function mergeProgressFromRemote(remoteProg) {
      if (!remoteProg || typeof remoteProg !== 'object') return lawProgress;
      const mergedQueue = Object.assign({}, remoteProg.queue || {});
      Object.entries(lawProgress.queue || {}).forEach(([k, v]) => {
        const rv = mergedQueue[k];
        if (!rv || String(v.lastTriedAt || '') >= String(rv.lastTriedAt || '')) mergedQueue[k] = v;
      });
      const mergedStats = Object.assign({}, remoteProg.stats || {});
      Object.entries(lawProgress.stats || {}).forEach(([k, v]) => {
        const rv = mergedStats[k];
        if (!rv) { mergedStats[k] = v; return; }
        mergedStats[k] = {
          attempts: Math.max(rv.attempts || 0, v.attempts || 0),
          bestPct: Math.max(rv.bestPct || 0, v.bestPct || 0),
          lastPct: String(v.lastAt || '') >= String(rv.lastAt || '') ? v.lastPct : rv.lastPct,
          lastMode: String(v.lastAt || '') >= String(rv.lastAt || '') ? v.lastMode : rv.lastMode,
          lastAt: String(v.lastAt || '') >= String(rv.lastAt || '') ? v.lastAt : rv.lastAt
        };
      });
      const attMap = new Map();
      [...(remoteProg.attempts || []), ...(lawProgress.attempts || [])].forEach(a => {
        if (a && a.id) attMap.set(a.id, a);
      });
      const mergedAttempts = [...attMap.values()].sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))).slice(0, 30);

      lawProgress = {
        mastered: mergeFlagMaps(lawProgress.mastered, remoteProg.mastered),
        starred: mergeFlagMaps(lawProgress.starred, remoteProg.starred),
        starredSections: mergeFlagMaps(lawProgress.starredSections, remoteProg.starredSections),
        sectionNotes: mergeTextMaps(lawProgress.sectionNotes, remoteProg.sectionNotes),
        actNotes: mergeTextMaps(lawProgress.actNotes, remoteProg.actNotes),
        queue: mergedQueue,
        stats: mergedStats,
        attempts: mergedAttempts
      };
      return lawProgress;
    }

    async function setMergedProgress(next) {
      lawProgress = Object.assign({ mastered: {}, starred: {}, starredSections: {}, sectionNotes: {}, actNotes: {}, queue: {}, stats: {}, attempts: [] }, next || {});
      if (!lawProgress.starredSections || typeof lawProgress.starredSections !== 'object') lawProgress.starredSections = {};
      if (!lawProgress.sectionNotes || typeof lawProgress.sectionNotes !== 'object') lawProgress.sectionNotes = {};
      if (!lawProgress.actNotes || typeof lawProgress.actNotes !== 'object') lawProgress.actNotes = {};
      await StorageDB.put('meta', { key: 'lawProgress', value: lawProgress });
      updateNavBadge();
    }

    function toggleFlag(mapName, key) {
      const map = lawProgress[mapName] || {};
      const cur = normFlagVal(map[key]);
      map[key] = { v: !cur, t: new Date().toISOString() };
      lawProgress[mapName] = map;
      saveProgress();
      return !cur;
    }

    function getCounts() {
      const allQs = [];
      getAllPapers().forEach(p => (p.questions || []).forEach(q => allQs.push({ paperId: p.id, q })));
      const mastered = allQs.filter(x => normFlagVal(lawProgress.mastered[qKey(x.paperId, x.q.id)])).length;
      const starred = allQs.filter(x => normFlagVal(lawProgress.starred[qKey(x.paperId, x.q.id)])).length;
      const queueList = Object.values(lawProgress.queue || {});
      const dueCount = queueList.filter(item => SM2.isDueToday(item)).length;
      const totalSections = Object.values(SECTION_DICT).reduce((s, m) => s + Object.keys(m).length, 0);
      return {
        total: allQs.length,
        papers: getAllPapers().length,
        totalSections,
        mastered,
        starred,
        starredSections: countStarredSections(),
        notedSections: countNotedSections(),
        notedActs: countNotedActs(),
        queue: queueList.length,
        dueCount
      };
    }

    function updateNavBadge() {
      const { dueCount } = getCounts();
      document.querySelectorAll('.law-due-badge').forEach(b => {
        b.textContent = dueCount > 99 ? '99+' : String(dueCount);
        b.classList.toggle('hidden', dueCount === 0);
      });
    }

    function stopRunnerTimer() {
      if (tickTimer) { clearInterval(tickTimer); tickTimer = null; }
    }

    function startRunnerTimer() {
      stopRunnerTimer();
      tickTimer = setInterval(() => {
        if (!runner || runner.mode !== 'exam' || runner.examSubmitted) { stopRunnerTimer(); return; }
        runner.elapsedSec++;
        const el = document.getElementById('law-exam-timer');
        if (el) {
          const left = Math.max(0, runner.durationSec - runner.elapsedSec);
          el.textContent = `⏱ ${fmtHMS(left)}`;
          el.classList.toggle('pace-over', left < 300);
          if (left === 0) submitExam();
        }
      }, 1000);
    }

    /* ---------- LAUNCHERS ---------- */
    function launchPaper(paperId, mode = 'practice', filterFn = null, label = null) {
      const paper = getAllPapers().find(p => p.id === paperId) || getAllPapers()[0];
      if (!paper) { hooks.toast('No Paper 2 question paper loaded yet.'); return; }
      let items = (paper.questions || []).map(q => ({ paperId: paper.id, paperTitle: paper.title, q }));
      if (filterFn) items = items.filter(filterFn);
      if (!items.length) { hooks.toast('No matching questions for this filter.'); return; }

      const totalMarks = items.reduce((s, it) => s + (it.q.isOr ? 0 : Number(it.q.marks || 0)), 0);
      runner = {
        title: label || paper.title,
        paperId: paper.id,
        mode, // 'practice' | 'learn' | 'exam'
        items,
        idx: 0,
        stage: 1, // 1: Provisions & Sections, 2: Why It Applies, 3: Final Verdict, 4: Checked Result
        showAllStages: false,
        drafts: {}, // { idx: { sections, provision, reason, verdict } }
        results: {}, // { idx: evalResult }
        aiResults: {}, // { idx: geminiJsonResult }
        aiLoading: {}, // { idx: bool }
        aiErrors: {}, // { idx: string }
        altShown: {}, // { idx: bool }
        tableRevealed: {}, // { "idx::row::col": true }
        learnShowTableAll: {}, // { idx: bool }
        hintShown: {}, // { idx: bool }
        stage1Checked: {}, // { idx: secEval }
        fullQOverrides: {}, // { idx: bool } overrides default expand/collapse of sibling sub-parts
        examSubmitted: false,
        elapsedSec: 0,
        durationSec: Math.max(300, Math.round((totalMarks || 10) * 108)) // ~1.8 min per mark
      };
      if (mode === 'exam') startRunnerTimer();
      renderView();
      window.scrollTo({ top: 0, behavior: 'instant' });
    }

    function launchCrossPaper(label, items, mode = 'practice') {
      if (!items.length) { hooks.toast('Nothing queued here yet!'); return; }
      const totalMarks = items.reduce((s, it) => s + Number(it.q.marks || 0), 0);
      runner = {
        title: label,
        paperId: 'mixed',
        mode,
        items,
        idx: 0,
        stage: 1,
        showAllStages: false,
        drafts: {}, results: {}, aiResults: {}, aiLoading: {}, aiErrors: {},
        altShown: {}, tableRevealed: {}, learnShowTableAll: {}, hintShown: {}, stage1Checked: {},
        fullQOverrides: {},
        lastStripScrollLeft: 0,
        lastCenteredIdx: -1,
        examSubmitted: false,
        elapsedSec: 0,
        durationSec: Math.max(300, Math.round((totalMarks || 10) * 108))
      };
      if (mode === 'exam') startRunnerTimer();
      if (hooks.onOpenRunner) hooks.onOpenRunner();
      else if (hooks.onBeforeInnerSwitch) hooks.onBeforeInnerSwitch(`law:${subTab}`);
      renderView();
      if (hooks.onAfterInnerSwitch) hooks.onAfterInnerSwitch('law:runner', { resetScroll: true, mounted: 'law' });
      else window.scrollTo({ top: 0, behavior: 'instant' });
    }

    function launchAct(act, mode = 'practice') {
      const items = [];
      getAllPapers().forEach(p => (p.questions || []).filter(q => q.act === act).forEach(q => items.push({ paperId: p.id, paperTitle: p.title, q })));
      launchCrossPaper(`${act} — ${mode === 'learn' ? 'Learn Mode' : 'Guided Practice'}`, items, mode);
    }

    function launchType(type, mode = 'practice') {
      const items = [];
      getAllPapers().forEach(p => (p.questions || []).filter(q => q.type === type).forEach(q => items.push({ paperId: p.id, paperTitle: p.title, q })));
      const names = { 'case-study': 'Case Studies', distinguish: 'Distinction Tables', 'true-false': 'True / False', direct: 'Direct Theory', numerical: 'Numerical Law Qs' };
      launchCrossPaper(`P2 ${names[type] || type} — ${mode === 'learn' ? 'Learn Mode' : 'Practice'}`, items, mode);
    }

    function launchQueue(mode = 'practice', onlyDue = false) {
      const qMap = lawProgress.queue || {};
      const byKey = new Map();
      getAllPapers().forEach(p => (p.questions || []).forEach(q => byKey.set(qKey(p.id, q.id), { paperId: p.id, paperTitle: p.title, q })));
      const items = Object.entries(qMap)
        .filter(([, meta]) => !onlyDue || SM2.isDueToday(meta))
        .map(([k]) => byKey.get(k))
        .filter(Boolean);
      if (!items.length) { hooks.toast(onlyDue ? 'No Paper 2 reviews due right now!' : 'Your P2 Correction Queue is empty!'); return; }
      launchCrossPaper(`P2 Weak / Wrong-Section Queue (${items.length})`, items, mode);
    }

    function launchSingleQuestion(paperId, qId, mode = 'practice') {
      const paper = getAllPapers().find(p => p.id === paperId);
      if (!paper) return;
      const q = (paper.questions || []).find(x => x.id === qId);
      if (!q) return;
      launchCrossPaper(`Q${q.id} — ${paper.title}`, [{ paperId: paper.id, paperTitle: paper.title, q }], mode);
    }

    function exitRunner() {
      stopRunnerTimer();
      runner = null;
      renderView();
      if (hooks.onAfterInnerSwitch) hooks.onAfterInnerSwitch(`law:${subTab}`, { resetScroll: false, mounted: 'law' });
      else window.scrollTo({ top: 0, behavior: 'instant' });
    }

    function switchTab(tab) {
      if (tab === 'sections') { openActSections(secActFilter || 'ALL'); return; }
      if (tab === 'cards') { openActCards(cardsDeckKey || 'ALL', cardsMode || 'sec2law'); return; }
      if (!runner && tab === subTab) return;
      if (hooks.onBeforeInnerSwitch) hooks.onBeforeInnerSwitch(runner ? 'law:runner' : `law:${subTab}`);
      stopRunnerTimer();
      runner = null;
      subTab = tab;
      renderView();
      if (hooks.onAfterInnerSwitch) hooks.onAfterInnerSwitch(`law:${subTab}`, { resetScroll: false, mounted: 'law' });
    }

    /* ---------- DRAFT HELPERS ---------- */
    function getDraft(idx = runner?.idx) {
      if (!runner) return { sections: '', provision: '', reason: '', verdict: '' };
      if (!runner.drafts[idx]) runner.drafts[idx] = { sections: '', provision: '', reason: '', verdict: '' };
      return runner.drafts[idx];
    }

    function updateDraftField(field, val) {
      if (!runner) return;
      const d = getDraft();
      d[field] = val;
      if (field === 'sections') {
        const chipsEl = document.getElementById('law-live-sec-chips');
        if (chipsEl) chipsEl.innerHTML = renderLiveSecChips(val);
      }
      if (field === 'reason') {
        const cur = runner.items[runner.idx];
        const el = document.getElementById('law-reason-meter');
        if (el && cur) el.textContent = getReasonMeterText(cur.q, val);
      }
    }

    function pickVerdictChip(text) {
      if (!runner) return;
      const d = getDraft();
      d.verdict = d.verdict && d.verdict.length > 3 && !runner.items[runner.idx].q.verdictOptions?.includes(d.verdict)
        ? `${text}. ${d.verdict}`
        : `In the light of the above provisions, ${text}.`;
      const ta = document.getElementById('law-inp-verdict');
      if (ta) ta.value = d.verdict;
      document.querySelectorAll('.law-verdict-chip').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.val === text);
      });
    }

    function renderLiveSecChips(rawVal) {
      const toks = parseSectionsFromText(rawVal);
      if (!toks.length) return '<span class="muted" style="font-size:11.6px;">Type section numbers like <code>202</code>, <code>157, 160, 161</code>, <code>69(2)</code>, or <code>16(1)</code>…</span>';
      return toks.map(t => `<span class="law-sec-chip">${escHtml(formatSecBadge(t))}</span>`).join('');
    }

    function getReasonMeterText(q, text) {
      const rk = q.reasonKeywords || [];
      if (!rk.length) return `${String(text || '').trim().length} chars`;
      const l = normText(text);
      const hits = rk.filter(k => l.includes(normText(k))).length;
      return `Fact cues mentioned: ${hits} / ${rk.length}`;
    }

    function setStage(stageNum) {
      if (!runner) return;
      runner.stage = Math.max(1, Math.min(3, stageNum));
      renderRunner();
    }

    function toggleAllStages() {
      if (!runner) return;
      runner.showAllStages = !runner.showAllStages;
      renderRunner();
    }

    function checkStage1Now() {
      if (!runner) return;
      const item = runner.items[runner.idx];
      const d = getDraft();
      const sEval = evaluateSectionsOnly(item.q, d.sections, d.provision);
      runner.stage1Checked[runner.idx] = sEval;
      renderRunner();
    }

    function toggleHint() {
      if (!runner) return;
      runner.hintShown[runner.idx] = !runner.hintShown[runner.idx];
      renderRunner();
    }

    function switchModeInRunner(nextMode) {
      if (!runner) return;
      stopRunnerTimer();
      runner.mode = nextMode;
      runner.examSubmitted = false;
      if (nextMode === 'exam') startRunnerTimer();
      renderRunner();
    }

    function toggleAltAnswer() {
      if (!runner) return;
      runner.altShown[runner.idx] = !runner.altShown[runner.idx];
      renderRunner();
    }

    function revealTableCell(r, c) {
      if (!runner) return;
      runner.tableRevealed[`${runner.idx}::${r}::${c}`] = true;
      renderRunner();
    }

    function revealAllTableCells() {
      if (!runner) return;
      runner.learnShowTableAll[runner.idx] = !runner.learnShowTableAll[runner.idx];
      renderRunner();
    }

    async function checkCurrentAnswer() {
      if (!runner) return;
      const item = runner.items[runner.idx];
      const d = getDraft();
      const res = evaluateLawAnswer(item.q, d);
      runner.results[runner.idx] = res;
      runner.stage = 4;

      const k = qKey(item.paperId, item.q.id);
      const nowIso = new Date().toISOString();
      const prevStat = lawProgress.stats[k] || { attempts: 0, bestPct: 0 };
      lawProgress.stats[k] = {
        attempts: prevStat.attempts + 1,
        bestPct: Math.max(prevStat.bestPct || 0, res.pct),
        lastPct: res.pct,
        lastMode: 'practice',
        lastAt: nowIso
      };

      if (res.needsQueue) {
        const prevQ = lawProgress.queue[k];
        const sm = SM2.computeNext(prevQ, false, false);
        lawProgress.queue[k] = {
          paperId: item.paperId,
          qId: item.q.id,
          act: item.q.act,
          wrongSections: res.sections.wrong.map(w => w.typed),
          expectedSections: item.q.sections || [],
          lastEstPct: res.pct,
          lastTriedAt: nowIso,
          interval: sm.interval,
          ease: sm.ease,
          stage: sm.stage,
          dueAt: sm.dueAt
        };
      } else {
        // Scored >= 75% with right verdict & zero wrong sections → advance SM-2!
        if (lawProgress.queue[k]) {
          const sm = SM2.computeNext(lawProgress.queue[k], true, false);
          if (sm.interval >= 3) delete lawProgress.queue[k];
          else lawProgress.queue[k] = Object.assign({}, lawProgress.queue[k], sm, { lastTriedAt: nowIso, lastEstPct: res.pct });
        }
        if (res.pct >= 85) {
          lawProgress.mastered[k] = { v: true, t: nowIso };
        }
      }
      await saveProgress();
      renderRunner();
      const card = document.getElementById('law-result-anchor');
      if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function retryCurrent() {
      if (!runner) return;
      delete runner.results[runner.idx];
      delete runner.aiResults[runner.idx];
      delete runner.aiErrors[runner.idx];
      delete runner.stage1Checked[runner.idx];
      runner.stage = 1;
      renderRunner();
    }

    async function gradeLearnItem(known) {
      if (!runner) return;
      const item = runner.items[runner.idx];
      const k = qKey(item.paperId, item.q.id);
      const nowIso = new Date().toISOString();
      if (known) {
        lawProgress.mastered[k] = { v: true, t: nowIso };
        if (lawProgress.queue[k]) {
          const sm = SM2.computeNext(lawProgress.queue[k], true, true);
          lawProgress.queue[k] = Object.assign({}, lawProgress.queue[k], sm, { lastTriedAt: nowIso });
        }
        hooks.toast(`✓ Marked Q${item.q.id} mastered!`);
      } else {
        lawProgress.mastered[k] = { v: false, t: nowIso };
        const sm = SM2.computeNext(lawProgress.queue[k], false, false);
        lawProgress.queue[k] = {
          paperId: item.paperId,
          qId: item.q.id,
          act: item.q.act,
          wrongSections: (lawProgress.queue[k] && lawProgress.queue[k].wrongSections) || [],
          expectedSections: item.q.sections || [],
          lastEstPct: 0,
          lastTriedAt: nowIso,
          interval: sm.interval,
          ease: sm.ease,
          stage: sm.stage,
          dueAt: sm.dueAt
        };
        hooks.toast(`↻ Added Q${item.q.id} to Review Queue!`);
      }
      await saveProgress();
      if (runner.idx < runner.items.length - 1) {
        runner.idx++;
        runner.stage = 1;
      }
      renderRunner();
    }

    function toggleStarCurrent() {
      if (!runner) return;
      const item = runner.items[runner.idx];
      const on = toggleFlag('starred', qKey(item.paperId, item.q.id));
      hooks.toast(on ? `★ Starred Q${item.q.id}` : `Unstarred Q${item.q.id}`);
      renderRunner();
    }

    function toggleQueueManual() {
      if (!runner) return;
      const item = runner.items[runner.idx];
      const k = qKey(item.paperId, item.q.id);
      if (lawProgress.queue[k]) {
        delete lawProgress.queue[k];
        hooks.toast(`Removed Q${item.q.id} from queue.`);
      } else {
        const sm = SM2.computeNext(null, false, false);
        lawProgress.queue[k] = {
          paperId: item.paperId, qId: item.q.id, act: item.q.act,
          wrongSections: [], expectedSections: item.q.sections || [],
          lastEstPct: 0, lastTriedAt: new Date().toISOString(),
          interval: sm.interval, ease: sm.ease, stage: sm.stage, dueAt: sm.dueAt
        };
        hooks.toast(`Added Q${item.q.id} to Review Queue.`);
      }
      saveProgress();
      renderRunner();
    }

    function jumpIdx(i) {
      if (!runner) return;
      const clamped = Math.max(0, Math.min(runner.items.length - 1, i));
      if (clamped === runner.idx) {
        syncQuestionStripScroll(true);
        return;
      }
      runner.idx = clamped;
      runner.stage = runner.results[runner.idx] ? 4 : 1;
      renderRunner();
      window.scrollTo({ top: 0, behavior: 'instant' });
    }

    function prev() { if (runner && runner.idx > 0) jumpIdx(runner.idx - 1); }
    function next() { if (runner && runner.idx < runner.items.length - 1) jumpIdx(runner.idx + 1); }

    async function submitExam() {
      if (!runner) return;
      stopRunnerTimer();
      runner.examSubmitted = true;
      let earned = 0, total = 0;
      const nowIso = new Date().toISOString();
      runner.items.forEach((it, i) => {
        if (it.q.isOr) return;
        const d = runner.drafts[i] || {};
        const res = evaluateLawAnswer(it.q, d);
        runner.results[i] = res;
        earned += res.estMarks;
        total += Number(it.q.marks || 0);
        const k = qKey(it.paperId, it.q.id);
        if (res.needsQueue) {
          const sm = SM2.computeNext(lawProgress.queue[k], false, false);
          lawProgress.queue[k] = {
            paperId: it.paperId, qId: it.q.id, act: it.q.act,
            wrongSections: res.sections.wrong.map(w => w.typed),
            expectedSections: it.q.sections || [],
            lastEstPct: res.pct, lastTriedAt: nowIso,
            interval: sm.interval, ease: sm.ease, stage: sm.stage, dueAt: sm.dueAt
          };
        }
      });
      lawProgress.attempts.unshift({
        id: `law-${Date.now()}`,
        title: runner.title,
        date: nowIso,
        earned: Math.round(earned * 2) / 2,
        total,
        pct: total > 0 ? Math.round((earned / total) * 100) : 0,
        elapsedSec: runner.elapsedSec
      });
      lawProgress.attempts = lawProgress.attempts.slice(0, 30);
      await saveProgress();
      renderRunner();
      window.scrollTo({ top: 0, behavior: 'instant' });
    }

    /* ---------- AI EXAMINER (GEMINI INTERACTIONS API v1beta) ---------- */
    async function checkWithGeminiAI(targetIdx = null) {
      if (!runner) return;
      const i = targetIdx !== null ? targetIdx : runner.idx;
      const item = runner.items[i];
      const key = getGeminiKey();
      if (!key) {
        hooks.toast('Add your Gemini API key in AI Settings (device-local only), or use Copy Prompt!');
        openAiKeyModal();
        return;
      }
      runner.aiLoading[i] = true;
      runner.aiErrors[i] = '';
      renderRunner();
      try {
        const payload = buildGeminiRequestPayload(item.q, getDraft(i), getGeminiModel());
        const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': key
          },
          body: JSON.stringify(payload)
        });
        const rawText = await res.text();
        let data = null;
        try { data = rawText ? JSON.parse(rawText) : null; } catch {}
        if (!res.ok) {
          const msg = (data && data.error && data.error.message) || `HTTP ${res.status}`;
          throw new Error(msg);
        }
        const jsonStr = extractInteractionJsonText(data);
        if (!jsonStr) throw new Error('Empty response from Gemini Interactions API.');
        const parsed = JSON.parse(jsonStr);
        runner.aiResults[i] = parsed;
        hooks.toast(`✨ AI Examiner graded Q${item.q.id}: ${parsed.estimatedMarks}/${parsed.outOf}`);
      } catch (err) {
        runner.aiErrors[i] = `${err.message}. You can still use the built-in Offline Auto-Checker or "Copy AI Review Prompt".`;
        hooks.toast(`AI Check failed: ${err.message}`);
      } finally {
        runner.aiLoading[i] = false;
        renderRunner();
      }
    }

    async function copyReviewPrompt(targetIdx = null) {
      if (!runner) return;
      const i = targetIdx !== null ? targetIdx : runner.idx;
      const txt = buildCopyReviewPrompt(runner.items[i].q, getDraft(i));
      await copyText(txt, 'AI Review Prompt copied! Paste into ChatGPT / Gemini / Claude.');
    }

    async function copyLawBuilderPrompt() {
      await copyText(P2_LAW_AI_PROMPT, 'P2 Law PDF Converter Prompt copied!');
    }

    async function copyText(txt, okMsg) {
      try { await navigator.clipboard.writeText(txt); hooks.toast(okMsg); }
      catch {
        const ta = document.createElement('textarea');
        ta.value = txt; document.body.appendChild(ta); ta.select();
        document.execCommand('copy'); ta.remove();
        hooks.toast(okMsg);
      }
    }

    function openAiKeyModal() {
      const key = getGeminiKey();
      const model = getGeminiModel();
      hooks.openModal('✨ Gemini AI Examiner Settings (Device-Local)', `
        <div class="banner mb-3" style="background:var(--accent-dim);border-color:var(--accent-glow);font-size:12.8px;">
          Your Gemini API key is stored <strong>only in this device's <code>localStorage</code></strong> — it is <strong>never</strong> synced to GitHub, pushed to <code>progress.json</code>, or included in backups.
        </div>
        <div class="mb-2">
          <label class="field-label">Gemini API Key (from Google AI Studio)</label>
          <input type="password" id="law-modal-gem-key" value="${escHtml(key)}" placeholder="AIza..." autocomplete="off" />
        </div>
        <div class="mb-3">
          <label class="field-label">Model (Interactions API v1beta)</label>
          <select id="law-modal-gem-model">
            ${GEMINI_MODELS.map(m => `<option value="${m.id}" ${model === m.id ? 'selected' : ''}>${escHtml(m.label)}</option>`).join('')}
          </select>
        </div>
        <div id="law-modal-gem-status" class="mb-2" style="font-size:12.8px;"></div>
        <div class="flex-between">
          <button class="btn btn-danger-ghost btn-sm" onclick="LawStudio.clearGeminiKeyUI()">Remove Key</button>
          <div class="flex">
            <button class="btn btn-ghost btn-sm" onclick="LawStudio.testGeminiKeyUI('modal')">Test Connection</button>
            <button class="btn btn-primary btn-sm" onclick="LawStudio.saveGeminiKeyUI('modal')">Save Locally</button>
          </div>
        </div>`);
    }

    function saveGeminiKeyUI(src = 'tab') {
      const keyId = src === 'modal' ? 'law-modal-gem-key' : 'law-tab-gem-key';
      const modId = src === 'modal' ? 'law-modal-gem-model' : 'law-tab-gem-model';
      const k = (document.getElementById(keyId)?.value || '').trim();
      const m = document.getElementById(modId)?.value || DEFAULT_GEMINI_MODEL;
      setGeminiKey(k);
      setGeminiModel(m);
      hooks.toast(k ? `Saved Gemini key locally (${m}).` : 'Gemini key cleared.');
      if (src === 'modal') hooks.closeModal();
      renderView();
    }

    function clearGeminiKeyUI() {
      setGeminiKey('');
      hooks.toast('Removed Gemini API key from this device.');
      hooks.closeModal();
      renderView();
    }

    async function testGeminiKeyUI(src = 'tab') {
      const keyId = src === 'modal' ? 'law-modal-gem-key' : 'law-tab-gem-key';
      const modId = src === 'modal' ? 'law-modal-gem-model' : 'law-tab-gem-model';
      const stId = src === 'modal' ? 'law-modal-gem-status' : 'law-tab-gem-status';
      const key = (document.getElementById(keyId)?.value || getGeminiKey()).trim();
      const model = document.getElementById(modId)?.value || getGeminiModel();
      const st = document.getElementById(stId);
      if (!key) { if (st) st.innerHTML = '<span style="color:var(--red);">Enter an API key first.</span>'; return; }
      if (st) st.innerHTML = '<span style="color:var(--accent);">Testing Interactions API…</span>';
      try {
        const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({ model, input: 'Reply with exactly: OK', store: false })
        });
        const txt = await res.text();
        let data = null; try { data = JSON.parse(txt); } catch {}
        if (!res.ok) throw new Error((data && data.error && data.error.message) || `HTTP ${res.status}`);
        const out = extractInteractionJsonText(data) || 'OK';
        setGeminiKey(key); setGeminiModel(model);
        if (st) st.innerHTML = `<span style="color:var(--green);">✓ Connected (${escHtml(model)}): ${escHtml(out.slice(0, 40))}</span>`;
      } catch (err) {
        if (st) st.innerHTML = `<span style="color:var(--red);">✗ ${escHtml(err.message)}</span>`;
      }
    }

    /* ---------- IMPORT CUSTOM P2 JSON ---------- */
    async function handleImportFile(e) {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      e.target.value = '';
      try {
        const raw = await f.text();
        const obj = JSON.parse(raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim());
        await commitImportedLawPaper(obj);
      } catch (err) {
        hooks.toast(`P2 Import failed: ${err.message}`);
      }
    }

    async function commitImportedLawPaper(obj) {
      if (!obj || !Array.isArray(obj.questions) || !obj.questions.length) {
        throw new Error('Missing non-empty "questions" array.');
      }
      const firstQ = obj.questions[0];
      if (!firstQ.modelAnswer && !firstQ.question) {
        throw new Error('Not a valid P2 descriptive law JSON (missing question / modelAnswer).');
      }
      const meta = obj.meta || {};
      const id = meta.id || slugify(meta.title || `p2-law-${Date.now()}`);
      const cleanPaper = {
        id: (builtinLawPaper && id === builtinLawPaper.id) ? `${id}-custom` : id,
        title: meta.title || 'Imported Paper 2: Business Laws',
        subject: meta.subject || 'CA Foundation • Paper 2',
        paperType: meta.paperType || 'PYQ',
        examMonth: meta.examMonth || '',
        examYear: meta.examYear || null,
        durationMinutes: Number(meta.durationMinutes) || 180,
        totalMarks: Number(meta.totalMarks) || 100,
        builtIn: false,
        questions: obj.questions
      };
      const existing = customLawPapers.filter(p => p.id !== cleanPaper.id);
      customLawPapers = [cleanPaper, ...existing];
      await StorageDB.put('meta', { key: 'lawPapers', value: customLawPapers.filter(p => !p.builtIn) });
      hooks.toast(`✓ Imported ${cleanPaper.title} (${cleanPaper.questions.length} sub-Qs)!`);
      subTab = 'papers';
      renderView();
    }

    /* ---------- RENDERERS ---------- */
    function renderReferenceHost(hostId = 'ref-law-host') {
      const host = document.getElementById(hostId);
      if (!host) return;
      const counts = getCounts();
      const papers = getAllPapers();
      const bodyHtml = refMode === 'cards'
        ? renderCardsTab(papers)
        : renderSectionIndexTab(papers);

      host.innerHTML = `
        <div class="flex-between mb-3" style="gap:10px;">
          <div>
            <h2 style="margin:0;font-size:20px;letter-spacing:-0.02em;">Paper 2 — Law Sections &amp; Acts</h2>
            <div class="muted" style="font-size:13px;">${counts.totalSections} provisions across your 6 syllabus Acts · Star important ones, add notes, or drill flashcards.</div>
          </div>
          <div class="ref-sub-toggle" role="tablist" aria-label="Law Sections View">
            <button type="button" role="tab" aria-selected="${refMode === 'browse'}" class="btn btn-sm ${refMode === 'browse' ? 'btn-primary' : 'btn-ghost'}" onclick="LawStudio.setRefMode('browse')">⚖ Atlas (${counts.totalSections})</button>
            <button type="button" role="tab" aria-selected="${refMode === 'cards'}" class="btn btn-sm ${refMode === 'cards' ? 'btn-purple' : 'btn-ghost'}" onclick="LawStudio.setRefMode('cards')">⚡ Cards &amp; Quiz</button>
          </div>
        </div>
        ${bodyHtml}
      `;
    }

    function setRefMode(mode, opts = {}) {
      const next = mode === 'cards' ? 'cards' : 'browse';
      const same = next === refMode;
      const host = document.getElementById('ref-law-host');
      const hasDom = !!(host && host.innerHTML && host.innerHTML.trim());
      if (same && hasDom && !opts.force) {
        if (hooks.onAfterInnerSwitch) hooks.onAfterInnerSwitch(`ref:law:${refMode}`, { resetScroll: !!opts.resetScroll, mounted: 'refLaw' });
        return;
      }
      if (!same && hooks.onBeforeInnerSwitch) hooks.onBeforeInnerSwitch(`ref:law:${refMode}`);
      refMode = next;
      if (refMode === 'cards' && !cardsSession) startActCardsSession();
      renderReferenceHost();
      if (hooks.onAfterInnerSwitch) hooks.onAfterInnerSwitch(`ref:law:${refMode}`, { resetScroll: !!opts.resetScroll, mounted: 'refLaw' });
    }

    function renderView() {
      const root = document.getElementById('view-law');
      if (!root) return;
      if (runner) {
        renderRunner();
        return;
      }
      if (!['papers', 'roadmap', 'queue', 'ai'].includes(subTab)) subTab = 'papers';
      const counts = getCounts();
      const papers = getAllPapers();
      const tabs = [
        { id: 'papers', label: '📚 Papers & Drills' },
        { id: 'roadmap', label: '🗺 Roadmap' },
        { id: 'queue', label: `🎯 Queue${counts.dueCount ? ` (${counts.dueCount})` : ''}` },
        { id: 'ai', label: '✨ AI & Import' }
      ];

      let bodyHtml = '';
      if (subTab === 'papers') bodyHtml = renderPapersTab(papers, counts);
      else if (subTab === 'roadmap') bodyHtml = renderRoadmapTab(papers);
      else if (subTab === 'queue') bodyHtml = renderQueueTab(papers);
      else if (subTab === 'ai') bodyHtml = renderAiTab();

      root.innerHTML = `
        <div class="flex-between mb-3">
          <div>
            <div class="flex" style="gap:7px;margin-bottom:2px;">
              <span class="pill pill-purple">Paper 2 • Descriptive</span>
              <span class="pill">${counts.total} Sub-Qs · ${papers.length} PYQs</span>
              ${getGeminiKey() ? '<span class="pill pill-green">✨ AI Key Ready</span>' : '<span class="pill">Offline Auto-Checker</span>'}
            </div>
            <h2 style="margin:0;font-size:20px;letter-spacing:-0.02em;">Business Laws — Solve Papers</h2>
            <div class="muted" style="font-size:13px;">3-stage writing (Provisions → Why It Applies → Verdict), Learn Mode &amp; Timed Exam Mode.</div>
          </div>
          <div class="flex">
            <button type="button" class="btn btn-sm btn-ghost" onclick="LawStudio.openActSections('ALL')" title="Open Law Sections in Reference Library">⚖ Sections ↗</button>
            <button type="button" class="btn btn-sm btn-amber" onclick="LawStudio.launchPaper('${escHtml(papers[0]?.id || '')}', 'learn')">📖 Learn Mode</button>
            <button type="button" class="btn btn-sm btn-primary" onclick="LawStudio.launchPaper('${escHtml(papers[0]?.id || '')}', 'practice')">✍️ Practice</button>
          </div>
        </div>

        <div class="grid-4 mb-3">
          <div class="stat-card cascade-item" style="--stagger-i:0;--kpi-accent:var(--purple);">
            <div class="stat-label"><span>Sub-Questions</span><span>⚖</span></div>
            <div class="stat-val">${counts.total}</div>
            <div class="stat-sub">${papers.length} paper(s) loaded</div>
          </div>
          <div class="stat-card cascade-item" style="--stagger-i:1;--kpi-accent:var(--green);">
            <div class="stat-label"><span>Mastered</span><span>✓</span></div>
            <div class="stat-val" style="color:var(--green);">${counts.total ? Math.round((counts.mastered / counts.total) * 100) : 0}%</div>
            <div class="stat-sub">${counts.mastered} / ${counts.total} learned</div>
            <div class="bento-spark"><div class="bento-spark-fill" style="width:${counts.total ? Math.round((counts.mastered / counts.total) * 100) : 0}%;"></div></div>
          </div>
          <div class="stat-card cascade-item" style="--stagger-i:2;--kpi-accent:var(--red);">
            <div class="stat-label"><span>Wrong-Sec Queue</span><span>🎯</span></div>
            <div class="stat-val" style="color:var(--red);">${counts.dueCount}</div>
            <div class="stat-sub">${counts.queue} total in review</div>
          </div>
          <div class="stat-card cascade-item" style="--stagger-i:3;--kpi-accent:var(--amber);">
            <div class="stat-label"><span>Starred</span><span>★</span></div>
            <div class="stat-val" style="color:var(--amber);">${counts.starred}</div>
            <div class="stat-sub">Quick exam revision</div>
          </div>
        </div>

        <div class="card mb-3" style="padding:10px 12px;">
          <div class="flex" style="gap:6px;">
            ${tabs.map(t => `<button type="button" class="btn btn-sm ${subTab === t.id ? 'btn-primary' : 'btn-ghost'}" onclick="LawStudio.switchTab('${t.id}')">${escHtml(t.label)}</button>`).join('')}
          </div>
        </div>

        ${bodyHtml}
      `;
    }

    function renderPapersTab(papers, counts) {
      const modeCards = `
        <div class="grid-3 mb-3">
          <div class="ex-card" style="--card-accent:var(--accent);" onclick="LawStudio.launchType('case-study', 'practice')">
            <div class="flex-between"><span class="pill pill-blue">3-Stage Typing</span><span class="muted" style="font-size:12px;">Auto-Corrected</span></div>
            <h4 style="margin:0;font-size:15.5px;">Case-Study Drills</h4>
            <p class="muted" style="margin:0;font-size:12.6px;">Type Section + Provision → Why it applies → Final Verdict. Wrong sections get caught &amp; explained instantly.</p>
            <span class="btn btn-sm btn-primary" style="margin-top:auto;">Practice Cases →</span>
          </div>
          <div class="ex-card" style="--card-accent:var(--amber);" onclick="LawStudio.launchPaper('${escHtml(papers[0]?.id || '')}', 'learn')">
            <div class="flex-between"><span class="pill pill-amber">Zero Typing</span><span class="muted" style="font-size:12px;">Direct Answers</span></div>
            <h4 style="margin:0;font-size:15.5px;">Learn / Study Mode</h4>
            <p class="muted" style="margin:0;font-size:12.6px;">See all 3 topics immediately: <strong>Provisions Used</strong> → <strong>Explanation</strong> → <em>"In the light of the above provisions..."</em></p>
            <span class="btn btn-sm btn-amber" style="margin-top:auto;">Open Learn Mode →</span>
          </div>
          <div class="ex-card" style="--card-accent:var(--purple);" onclick="LawStudio.launchType('distinguish', 'learn')">
            <div class="flex-between"><span class="pill pill-purple">Tap-to-Reveal</span><span class="muted" style="font-size:12px;">Tables &amp; T/F</span></div>
            <h4 style="margin:0;font-size:15.5px;">Distinctions &amp; True/False</h4>
            <p class="muted" style="margin:0;font-size:12.6px;">Master MOA vs AOA, Sale vs Hire-Purchase, and quick True/False justification drills.</p>
            <div class="flex" style="margin-top:auto;" onclick="event.stopPropagation()">
              <button class="btn btn-sm btn-purple" onclick="LawStudio.launchType('distinguish', 'learn')">Tables</button>
              <button class="btn btn-sm btn-ghost" onclick="LawStudio.launchType('true-false', 'practice')">True/False</button>
              <button class="btn btn-sm btn-ghost" onclick="LawStudio.launchType('numerical', 'practice')">Co-Sureties</button>
            </div>
          </div>
        </div>`;

      const paperCards = papers.map(p => {
        const qs = p.questions || [];
        const mast = qs.filter(q => normFlagVal(lawProgress.mastered[qKey(p.id, q.id)])).length;
        const pct = qs.length ? Math.round((mast / qs.length) * 100) : 0;
        const acts = [...new Set(qs.map(q => q.act))];
        return `
          <div class="paper-card">
            <div class="flex-between">
              <div class="flex" style="gap:6px;">
                <span class="pill pill-purple">${escHtml(p.paperType || 'PYQ')}</span>
                <span class="pill">${escHtml(p.examMonth ? `${p.examMonth} ${p.examYear || ''}` : 'Paper 2')}</span>
                <span class="pill">${qs.length} sub-Qs · ${p.totalMarks || 100}M</span>
              </div>
              <span class="muted" style="font-size:12px;font-variant-numeric:tabular-nums;">${pct}% mastered</span>
            </div>
            <h3 style="margin:4px 0 0 0;font-size:16.5px;">${escHtml(p.title)}</h3>
            <div class="muted" style="font-size:12.5px;">${escHtml(p.sourceNote || `${acts.length} Acts covered · 3-topic ICAI Suggested Answers`)}</div>
            <div class="law-paper-footer">
              <div class="paper-progress-bar"><div class="paper-progress-fill" style="width:${pct}%;background:linear-gradient(90deg,var(--purple),var(--green));"></div></div>
              <div class="flex law-paper-actions">
                <button class="btn btn-sm btn-primary" onclick="LawStudio.launchPaper('${escHtml(p.id)}', 'practice')">✍️ Practice</button>
                <button class="btn btn-sm btn-amber" onclick="LawStudio.launchPaper('${escHtml(p.id)}', 'learn')">📖 Learn</button>
                <button class="btn btn-sm btn-exam" onclick="LawStudio.launchPaper('${escHtml(p.id)}', 'exam')">⏱ Exam</button>
                <button class="btn btn-sm btn-ghost" onclick="LawStudio.launchPaper('${escHtml(p.id)}', 'practice', (x) => x.q.parentQ === 1, 'Compulsory Q1 Drill')">Q1 Only</button>
              </div>
            </div>
          </div>`;
      }).join('');

      const recentAtt = (lawProgress.attempts || []).length ? `
        <div class="card mt-3">
          <h3 style="margin:0 0 10px 0;font-size:15px;">Recent P2 Attempts</h3>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${lawProgress.attempts.slice(0, 5).map(a => `
              <div class="surface-row flex-between">
                <div><strong>${escHtml(a.title)}</strong><div class="muted" style="font-size:12px;">${escHtml(new Date(a.date).toLocaleString())} · ${fmtHMS(a.elapsedSec || 0)}</div></div>
                <span class="pill ${a.pct >= 60 ? 'pill-green' : 'pill-amber'}">${a.earned} / ${a.total} (${a.pct}%)</span>
              </div>`).join('')}
          </div>
        </div>` : '';

      return `${modeCards}<div class="grid-2">${paperCards || '<div class="card muted">No Paper 2 papers loaded. Check AI & Import tab.</div>'}</div>${recentAtt}`;
    }

    function renderRoadmapTab(papers) {
      const all = [];
      papers.forEach(p => (p.questions || []).forEach(q => all.push({ paperId: p.id, q })));
      const rows = ACTS_P2.map(act => {
        const items = all.filter(x => x.q.act === act);
        const mast = items.filter(x => normFlagVal(lawProgress.mastered[qKey(x.paperId, x.q.id)])).length;
        const weak = items.filter(x => lawProgress.queue[qKey(x.paperId, x.q.id)]).length;
        const w = WEIGHTS_P2[act] || 0;
        const range = WEIGHTS_P2_RANGE[act] || '';
        const mastPct = items.length ? Math.round((mast / items.length) * 100) : 0;
        const priority = Math.round(w * (1 - (mastPct / 100) * 0.7) * 10) / 10;
        return { act, w, range, total: items.length, mast, weak, mastPct, priority };
      }).sort((a, b) => b.priority - a.priority);

      return `
        <div class="card">
          <div class="flex-between mb-3">
            <div>
              <h3 style="margin:0;font-size:16.5px;">Official ICAI Paper 2 (Business Laws) Act Roadmap</h3>
              <div class="muted" style="font-size:12.6px;">Ranked by exam weightage × remaining gap. Focus on Contract, SOGA, Partnership &amp; Companies first (~77% of paper!).</div>
            </div>
          </div>
          <div style="display:flex;flex-direction:column;gap:10px;">
            ${rows.map((r, i) => `
              <div class="surface-row" style="border-left:3.5px solid ${i < 3 ? 'var(--amber)' : 'var(--accent)'};">
                <div class="flex-between" style="gap:10px;">
                  <div style="min-width:0;flex:1 1 240px;">
                    <div class="flex" style="gap:6px;margin-bottom:3px;">
                      <span class="pill ${i < 3 ? 'pill-amber' : 'pill-blue'}">${escHtml(r.range)}</span>
                      ${r.weak ? `<span class="pill pill-red">${r.weak} in queue</span>` : ''}
                      <span class="muted" style="font-size:12px;">${r.total} Qs · ${r.mastPct}% mastered</span>
                    </div>
                    <strong style="font-size:14.5px;">${escHtml(r.act)}</strong>
                    <div class="paper-progress-bar" style="max-width:340px;"><div class="paper-progress-fill" style="width:${r.mastPct}%;background:var(--green);"></div></div>
                  </div>
                  <div class="flex" style="gap:6px;">
                    ${SECTION_DICT[r.act] ? `<button class="btn btn-sm btn-ghost" onclick="LawStudio.openActSections('${escHtml(r.act)}')">⚖ Sections</button>` : ''}
                    <button class="btn btn-sm btn-amber" ${!r.total ? 'disabled' : ''} onclick="LawStudio.launchAct('${escHtml(r.act)}', 'learn')">📖 Learn</button>
                    <button class="btn btn-sm btn-primary" ${!r.total ? 'disabled' : ''} onclick="LawStudio.launchAct('${escHtml(r.act)}', 'practice')">✍️ Drill →</button>
                  </div>
                </div>
              </div>`).join('')}
          </div>
        </div>`;
    }

    const ACT_SHORT_LABELS = {
      'Ch 2: The Indian Contract Act, 1872': 'Ch 2 · Contract',
      'Ch 3: The Sale of Goods Act, 1930': 'Ch 3 · SOGA',
      'Ch 4: The Indian Partnership Act, 1932': 'Ch 4 · Partnership',
      'Ch 5: The Limited Liability Partnership Act, 2008': 'Ch 5 · LLP',
      'Ch 6: The Companies Act, 2013': 'Ch 6 · Companies',
      'Ch 7: The Negotiable Instruments Act, 1881': 'Ch 7 · NI Act'
    };

    function shortActLabel(act) {
      return ACT_SHORT_LABELS[act] || String(act || '').replace(/^Ch \d+:\s*/, '').replace(/^The\s+/, '');
    }

    function openActSections(act) {
      secActFilter = SECTION_DICT[act] ? act : 'ALL';
      secModeFilter = 'all';
      secQuery = '';
      secVisibleLimit = 80;
      refMode = 'browse';
      if (hooks.onOpenReference) hooks.onOpenReference('browse', { force: true, resetScroll: true });
      else renderReferenceHost();
    }

    function buildPyqSectionMap(papers) {
      const qToPaper = new Map();
      const seenLinks = new Set();
      papers.forEach(p => (p.questions || []).forEach(q => {
        [...(q.sections || []), ...(q.alternateSections || [])].forEach(s => {
          const norm = normalizeSecToken(s).toLowerCase();
          const mapKey = `${q.act}::${norm}`;
          const linkKey = `${mapKey}::${p.id}::${q.id}`;
          if (seenLinks.has(linkKey)) return;
          seenLinks.add(linkKey);
          if (!qToPaper.has(mapKey)) qToPaper.set(mapKey, []);
          qToPaper.get(mapKey).push({ paperId: p.id, session: shortSessionLabel(p), q });
        });
      }));
      return qToPaper;
    }

    function refreshSectionTabChrome() {
      const papers = getAllPapers();
      const tabsEl = document.getElementById('law-sec-act-tabs');
      if (tabsEl) tabsEl.innerHTML = buildSectionActTabsHtml();
      const modeEl = document.getElementById('law-sec-mode-bar');
      if (modeEl) modeEl.innerHTML = buildSectionModeBarHtml(papers);
      const actBarEl = document.getElementById('law-act-note-slot');
      if (actBarEl) actBarEl.innerHTML = buildActNoteBarHtml();
      const listEl = document.getElementById('law-sec-index-list');
      if (listEl) listEl.innerHTML = buildSectionIndexCardsHtml(papers);
    }

    function setSectionTab(tabKey) {
      secActFilter = tabKey || 'ALL';
      secVisibleLimit = 80;
      if (tabKey === 'STARRED') secModeFilter = 'all';
      refreshSectionTabChrome();
    }

    function setSectionMode(mode) {
      secModeFilter = mode || 'all';
      secVisibleLimit = 80;
      if (secActFilter === 'STARRED' && mode === 'starred') secModeFilter = 'all';
      refreshSectionTabChrome();
    }

    function loadMoreSections(showAll = false) {
      secVisibleLimit = showAll ? 10000 : (secVisibleLimit + 80);
      const listEl = document.getElementById('law-sec-index-list');
      if (listEl) listEl.innerHTML = buildSectionIndexCardsHtml(getAllPapers());
    }

    function clearSectionFilters() {
      secQuery = '';
      secModeFilter = 'all';
      secVisibleLimit = 80;
      const inp = document.getElementById('law-sec-search');
      if (inp) inp.value = '';
      refreshSectionTabChrome();
    }

    function updateSectionFilter(qVal, actVal) {
      if (qVal !== null) { secQuery = qVal; secVisibleLimit = 80; }
      if (actVal !== null) { secActFilter = actVal; secVisibleLimit = 80; }
      const tabsEl = document.getElementById('law-sec-act-tabs');
      if (tabsEl && actVal !== null) tabsEl.innerHTML = buildSectionActTabsHtml();
      const actBarEl = document.getElementById('law-act-note-slot');
      if (actBarEl && actVal !== null) actBarEl.innerHTML = buildActNoteBarHtml();
      const listEl = document.getElementById('law-sec-index-list');
      if (listEl) listEl.innerHTML = buildSectionIndexCardsHtml(getAllPapers());
    }

    function toggleStarSection(act, sec) {
      const k = secStarKey(act, sec);
      const map = lawProgress.starredSections || {};
      const next = !normFlagVal(map[k]);
      map[k] = { v: next, t: new Date().toISOString() };
      lawProgress.starredSections = map;
      saveProgress();
      return next;
    }

    function syncSectionSubtabLabel() {
      if (hooks.onRefStatsChanged) hooks.onRefStatsChanged();
    }

    function toggleStarSectionBtn(btn) {
      if (!btn || !btn.dataset) return;
      const act = btn.dataset.act || '';
      const sec = btn.dataset.sec || '';
      if (!act || !sec) return;
      const isNow = toggleStarSection(act, sec);
      syncSectionSubtabLabel();
      const tabsEl = document.getElementById('law-sec-act-tabs');
      if (tabsEl) tabsEl.innerHTML = buildSectionActTabsHtml();
      if (secActFilter === 'STARRED' || secModeFilter === 'starred') {
        const listEl = document.getElementById('law-sec-index-list');
        if (listEl) listEl.innerHTML = buildSectionIndexCardsHtml(getAllPapers());
      } else {
        btn.classList.toggle('active', isNow);
        btn.setAttribute('aria-pressed', String(isNow));
        btn.title = isNow ? 'Remove star' : 'Star as important';
        btn.textContent = isNow ? '★' : '☆';
        const card = btn.closest ? btn.closest('.gloss-card') : null;
        if (card) {
          card.classList.toggle('is-starred', isNow);
          const hasPyq = btn.dataset.pyq === '1';
          card.style.setProperty('--gloss-accent', isNow ? 'var(--amber)' : (hasPyq ? 'var(--purple)' : 'var(--accent)'));
        }
      }
      if (hooks.toast) hooks.toast(isNow ? `★ Starred ${formatSecBadge(sec)}` : `Removed star from ${formatSecBadge(sec)}`);
    }

    /* ---------- PERSONAL ACT & SECTION NOTES ---------- */
    function setSectionNote(act, sec, rawText) {
      const k = secStarKey(act, sec);
      const map = Object.assign({}, lawProgress.sectionNotes || {});
      Object.keys(map).forEach(ek => { if (ek.trim().toLowerCase() === k.toLowerCase() && ek !== k) delete map[ek]; });
      const text = String(rawText || '').trim();
      map[k] = { v: text, t: new Date().toISOString() };
      lawProgress.sectionNotes = map;
      saveProgress();
      return text;
    }

    function setActNote(act, rawText) {
      const map = Object.assign({}, lawProgress.actNotes || {});
      const al = String(act || '').trim().toLowerCase();
      Object.keys(map).forEach(ek => { if (ek.trim().toLowerCase() === al && ek !== act) delete map[ek]; });
      const text = String(rawText || '').trim();
      map[act] = { v: text, t: new Date().toISOString() };
      lawProgress.actNotes = map;
      saveProgress();
      return text;
    }

    function openSectionNoteModal(act, sec) {
      if (!act || !sec) return;
      activeNoteTarget = { kind: 'section', act, sec };
      const curNote = getSectionNote(act, sec);
      const desc = lookupSectionMeaning(act, sec) || (SECTION_DICT[act] && SECTION_DICT[act][sec]) || '';
      const badge = formatSecBadge(sec);
      hooks.openModal(`📝 Note — ${badge} (${shortActLabel(act)})`, `
        ${desc ? `<div class="surface-row mb-3" style="font-size:12.6px;line-height:1.5;">
          <span class="pill pill-purple mb-1" style="font-size:10.4px;">${escHtml(badge)}</span><br/>
          <span class="muted">${escHtml(desc)}</span>
        </div>` : ''}
        <label class="field-label">Your Personal Note / Exam Trap / Case Example</label>
        <textarea id="law-note-textarea" rows="4" placeholder="e.g., Remember: Sec 202 agency coupled with interest cannot be revoked by death or insanity of principal!">${escHtml(curNote)}</textarea>
        <div class="muted mt-1" style="font-size:11.6px;">Shown on this section card, Act Flashcards, Practice/Learn answers &amp; synced across devices.</div>
        <div class="flex-between mt-3">
          ${curNote ? `<button type="button" class="btn btn-danger-ghost btn-sm" onclick="LawStudio.clearNoteFromModal()">Delete Note</button>` : '<span></span>'}
          <div class="flex" style="gap:6px;">
            <button type="button" class="btn btn-ghost btn-sm" onclick="App.closeModal()">Cancel</button>
            <button type="button" class="btn btn-success btn-sm" onclick="LawStudio.saveNoteFromModal()">Save Note</button>
          </div>
        </div>`);
      setTimeout(() => document.getElementById('law-note-textarea')?.focus(), 40);
    }

    function openActNoteModal(act) {
      if (!act) return;
      activeNoteTarget = { kind: 'act', act, sec: '' };
      const curNote = getActNote(act);
      hooks.openModal(`📝 Act Note — ${shortActLabel(act)}`, `
        <div class="muted mb-2" style="font-size:12.8px;">${escHtml(act)}</div>
        <label class="field-label">Your Act-Wide Summary / Mnemonics / Key Sections</label>
        <textarea id="law-note-textarea" rows="5" placeholder="e.g., Must-write sections, common exceptions, amendments, or comparison points for this entire Act...">${escHtml(curNote)}</textarea>
        <div class="muted mt-1" style="font-size:11.6px;">Visible at the top of this Act tab, inside Learn/Practice answers &amp; in <strong>My Notes</strong> (cloud-synced).</div>
        <div class="flex-between mt-3">
          ${curNote ? `<button type="button" class="btn btn-danger-ghost btn-sm" onclick="LawStudio.clearNoteFromModal()">Delete Note</button>` : '<span></span>'}
          <div class="flex" style="gap:6px;">
            <button type="button" class="btn btn-ghost btn-sm" onclick="App.closeModal()">Cancel</button>
            <button type="button" class="btn btn-success btn-sm" onclick="LawStudio.saveNoteFromModal()">Save Note</button>
          </div>
        </div>`);
      setTimeout(() => document.getElementById('law-note-textarea')?.focus(), 40);
    }

    function openSectionNoteBtn(btn) {
      if (btn && btn.dataset) openSectionNoteModal(btn.dataset.act || '', btn.dataset.sec || '');
    }

    function openActNoteBtn(btn) {
      if (btn && btn.dataset) openActNoteModal(btn.dataset.act || '');
    }

    function refreshAfterLawNoteEdit() {
      if (document.getElementById('law-sec-index-list')) refreshSectionTabChrome();
      else if (document.getElementById('law-cards-stage')) renderCardsStageOnly();
      else if (runner) renderRunner();
      if (hooks.onRefStatsChanged) hooks.onRefStatsChanged();
      if (hooks.onNotesChanged) hooks.onNotesChanged();
    }

    function saveNoteFromModal() {
      if (!activeNoteTarget) return;
      const txt = (document.getElementById('law-note-textarea')?.value || '').trim();
      const target = activeNoteTarget;
      if (target.kind === 'section') setSectionNote(target.act, target.sec, txt);
      else setActNote(target.act, txt);
      hooks.closeModal();
      refreshAfterLawNoteEdit();
      if (hooks.toast) {
        const lbl = target.kind === 'section' ? formatSecBadge(target.sec) : shortActLabel(target.act);
        hooks.toast(txt ? `📝 Saved note for ${lbl}` : `Removed note for ${lbl}`);
      }
    }

    function clearNoteFromModal() {
      if (!activeNoteTarget) return;
      const target = activeNoteTarget;
      if (target.kind === 'section') setSectionNote(target.act, target.sec, '');
      else setActNote(target.act, '');
      hooks.closeModal();
      refreshAfterLawNoteEdit();
      if (hooks.toast) {
        const lbl = target.kind === 'section' ? formatSecBadge(target.sec) : shortActLabel(target.act);
        hooks.toast(`Deleted note for ${lbl}`);
      }
    }

    function shortSessionLabel(p) {
      if (p && p.examMonth && p.examYear) {
        return `${String(p.examMonth).slice(0, 3)}'${String(p.examYear).slice(-2)}`;
      }
      const m = String((p && p.title) || '').match(/(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s*(20\d{2})/i);
      return m ? `${m[1].slice(0, 3)}'${m[2].slice(-2)}` : '';
    }

    function buildActNoteBarHtml() {
      if (!secActFilter || secActFilter === 'ALL' || secActFilter === 'STARRED' || !SECTION_DICT[secActFilter]) return '';
      const note = getActNote(secActFilter);
      const short = shortActLabel(secActFilter);
      return `
        <div class="act-note-bar mb-3">
          <div style="min-width:0;flex:1 1 200px;">
            <div style="font-size:11.6px;font-weight:800;color:var(--accent);letter-spacing:0.02em;">📝 ${escHtml(short)} — PERSONAL ACT NOTE</div>
            <div class="muted" style="font-size:12.8px;margin-top:2px;white-space:pre-line;line-height:1.48;">${note ? escHtml(note) : `Add your own summary, mnemonics, key exceptions, or revision cheat lines for ${escHtml(short)}.`}</div>
          </div>
          <div class="flex" style="gap:6px;flex-shrink:0;">
            <button type="button" class="btn btn-sm ${note ? 'btn-primary' : 'btn-ghost'}" data-act="${escHtml(secActFilter)}" onclick="LawStudio.openActNoteBtn(this)">${note ? 'Edit Note' : '+ Act Note'}</button>
            <button type="button" class="btn btn-sm btn-purple" data-act="${escHtml(secActFilter)}" onclick="LawStudio.openActCards(this.dataset.act, 'sec2law')">⚡ Cards</button>
          </div>
        </div>`;
    }

    function buildSectionActTabsHtml() {
      const actEntries = Object.entries(SECTION_DICT);
      const totalAll = actEntries.reduce((sum, [, m]) => sum + Object.keys(m).length, 0);
      const starTotal = countStarredSections();
      return `
        <button type="button" role="tab" aria-selected="${secActFilter === 'ALL'}" class="law-act-tab ${secActFilter === 'ALL' ? 'active' : ''}" onclick="LawStudio.setSectionTab('ALL')">
          All Acts <span class="law-act-count">${totalAll}</span>
        </button>
        <button type="button" role="tab" aria-selected="${secActFilter === 'STARRED'}" class="law-act-tab is-star-tab ${secActFilter === 'STARRED' ? 'active' : ''}" onclick="LawStudio.setSectionTab('STARRED')">
          ★ Starred <span class="law-act-count">${starTotal}</span>
        </button>
        ${actEntries.map(([act, m]) => {
          const isAct = secActFilter === act;
          const cnt = Object.keys(m).length;
          const hasNote = !!getActNote(act);
          return `<button type="button" role="tab" aria-selected="${isAct}" class="law-act-tab ${isAct ? 'active' : ''}" data-act="${escHtml(act)}" onclick="LawStudio.setSectionTab(this.dataset.act)">
            ${hasNote ? '📝 ' : ''}${escHtml(shortActLabel(act))} <span class="law-act-count">${cnt}</span>
          </button>`;
        }).join('')}`;
    }

    function buildSectionModeBarHtml(papers) {
      const qToPaper = buildPyqSectionMap(papers);
      let pyqTotal = 0, notedTotal = 0, updTotal = 0;
      Object.entries(SECTION_DICT).forEach(([act, map]) => {
        if (secActFilter !== 'ALL' && secActFilter !== 'STARRED' && act !== secActFilter) return;
        Object.entries(map).forEach(([sec, desc]) => {
          if (secActFilter === 'STARRED' && !isSecStarred(act, sec)) return;
          if ((qToPaper.get(`${act}::${normalizeSecToken(sec).toLowerCase()}`) || []).length) pyqTotal++;
          if (getSectionNote(act, sec)) notedTotal++;
          if (isUpdatedProvision(desc)) updTotal++;
        });
      });
      const deckForBtn = secModeFilter === 'starred' || secActFilter === 'STARRED' ? 'STARRED'
        : secModeFilter === 'noted' ? 'NOTED'
        : secModeFilter === 'updated' ? 'UPDATED'
        : secModeFilter === 'pyq' ? 'PYQ'
        : secActFilter;
      return `
        <button type="button" class="btn btn-sm ${secModeFilter === 'all' ? 'btn-primary' : 'btn-ghost'}" onclick="LawStudio.setSectionMode('all')">All</button>
        ${secActFilter !== 'STARRED' ? `<button type="button" class="btn btn-sm ${secModeFilter === 'starred' ? 'btn-amber' : 'btn-ghost'}" onclick="LawStudio.setSectionMode('starred')">★ Starred</button>` : ''}
        <button type="button" class="btn btn-sm ${secModeFilter === 'noted' ? 'btn-primary' : 'btn-ghost'}" onclick="LawStudio.setSectionMode('noted')">📝 Noted${notedTotal ? ` (${notedTotal})` : ''}</button>
        <button type="button" class="btn btn-sm ${secModeFilter === 'pyq' ? 'btn-purple' : 'btn-ghost'}" onclick="LawStudio.setSectionMode('pyq')">PYQs (${pyqTotal})</button>
        <button type="button" class="btn btn-sm ${secModeFilter === 'updated' ? 'btn-success' : 'btn-ghost'}" onclick="LawStudio.setSectionMode('updated')">🆕 Updated${updTotal ? ` (${updTotal})` : ''}</button>
        <button type="button" class="btn btn-sm btn-ghost" data-deck="${escHtml(deckForBtn)}" onclick="LawStudio.openActCards(this.dataset.deck, 'sec2law')" title="Practice these provisions as flashcards">⚡ Cards</button>`;
    }

    function buildSectionIndexCardsHtml(papers) {
      const qToPaper = buildPyqSectionMap(papers);
      const qLow = secQuery.trim().toLowerCase();
      const rows = [];
      Object.entries(SECTION_DICT).forEach(([act, map]) => {
        if (secActFilter !== 'ALL' && secActFilter !== 'STARRED' && act !== secActFilter) return;
        Object.entries(map).forEach(([sec, desc]) => {
          const starred = isSecStarred(act, sec);
          const note = getSectionNote(act, sec);
          const updated = isUpdatedProvision(desc);
          if (secActFilter === 'STARRED' && !starred) return;
          if (secModeFilter === 'starred' && !starred) return;
          if (secModeFilter === 'noted' && !note) return;
          if (secModeFilter === 'updated' && !updated) return;
          const linked = qToPaper.get(`${act}::${normalizeSecToken(sec).toLowerCase()}`) || [];
          if (secModeFilter === 'pyq' && !linked.length) return;
          const badge = formatSecBadge(sec);
          if (!qLow || `${act} ${badge} sec ${sec} ${desc} ${note}`.toLowerCase().includes(qLow)) {
            rows.push({ act, sec, badge, desc, linked, starred, note, updated });
          }
        });
      });
      if (!rows.length) {
        if (secActFilter === 'STARRED' || secModeFilter === 'starred') {
          return `<div class="card muted" style="text-align:center;padding:24px 16px;">No starred sections here yet. Tap <strong>☆</strong> on any section card to bookmark important provisions!</div>`;
        }
        if (secModeFilter === 'noted') {
          return `<div class="card muted" style="text-align:center;padding:24px 16px;">No section notes here yet. Tap <strong>📝</strong> on any section card to save your own memory hooks or exam traps!</div>`;
        }
        return `<div class="card muted" style="text-align:center;padding:24px 16px;">No sections matched your filter. Try "202", "69(2)", "caveat", or "small company". <button type="button" class="btn btn-sm btn-ghost mt-2" onclick="LawStudio.clearSectionFilters()">Clear filters</button></div>`;
      }
      const totalMatched = rows.length;
      const shown = rows.slice(0, secVisibleLimit);
      const remaining = totalMatched - shown.length;
      return `
        <div class="flex-between mb-2" style="padding:0 2px;">
          <span class="muted" style="font-size:12px;">Showing <strong>${shown.length}</strong> of <strong>${totalMatched}</strong> provisions${secActFilter !== 'ALL' && secActFilter !== 'STARRED' ? ` in <strong>${escHtml(shortActLabel(secActFilter))}</strong>` : ''}</span>
          ${(secQuery || secModeFilter !== 'all') ? `<button type="button" class="btn btn-sm btn-ghost" style="min-height:26px;padding:1px 8px;font-size:11.4px;" onclick="LawStudio.clearSectionFilters()">Reset filters</button>` : ''}
        </div>
        <div class="gloss-grid">${shown.map(r => `
          <div class="gloss-card ${r.starred ? 'is-starred' : ''} ${r.note ? 'is-noted' : ''}" style="--gloss-accent:${r.starred ? 'var(--amber)' : (r.updated ? 'var(--green)' : (r.linked.length ? 'var(--purple)' : 'var(--accent)'))};">
            <div class="law-sec-head">
              <div class="law-sec-badges">
                <span class="pill pill-purple" style="font-weight:800;">${escHtml(r.badge)}</span>
                ${r.linked.length ? `<span class="pill pill-blue" style="font-size:10.6px;padding:2px 7px;">PYQ ×${r.linked.length}</span>` : ''}
                ${r.updated ? `<span class="pill pill-green" style="font-size:10.2px;padding:2px 6px;">Updated</span>` : ''}
                <span class="muted" style="font-size:11.2px;">${escHtml(shortActLabel(r.act))}</span>
              </div>
              <div class="flex" style="gap:4px;flex-wrap:nowrap;flex-shrink:0;">
                <button type="button" class="law-note-btn ${r.note ? 'active' : ''}" aria-label="${r.note ? 'Edit note for' : 'Add note for'} ${escHtml(r.badge)}" title="${r.note ? 'Edit personal note' : 'Add personal note'}" data-act="${escHtml(r.act)}" data-sec="${escHtml(r.sec)}" onclick="LawStudio.openSectionNoteBtn(this)">📝</button>
                <button type="button" class="law-star-btn ${r.starred ? 'active' : ''}" aria-pressed="${r.starred}" aria-label="${r.starred ? 'Unstar' : 'Star'} ${escHtml(r.badge)}" title="${r.starred ? 'Remove star' : 'Star as important'}" data-act="${escHtml(r.act)}" data-sec="${escHtml(r.sec)}" data-pyq="${r.linked.length ? '1' : '0'}" onclick="LawStudio.toggleStarSectionBtn(this)">${r.starred ? '★' : '☆'}</button>
              </div>
            </div>
            <div class="gloss-def-text">${escHtml(r.desc)}</div>
            ${r.note ? `<button type="button" class="note-snippet" data-act="${escHtml(r.act)}" data-sec="${escHtml(r.sec)}" onclick="LawStudio.openSectionNoteBtn(this)" title="Edit your note">📝 ${escHtml(r.note)}</button>` : ''}
            ${r.linked.length ? `<div class="flex mt-1" style="gap:5px;flex-wrap:wrap;">
              ${r.linked.slice(0, 6).map(l => `<button type="button" class="btn btn-sm btn-ghost" style="min-height:26px;padding:1px 8px;font-size:11.2px;" onclick="LawStudio.launchSingleQuestion('${escHtml(l.paperId)}', '${escHtml(l.q.id)}', 'practice')">Q${escHtml(l.q.id)}${l.session ? ` · ${escHtml(l.session)}` : ''}</button>`).join('')}
              ${r.linked.length > 6 ? `<span class="muted" style="font-size:11px;align-self:center;">+${r.linked.length - 6} more</span>` : ''}
            </div>` : ''}
          </div>`).join('')}</div>
        ${remaining > 0 ? `<div class="flex mt-3" style="justify-content:center;gap:8px;">
          <button type="button" class="btn btn-primary btn-sm" onclick="LawStudio.loadMoreSections(false)">Show +${Math.min(80, remaining)} more (${remaining} left)</button>
          <button type="button" class="btn btn-ghost btn-sm" onclick="LawStudio.loadMoreSections(true)">Show all ${totalMatched}</button>
        </div>` : ''}`;
    }

    function renderSectionIndexTab(papers) {
      return `
        <div class="card mb-3" style="padding:12px 13px;">
          <div id="law-sec-act-tabs" class="law-act-tabs mb-2" role="tablist" aria-label="Filter sections by Act">${buildSectionActTabsHtml()}</div>
          <div class="filter-toolbar">
            <div class="filter-inputs" style="flex:1 1 280px;">
              <input id="law-sec-search" type="text" value="${escHtml(secQuery)}" placeholder="Search section #, concept, or your note..." oninput="LawStudio.updateSectionFilter(this.value, null)" />
            </div>
            <div id="law-sec-mode-bar" class="law-sec-mode-bar">${buildSectionModeBarHtml(papers)}</div>
          </div>
          <div class="muted mt-2" style="font-size:11.6px;">Strictly your <strong>6 CA Foundation Paper 2 syllabus Acts</strong> · Tap <strong>☆</strong> to star or <strong>📝</strong> to add personal notes (cloud-synced).</div>
        </div>
        <div id="law-act-note-slot">${buildActNoteBarHtml()}</div>
        <div id="law-sec-index-list">${buildSectionIndexCardsHtml(papers)}</div>`;
    }

    /* ---------- ACT & SECTION 3D FLASHCARDS + 4-OPTION QUIZ ---------- */
    function buildActCardsPool(deckKey, papers = getAllPapers()) {
      const qToPaper = buildPyqSectionMap(papers);
      const all = [];
      Object.entries(SECTION_DICT).forEach(([act, map]) => {
        Object.entries(map).forEach(([sec, desc]) => {
          const badge = formatSecBadge(sec);
          const linked = qToPaper.get(`${act}::${normalizeSecToken(sec).toLowerCase()}`) || [];
          const starred = isSecStarred(act, sec);
          const note = getSectionNote(act, sec);
          const updated = isUpdatedProvision(desc);
          all.push({ act, shortAct: shortActLabel(act), sec, badge, desc, linked, starred, note, updated, uid: secStarKey(act, sec) });
        });
      });
      if (deckKey === 'STARRED') return { pool: all.filter(x => x.starred), all };
      if (deckKey === 'PYQ') return { pool: all.filter(x => x.linked.length > 0), all };
      if (deckKey === 'NOTED') return { pool: all.filter(x => !!x.note), all };
      if (deckKey === 'UPDATED') return { pool: all.filter(x => x.updated), all };
      if (deckKey && deckKey !== 'ALL' && SECTION_DICT[deckKey]) {
        return { pool: all.filter(x => x.act === deckKey), all };
      }
      return { pool: all, all };
    }

    function makeActQuizChoices(target, allPool) {
      const sameAct = allPool.filter(x => x.uid !== target.uid && x.act === target.act);
      const otherAct = allPool.filter(x => x.uid !== target.uid && x.act !== target.act);
      const distractors = [
        ...[...sameAct].sort(() => Math.random() - 0.5),
        ...[...otherAct].sort(() => Math.random() - 0.5)
      ].slice(0, 3);
      const choices = [target, ...distractors].sort(() => Math.random() - 0.5);
      return {
        choices,
        correctIdx: choices.findIndex(c => c.uid === target.uid),
        pickedIdx: null
      };
    }

    function startActCardsSession(deckOverride = null, modeOverride = null, sizeOverride = null) {
      if (deckOverride !== null) cardsDeckKey = deckOverride || 'ALL';
      if (modeOverride !== null) cardsMode = modeOverride || 'sec2law';
      if (sizeOverride !== null) cardsSize = Number(sizeOverride) || 10;
      const { pool, all } = buildActCardsPool(cardsDeckKey);
      const shuffled = [...pool].sort(() => Math.random() - 0.5);
      const picked = cardsSize >= 999 ? shuffled : shuffled.slice(0, cardsSize);
      const items = picked.map(it => Object.assign({}, it, cardsMode === 'quiz' ? makeActQuizChoices(it, all) : {}));
      cardsSession = { items, idx: 0, flipped: false, score: 0, missed: [], done: false };
      return cardsSession;
    }

    function openActCards(deckKey = 'ALL', mode = null) {
      refMode = 'cards';
      startActCardsSession(deckKey || 'ALL', mode || cardsMode || 'sec2law', null);
      if (hooks.onOpenReference) hooks.onOpenReference('cards', { force: true, resetScroll: true });
      else { renderReferenceHost(); window.scrollTo({ top: 0, behavior: 'instant' }); }
    }

    function setCardsConfig(kind, val) {
      if (kind === 'deck') cardsDeckKey = val;
      if (kind === 'mode') cardsMode = val;
      if (kind === 'size') cardsSize = Number(val) || 10;
      startActCardsSession();
      renderCardsStageOnly();
    }

    function retryMissedActCards() {
      if (!cardsSession || !cardsSession.missed.length) return;
      const { all } = buildActCardsPool('ALL');
      const items = [...cardsSession.missed].sort(() => Math.random() - 0.5).map(it => {
        const fresh = { act: it.act, shortAct: it.shortAct, sec: it.sec, badge: it.badge, desc: it.desc, linked: it.linked, starred: isSecStarred(it.act, it.sec), note: getSectionNote(it.act, it.sec), updated: it.updated, uid: it.uid };
        return cardsMode === 'quiz' ? Object.assign(fresh, makeActQuizChoices(fresh, all)) : fresh;
      });
      cardsSession = { items, idx: 0, flipped: false, score: 0, missed: [], done: false };
      renderCardsStageOnly();
    }

    function flipActCard() {
      if (!cardsSession || cardsSession.done || cardsMode === 'quiz') return;
      cardsSession.flipped = !cardsSession.flipped;
      document.getElementById('law-flash-inner')?.classList.toggle('flipped', cardsSession.flipped);
    }

    function gradeActCard(gotIt) {
      if (!cardsSession || cardsSession.done || cardsMode === 'quiz') return;
      const cur = cardsSession.items[cardsSession.idx];
      if (!cur) return;
      if (gotIt) {
        cardsSession.score++;
      } else {
        cardsSession.missed.push(cur);
        if (!isSecStarred(cur.act, cur.sec)) {
          toggleStarSection(cur.act, cur.sec);
          syncSectionSubtabLabel();
          cur.starred = true;
        }
      }
      if (cardsSession.idx + 1 >= cardsSession.items.length) {
        cardsSession.done = true;
        if (window.FX && cardsSession.score / Math.max(1, cardsSession.items.length) >= 0.7) window.FX.confetti({ count: 48, spread: 1.0 });
        renderCardsStageOnly();
        return;
      }
      cardsSession.idx++;
      cardsSession.flipped = false;
      renderCardsStageOnly();
    }

    function answerActQuiz(choiceIdx) {
      if (!cardsSession || cardsSession.done || cardsMode !== 'quiz') return;
      const cur = cardsSession.items[cardsSession.idx];
      if (!cur || cur.pickedIdx !== null) return;
      cur.pickedIdx = choiceIdx;
      if (choiceIdx === cur.correctIdx) cardsSession.score++;
      else cardsSession.missed.push(cur);
      renderCardsStageOnly();
    }

    function nextActCard() {
      if (!cardsSession || cardsSession.done) return;
      if (cardsSession.idx + 1 >= cardsSession.items.length) {
        cardsSession.done = true;
        if (window.FX && cardsSession.score / Math.max(1, cardsSession.items.length) >= 0.7) window.FX.confetti({ count: 48, spread: 1.0 });
        renderCardsStageOnly();
        return;
      }
      cardsSession.idx++;
      cardsSession.flipped = false;
      renderCardsStageOnly();
    }

    function toggleStarCurrentCard() {
      if (!cardsSession || cardsSession.done) return;
      const cur = cardsSession.items[cardsSession.idx];
      if (!cur) return;
      cur.starred = toggleStarSection(cur.act, cur.sec);
      syncSectionSubtabLabel();
      renderCardsStageOnly();
      if (hooks.toast) hooks.toast(cur.starred ? `★ Starred ${cur.badge}` : `Unstarred ${cur.badge}`);
    }

    function noteCurrentCard() {
      if (!cardsSession || cardsSession.done) return;
      const cur = cardsSession.items[cardsSession.idx];
      if (cur) openSectionNoteModal(cur.act, cur.sec);
    }

    function renderCardsStageOnly() {
      const el = document.getElementById('law-cards-stage');
      if (el) el.innerHTML = buildCardsStageInner();
    }

    function buildCardsStageInner() {
      if (!cardsSession) startActCardsSession();
      const s = cardsSession;
      if (!s.items.length) {
        return `<div class="card" style="text-align:center;padding:30px 18px;">
          <div style="font-size:30px;margin-bottom:6px;">⚡</div>
          <h3 style="margin:0 0 6px 0;">No sections in this deck yet</h3>
          <p class="muted" style="margin:0 0 12px 0;font-size:13px;">${cardsDeckKey === 'STARRED' ? 'Star important sections in the Sections tab first.' : cardsDeckKey === 'NOTED' ? 'Add a personal note to any section first.' : 'Try selecting All 6 Acts or In PYQs.'}</p>
          <div class="flex" style="justify-content:center;">
            <button type="button" class="btn btn-sm btn-primary" onclick="LawStudio.setCardsConfig('deck', 'PYQ')">Use PYQ Deck</button>
            <button type="button" class="btn btn-sm btn-ghost" onclick="LawStudio.switchTab('sections')">Open Sections</button>
          </div>
        </div>`;
      }

      if (s.done) {
        const pct = Math.round((s.score / s.items.length) * 100);
        return `<div class="card" style="text-align:center;padding:28px 18px;">
          <div style="font-size:34px;margin-bottom:6px;">${pct >= 80 ? '🎉' : pct >= 50 ? '💪' : '⚖️'}</div>
          <h3 style="margin:0 0 6px 0;font-size:21px;">Deck Complete: ${s.score} / ${s.items.length} (${pct}%)</h3>
          <div class="muted mb-3" style="font-size:13px;">${s.missed.length ? `${s.missed.length} provision${s.missed.length === 1 ? '' : 's'} missed${cardsMode !== 'quiz' ? ' (auto-starred for revision!)' : '.'}` : 'Every single section nailed!'}</div>
          <div class="flex" style="justify-content:center;">
            ${s.missed.length ? `<button type="button" class="btn btn-amber btn-sm" onclick="LawStudio.retryMissedActCards()">↻ Retry ${s.missed.length} Missed</button>` : ''}
            <button type="button" class="btn btn-primary btn-sm" onclick="LawStudio.setCardsConfig('deck', '${escHtml(cardsDeckKey)}')">↻ New Shuffle</button>
            <button type="button" class="btn btn-ghost btn-sm" onclick="LawStudio.switchTab('sections')">Browse Sections</button>
          </div>
        </div>`;
      }

      const cur = s.items[s.idx];
      const liveStar = isSecStarred(cur.act, cur.sec);
      const liveNote = getSectionNote(cur.act, cur.sec);
      const actNote = getActNote(cur.act);
      const topMeta = `
        <div class="flex-between mb-2">
          <div class="flex" style="gap:6px;">
            <span class="pill pill-purple">${cardsMode === 'quiz' ? '🎲 4-Option Quiz' : (cardsMode === 'law2sec' ? 'Reverse: Law → Sec' : 'Sec → Law')}</span>
            <span class="muted" style="font-size:12.4px;font-variant-numeric:tabular-nums;">Card ${s.idx + 1} / ${s.items.length} · Score ${s.score}</span>
          </div>
          <div class="flex" style="gap:5px;">
            <button type="button" class="btn btn-sm ${liveNote ? 'pill-blue' : 'btn-ghost'}" style="min-height:29px;padding:2px 8px;" onclick="LawStudio.noteCurrentCard()">${liveNote ? '📝 Note' : '📝 +Note'}</button>
            <button type="button" class="btn btn-sm ${liveStar ? 'pill-amber' : 'btn-ghost'}" style="min-height:29px;padding:2px 9px;" onclick="LawStudio.toggleStarCurrentCard()">${liveStar ? '★' : '☆'}</button>
          </div>
        </div>`;

      if (cardsMode === 'quiz') {
        const answered = cur.pickedIdx !== null;
        const letters = ['A', 'B', 'C', 'D'];
        const isRight = answered && cur.pickedIdx === cur.correctIdx;
        return `<div class="card" style="border-color:rgba(168,85,247,0.42);">
          ${topMeta}
          <div class="surface-row mb-3">
            <div class="flex" style="gap:6px;margin-bottom:5px;">
              ${cur.linked.length ? `<span class="pill pill-blue" style="font-size:10.4px;">PYQ ×${cur.linked.length}</span>` : ''}
              ${cur.updated ? `<span class="pill pill-green" style="font-size:10.2px;">Updated</span>` : ''}
              <span class="muted" style="font-size:11.6px;">Which Act &amp; Section covers this provision?</span>
            </div>
            <div style="font-size:15px;color:var(--text-0);line-height:1.58;">${escHtml(cur.desc)}</div>
          </div>
          <div class="quiz-opt-grid mb-3">
            ${cur.choices.map((c, idx) => {
              let cls = 'quiz-opt-btn';
              if (answered) {
                if (idx === cur.correctIdx) cls += ' is-correct';
                else if (idx === cur.pickedIdx) cls += ' is-wrong';
              }
              return `<button type="button" class="${cls}" ${answered ? 'disabled' : ''} onclick="LawStudio.answerActQuiz(${idx})">
                <span class="quiz-opt-key">${letters[idx]}</span>
                <span><strong>${escHtml(c.badge)}</strong><br/><span class="muted" style="font-size:11.6px;">${escHtml(c.shortAct)}</span></span>
              </button>`;
            }).join('')}
          </div>
          ${answered ? `
            <div class="law-check-note ${isRight ? 'ok' : 'bad'} mb-2">
              <strong>${isRight ? `✓ Correct — ${escHtml(cur.badge)} (${escHtml(cur.shortAct)})` : `✗ It's ${escHtml(cur.badge)} — ${escHtml(cur.shortAct)}`}</strong>
              ${liveNote ? `<div class="note-snippet mt-2" style="cursor:default;">📝 ${escHtml(liveNote)}</div>` : ''}
              ${cur.linked.length ? `<div class="flex mt-2" style="gap:5px;flex-wrap:wrap;">
                ${cur.linked.slice(0, 4).map(l => `<button type="button" class="btn btn-sm btn-ghost" style="min-height:25px;padding:1px 7px;font-size:11px;" onclick="LawStudio.launchSingleQuestion('${escHtml(l.paperId)}', '${escHtml(l.q.id)}', 'practice')">Q${escHtml(l.q.id)}${l.session ? ` · ${escHtml(l.session)}` : ''}</button>`).join('')}
              </div>` : ''}
            </div>
            <div class="flex-between">
              <span class="muted" style="font-size:11.4px;">Keys: A–D answer · Enter next</span>
              <button type="button" class="btn btn-primary btn-sm" onclick="LawStudio.nextActCard()">${s.idx + 1 >= s.items.length ? 'Finish →' : 'Next →'}</button>
            </div>` : ''}
        </div>`;
      }

      const isReverse = cardsMode === 'law2sec';
      return `<div class="card" style="border-color:rgba(168,85,247,0.42);">
        ${topMeta}
        <div class="flash-stage" style="margin-top:6px;">
          <div class="flash-inner ${s.flipped ? 'flipped' : ''}" id="law-flash-inner">
            <div class="flash-face flash-face-front gloss-flash-card" style="text-align:center;">
              <div class="flex mb-2" style="justify-content:center;gap:6px;">
                ${!isReverse ? `<span class="pill pill-purple">${escHtml(cur.shortAct)}</span>` : '<span class="pill pill-blue">Guess the Act &amp; Section</span>'}
                ${cur.linked.length ? `<span class="pill pill-blue">PYQ ×${cur.linked.length}</span>` : ''}
                ${cur.updated ? `<span class="pill pill-green">Updated</span>` : ''}
              </div>
              ${isReverse
                ? `<div style="font-size:15.6px;color:var(--text-0);line-height:1.6;max-width:600px;margin:4px 0 16px 0;">${escHtml(cur.desc)}</div>`
                : `<h3 style="margin:8px 0 18px 0;font-size:29px;letter-spacing:-0.025em;color:var(--purple);">${escHtml(cur.badge)}</h3>`}
              <button type="button" class="btn btn-purple" onclick="LawStudio.flipActCard()">↻ Reveal ${isReverse ? 'Section #' : 'Provision'} (Space)</button>
            </div>
            <div class="flash-face flash-face-back gloss-flash-card" style="text-align:center;">
              <div class="flex mb-2" style="justify-content:center;gap:6px;">
                <span class="pill pill-purple" style="font-weight:800;">${escHtml(cur.badge)}</span>
                <span class="pill">${escHtml(cur.shortAct)}</span>
              </div>
              <div style="font-size:15px;color:var(--text-0);line-height:1.62;max-width:640px;">${escHtml(cur.desc)}</div>
              ${liveNote ? `<div class="note-snippet mt-2" style="max-width:580px;cursor:default;">📝 ${escHtml(liveNote)}</div>` : ''}
              ${!liveNote && actNote ? `<div class="muted mt-2" style="font-size:11.6px;max-width:560px;">Act note: ${escHtml(actNote.slice(0, 120))}${actNote.length > 120 ? '…' : ''}</div>` : ''}
              ${cur.linked.length ? `<div class="flex mt-2" style="justify-content:center;gap:5px;flex-wrap:wrap;">
                ${cur.linked.slice(0, 4).map(l => `<button type="button" class="btn btn-sm btn-ghost" style="min-height:25px;padding:1px 7px;font-size:11px;" onclick="LawStudio.launchSingleQuestion('${escHtml(l.paperId)}', '${escHtml(l.q.id)}', 'practice')">Q${escHtml(l.q.id)}${l.session ? ` · ${escHtml(l.session)}` : ''}</button>`).join('')}
              </div>` : ''}
              <div class="flex mt-3" style="justify-content:center;width:100%;">
                <button type="button" class="btn btn-success" onclick="LawStudio.gradeActCard(true)">✓ Got It (1)</button>
                <button type="button" class="btn btn-amber" onclick="LawStudio.gradeActCard(false)">★ Review Again (2)</button>
              </div>
            </div>
          </div>
        </div>
      </div>`;
    }

    function renderCardsTab() {
      if (!cardsSession) startActCardsSession();
      const counts = getCounts();
      const actOpts = Object.keys(SECTION_DICT).map(act => `<option value="${escHtml(act)}" ${cardsDeckKey === act ? 'selected' : ''}>${escHtml(shortActLabel(act))} (${Object.keys(SECTION_DICT[act]).length})</option>`).join('');
      return `
        <div class="card mb-3" style="padding:12px 13px;">
          <div class="law-cards-toolbar">
            <select aria-label="Act Flashcard Deck" onchange="LawStudio.setCardsConfig('deck', this.value)">
              <option value="ALL" ${cardsDeckKey === 'ALL' ? 'selected' : ''}>All 6 Syllabus Acts (${counts.totalSections})</option>
              <option value="PYQ" ${cardsDeckKey === 'PYQ' ? 'selected' : ''}>Asked in PYQs (High-Yield)</option>
              <option value="STARRED" ${cardsDeckKey === 'STARRED' ? 'selected' : ''}>★ Starred Sections (${counts.starredSections})</option>
              <option value="NOTED" ${cardsDeckKey === 'NOTED' ? 'selected' : ''}>📝 Noted Sections (${counts.notedSections})</option>
              <option value="UPDATED" ${cardsDeckKey === 'UPDATED' ? 'selected' : ''}>🆕 Updated / Amended</option>
              ${actOpts}
            </select>
            <select aria-label="Card Mode" onchange="LawStudio.setCardsConfig('mode', this.value)">
              <option value="sec2law" ${cardsMode === 'sec2law' ? 'selected' : ''}>3D: Sec # → Law</option>
              <option value="law2sec" ${cardsMode === 'law2sec' ? 'selected' : ''}>3D: Law → Sec # (Reverse)</option>
              <option value="quiz" ${cardsMode === 'quiz' ? 'selected' : ''}>🎲 4-Option Quiz</option>
            </select>
            <select aria-label="Deck Size" onchange="LawStudio.setCardsConfig('size', this.value)">
              <option value="10" ${cardsSize === 10 ? 'selected' : ''}>10 cards</option>
              <option value="20" ${cardsSize === 20 ? 'selected' : ''}>20 cards</option>
              <option value="999" ${cardsSize >= 999 ? 'selected' : ''}>All</option>
            </select>
            <button type="button" class="btn btn-sm btn-ghost" onclick="LawStudio.setCardsConfig('deck', '${escHtml(cardsDeckKey)}')">↻ Shuffle</button>
          </div>
          <div class="muted mt-2" style="font-size:11.6px;">Built for fast bedtime revision · <strong>4-Option Quiz</strong> picks smart distractors from the same Act · Missed flip cards are auto-starred.</div>
        </div>
        <div id="law-cards-stage">${buildCardsStageInner()}</div>`;
    }

    function renderQueueTab(papers) {
      const qMap = new Map();
      papers.forEach(p => (p.questions || []).forEach(q => qMap.set(qKey(p.id, q.id), { paper: p, q })));
      const entries = Object.entries(lawProgress.queue || {})
        .map(([k, meta]) => ({ k, meta, hit: qMap.get(k) }))
        .filter(x => x.hit)
        .sort((a, b) => (a.meta.dueAt || '').localeCompare(b.meta.dueAt || ''));

      if (!entries.length) {
        return `<div class="card" style="text-align:center;padding:34px 18px;">
          <div style="font-size:34px;margin-bottom:8px;">🎉</div>
          <h3 style="margin:0 0 6px 0;">Zero Wrong-Section Items Queued!</h3>
          <p class="muted" style="margin:0 0 14px 0;font-size:13.2px;">As you practice Paper 2 answers, any wrong section or missed verdict automatically lands here for 24h spaced review.</p>
          <button class="btn btn-primary" onclick="LawStudio.switchTab('papers')">Start Practicing →</button>
        </div>`;
      }

      return `
        <div class="card">
          <div class="flex-between mb-3">
            <div><h3 style="margin:0;font-size:16px;">Correction &amp; Wrong-Section Queue (${entries.length})</h3><div class="muted" style="font-size:12.4px;">Items scheduled for 24h retry after a wrong section, low keyword coverage, or missed verdict.</div></div>
            <div class="flex">
              <button class="btn btn-sm btn-amber" onclick="LawStudio.launchQueue('learn', false)">📖 Learn All</button>
              <button class="btn btn-sm btn-primary" onclick="LawStudio.launchQueue('practice', false)">✍️ Drill All →</button>
            </div>
          </div>
          <div style="display:flex;flex-direction:column;gap:9px;">
            ${entries.map(({ meta, hit }) => `
              <div class="surface-row flex-between" style="border-left:3px solid ${SM2.isDueToday(meta) ? 'var(--red)' : 'var(--amber)'};">
                <div style="flex:1 1 250px;min-width:0;">
                  <div class="flex" style="gap:6px;margin-bottom:4px;">
                    <span class="pill pill-purple">Q${escHtml(hit.q.id)} · ${hit.q.marks}M</span>
                    <span class="pill ${SM2.isDueToday(meta) ? 'pill-red' : 'pill-amber'}">${escHtml(SM2.formatDueLabel(meta))}</span>
                    ${(meta.wrongSections || []).length ? `<span class="pill pill-red">✗ Wrote: ${escHtml(meta.wrongSections.map(formatSecBadge).join(', '))}</span>` : ''}
                    ${(meta.expectedSections || []).length ? `<span class="pill pill-green">✓ Right: ${escHtml(meta.expectedSections.join(', '))}</span>` : ''}
                  </div>
                  <div style="font-size:13.4px;color:var(--text-0);font-weight:600;">${escHtml(hit.q.question.slice(0, 140))}${hit.q.question.length > 140 ? '…' : ''}</div>
                </div>
                <div class="flex">
                  <button class="btn btn-sm btn-amber" onclick="LawStudio.launchSingleQuestion('${escHtml(hit.paper.id)}', '${escHtml(hit.q.id)}', 'learn')">📖 Learn</button>
                  <button class="btn btn-sm btn-primary" onclick="LawStudio.launchSingleQuestion('${escHtml(hit.paper.id)}', '${escHtml(hit.q.id)}', 'practice')">Retry</button>
                </div>
              </div>`).join('')}
          </div>
        </div>`;
    }

    function renderAiTab() {
      const key = getGeminiKey();
      const model = getGeminiModel();
      return `
        <div class="studio-split">
          <div class="card">
            <h3 style="margin:0 0 6px 0;font-size:16px;">✨ Gemini AI Examiner (BYO Key)</h3>
            <p class="muted mt-0" style="font-size:12.8px;">Uses Google's current <strong>Interactions API</strong> (<code>v1beta/interactions</code>) with structured JSON grading to catch wrong sections, missing points &amp; verdict errors right inside Practice Mode.</p>
            <div class="banner mb-3" style="background:var(--green-dim);border-color:rgba(16,185,129,0.4);font-size:12.4px;">
              🔒 <strong>Privacy Guarantee:</strong> Your API key stays ONLY in this browser's <code>localStorage</code>. It is never uploaded to GitHub, <code>progress.json</code>, or backup files.
            </div>
            <div class="mb-2">
              <label class="field-label">Gemini API Key</label>
              <input type="password" id="law-tab-gem-key" value="${escHtml(key)}" placeholder="Paste AIza... key from Google AI Studio" autocomplete="off" />
            </div>
            <div class="mb-3">
              <label class="field-label">Model</label>
              <select id="law-tab-gem-model">
                ${GEMINI_MODELS.map(m => `<option value="${m.id}" ${model === m.id ? 'selected' : ''}>${escHtml(m.label)}</option>`).join('')}
              </select>
            </div>
            <div id="law-tab-gem-status" class="mb-2" style="font-size:12.8px;"></div>
            <div class="flex">
              <button class="btn btn-primary btn-sm" onclick="LawStudio.saveGeminiKeyUI('tab')">Save Key Locally</button>
              <button class="btn btn-ghost btn-sm" onclick="LawStudio.testGeminiKeyUI('tab')">Test Connection</button>
              ${key ? `<button class="btn btn-danger-ghost btn-sm" onclick="LawStudio.clearGeminiKeyUI()">Remove</button>` : ''}
            </div>
            <div class="muted mt-3" style="font-size:12px;">No API key? You still get the <strong>full offline wrong-section auto-checker</strong> AND a 1-tap <strong>Copy AI Review Prompt</strong> button on every answer!</div>
          </div>
          <div class="card">
            <div class="flex-between mb-2">
              <h3 style="margin:0;font-size:16px;">📄 Import More Paper 2 PDFs</h3>
              <button class="btn btn-sm btn-primary" onclick="LawStudio.copyLawBuilderPrompt()">📋 Copy P2 Prompt</button>
            </div>
            <p class="muted mt-0" style="font-size:12.8px;">Upload any ICAI Paper 2 Suggested Answers PDF (MTP/RTP/PYQ) + the P2 Prompt into Gemini/ChatGPT, then drop the exported <code>.json</code> here.</p>
            <label class="btn btn-success mb-3" style="width:100%;cursor:pointer;">📁 Select P2 Law .json File<input type="file" accept=".json,application/json" style="display:none;" onchange="LawStudio.handleImportFile(event)" /></label>
            <pre class="code-box" style="max-height:190px;">${escHtml(P2_LAW_AI_PROMPT)}</pre>
          </div>
        </div>`;
    }

    /* ---------- FULL QUESTION CONTEXT (CONSOLIDATED CASE + ALL SUB-PARTS) ---------- */
    const FQ_STOP_WORDS = new Set([
      'that','this','with','from','into','upon','were','have','been','will','would','shall','should',
      'could','which','when','where','what','whether','there','their','about','under','above','after',
      'before','against','other','some','such','only','also','being','both','each','does','made',
      'make','between','through','during','without','within','because','while','however','therefore',
      'provisions','provision','indian','contract','sale','goods','partnership','limited','liability',
      'company','companies','negotiable','instruments','question','based','directly','section','sections',
      'firm','partners','partner','business','amount','paid','price','rs','lakh','lakhs','crore','crores'
    ]);
    const FQ_IGNORE_CAPS = new Set([
      'the','for','and','not','due','non','jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec',
      'january','february','march','april','june','july','august','september','october','november','december',
      'delhi','mumbai','bombay','india','jaipur','bank','ltd','pvt','opc','llp','his','her','she','they','them',
      'its','our','you','are','was','has','had','but','now','one','two','all','any','new','old','own','who','yet',
      'out','per','day','rs','for','act','when','after','before','during','upon','assume','keeping','state'
    ]);

    function getBaseQuestionGroup(id) {
      const s = String(id || '').trim();
      const stripped = s.replace(/\((?:[ivxIVX]+|\d+|[A-D])\)$/, '');
      return stripped && stripped !== s ? stripped : '';
    }

    function isMetaFacts(txt) {
      return /^(?:question (?:based|on)|comparison question|or alternative to|introductory )/i.test(String(txt || '').trim());
    }

    function fqContentTokens(s) {
      return new Set(
        String(s || '').toLowerCase()
          .replace(/[^a-z0-9\s]/g, ' ')
          .split(/\s+/)
          .filter(w => w.length >= 3 && !FQ_STOP_WORDS.has(w))
      );
    }

    function fqEntityTokens(s) {
      const out = new Set();
      for (const m of String(s || '').matchAll(/\b(?:Mr\.|Mrs\.|Ms\.|M\/s\.?)\s+([A-Z][A-Za-z0-9&]*)/g)) {
        if (m[1]) out.add(m[1].toLowerCase());
      }
      for (const m of String(s || '').matchAll(/\b([A-Z]{2,}|[A-Z][a-z]{3,})\b/g)) {
        const w = m[1].toLowerCase();
        if (!FQ_STOP_WORDS.has(w) && !FQ_IGNORE_CAPS.has(w)) out.add(w);
      }
      return out;
    }

    function fqTokenOverlap(ta, tb) {
      if (!ta.size || !tb.size) return 0;
      let inter = 0;
      for (const w of ta) if (tb.has(w)) inter++;
      return inter / Math.min(ta.size, tb.size);
    }

    function pairLooksSharedCase(a, b) {
      const fa = String((a && a.facts) || '').trim();
      const fb = String((b && b.facts) || '').trim();
      if (!fa || !fb || isMetaFacts(fa) || isMetaFacts(fb)) return false;
      if (fa.toLowerCase() === fb.toLowerCase()) return true;
      if (fqTokenOverlap(fqContentTokens(fa), fqContentTokens(fb)) >= 0.42) return true;
      const ea = fqEntityTokens(fa), eb = fqEntityTokens(fb);
      let eInter = 0;
      for (const e of ea) if (eb.has(e)) eInter++;
      return eInter >= 2;
    }

    function splitSentencesSafe(txt) {
      const protectedTxt = String(txt || '').replace(/\b(Mr|Mrs|Ms|Dr|Ltd|Pvt|Co|No|Rs|St|vs|etc|e\.g|i\.e|M\/s)\./gi, '$1\u0000')
        .replace(/\b([A-Z])\.(?=\s+[A-Z])/g, '$1\u0000');
      const out = [];
      for (const para of protectedTxt.split(/\n+/)) {
        const clean = para.trim();
        if (!clean) continue;
        for (const piece of clean.split(/(?<=[.?!])\s+(?=[A-Z"'(\[])/)) {
          const restored = piece.replace(/\u0000/g, '.').trim();
          if (restored) out.push(restored);
        }
      }
      return out;
    }

    function resolveFullQuestionContext(paper, q) {
      const qFacts = String((q && q.facts) || '').trim();
      const baseGroup = getBaseQuestionGroup(q && q.id);
      const siblings = (paper && baseGroup)
        ? (paper.questions || []).filter(x => getBaseQuestionGroup(x.id) === baseGroup)
        : [q];
      if (!siblings.length || siblings.length < 2) {
        return {
          baseGroup: baseGroup || String((q && q.id) || ''),
          isMultiPart: false,
          isSharedCase: false,
          sharedFacts: qFacts,
          parts: [{ q, extraFacts: '', isCurrent: true }],
          totalMarks: Number((q && q.marks) || 0)
        };
      }

      const isSharedCase = siblings.every((x, i) => i === 0 || pairLooksSharedCase(siblings[0], x))
        || (siblings.length >= 2 && siblings.every(s => siblings.some(o => o.id !== s.id && pairLooksSharedCase(s, o))));
      const totalMarks = Math.round(siblings.reduce((sum, s) => sum + Number(s.marks || 0), 0) * 10) / 10;

      if (!isSharedCase) {
        return {
          baseGroup,
          isMultiPart: true,
          isSharedCase: false,
          sharedFacts: '',
          parts: siblings.map(s => ({ q: s, extraFacts: String(s.facts || '').trim(), isCurrent: s.id === q.id })),
          totalMarks
        };
      }

      const rawFactsList = siblings.map(s => String(s.facts || '').trim());
      const nonEmpty = rawFactsList.filter(Boolean);
      const allSame = nonEmpty.length === siblings.length && new Set(nonEmpty.map(f => f.toLowerCase())).size === 1;
      if (allSame) {
        return {
          baseGroup,
          isMultiPart: true,
          isSharedCase: true,
          sharedFacts: nonEmpty[0],
          parts: siblings.map(s => ({ q: s, extraFacts: '', isCurrent: s.id === q.id })),
          totalMarks
        };
      }

      // Variable facts across the same shared case (e.g., Sep 2025 1(c), 3(a), Jun 2024 1(a), 1(b), 5(a)):
      // Promote contiguous leading setup sentences via Jaccard overlap so facts stay in exact chronological order and sub-part details never leak!
      const fqJaccard = (ta, tb) => {
        if (!ta.size || !tb.size) return 0;
        let inter = 0;
        for (const w of ta) if (tb.has(w)) inter++;
        return inter / (ta.size + tb.size - inter);
      };
      const sentLists = siblings.map(s => splitSentencesSafe(s.facts || ''));
      const sentToks = sentLists.map(list => list.map(st => fqContentTokens(st)));
      const sharedSents = [];
      const sharedToks = [];
      const baseList = sentLists[0] || [];
      const neededMatches = siblings.length === 2 ? 1 : Math.ceil((siblings.length - 1) / 2);

      for (let si = 0; si < baseList.length; si++) {
        const st = baseList[si];
        const tk = sentToks[0][si];
        let matchedOthers = 0;
        for (let oi = 1; oi < sentLists.length; oi++) {
          if (sentToks[oi].some(otk => fqJaccard(tk, otk) >= 0.45)) matchedOthers++;
        }
        if (matchedOthers >= neededMatches) {
          sharedSents.push(st);
          sharedToks.push(tk);
        } else {
          break; // keep shared setup strictly contiguous from the start
        }
      }

      const sharedFacts = sharedSents.join(' ');
      const parts = siblings.map((s, si) => {
        const extras = [];
        sentLists[si].forEach((st, ti) => {
          const tk = sentToks[si][ti];
          const inShared = sharedToks.some(stk => fqJaccard(tk, stk) >= 0.45);
          if (!inShared) extras.push(st);
        });
        return { q: s, extraFacts: extras.join(' '), isCurrent: s.id === q.id };
      });

      return {
        baseGroup,
        isMultiPart: true,
        isSharedCase: true,
        sharedFacts,
        parts,
        totalMarks
      };
    }

    function toggleFullQuestion() {
      if (!runner) return;
      if (!runner.fullQOverrides) runner.fullQOverrides = {};
      const item = runner.items[runner.idx];
      const paper = getAllPapers().find(p => p.id === item.paperId);
      const fq = resolveFullQuestionContext(paper, item.q);
      const curVal = runner.fullQOverrides[runner.idx] !== undefined ? runner.fullQOverrides[runner.idx] : fq.isSharedCase;
      runner.fullQOverrides[runner.idx] = !curVal;
      renderRunner();
    }

    function jumpToSibling(paperId, qId) {
      if (!runner) return;
      const targetIdx = runner.items.findIndex(it => it.paperId === paperId && String(it.q.id) === String(qId));
      if (targetIdx >= 0) jumpIdx(targetIdx);
    }

    function renderFullQuestionBoxHtml(item, q) {
      const paper = getAllPapers().find(p => p.id === item.paperId);
      const fq = resolveFullQuestionContext(paper, q);
      const showExpanded = fq.isMultiPart
        ? ((runner.fullQOverrides && runner.fullQOverrides[runner.idx] !== undefined) ? runner.fullQOverrides[runner.idx] : fq.isSharedCase)
        : false;
      const qFacts = String(q.facts || '').trim();

      // Single-part question OR collapsed independent mini-case: unify facts + question inside one FULL QUESTION block
      if (!fq.isMultiPart || !showExpanded) {
        return `
          <div class="law-facts-box law-fullq-box">
            <div class="flex-between mb-1" style="gap:6px;">
              <span class="law-facts-label" style="margin:0;">${qFacts ? 'FULL QUESTION' : 'QUESTION'}</span>
              ${fq.isMultiPart ? `<button type="button" class="law-fullq-toggle" onclick="LawStudio.toggleFullQuestion()">Show full Q${escHtml(fq.baseGroup)} (${fq.parts.length} parts · ${fq.totalMarks}M)</button>` : ''}
            </div>
            ${qFacts ? `<div class="law-fullq-facts">${escHtml(qFacts)}</div>` : ''}
            <div class="q-text law-fullq-ask">${escHtml(q.question)}</div>
          </div>`;
      }

      // Expanded multi-part FULL QUESTION block (auto-expanded for all shared-case questions!)
      return `
        <div class="law-facts-box law-fullq-box">
          <div class="flex-between mb-2" style="gap:6px;">
            <span class="law-facts-label" style="margin:0;">FULL QUESTION · Q${escHtml(fq.baseGroup)} (${fq.parts.length} parts · ${fq.totalMarks}M)</span>
            <button type="button" class="law-fullq-toggle" onclick="LawStudio.toggleFullQuestion()">This part only</button>
          </div>
          ${fq.sharedFacts ? `<div class="law-fullq-facts mb-2">${escHtml(fq.sharedFacts)}</div>` : ''}
          <div class="law-subpart-list">
            ${fq.parts.map(pt => {
              const targetIdx = runner.items.findIndex(it => it.paperId === item.paperId && String(it.q.id) === String(pt.q.id));
              const canJump = !pt.isCurrent && targetIdx >= 0;
              return `<div class="law-subpart-row ${pt.isCurrent ? 'is-active' : ''} ${canJump ? 'is-jumpable' : ''}" ${canJump ? `role="button" tabindex="0" onclick="LawStudio.jumpToSibling('${escHtml(item.paperId)}', '${escHtml(pt.q.id)}')"` : ''}>
                <div class="flex-between" style="gap:6px;margin-bottom:3px;">
                  <div class="flex" style="gap:5px;">
                    <span class="pill ${pt.isCurrent ? 'pill-purple' : ''}" style="font-size:10.6px;padding:1px 7px;font-weight:800;">${pt.isCurrent ? '▶ ' : ''}Q${escHtml(pt.q.id)} · ${pt.q.marks}M</span>
                    ${pt.isCurrent ? '<span class="pill pill-blue" style="font-size:10px;padding:1px 6px;">Answering now</span>' : ''}
                  </div>
                  ${canJump ? '<span class="muted" style="font-size:10.8px;">Jump →</span>' : ''}
                </div>
                ${pt.extraFacts ? `<div class="law-subpart-facts">${escHtml(pt.extraFacts)}</div>` : ''}
                <div class="law-subpart-ask">${escHtml(pt.q.question)}</div>
              </div>`;
            }).join('')}
          </div>
        </div>`;
    }

    function syncQuestionStripScroll(forceCenter = false) {
      if (!runner) return;
      const strip = document.getElementById('law-q-strip');
      if (!strip) return;

      // Immediately restore prior scroll position to prevent snapping flash to 0
      const savedLeft = Number(runner.lastStripScrollLeft || 0);
      strip.scrollLeft = savedLeft;

      if (!strip.dataset.psScrollBound) {
        strip.dataset.psScrollBound = '1';
        strip.addEventListener('scroll', () => {
          if (runner) runner.lastStripScrollLeft = strip.scrollLeft;
        }, { passive: true });
      }

      const isBrandNewFirst = (runner.lastCenteredIdx === -1 && runner.idx === 0 && !forceCenter);
      const shouldCenter = forceCenter || runner.idx !== runner.lastCenteredIdx;
      runner.lastCenteredIdx = runner.idx;
      if (!shouldCenter) return;

      if (isBrandNewFirst) {
        strip.scrollLeft = 0;
        runner.lastStripScrollLeft = 0;
        return;
      }

      const activePill = strip.querySelector('.law-q-pill.current');
      if (!activePill) return;
      const pillCenter = activePill.offsetLeft + (activePill.offsetWidth / 2);
      const maxScroll = Math.max(0, strip.scrollWidth - strip.clientWidth);
      const targetLeft = Math.max(0, Math.min(maxScroll, pillCenter - (strip.clientWidth / 2)));

      const docMotion = document.documentElement && document.documentElement.getAttribute('data-motion');
      const reduced = docMotion === 'reduced' || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches && docMotion !== 'full');

      const move = () => {
        if (typeof strip.scrollTo === 'function') {
          strip.scrollTo({ left: targetLeft, behavior: reduced ? 'auto' : 'smooth' });
        } else {
          strip.scrollLeft = targetLeft;
        }
        if (reduced) runner.lastStripScrollLeft = targetLeft;
      };
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(move);
      else move();
    }

    /* ---------- RUNNER RENDERER (PRACTICE / LEARN / EXAM) ---------- */
    function renderRunner() {
      const root = document.getElementById('view-law');
      if (!root || !runner) return;
      if (runner.mode === 'exam' && runner.examSubmitted) {
        root.innerHTML = renderExamReport();
        return;
      }

      const prevStrip = document.getElementById('law-q-strip');
      if (prevStrip && runner.lastCenteredIdx >= 0) {
        runner.lastStripScrollLeft = prevStrip.scrollLeft;
      }

      const item = runner.items[runner.idx];
      const q = item.q;
      const k = qKey(item.paperId, q.id);
      const isStar = normFlagVal(lawProgress.starred[k]);
      const inQueue = !!lawProgress.queue[k];
      const draft = getDraft();
      const res = runner.results[runner.idx];

      const modeBadges = {
        practice: '<span class="pill pill-blue">✍️ Guided Practice</span>',
        learn: '<span class="pill pill-amber">📖 Learn Mode (Direct Answers)</span>',
        exam: '<span class="pill pill-red">⏱ Timed Exam</span>'
      };

      const leftSec = Math.max(0, runner.durationSec - runner.elapsedSec);
      const headerHtml = `
        <div class="runner-header mb-3">
          <div class="runner-head-top">
            <button type="button" class="btn btn-sm btn-ghost" onclick="LawStudio.exitRunner()">← P2 Hub</button>
            ${modeBadges[runner.mode]}
            <strong class="runner-title-text">${escHtml(runner.title)}</strong>
          </div>
          <div class="runner-head-tools">
            ${runner.mode === 'exam' ? `<span class="timer-chip ${leftSec < 300 ? 'pace-over' : 'pace-ok'}" id="law-exam-timer">⏱ ${fmtHMS(leftSec)}</span>` : `
              <button type="button" class="btn btn-sm ${runner.mode === 'practice' ? 'btn-primary' : 'btn-ghost'}" onclick="LawStudio.switchModeInRunner('practice')">✍️ Practice</button>
              <button type="button" class="btn btn-sm ${runner.mode === 'learn' ? 'btn-amber' : 'btn-ghost'}" onclick="LawStudio.switchModeInRunner('learn')">📖 Direct Answers</button>
            `}
            <button type="button" class="btn btn-sm btn-ghost" onclick="LawStudio.openAiKeyModal()" title="Gemini AI Key (Device-local)">${getGeminiKey() ? '✨ AI Ready' : '✨ AI Key'}</button>
          </div>
          <div class="runner-head-actions">
            ${runner.mode === 'exam' ? `<button type="button" class="btn btn-sm btn-exam" onclick="LawStudio.submitExam()">Submit Exam</button>` : `<span class="muted" style="font-size:12.5px;font-variant-numeric:tabular-nums;">${runner.idx + 1} / ${runner.items.length}</span>`}
          </div>
        </div>`;

      // Question Palette strip with pinned far-left Prev & far-right Next buttons
      const palHtml = `<div class="law-q-strip-bar mb-3" role="navigation" aria-label="Question selector">
        <button type="button" class="law-q-nav-btn" ${runner.idx <= 0 ? 'disabled' : ''} onclick="LawStudio.prev()" aria-label="Previous question" title="Previous question">‹</button>
        <div class="law-q-strip" id="law-q-strip">
          ${runner.items.map((it, i) => {
            const r = runner.results[i];
            const dr = runner.drafts[i];
            const hasDraft = dr && (dr.sections || dr.provision || dr.reason || dr.verdict);
            let cls = 'law-q-pill';
            if (i === runner.idx) cls += ' current';
            else if (r && r.pct >= 75 && !(r.sections.wrong || []).length) cls += ' ok';
            else if (r) cls += ' warn';
            else if (hasDraft) cls += ' drafted';
            return `<button type="button" class="${cls}" onclick="LawStudio.jumpIdx(${i})">${escHtml(it.q.id)}</button>`;
          }).join('')}
        </div>
        <button type="button" class="law-q-nav-btn" ${runner.idx >= runner.items.length - 1 ? 'disabled' : ''} onclick="LawStudio.next()" aria-label="Next question" title="Next question">›</button>
      </div>`;

      // Question Card Header + Unified Full Question Block
      const qPromptHtml = `
        <div class="q-card mb-3">
          <div class="flex-between mb-2">
            <div class="flex" style="gap:6px;">
              <span class="pill pill-purple">Q${escHtml(q.id)} · ${q.marks} Mark${q.marks === 1 ? '' : 's'}</span>
              <span class="pill">${escHtml(q.act.replace(/^Ch \d+:\s*/, '').replace(/^The\s+/, ''))}</span>
              <span class="pill">${escHtml(q.type)}</span>
              ${q.isOr ? '<span class="pill pill-amber">OR Choice</span>' : ''}
            </div>
            <div class="flex" style="gap:5px;">
              <button type="button" class="btn btn-sm btn-ghost" onclick="LawStudio.toggleStarCurrent()">${isStar ? '★ Starred' : '☆ Star'}</button>
              <button type="button" class="btn btn-sm btn-ghost" onclick="LawStudio.toggleQueueManual()">${inQueue ? '🎯 In Queue' : '+ Queue'}</button>
              ${runner.mode === 'practice' && q.hint ? `<button type="button" class="btn btn-sm btn-ghost" onclick="LawStudio.toggleHint()">💡 Hint</button>` : ''}
            </div>
          </div>
          ${renderFullQuestionBoxHtml(item, q)}
          ${runner.hintShown[runner.idx] && runner.mode === 'practice' ? `<div class="hint-box mt-2"><strong>💡 Hint:</strong> ${escHtml(q.hint)}</div>` : ''}
        </div>`;

      let mainStageHtml = '';
      if (runner.mode === 'learn') {
        mainStageHtml = renderLearnModeCard(q, item, k);
      } else if (runner.mode === 'exam') {
        mainStageHtml = renderStageInputs(q, draft, true);
      } else {
        // Guided Practice Mode: 3-stage inputs + auto-correction + full 3-topic answer after check
        mainStageHtml = `
          ${renderPracticeStepper(q, !!res)}
          ${renderStageInputs(q, draft, false)}
          ${res ? `<div id="law-result-anchor">${renderCorrectionAndFullAnswer(q, draft, res)}</div>` : ''}
        `;
      }

      const footerHtml = `
        <div class="q-footer-nav mt-3">
          <button type="button" class="btn" ${runner.idx === 0 ? 'disabled' : ''} onclick="LawStudio.prev()">← Previous</button>
          <span class="muted" style="font-size:12px;">${runner.mode === 'learn' ? 'Direct Study Mode — zero typing' : runner.mode === 'exam' ? 'Answers hidden until Submit' : 'Topic 1 → Topic 2 → Topic 3 ICAI format'}</span>
          <div class="flex">
            ${runner.mode === 'practice' && !res ? `<button type="button" class="btn btn-success" onclick="LawStudio.checkCurrentAnswer()">✓ Check Answer &amp; Learn</button>` : ''}
            <button type="button" class="btn btn-primary" ${runner.idx >= runner.items.length - 1 ? 'disabled' : ''} onclick="LawStudio.next()">Next →</button>
          </div>
        </div>`;

      root.innerHTML = `${headerHtml}${palHtml}${qPromptHtml}${mainStageHtml}${footerHtml}`;
      syncQuestionStripScroll(false);
    }

    function renderPracticeStepper(q, hasResult) {
      const steps = [
        { n: 1, title: 'Provisions & Sections' },
        { n: 2, title: 'Why It Applies' },
        { n: 3, title: 'Final Verdict' }
      ];
      return `
        <div class="law-stepper mb-3">
          ${steps.map(s => `
            <button type="button" class="law-step-btn ${runner.stage === s.n ? 'active' : ''} ${runner.stage > s.n || hasResult ? 'done' : ''}" onclick="LawStudio.setStage(${s.n})">
              <span class="law-step-num">${runner.stage > s.n || hasResult ? '✓' : s.n}</span>
              <span>${s.title}</span>
            </button>`).join('')}
          <button type="button" class="btn btn-sm btn-ghost" onclick="LawStudio.toggleAllStages()" title="View all 3 stages together">${runner.showAllStages ? 'Step View' : 'Show All 3'}</button>
        </div>`;
    }

    function renderStageInputs(q, draft, isExam) {
      const allOpen = isExam || runner.showAllStages || runner.stage === 4;
      const show1 = allOpen || runner.stage === 1;
      const show2 = allOpen || runner.stage === 2;
      const show3 = allOpen || runner.stage === 3;
      const s1Check = !isExam ? runner.stage1Checked[runner.idx] : null;
      const needsSec = (q.sections || []).length > 0;

      const stage1 = show1 ? `
        <div class="law-stage-card mb-3">
          <div class="flex-between mb-2">
            <div><span class="pill pill-purple">Stage 1</span> <strong style="font-size:15px;">Provisions &amp; Section(s) Used</strong></div>
            ${!isExam ? `<button type="button" class="btn btn-sm btn-ghost" onclick="LawStudio.checkStage1Now()">Check Section Now</button>` : ''}
          </div>
          <div class="mb-2">
            <label class="field-label">${needsSec ? 'Act / Section Number(s) — e.g. 202, 69(2), 16(1)' : 'Section Number (optional — pure theory Q)'}</label>
            <input type="text" id="law-inp-sections" value="${escHtml(draft.sections)}" placeholder="${needsSec ? 'Type section numbers (e.g. 157, 160, 161)...' : 'No section required for this theory Q'}" oninput="LawStudio.updateDraftField('sections', this.value)" autocomplete="off" />
            <div class="flex mt-1" id="law-live-sec-chips" style="gap:5px;min-height:22px;">${renderLiveSecChips(draft.sections)}</div>
          </div>
          ${s1Check ? renderSectionFeedbackBox(q, s1Check) : ''}
          <div>
            <label class="field-label">Provision / Legal Rule (in your words or statutory lines)</label>
            <textarea id="law-inp-provision" rows="3" placeholder="State the legal rule or statutory provision under ${escHtml(q.act.replace(/^Ch \d+:\s*/, ''))}..." oninput="LawStudio.updateDraftField('provision', this.value)">${escHtml(draft.provision)}</textarea>
          </div>
          ${!allOpen ? `<div class="flex mt-2" style="justify-content:flex-end;"><button type="button" class="btn btn-sm btn-primary" onclick="LawStudio.setStage(2)">Next: Why It Applies →</button></div>` : ''}
        </div>` : '';

      const stage2 = show2 ? `
        <div class="law-stage-card mb-3">
          <div class="flex-between mb-2">
            <div><span class="pill pill-blue">Stage 2</span> <strong style="font-size:15px;">Explanation — Why These Provisions Apply</strong></div>
            <span class="muted" id="law-reason-meter" style="font-size:12px;">${escHtml(getReasonMeterText(q, draft.reason))}</span>
          </div>
          <textarea id="law-inp-reason" rows="3" placeholder="Link the provision to the exact names, dates, amounts &amp; facts in this case..." oninput="LawStudio.updateDraftField('reason', this.value)">${escHtml(draft.reason)}</textarea>
          ${!allOpen ? `<div class="flex-between mt-2"><button type="button" class="btn btn-sm btn-ghost" onclick="LawStudio.setStage(1)">← Provisions</button><button type="button" class="btn btn-sm btn-primary" onclick="LawStudio.setStage(3)">Next: Final Verdict →</button></div>` : ''}
        </div>` : '';

      const stage3 = show3 ? `
        <div class="law-stage-card mb-3">
          <div class="flex-between mb-2">
            <div><span class="pill pill-green">Stage 3</span> <strong style="font-size:15px;">Final Verdict / Conclusion</strong></div>
            <span class="muted" style="font-size:11.6px;">Start with "In the light of the above provisions…"</span>
          </div>
          <div style="font-size:13.6px;font-weight:650;margin-bottom:8px;">${escHtml(q.verdictPrompt || 'State your final verdict:')}</div>
          ${(q.verdictOptions || []).length && !isExam ? `<div class="flex mb-2" style="gap:6px;">
            ${q.verdictOptions.map(opt => `<button type="button" class="law-verdict-chip ${draft.verdict.includes(opt) ? 'active' : ''}" data-val="${escHtml(opt)}" onclick="LawStudio.pickVerdictChip(${JSON.stringify(opt).replace(/"/g, '&quot;')})">${escHtml(opt)}</button>`).join('')}
          </div>` : ''}
          <textarea id="law-inp-verdict" rows="2" placeholder="In the light of the above provisions, ..." oninput="LawStudio.updateDraftField('verdict', this.value)">${escHtml(draft.verdict)}</textarea>
          ${!isExam ? `<div class="flex-between mt-2">
            ${!allOpen ? `<button type="button" class="btn btn-sm btn-ghost" onclick="LawStudio.setStage(2)">← Explanation</button>` : '<span></span>'}
            <button type="button" class="btn btn-success" onclick="LawStudio.checkCurrentAnswer()">✓ Check Answer &amp; Reveal Full ICAI Answer</button>
          </div>` : ''}
        </div>` : '';

      return stage1 + stage2 + stage3;
    }

    function renderSectionFeedbackBox(q, secEval) {
      const lines = [];
      if (secEval.status === 'not_required') {
        return `<div class="law-check-note ok mb-2">✓ ${escHtml(secEval.note)}</div>`;
      }
      if (secEval.matched.length) {
        lines.push(`<div class="law-check-note ok">✓ <strong>Right Section(s):</strong> ${secEval.matched.map(s => `<span class="law-sec-chip ok">${escHtml(formatSecBadge(s))}</span>`).join(' ')}</div>`);
      }
      if (secEval.matchedAlt.length) {
        lines.push(`<div class="law-check-note ok">✓ <strong>Accepted (ICAI Alternate Answer):</strong> ${secEval.matchedAlt.map(s => `<span class="law-sec-chip ok">${escHtml(formatSecBadge(s))}</span>`).join(' ')}</div>`);
      }
      secEval.partial.forEach(p => {
        lines.push(`<div class="law-check-note warn">⚠ <strong>Almost right (${escHtml(formatSecBadge(p.typed))}):</strong> ${escHtml(p.reason)}</div>`);
      });
      secEval.wrong.forEach(w => {
        lines.push(`<div class="law-check-note bad">✗ <strong>Wrong section ${escHtml(formatSecBadge(w.typed))}:</strong> ${escHtml(w.reason)}</div>`);
      });
      if (secEval.missing.length && !secEval.usedAlternateOnly) {
        lines.push(`<div class="law-check-note warn">⚠ <strong>Missing expected section(s):</strong> ${secEval.missing.map(s => {
          const d = lookupSectionMeaning(q.act, s);
          return `<div class="mt-1"><span class="law-sec-chip missing">${escHtml(formatSecBadge(s))}</span> ${d ? `<span style="font-size:12.4px;">${escHtml(d)}</span>` : ''}</div>`;
        }).join('')}</div>`);
      }
      if (!secEval.typed.length && secEval.missing.length) {
        lines.push(`<div class="law-check-note bad">✗ <strong>No section entered!</strong> Tip: always cite ${escHtml((q.sections || []).join(', '))} for full ICAI marks.</div>`);
      }
      return `<div class="mb-2" style="display:flex;flex-direction:column;gap:6px;">${lines.join('')}</div>`;
    }

    function renderComparisonTableHtml(q, interactive = true) {
      const tbl = q.comparisonTable;
      if (!tbl || !Array.isArray(tbl.rows) || !tbl.rows.length) return '';
      const allOpen = !!runner.learnShowTableAll[runner.idx];
      return `
        <div class="card mt-3" style="padding:14px;">
          <div class="flex-between mb-2">
            <strong style="font-size:14px;">📊 ${escHtml(tbl.caption || 'Comparison Table')}</strong>
            ${interactive ? `<button type="button" class="btn btn-sm btn-ghost" onclick="LawStudio.revealAllTableCells()">${allOpen ? 'Hide Cells' : 'Reveal All'}</button>` : ''}
          </div>
          <div class="q-table-wrap">
            <table class="styled-table">
              <thead><tr>${(tbl.headers || []).map(h => `<th>${escHtml(h)}</th>`).join('')}</tr></thead>
              <tbody>
                ${tbl.rows.map((row, ri) => `<tr>
                  ${row.map((cell, ci) => {
                    if (ci === 0 || !interactive || allOpen || runner.tableRevealed[`${runner.idx}::${ri}::${ci}`]) {
                      return `<td>${ci === 0 ? `<strong>${escHtml(cell)}</strong>` : escHtml(cell)}</td>`;
                    }
                    return `<td><button type="button" class="law-reveal-cell" onclick="LawStudio.revealTableCell(${ri}, ${ci})">Tap to reveal</button></td>`;
                  }).join('')}
                </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>`;
    }

    function renderThreeTopicAnswer(q, isAlternate = false) {
      const ans = isAlternate && q.alternateAnswer ? q.alternateAnswer : q.modelAnswer;
      const secs = (isAlternate && q.alternateAnswer ? q.alternateAnswer.sections : q.sections) || [];
      const matchingSecNotes = secs.map(s => ({ sec: s, note: getSectionNote(q.act, s) })).filter(x => x.note);
      const actNote = getActNote(q.act);
      return `
        <div class="law-3topic">
          <div class="law-topic topic-1">
            <div class="law-topic-head">
              <span class="law-topic-num">1</span>
              <strong>Provisions Used</strong>
              <div class="flex" style="gap:5px;margin-left:auto;">
                ${secs.length ? secs.map(s => `<span class="law-sec-chip ok">${escHtml(formatSecBadge(s))}</span>`).join('') : '<span class="pill">General / Constitution</span>'}
              </div>
            </div>
            <div class="law-topic-body">${escHtml(ans.provision || '')}</div>
            ${q.syllabusNote && !isAlternate ? `<div class="law-sec-note mt-2" style="background:var(--accent-dim);border-color:var(--accent-glow);">📘 <strong>Latest ICAI Syllabus:</strong> ${escHtml(q.syllabusNote)}</div>` : ''}
            ${q.sectionNote && !isAlternate ? `<div class="law-sec-note mt-2">ℹ️ <strong>Section Note:</strong> ${escHtml(q.sectionNote)}</div>` : ''}
            ${matchingSecNotes.length ? `<div class="note-snippet mt-2" style="cursor:default;">${matchingSecNotes.map(x => `<div>📝 <strong>Your ${escHtml(formatSecBadge(x.sec))} note:</strong> ${escHtml(x.note)}</div>`).join('')}</div>` : ''}
            ${!matchingSecNotes.length && actNote ? `<div class="note-snippet mt-2" style="cursor:default;">📝 <strong>Your ${escHtml(shortActLabel(q.act))} note:</strong> ${escHtml(actNote)}</div>` : ''}
          </div>

          <div class="law-topic topic-2">
            <div class="law-topic-head">
              <span class="law-topic-num">2</span>
              <strong>Explanation — Why It Applies Here</strong>
            </div>
            <div class="law-topic-body">${escHtml(ans.explanation || '')}</div>
          </div>

          <div class="law-topic topic-3">
            <div class="law-topic-head">
              <span class="law-topic-num">3</span>
              <strong>Final Conclusion</strong>
            </div>
            <div class="law-topic-body" style="font-weight:600;color:var(--text-0);">${escHtml(ans.conclusion || '')}</div>
          </div>
        </div>`;
    }

    function renderLearnModeCard(q, item, k) {
      const isMastered = normFlagVal(lawProgress.mastered[k]);
      const showAlt = !!runner.altShown[runner.idx];
      return `
        <div class="card" style="border-color:rgba(245,158,11,0.4);">
          <div class="flex-between mb-3">
            <div class="flex" style="gap:6px;">
              <span class="pill pill-amber">📖 ICAI 3-Topic Model Answer</span>
              ${isMastered ? '<span class="pill pill-green">✓ Mastered</span>' : ''}
            </div>
            <div class="flex" style="gap:6px;">
              ${q.alternateAnswer ? `<button type="button" class="btn btn-sm btn-purple" onclick="LawStudio.toggleAltAnswer()">${showAlt ? 'Show Main Answer' : 'View Alternate Answer'}</button>` : ''}
              <button type="button" class="btn btn-sm btn-ghost" onclick="LawStudio.switchModeInRunner('practice')">✍️ Practice Typing This</button>
            </div>
          </div>
          ${showAlt && q.alternateAnswer ? `<div class="pill pill-purple mb-2">${escHtml(q.alternateAnswer.label)}</div>` : ''}
          ${renderThreeTopicAnswer(q, showAlt)}
          ${renderComparisonTableHtml(q, true)}
          ${(q.keywords || []).length ? `<div class="mt-3">
            <div class="muted" style="font-size:11.4px;font-weight:700;margin-bottom:5px;">MUST-WRITE EXAM KEYWORDS:</div>
            <div class="flex" style="gap:5px;">${q.keywords.map(kw => `<span class="law-kw-chip">${escHtml(kw)}</span>`).join('')}</div>
          </div>` : ''}
          <div class="flex-between mt-3" style="padding-top:12px;border-top:1px solid var(--border);">
            <button type="button" class="btn btn-amber" onclick="LawStudio.gradeLearnItem(false)">↻ Review Again Tomorrow</button>
            <button type="button" class="btn btn-success" onclick="LawStudio.gradeLearnItem(true)">✓ Know This — Next →</button>
          </div>
        </div>`;
    }

    function renderCorrectionAndFullAnswer(q, draft, res) {
      const showAlt = !!runner.altShown[runner.idx];
      const aiRes = runner.aiResults[runner.idx];
      const aiLoading = !!runner.aiLoading[runner.idx];
      const aiErr = runner.aiErrors[runner.idx];
      const tone = res.pct >= 75 && !res.sections.wrong.length ? 'var(--green)' : res.pct >= 45 ? 'var(--amber)' : 'var(--red)';

      return `
        <div class="card mb-3" style="border-color:${tone};">
          <div class="flex-between mb-3">
            <div class="flex" style="gap:8px;">
              <div class="law-score-pill" style="background:${res.pct >= 75 ? 'var(--green-dim)' : res.pct >= 45 ? 'var(--amber-dim)' : 'var(--red-dim)'};color:${tone};">
                ${res.estMarks} / ${res.outOf}M (${res.pct}%)
              </div>
              <div>
                <strong style="font-size:15px;">${res.needsQueue ? 'Auto-Correction Ready — Saved for 24h Review' : 'Strong Answer!'}</strong>
                <div class="muted" style="font-size:12.2px;">Verdict: ${res.verdictOk ? '✓ Correct' : '✗ Check conclusion'} · Keywords: ${res.hitKeywords.length}/${(q.keywords || []).length}</div>
              </div>
            </div>
            <div class="flex" style="gap:6px;">
              <button type="button" class="btn btn-sm btn-ghost" onclick="LawStudio.retryCurrent()">↻ Retry</button>
              <button type="button" class="btn btn-sm btn-purple" onclick="LawStudio.checkWithGeminiAI()" ${aiLoading ? 'disabled' : ''}>${aiLoading ? '⏳ Grading…' : '✨ Check with AI Examiner'}</button>
              <button type="button" class="btn btn-sm btn-ghost" onclick="LawStudio.copyReviewPrompt()">📋 Copy AI Prompt</button>
            </div>
          </div>

          <div class="mb-3">
            <div class="muted" style="font-size:11.5px;font-weight:700;margin-bottom:5px;">1. SECTION &amp; PROVISION AUTO-CORRECTION</div>
            ${renderSectionFeedbackBox(q, res.sections)}
            ${res.numericResults.length ? `<div class="flex mt-2" style="gap:6px;">
              ${res.numericResults.map(n => `<span class="pill ${n.hit ? 'pill-green' : 'pill-red'}">${n.hit ? '✓' : '✗'} ${escHtml(n.label)}</span>`).join('')}
            </div>` : ''}
          </div>

          ${(q.keywords || []).length ? `<div class="mb-3">
            <div class="muted" style="font-size:11.5px;font-weight:700;margin-bottom:5px;">2. MUST-WRITE KEYWORD CHECK (${res.hitKeywords.length} hit · ${res.missKeywords.length} missed)</div>
            <div class="flex" style="gap:5px;">
              ${res.hitKeywords.map(kw => `<span class="law-kw-chip hit">✓ ${escHtml(kw)}</span>`).join('')}
              ${res.missKeywords.map(kw => `<span class="law-kw-chip miss">+ ${escHtml(kw)}</span>`).join('')}
            </div>
          </div>` : ''}

          ${aiErr ? `<div class="law-check-note bad mb-3">⚠ <strong>AI Examiner:</strong> ${escHtml(aiErr)}</div>` : ''}
          ${aiRes ? renderAiFeedbackBox(aiRes) : ''}

          <div class="flex-between mb-2 mt-3" style="padding-top:12px;border-top:1px solid var(--border);">
            <strong style="font-size:15.5px;">Full Official 3-Topic ICAI Answer</strong>
            ${q.alternateAnswer ? `<button type="button" class="btn btn-sm btn-purple" onclick="LawStudio.toggleAltAnswer()">${showAlt ? 'Show Main Answer' : 'View Alternate Answer'}</button>` : ''}
          </div>
          ${showAlt && q.alternateAnswer ? `<div class="pill pill-purple mb-2">${escHtml(q.alternateAnswer.label)}</div>` : ''}
          ${renderThreeTopicAnswer(q, showAlt)}
          ${renderComparisonTableHtml(q, true)}

          <div class="mt-3 surface-row" style="font-size:12.6px;">
            <strong style="color:var(--text-0);">Your Submitted 3-Stage Draft</strong>
            <div class="grid-3 mt-2" style="gap:8px;">
              <div><span class="muted">Sections:</span> ${escHtml(draft.sections || '—')}<br/><span class="muted">Provision:</span> ${escHtml(draft.provision || '—')}</div>
              <div><span class="muted">Why It Applies:</span> ${escHtml(draft.reason || '—')}</div>
              <div><span class="muted">Conclusion:</span> ${escHtml(draft.verdict || '—')}</div>
            </div>
          </div>
        </div>`;
    }

    function renderAiFeedbackBox(ai) {
      const ca = ai.correctedAnswer || {};
      return `
        <div class="law-ai-box mb-3">
          <div class="flex-between mb-2">
            <div class="flex" style="gap:6px;">
              <span class="pill pill-purple">✨ Gemini AI Examiner</span>
              <span class="pill ${ai.verdictCorrect ? 'pill-green' : 'pill-red'}">${ai.estimatedMarks} / ${ai.outOf} Marks</span>
              <span class="pill">Sections: ${escHtml(ai.sectionStatus)}</span>
            </div>
            <span class="muted" style="font-size:11.6px;">Live grade</span>
          </div>
          <div class="mb-2" style="font-size:13.4px;"><strong>Section Check:</strong> ${escHtml(ai.sectionFeedback || '')}</div>
          <div class="grid-2 mb-2" style="gap:8px;">
            <div class="law-check-note ok"><strong>What You Got Right</strong><ul style="margin:4px 0 0 16px;padding:0;">${(ai.whatWasGood || []).map(x => `<li>${escHtml(x)}</li>`).join('') || '<li>Keep going!</li>'}</ul></div>
            <div class="law-check-note warn"><strong>Missing for Full Marks</strong><ul style="margin:4px 0 0 16px;padding:0;">${(ai.missingPoints || []).map(x => `<li>${escHtml(x)}</li>`).join('') || '<li>Nothing major missed!</li>'}</ul></div>
          </div>
          ${ai.syllabusUpdate ? `<div class="law-sec-note mb-2" style="background:var(--accent-dim);border-color:var(--accent-glow);">📘 <strong>Latest ICAI Syllabus Check:</strong> ${escHtml(ai.syllabusUpdate)}</div>` : ''}
          ${ai.examinerTip ? `<div class="law-sec-note mb-2">💡 <strong>Examiner Tip:</strong> ${escHtml(ai.examinerTip)}</div>` : ''}
          ${ca.provision ? `<details class="mt-1"><summary style="cursor:pointer;font-weight:700;font-size:13px;color:var(--purple);">View AI-Rewritten 3-Topic Answer</summary>
            <div class="mt-2" style="font-size:12.8px;line-height:1.5;">
              <div><strong>1. Provisions Used:</strong> ${escHtml(ca.provision)}</div>
              <div class="mt-1"><strong>2. Why It Applies:</strong> ${escHtml(ca.explanation || '')}</div>
              <div class="mt-1"><strong>3. Conclusion:</strong> ${escHtml(ca.conclusion || '')}</div>
            </div>
          </details>` : ''}
        </div>`;
    }

    function renderExamReport() {
      let earned = 0, total = 0;
      const byAct = {};
      const rows = runner.items.map((it, i) => {
        const res = runner.results[i] || evaluateLawAnswer(it.q, runner.drafts[i] || {});
        if (!it.q.isOr) { earned += res.estMarks; total += Number(it.q.marks || 0); }
        if (!byAct[it.q.act]) byAct[it.q.act] = { earned: 0, total: 0 };
        if (!it.q.isOr) { byAct[it.q.act].earned += res.estMarks; byAct[it.q.act].total += Number(it.q.marks || 0); }
        return { it, i, res };
      });
      const pct = total ? Math.round((earned / total) * 100) : 0;

      return `
        <div class="card mb-3">
          <div class="flex-between mb-3">
            <div>
              <span class="pill pill-purple">⏱ P2 Exam Report Card</span>
              <h2 style="margin:4px 0 0 0;font-size:22px;">Estimated Score: ${Math.round(earned * 2) / 2} / ${total} (${pct}%)</h2>
              <div class="muted" style="font-size:12.8px;">Time taken: ${fmtHMS(runner.elapsedSec)} · Offline rule-based grading (open any question to run Gemini AI Examiner too!)</div>
            </div>
            <div class="flex">
              <button class="btn btn-amber btn-sm" onclick="LawStudio.switchModeInRunner('learn')">📖 Review in Learn Mode</button>
              <button class="btn btn-primary btn-sm" onclick="LawStudio.exitRunner()">Back to P2 Hub</button>
            </div>
          </div>
          <div class="grid-3 mb-3">
            ${Object.entries(byAct).map(([act, st]) => {
              const ap = st.total ? Math.round((st.earned / st.total) * 100) : 0;
              return `<div class="surface-row"><strong>${escHtml(act.replace(/^Ch \d+:\s*/, ''))}</strong><div style="font-size:18px;font-weight:800;color:${ap >= 60 ? 'var(--green)' : 'var(--amber)'};">${Math.round(st.earned * 2) / 2}/${st.total} (${ap}%)</div></div>`;
            }).join('')}
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${rows.map(({ it, i, res }) => `
              <div class="surface-row flex-between">
                <div style="flex:1 1 240px;min-width:0;">
                  <div class="flex" style="gap:6px;">
                    <span class="pill pill-purple">Q${escHtml(it.q.id)}</span>
                    <span class="pill ${res.pct >= 70 ? 'pill-green' : 'pill-amber'}">${res.estMarks}/${res.outOf}M</span>
                    ${res.sections.wrong.length ? `<span class="pill pill-red">✗ Wrong sec: ${escHtml(res.sections.wrong.map(w => formatSecBadge(w.typed)).join(', '))}</span>` : ''}
                  </div>
                  <div class="muted" style="font-size:12.5px;margin-top:3px;">${escHtml(it.q.question.slice(0, 120))}…</div>
                </div>
                <button class="btn btn-sm btn-primary" onclick="LawStudio.openExamItemReview(${i})">Inspect &amp; AI Check →</button>
              </div>`).join('')}
          </div>
        </div>`;
    }

    function openExamItemReview(i) {
      if (!runner) return;
      runner.mode = 'practice';
      runner.examSubmitted = false;
      runner.idx = i;
      runner.stage = 4;
      renderRunner();
    }

    function getQuickSearchItems(query, limit = 6) {
      const qLow = String(query || '').trim().toLowerCase();
      if (!qLow) return [];
      const hits = [];
      Object.entries(SECTION_DICT).forEach(([act, map]) => {
        Object.entries(map).forEach(([sec, desc]) => {
          if (hits.length >= limit) return;
          if (`sec ${sec} section ${sec} ${desc} ${act}`.toLowerCase().includes(qLow)) {
            hits.push({ act, sec, desc });
          }
        });
      });
      return hits;
    }

    return {
      load, renderView, renderReferenceHost, setRefMode, switchTab, exitRunner,
      launchPaper, launchAct, launchType, launchQueue, launchSingleQuestion,
      openActSections, updateSectionFilter, setSectionTab, setSectionMode,
      loadMoreSections, clearSectionFilters, toggleStarSection, toggleStarSectionBtn,
      getSectionNote, setSectionNote, getActNote, setActNote, getAllNotes,
      openSectionNoteModal, openActNoteModal, openSectionNoteBtn, openActNoteBtn,
      saveNoteFromModal, clearNoteFromModal,
      openActCards, setCardsConfig, startActCardsSession, retryMissedActCards,
      flipActCard, gradeActCard, answerActQuiz, nextActCard,
      toggleStarCurrentCard, noteCurrentCard,
      isCardsActive: () => refMode === 'cards' && !!cardsSession && !cardsSession.done,
      getRefMode: () => refMode,
      getSubTab: () => subTab,
      isRunnerActive: () => !!runner,
      getCardsMode: () => cardsMode,
      switchModeInRunner, setStage, toggleAllStages, checkStage1Now, toggleHint,
      updateDraftField, pickVerdictChip, checkCurrentAnswer, retryCurrent,
      gradeLearnItem, toggleStarCurrent, toggleQueueManual, toggleAltAnswer,
      revealTableCell, revealAllTableCells,
      prev, next, jumpIdx, submitExam, openExamItemReview,
      toggleFullQuestion, jumpToSibling,
      checkWithGeminiAI, copyReviewPrompt, copyLawBuilderPrompt,
      openAiKeyModal, saveGeminiKeyUI, clearGeminiKeyUI, testGeminiKeyUI,
      handleImportFile, commitImportedLawPaper,
      getProgress, mergeProgressFromRemote, setMergedProgress, getCounts, getQuickSearchItems,
      getAllPapers,
      // Expose pure engines for automated tests
      _test: {
        parseSectionsFromText, evaluateSectionsOnly, evaluateLawAnswer, buildGeminiRequestPayload,
        extractInteractionJsonText, lookupSectionMeaning, getGeminiKey, SECTION_DICT, formatSecBadge,
        isSecStarred, countStarredSections, shortActLabel, isUpdatedProvision,
        getSectionNote, setSectionNote, getActNote, setActNote, buildActCardsPool, makeActQuizChoices,
        getCardsSession: () => cardsSession, countNotedSections, countNotedActs,
        resolveFullQuestionContext, splitSentencesSafe, getBaseQuestionGroup
      }
    };
  }

  window.createLawStudio = createLawStudio;
})();
