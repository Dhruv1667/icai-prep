/* ICAI PrepStudio v7.0 — Dedicated Paper 2: Business Laws Studio
 * Features:
 * - Completely isolated from Paper 3 & Paper 4 libraries, mocks, and Economics Glossary
 * - 3-Stage Guided Practice (Provisions & Sections -> Why It Applies -> Final Verdict)
 * - Instant Offline Rule-Based Auto-Correction (wrong-section explainer + alt answers + keywords + numbers)
 * - Learn / Study Mode (direct 3-topic ICAI answers shown immediately, zero typing)
 * - Timed Exam Simulation Mode (hides answers until submit, full report card)
 * - BYO-Key Gemini Interactions API Examiner (v1beta/interactions, gemini-4-hydrogen / gemini-3.5-flash-lite)
 *   Key stays in device localStorage — excluded from Cloud Sync (included in local Backup .json only if checked).
 * - Zero-key 1-tap Copy AI Review Prompt fallback
 * - 7-Act ICAI Weightage Roadmap, Full 6-Act Section Atlas (696 provisions), Personal Act & Section Notes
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

  function parseSectionsFromText(rawText, opts = {}) {
    const includeBare = opts.includeBare !== false;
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

    // Consume named Acts, Schedules, Rules (with optional sub-rules), and Explanation clauses first
    // so downstream bare-number scanning never splits out trailing digits like "1" from "Explanation 1".
    let workTxt = txt.replace(/hire[- ]?purchase\s+act(?:\s*,?\s*1972)?/gi, () => {
      push('Hire-purchase Act, 1972');
      return ' ';
    });
    workTxt = workTxt.replace(/\b(first|second|third|fourth|seventh)\s+schedule\b/gi, (_, ord) => {
      push(`${ord} Schedule`);
      return ' ';
    });
    workTxt = workTxt.replace(/\bschedule\s+([ivxlcdm]+|\d+)\b/gi, (_, num) => {
      push(`Schedule ${num}`);
      return ' ';
    });
    workTxt = workTxt.replace(/\bRule\s+(\d+[A-Za-z]?(?:\([0-9a-zA-Z]+\))*)/gi, (_, r) => {
      push('Rule ' + r);
      return ' ';
    });
    workTxt = workTxt.replace(
      /\b((?:sections?|secs?\.?|s\.)\s*)?(\d+[A-Za-z]?(?:\([0-9a-zA-Z]+\))*)\s+Explanation\s+(\d+)\b((?:\s*(?:,|&|\band\b|\/)\s*\d+[A-Za-z]?(?:\([0-9a-zA-Z]+\))*\s+Explanation\s+\d+\b)*)(\s*(?:,|&|\band\b|\/)\s*(?=\d+[A-Za-z]?(?:\([0-9a-zA-Z]+\))*(?!\s*(?:lakhs?|crores?|cr\.?|days?|months?|years?|yrs?|%))|\([0-9a-zA-Z]+\)))?/gi,
      (m, prefix, sec, expN, moreExps, tailSep, offset, str) => {
        push(`${sec} Explanation ${expN}`);
        if (moreExps) {
          for (const em of moreExps.matchAll(/(\d+[A-Za-z]?(?:\([0-9a-zA-Z]+\))*)\s+Explanation\s+(\d+)\b/gi)) {
            push(`${em[1]} Explanation ${em[2]}`);
          }
        }
        if (prefix && tailSep) {
          const after = str.slice(offset + m.length);
          if (after.startsWith('(')) return `Sec ${sec}`;
          return 'Sec ';
        }
        return ' ';
      }
    );

    const expandShorthand = (baseRef, subTok) => {
      const baseNum = (String(baseRef || '').match(/^(\d+[A-Za-z]?)/) || [])[1] || '';
      if (!baseNum) return '';
      const parentGroups = String(baseRef).slice(baseNum.length).match(/\([0-9a-zA-Z]+\)/g) || [];
      const subGroups = String(subTok).match(/\([0-9a-zA-Z]+\)/g) || [];
      const keepCount = Math.max(0, parentGroups.length - subGroups.length);
      return baseNum + parentGroups.slice(0, keepCount).join('') + subTok;
    };

    const pushSecChunk = (chunk) => {
      const pieces = String(chunk || '').split(/(\s*(?:,|&|\band\b|\/|\bto\b|[-–—])\s*)/i);
      let lastFull = '';
      for (let i = 0; i < pieces.length; i += 2) {
        const rawPart = (pieces[i] || '').trim();
        const sep = i > 0 ? (pieces[i - 1] || '') : '';
        if (!rawPart) continue;
        let resolved = '';
        if (rawPart.startsWith('(')) {
          if (lastFull) resolved = expandShorthand(lastFull, rawPart);
        } else {
          const m = rawPart.match(/^(\d+[A-Za-z]?(?:\([0-9a-zA-Z]+\))*)/);
          if (m) resolved = m[1];
        }
        if (!resolved) continue;
        const isRange = /^\s*(?:\bto\b|[-–—])\s*$/i.test(sep);
        if (isRange && /^\d+$/.test(lastFull) && /^\d+$/.test(resolved)) {
          const start = Number(lastFull);
          const end = Number(resolved);
          if (end > start && (end - start) <= 25) {
            for (let n = start + 1; n <= end; n++) push(String(n));
            lastFull = resolved;
            continue;
          }
        }
        push(resolved);
        lastFull = resolved;
      }
    };

    // Explicit section references: Sec 202, Section 16(1), s. 69(2), secs 157, 160 & 161, Sec 16(1), (2), Sec 157-161, Sec 157 to 161
    const secTokPat = '(?:[0-9]+[A-Za-z]?(?:\\([0-9a-zA-Z]+\\))*|\\([0-9a-zA-Z]+\\)(?:\\([0-9a-zA-Z]+\\))*)';
    const secBlockRe = new RegExp(`\\b(?:sections?|secs?\\.?|s\\.)\\s*([0-9]+[A-Za-z]?(?:\\([0-9a-zA-Z]+\\))*(?:\\s*(?:,|&|\\band\\b|/|\\bto\\b|[-–—])\\s*${secTokPat})*)`, 'gi');
    const withoutExplicit = workTxt.replace(secBlockRe, (full, chunk) => {
      pushSecChunk(chunk);
      return ' ';
    });

    if (!includeBare) return found;

    // Bare tokens (useful in dedicated Section # box: "202", "157, 160, 161", "69(2)", "16(1), (2)", "157-161", "2(1)(e)", "75A")
    // Strip currency amounts and quantities like "10 Cr", "Rs. 500", "INR 100", "120 days", "40 lakh"
    let stripped = withoutExplicit
      .replace(/\bRule\s+\d+[A-Za-z]?(?:\([0-9a-zA-Z]+\))*/gi, ' ')
      .replace(/(?:₹|\b(?:rs\.?|inr))\s*[\d,]+(?:\.\d+)?/gi, ' ')
      .replace(/\b[\d,]+(?:\.\d+)?\s*(?:lakhs?|crores?|cr\.?|days?|months?|years?|yrs?|kg|items?|%)\b/gi, ' ');
    const bareGroupRe = /(?:^|[\s,;/&])(\d{1,3}[A-Za-z]?(?:\([0-9a-zA-Z]+\))+(?:\s*(?:,|&|\band\b|\/)\s*(?:\([0-9a-zA-Z]+\))+)+|\d{1,3}\s*(?:\bto\b|[-–—])\s*\d{1,3})(?=$|[\s,;/&.;:])/gi;
    stripped = stripped.replace(bareGroupRe, (_, chunk) => {
      pushSecChunk(chunk);
      return ' ';
    });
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
    // Combine dedicated section input + any explicit references inside provision textarea
    const parsedDed = parseSectionsFromText(sectionInputText, { includeBare: true });
    const explicitInProv = parseSectionsFromText(provisionText, { includeBare: false });
    const typed = [];
    const seen = new Set();
    [...parsedDed, ...explicitInProv].forEach(s => {
      const k = s.toLowerCase();
      if (k && !seen.has(k)) { seen.add(k); typed.push(s); }
    });

    if (!expected.length && (!altExpected.length || !typed.length)) {
      const isCh1 = String(q.act || '').startsWith('Ch 1');
      const optNote = altExpected.length
        ? `No specific section number is required for this conceptual question (optional related section(s): ${altExpected.map(formatSecBadge).join(', ')}).`
        : (isCh1
          ? 'No specific section number is required for this Chapter 1 conceptual question.'
          : 'No specific section number is required for this conceptual question.');
      return {
        status: 'not_required',
        typed,
        matched: [],
        matchedAlt: [],
        partial: [],
        missing: [],
        wrong: [],
        score: 1,
        note: optNote
      };
    }

    const expLower = new Set(expected.map(x => x.toLowerCase()));
    const altLower = new Set(altExpected.map(x => x.toLowerCase()));
    const cwsMap = new Map();
    if (q.commonWrongSections && typeof q.commonWrongSections === 'object') {
      Object.entries(q.commonWrongSections).forEach(([k, v]) => {
        const nk = normalizeSecToken(k).toLowerCase();
        if (nk && !expLower.has(nk) && !altLower.has(nk)) {
          cwsMap.set(nk, v);
        }
      });
    }
    const expBases = new Map();
    expected.forEach(e => {
      const b = extractBaseSec(e);
      if (!expBases.has(b)) expBases.set(b, []);
      expBases.get(b).push(e);
    });
    const altBases = new Map();
    altExpected.forEach(e => {
      const b = extractBaseSec(e);
      if (!altBases.has(b)) altBases.set(b, []);
      altBases.get(b).push(e);
    });

    const matched = [], matchedAlt = [], partial = [], wrong = [];
    const matchedExpLower = new Set();
    const matchedLowerSet = new Set();
    const coveredExp = new Set();
    const coveredAlt = new Set();
    const remaining = [];

    // Pass 1: exact matches (main & alternate, taking priority over commonWrongSections) and exact commonWrongSections hits
    typed.forEach(t => {
      const tl = t.toLowerCase();
      if (expLower.has(tl)) {
        matched.push(t);
        matchedExpLower.add(tl);
        matchedLowerSet.add(tl);
        coveredExp.add(tl);
      } else if (altLower.has(tl)) {
        matchedAlt.push(t);
        matchedLowerSet.add(tl);
        coveredAlt.add(tl);
      } else if (cwsMap.has(tl)) {
        wrong.push({
          typed: t,
          reason: cwsMap.get(tl) || `${formatSecBadge(t)} is not the right section for this question.`
        });
      } else {
        remaining.push(t);
      }
    });

    const expHint = expected.length
      ? `expected ${expected.map(formatSecBadge).join(', ')}`
      : (altExpected.length
        ? `optional related section(s): ${altExpected.map(formatSecBadge).join(', ')}`
        : 'no specific section is required');

    // Pass 2: base partial matches (without letting bare parent sections mask missing siblings) and remaining wrong sections
    remaining.forEach(t => {
      const tb = extractBaseSec(t);
      if (expBases.has(tb)) {
        const group = expBases.get(tb);
        const uncovered = group.filter(e => !coveredExp.has(e.toLowerCase()));
        const isBare = !t.includes('(');
        const targets = isBare ? (uncovered.length ? uncovered : group) : [uncovered[0] || group[0]];
        const label = targets.map(formatSecBadge).join(', ');
        partial.push({
          typed: t,
          expected: targets[0],
          coveredKeys: targets.map(x => x.toLowerCase()),
          isAlt: false,
          reason: isBare
            ? `Close! Specify the exact sub-section${targets.length > 1 ? '(s)' : ''}: ${label} instead of just ${formatSecBadge(t)}.`
            : `Close! Main answer cites ${label} (you wrote ${formatSecBadge(t)}).`
        });
        if (!isBare) targets.forEach(x => coveredExp.add(x.toLowerCase()));
      } else if (altBases.has(tb)) {
        const group = altBases.get(tb);
        const uncovered = group.filter(e => !coveredAlt.has(e.toLowerCase()));
        const isBare = !t.includes('(');
        const targets = isBare ? (uncovered.length ? uncovered : group) : [uncovered[0] || group[0]];
        const label = targets.map(formatSecBadge).join(', ');
        partial.push({
          typed: t,
          expected: targets[0],
          coveredKeys: targets.map(x => x.toLowerCase()),
          isAlt: true,
          reason: `Close! Alternate answer cites ${label} (you wrote ${formatSecBadge(t)}).`
        });
        if (!isBare) targets.forEach(x => coveredAlt.add(x.toLowerCase()));
      } else {
        const customWrong = cwsMap.get(tb) || '';
        const dictMeaning = lookupSectionMeaning(q.act, t);
        wrong.push({
          typed: t,
          reason: customWrong || (dictMeaning
            ? `${formatSecBadge(t)} actually covers: ${dictMeaning}`
            : `${formatSecBadge(t)} does not match the ICAI answer for this question (${expHint}).`)
        });
      }
    });

    const missing = expected.filter(e => !coveredExp.has(e.toLowerCase()));
    const altAnsSecs = buildExpectedSet(q.alternateAnswer && q.alternateAnswer.sections);
    const matchedAltAnsFull = altAnsSecs.length > 0 && altAnsSecs.every(s => matchedLowerSet.has(s.toLowerCase()));
    const usedAlternateOnly = (matched.length === 0 && matchedAlt.length > 0 && wrong.length === 0 && partial.length === 0)
      || (matchedAltAnsFull && missing.length > 0 && wrong.length === 0 && partial.length === 0);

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
      const partialExpKeys = new Set();
      const partialAltKeys = new Set();
      partial.forEach(p => {
        const keys = p.coveredKeys || [String(p.expected || '').toLowerCase()];
        keys.forEach(k => {
          if (p.isAlt) partialAltKeys.add(k);
          else if (!matchedExpLower.has(k)) partialExpKeys.add(k);
        });
      });
      const altCredit = matchedAlt.length > 0
        ? (expected.length ? Math.min(expected.length, matchedAlt.length) * 0.9 : 1)
        : (matchedExpLower.size === 0
          ? (expected.length ? Math.min(expected.length, partialAltKeys.size) * 0.55 : (partialAltKeys.size ? 0.65 : 0))
          : 0);
      const hitFrac = Math.min(1, (matchedExpLower.size + altCredit + partialExpKeys.size * 0.65) / Math.max(1, expected.length));
      score = Math.max(0.2, Math.min(0.9, +(hitFrac - wrong.length * 0.15).toFixed(2)));
    }

    return { status, typed, matched, matchedAlt, partial, missing, wrong, usedAlternateOnly, score };
  }

  function normText(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9₹.,%\s()-]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function escapeRegExp(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function buildBoundaryRe(normPattern, allowInflection = true) {
    const esc = escapeRegExp(normPattern);
    const lead = /^[a-z0-9]/.test(normPattern) ? '(?:^|[^a-z0-9])' : '';
    let trail = '';
    if (/[a-z0-9%]$/.test(normPattern)) {
      if (/^[0-9.,]+$/.test(normPattern)) {
        trail = '(?=$|[^a-z0-9]|(?:l|cr)(?=$|[^a-z]))';
      } else if (allowInflection && /[a-z]$/.test(normPattern)) {
        const lastWord = (normPattern.match(/[a-z]+$/) || [''])[0];
        if (lastWord.length >= 5) {
          trail = '(?=$|[^a-z0-9]|(?:s|es|ed|d|ly)(?=$|[^a-z0-9]))';
        } else if (lastWord.length >= 4 || /^(?:day|yr|hr|min|lac)$/.test(lastWord)) {
          trail = '(?=$|[^a-z0-9]|(?:s|es|ed|d)(?=$|[^a-z0-9]))';
        } else {
          trail = '(?=$|[^a-z0-9])';
        }
      } else {
        trail = '(?=$|[^a-z0-9])';
      }
    }
    return new RegExp(`${lead}(${esc})${trail}`, 'gi');
  }

  function matchesNormPattern(haystackNorm, rawPattern, opts = {}) {
    const pNorm = normText(rawPattern);
    if (!pNorm || !haystackNorm) return false;
    const re = buildBoundaryRe(pNorm, !opts.checkNegation);
    const checkNeg = !!opts.checkNegation && !/^(?:no|not|never|non|neither|cannot|invalid|unlawful|void|disallow|disqualif|inexcus|illeg|unenforce|without)\b/i.test(pNorm);
    let m;
    while ((m = re.exec(haystackNorm)) !== null) {
      const matchStart = m.index + m[0].indexOf(m[1]);
      if (checkNeg) {
        const before = haystackNorm.slice(Math.max(0, matchStart - 48), matchStart);
        const clause = before.split(/[,;:.!?]/).pop() || '';
        if (/\b(?:not|no|never|neither|cannot|non|hardly)\s+(?:(?:be|is|are|was|were|held|party|going|to|have|the|deemed|considered|treated|found|made|become|becomes|ever|remain|remains|stay|legally|necessarily|always|even|really|fully|merely|only|at|all)\s+)*$/i.test(clause)) {
          continue;
        }
      }
      return true;
    }
    return false;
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
      if (matchesNormPattern(fullLower, kw)) hitKeywords.push(kw);
      else missKeywords.push(kw);
    });
    const kwRatio = keywords.length ? (hitKeywords.length / keywords.length) : 1;

    // Case-fact reasoning keywords (Stage 2)
    const rKeywords = Array.isArray(q.reasonKeywords) ? q.reasonKeywords : [];
    const hitReasonKw = [], missReasonKw = [];
    rKeywords.forEach(kw => {
      if (matchesNormPattern(reasonLower, kw)) hitReasonKw.push(kw);
      else missReasonKw.push(kw);
    });
    const reasonRatio = rKeywords.length ? (hitReasonKw.length / rKeywords.length) : (reasonText.trim().length > 20 ? 0.5 : 0);

    // Verdict check (Stage 3): exact chip check first (rejects distractor chips),
    // then word-boundary & negation-aware matching for free-text answers.
    let verdictOk = false;
    const verdictGroups = Array.isArray(q.verdictAnswers) ? q.verdictAnswers : [];
    const verdictOpts = Array.isArray(q.verdictOptions) ? q.verdictOptions : [];
    const strippedVerdictNorm = normText(verdictText.trim().replace(/^in the light of the above provisions[,:\s]+/i, '').replace(/\.+$/, ''));
    const matchedOptIdx = (verdictOpts.length >= 2 && strippedVerdictNorm)
      ? verdictOpts.findIndex(o => normText(String(o || '').trim().replace(/\.+$/, '')) === strippedVerdictNorm)
      : -1;
    if (!verdictGroups.length) {
      verdictOk = verdictText.trim().length >= 8;
    } else if (matchedOptIdx > 0) {
      verdictOk = false;
    } else if (verdictLower) {
      verdictOk = verdictGroups.some(group => {
        if (Array.isArray(group)) return group.some(p => matchesNormPattern(verdictLower, p, { checkNegation: true }));
        return matchesNormPattern(verdictLower, group, { checkNegation: true });
      });
    }

    // Numerical checks (e.g., Q3(c) co-sureties, 120 days, ₹100 set-off)
    const numericResults = (Array.isArray(q.numericChecks) ? q.numericChecks : []).map(nc => {
      const hit = (nc.patterns || []).some(p => matchesNormPattern(fullLower, p));
      return { label: nc.label, hit };
    });
    const numRatio = numericResults.length ? (numericResults.filter(r => r.hit).length / numericResults.length) : null;

    // Weighted ICAI-style mark estimate
    const split = q.marksSplit || { provisions: q.marks * 0.4, explanation: q.marks * 0.35, conclusion: q.marks * 0.25 };
    const provScore = (secEval.status === 'not_required' ? kwRatio : (secEval.score * 0.6 + kwRatio * 0.4));
    const explScore = reasonText.trim().length < 8 ? 0 : Math.min(1, reasonRatio * 0.75 + kwRatio * 0.25);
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
    let lawProgress = { mastered: {}, starred: {}, starredSections: {}, sectionNotes: {}, actNotes: {}, queue: {}, queueTombstones: {}, stats: {}, attempts: [] };

    let subTab = 'papers'; // 'papers' | 'roadmap' | 'queue' | 'ai' (solving only)
    let refMode = 'browse'; // 'browse' | 'cards' (inside unified Reference Library)
    let runner = null; // active P2 runner state
    let secQuery = '';
    let secActFilter = 'ALL'; // 'ALL' | 'STARRED' | exact Act name from SECTION_DICT
    let secModeFilter = 'all'; // 'all' | 'starred' | 'noted' | 'updated' | 'pyq'
    let secVisibleLimit = 80;
    let tickTimer = null;
    let stripScrollRafId = null;
    let aiReqCounter = 0;
    const expandedSectionKeys = new Set();
    const sectionCloseTimers = new Map();
    let secSearchDebounceTimer = null;
    let secCacheSig = '';
    let secCacheDetailsRef = null;
    let secCachePyqMap = null;
    let secCacheTrapMap = null;
    let secCacheSearchMap = null;
    let secCacheSortedByAct = null;
    let secCacheRelationsByAct = null;
    let activeCardSwipe = null;
    let hasAnimatedHubStats = false;
    let lastStepperRatio = 0;
    let lastRunnerRenderKey = '';
    let pillResizeTimer = null;
    let pillResizeBound = false;

    function preserveSlidePill(container) {
      if (!container) return null;
      let pill = null;
      if (container.children) {
        for (let i = 0; i < container.children.length; i++) {
          const ch = container.children[i];
          if (ch && ch.classList && ch.classList.contains('nav-slide-pill')) { pill = ch; break; }
        }
      }
      if (!pill && typeof container.querySelector === 'function') {
        pill = container.querySelector('.nav-slide-pill');
      }
      return pill;
    }

    function attachPreservedPill(container, pill) {
      if (!container || !pill) return;
      if (typeof container.insertBefore === 'function') {
        container.insertBefore(pill, container.firstChild || null);
      } else if (typeof container.appendChild === 'function') {
        container.appendChild(pill);
      }
    }

    function setHtmlKeepingSlidePill(container, html) {
      if (!container) return;
      const pill = preserveSlidePill(container);
      container.innerHTML = html;
      attachPreservedPill(container, pill);
    }

    function syncLawPills(instant = false, opts = {}) {
      const move = window.FX?.moveActivePill;
      if (typeof move !== 'function') return;
      const useInstant = !!instant;

      const actTabs = document.getElementById('law-sec-act-tabs');
      if (actTabs) {
        const activeAct = actTabs.querySelector ? actTabs.querySelector('.law-act-tab.active') : null;
        move(actTabs, activeAct, {
          instant: opts.actInstant !== undefined ? !!opts.actInstant : useInstant,
          variant: secActFilter === 'STARRED' ? 'is-star' : ''
        });
      }

      const modeBar = document.getElementById('law-sec-mode-bar');
      if (modeBar) {
        const activeMode = modeBar.querySelector ? modeBar.querySelector('.sec-mode-btn.active') : null;
        const modeVar = secModeFilter === 'starred' ? 'is-amber'
          : (secModeFilter === 'pyq' ? 'is-purple'
            : (secModeFilter === 'updated' ? 'is-green' : ''));
        move(modeBar, activeMode, {
          instant: opts.modeInstant !== undefined ? !!opts.modeInstant : useInstant,
          variant: modeVar
        });
      }

      const refModeTabs = document.getElementById('law-ref-mode-tabs');
      if (refModeTabs) {
        const activeRefMode = refModeTabs.querySelector ? refModeTabs.querySelector('.active') : null;
        move(refModeTabs, activeRefMode, {
          instant: opts.refModeInstant !== undefined ? !!opts.refModeInstant : useInstant,
          variant: refMode === 'cards' ? 'is-purple' : 'is-law'
        });
      }

      const hubTabs = document.getElementById('law-hub-tabs');
      if (hubTabs) {
        const activeHub = hubTabs.querySelector ? hubTabs.querySelector('.law-hub-tab.active') : null;
        move(hubTabs, activeHub, {
          instant: opts.hubInstant !== undefined ? !!opts.hubInstant : useInstant
        });
      }

      const stageTabs = document.getElementById('law-stage-tabs');
      if (stageTabs) {
        const activeStage = stageTabs.querySelector ? stageTabs.querySelector('.law-stage-tab.active') : null;
        const stageVar = runner && runner.stage === 3 ? 'is-green'
          : (runner && runner.stage === 1 ? 'is-purple' : '');
        move(stageTabs, activeStage, {
          instant: opts.stageInstant !== undefined ? !!opts.stageInstant : useInstant,
          variant: stageVar
        });
      }
    }

    function bindPillResize() {
      if (pillResizeBound || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
      pillResizeBound = true;
      window.addEventListener('resize', () => {
        if (pillResizeTimer) clearTimeout(pillResizeTimer);
        pillResizeTimer = setTimeout(() => {
          pillResizeTimer = null;
          syncLawPills(true);
        }, 120);
      }, { passive: true });
    }

    function animateLawHubStats() {
      if (hasAnimatedHubStats || !window.FX?.animateNumber) return;
      const root = document.getElementById('view-law');
      if (!root || typeof root.querySelectorAll !== 'function') return;
      const els = root.querySelectorAll('[data-law-count]');
      if (!els || !els.length) return;
      let anyPositive = false;
      for (let i = 0; i < els.length; i++) {
        const el = els[i];
        const target = Number(el.dataset && el.dataset.lawCount);
        if (Number.isFinite(target) && target > 0) {
          anyPositive = true;
          const suffix = (el.dataset && el.dataset.lawSuffix) || '';
          window.FX.animateNumber(el, target, { suffix, duration: 480 });
        }
      }
      if (anyPositive) hasAnimatedHubStats = true;
    }

    function destroyCardSwipe() {
      if (activeCardSwipe && typeof activeCardSwipe.destroy === 'function') {
        try { activeCardSwipe.destroy(); } catch {}
      }
      activeCardSwipe = null;
    }

    function bindLawCardSwipe() {
      destroyCardSwipe();
      if (refMode !== 'cards' || !cardsSession || cardsSession.done || cardsMode === 'quiz') return;
      const cardEl = document.getElementById('law-flash-inner');
      if (!cardEl || typeof window.FX?.attachSwipeCard !== 'function') return;
      activeCardSwipe = window.FX.attachSwipeCard(cardEl, {
        threshold: 88,
        disabledFn: () => !cardsSession || cardsSession.done || cardsMode === 'quiz',
        onSwipeRight: () => {
          if (!cardsSession || cardsSession.done || cardsMode === 'quiz') return;
          if (!cardsSession.flipped) { flipActCard(); return; }
          gradeActCard(true);
        },
        onSwipeLeft: () => {
          if (!cardsSession || cardsSession.done || cardsMode === 'quiz') return;
          if (!cardsSession.flipped) { flipActCard(); return; }
          gradeActCard(false);
        }
      }) || null;
    }

    function isSafeKey(k) {
      return k !== '__proto__' && k !== 'constructor' && k !== 'prototype';
    }
    function isPlainObj(x) {
      return !!x && typeof x === 'object' && !Array.isArray(x);
    }
    function safeCopyMap(src) {
      const out = {};
      if (!isPlainObj(src)) return out;
      Object.keys(src).forEach(k => {
        if (isSafeKey(k)) out[k] = src[k];
      });
      return out;
    }
    function normalizeLawProgress(raw) {
      const src = isPlainObj(raw) ? raw : {};
      return {
        mastered: safeCopyMap(src.mastered),
        starred: safeCopyMap(src.starred),
        starredSections: safeCopyMap(src.starredSections),
        sectionNotes: safeCopyMap(src.sectionNotes),
        actNotes: safeCopyMap(src.actNotes),
        queue: safeCopyMap(src.queue),
        queueTombstones: safeCopyMap(src.queueTombstones),
        stats: safeCopyMap(src.stats),
        attempts: Array.isArray(src.attempts) ? src.attempts.filter(a => isPlainObj(a)) : []
      };
    }
    function markQueueDeleted(k, nowIso = new Date().toISOString()) {
      if (!isSafeKey(k)) return;
      delete lawProgress.queue[k];
      if (!isPlainObj(lawProgress.queueTombstones)) lawProgress.queueTombstones = {};
      lawProgress.queueTombstones[k] = nowIso;
    }

    // Personal note editor active target
    let activeNoteTarget = null; // { kind: 'section'|'act', act, sec }

    // Act & Section 3D Flashcards + 4-Option Quiz state
    let cardsDeckKey = 'ALL'; // 'ALL' | 'STARRED' | 'PYQ' | 'NOTED' | 'UPDATED' | exact Act name | '<act>::<MODE>'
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
      if (progMeta && isPlainObj(progMeta.value)) {
        lawProgress = normalizeLawProgress(progMeta.value);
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
      bindPillResize();
    }

    async function saveProgress() {
      await StorageDB.put('meta', { key: 'lawProgress', value: lawProgress });
      updateNavBadge();
      if (hooks.scheduleAutoSync) hooks.scheduleAutoSync();
    }

    function getProgress() { return lawProgress; }

    function mergeProgressFromRemote(remoteProg) {
      if (!isPlainObj(remoteProg)) return normalizeLawProgress(lawProgress);
      const local = normalizeLawProgress(lawProgress);
      const remote = normalizeLawProgress(remoteProg);

      const mergedTombstones = {};
      Object.entries(remote.queueTombstones).forEach(([k, ts]) => {
        if (isSafeKey(k) && typeof ts === 'string' && ts) mergedTombstones[k] = ts;
      });
      Object.entries(local.queueTombstones).forEach(([k, ts]) => {
        if (!isSafeKey(k) || typeof ts !== 'string' || !ts) return;
        if (!mergedTombstones[k] || ts >= mergedTombstones[k]) mergedTombstones[k] = ts;
      });

      const mergedQueue = {};
      Object.entries(remote.queue).forEach(([k, v]) => {
        if (isSafeKey(k) && isPlainObj(v)) mergedQueue[k] = Object.assign({}, v);
      });
      Object.entries(local.queue).forEach(([k, v]) => {
        if (!isSafeKey(k) || !isPlainObj(v)) return;
        const rv = mergedQueue[k];
        if (!rv || String(v.lastTriedAt || '') >= String(rv.lastTriedAt || '')) mergedQueue[k] = Object.assign({}, v);
      });

      Object.entries(mergedTombstones).forEach(([k, tombTs]) => {
        const qItem = mergedQueue[k];
        if (qItem && String(tombTs) >= String(qItem.lastTriedAt || '')) {
          delete mergedQueue[k];
        } else if (qItem && String(qItem.lastTriedAt || '') > String(tombTs)) {
          delete mergedTombstones[k];
        }
      });

      const mergedStats = {};
      Object.entries(remote.stats).forEach(([k, v]) => {
        if (isSafeKey(k) && isPlainObj(v)) mergedStats[k] = Object.assign({}, v);
      });
      Object.entries(local.stats).forEach(([k, v]) => {
        if (!isSafeKey(k) || !isPlainObj(v)) return;
        const rv = mergedStats[k];
        if (!rv) { mergedStats[k] = Object.assign({}, v); return; }
        const localNewer = String(v.lastAt || '') >= String(rv.lastAt || '');
        mergedStats[k] = {
          attempts: Math.max(rv.attempts || 0, v.attempts || 0),
          bestPct: Math.max(rv.bestPct || 0, v.bestPct || 0),
          lastPct: localNewer ? v.lastPct : rv.lastPct,
          lastMode: localNewer ? v.lastMode : rv.lastMode,
          lastAt: localNewer ? v.lastAt : rv.lastAt
        };
      });

      const attMap = new Map();
      [...remote.attempts, ...local.attempts].forEach(a => {
        if (isPlainObj(a) && a.id) attMap.set(a.id, a);
      });
      const mergedAttempts = [...attMap.values()].sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))).slice(0, 30);

      // Pure merge: do NOT mutate lawProgress until committed via setMergedProgress().
      return {
        mastered: safeCopyMap(mergeFlagMaps(local.mastered, remote.mastered)),
        starred: safeCopyMap(mergeFlagMaps(local.starred, remote.starred)),
        starredSections: safeCopyMap(mergeFlagMaps(local.starredSections, remote.starredSections)),
        sectionNotes: safeCopyMap(mergeTextMaps(local.sectionNotes, remote.sectionNotes)),
        actNotes: safeCopyMap(mergeTextMaps(local.actNotes, remote.actNotes)),
        queue: mergedQueue,
        queueTombstones: mergedTombstones,
        stats: mergedStats,
        attempts: mergedAttempts
      };
    }

    async function setMergedProgress(next) {
      lawProgress = normalizeLawProgress(next);
      await StorageDB.put('meta', { key: 'lawProgress', value: lawProgress });
      updateNavBadge();
    }

    function toggleFlag(mapName, key) {
      const map = safeCopyMap(lawProgress[mapName]);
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

    function syncExamElapsed() {
      if (!runner || runner.mode !== 'exam') return 0;
      if (runner.examPausedAt) {
        return Math.max(0, runner.durationSec - (runner.elapsedSec || 0));
      }
      if (!runner.examEndsAt) {
        return Math.max(0, runner.durationSec - (runner.elapsedSec || 0));
      }
      const leftMs = Math.max(0, runner.examEndsAt - Date.now());
      const leftSec = Math.ceil(leftMs / 1000);
      runner.elapsedSec = Math.max(0, runner.durationSec - leftSec);
      return leftSec;
    }

    function startRunnerTimer() {
      stopRunnerTimer();
      if (!runner || runner.mode !== 'exam' || runner.examSubmitted) return;
      if (!runner.examEndsAt) {
        runner.examEndsAt = Date.now() + Math.max(0, runner.durationSec - (runner.elapsedSec || 0)) * 1000;
      }
      runner.examPausedAt = null;
      tickTimer = setInterval(() => {
        if (!runner || runner.mode !== 'exam' || runner.examSubmitted) { stopRunnerTimer(); return; }
        const left = syncExamElapsed();
        const el = document.getElementById('law-exam-timer');
        if (el) {
          el.textContent = `⏱ ${fmtHMS(left)}`;
          el.classList.toggle('pace-over', left < 300);
        }
        if (left === 0) submitExam();
      }, 1000);
    }

    function pauseTimer() {
      if (!runner || runner.mode !== 'exam' || runner.examSubmitted || runner.examPausedAt) return;
      syncExamElapsed();
      runner.examPausedAt = Date.now();
      stopRunnerTimer();
    }

    function resumeTimer() {
      if (!runner || runner.mode !== 'exam' || runner.examSubmitted) return;
      if (runner.examPausedAt) {
        runner.examPausedAt = null;
        runner.examEndsAt = null;
      }
      startRunnerTimer();
    }

    /* ---------- LAUNCHERS ---------- */
    function launchPaper(paperId, mode = 'practice', filterFn = null, label = null) {
      const paper = getAllPapers().find(p => p.id === paperId) || getAllPapers()[0];
      if (!paper) { hooks.toast('No Paper 2 question paper loaded yet.'); return; }
      let items = (paper.questions || []).map(q => ({ paperId: paper.id, paperTitle: paper.title, q }));
      if (filterFn) items = items.filter(filterFn);
      if (!items.length) { hooks.toast('No matching questions for this filter.'); return; }

      if (hooks.onOpenRunner) {
        if (hooks.onOpenRunner() === false) return false;
      } else if (hooks.onBeforeInnerSwitch) {
        hooks.onBeforeInnerSwitch(`law:${subTab}`);
      }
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
        aiReqIds: {}, // { idx: number }
        altShown: {}, // { idx: bool }
        tableRevealed: {}, // { "idx::row::col": true }
        learnShowTableAll: {}, // { idx: bool }
        hintShown: {}, // { idx: bool }
        stage1Checked: {}, // { idx: secEval }
        fullQOverrides: {}, // { idx: bool } overrides default expand/collapse of sibling sub-parts
        lastStripScrollLeft: 0,
        lastCenteredIdx: -1,
        examSubmitted: false,
        examSnapshot: null,
        elapsedSec: 0,
        examEndsAt: null,
        examPausedAt: null,
        durationSec: Math.max(300, Math.round((totalMarks || 10) * 108)) // ~1.8 min per mark
      };
      if (mode === 'exam') startRunnerTimer();
      renderView();
      if (hooks.onAfterInnerSwitch) hooks.onAfterInnerSwitch('law:runner', { resetScroll: true, mounted: 'law' });
      else window.scrollTo({ top: 0, behavior: 'instant' });
      return true;
    }

    function launchCrossPaper(label, items, mode = 'practice') {
      if (!items.length) { hooks.toast('Nothing queued here yet!'); return false; }
      if (hooks.onOpenRunner) {
        if (hooks.onOpenRunner() === false) return false;
      } else if (hooks.onBeforeInnerSwitch) {
        hooks.onBeforeInnerSwitch(`law:${subTab}`);
      }
      const totalMarks = items.reduce((s, it) => s + (it.q.isOr ? 0 : Number(it.q.marks || 0)), 0);
      runner = {
        title: label,
        paperId: 'mixed',
        mode,
        items,
        idx: 0,
        stage: 1,
        showAllStages: false,
        drafts: {}, results: {}, aiResults: {}, aiLoading: {}, aiErrors: {}, aiReqIds: {},
        altShown: {}, tableRevealed: {}, learnShowTableAll: {}, hintShown: {}, stage1Checked: {},
        fullQOverrides: {},
        lastStripScrollLeft: 0,
        lastCenteredIdx: -1,
        examSubmitted: false,
        examSnapshot: null,
        elapsedSec: 0,
        examEndsAt: null,
        examPausedAt: null,
        durationSec: Math.max(300, Math.round((totalMarks || 10) * 108))
      };
      if (mode === 'exam') startRunnerTimer();
      renderView();
      if (hooks.onAfterInnerSwitch) hooks.onAfterInnerSwitch('law:runner', { resetScroll: true, mounted: 'law' });
      else window.scrollTo({ top: 0, behavior: 'instant' });
      return true;
    }

    function launchAct(act, mode = 'practice') {
      const items = [];
      getAllPapers().forEach(p => (p.questions || []).filter(q => q.act === act).forEach(q => items.push({ paperId: p.id, paperTitle: p.title, q })));
      return launchCrossPaper(`${act} — ${mode === 'learn' ? 'Learn Mode' : 'Guided Practice'}`, items, mode);
    }

    function launchType(type, mode = 'practice') {
      const items = [];
      getAllPapers().forEach(p => (p.questions || []).filter(q => q.type === type).forEach(q => items.push({ paperId: p.id, paperTitle: p.title, q })));
      const names = { 'case-study': 'Case Studies', distinguish: 'Distinction Tables', 'true-false': 'True / False', direct: 'Direct Theory', numerical: 'Numerical Law Qs' };
      return launchCrossPaper(`P2 ${names[type] || type} — ${mode === 'learn' ? 'Learn Mode' : 'Practice'}`, items, mode);
    }

    function launchQueue(mode = 'practice', onlyDue = false) {
      const qMap = lawProgress.queue || {};
      const byKey = new Map();
      getAllPapers().forEach(p => (p.questions || []).forEach(q => byKey.set(qKey(p.id, q.id), { paperId: p.id, paperTitle: p.title, q })));
      const items = Object.entries(qMap)
        .filter(([, meta]) => !onlyDue || SM2.isDueToday(meta))
        .map(([k]) => byKey.get(k))
        .filter(Boolean);
      if (!items.length) { hooks.toast(onlyDue ? 'No Paper 2 reviews due right now!' : 'Your P2 Correction Queue is empty!'); return false; }
      return launchCrossPaper(`P2 Weak / Wrong-Section Queue (${items.length})`, items, mode);
    }

    function launchSingleQuestion(paperId, qId, mode = 'practice') {
      const paper = getAllPapers().find(p => p.id === paperId);
      if (!paper) return false;
      const q = (paper.questions || []).find(x => String(x.id) === String(qId));
      if (!q) return false;
      return launchCrossPaper(`Q${q.id} — ${paper.title}`, [{ paperId: paper.id, paperTitle: paper.title, q }], mode);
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
      renderView({ instantPills: false, settleHubBody: true });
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
      const opts = runner.items[runner.idx]?.q?.verdictOptions || [];
      const curTrim = String(d.verdict || '').trim();
      const matchesAnyOpt = opts.some(opt => {
        const o = String(opt || '').trim();
        return curTrim === o || curTrim === `${o}.` || curTrim === `In the light of the above provisions, ${o}.` || curTrim === `In the light of the above provisions, ${o}`;
      });
      const isTemplateOnly = !curTrim || curTrim.length <= 3 || matchesAnyOpt || /^In the light of the above provisions,\s*[^.]*\.?$/i.test(curTrim);
      d.verdict = isTemplateOnly
        ? `In the light of the above provisions, ${text}.`
        : `${text}. ${curTrim}`;
      const ta = document.getElementById('law-inp-verdict');
      if (ta) ta.value = d.verdict;
      let matchedBtn = null;
      document.querySelectorAll('.law-verdict-chip').forEach(btn => {
        const isMatch = btn.dataset.val === text;
        btn.classList.toggle('active', isMatch);
        if (isMatch && !matchedBtn) matchedBtn = btn;
      });
      if (matchedBtn) {
        window.FX?.triggerClassAnim?.(matchedBtn, 'chip-pop', 320, { fullOnly: true, respectExam: true });
      }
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
      const hits = rk.filter(k => matchesNormPattern(l, k)).length;
      return `Fact cues mentioned: ${hits} / ${rk.length}`;
    }

    function setStage(stageNum) {
      if (!runner) return;
      const prevStage = Number(runner.stage) || 1;
      const nextStage = Math.max(1, Math.min(3, stageNum));
      runner.stage = nextStage;
      renderRunner({ instantPills: false });
      const root = document.getElementById('view-law');
      const stageCards = root && root.querySelectorAll ? root.querySelectorAll('.law-stage-card') : null;
      const stageEl = stageCards && stageCards.length
        ? (runner.showAllStages ? (stageCards[nextStage - 1] || stageCards[0]) : stageCards[0])
        : (root && root.querySelector ? root.querySelector('.law-stage-card') : null);
      if (stageEl) {
        window.FX?.triggerClassAnim?.(
          stageEl,
          nextStage >= prevStage ? 'law-stage-enter-next' : 'law-stage-enter-prev',
          300
        );
      }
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
      if (sEval.wrong && sEval.wrong.length > 0) {
        const secTarget = document.getElementById('law-inp-sections') || document.getElementById('law-stage1-feedback');
        if (secTarget) {
          window.FX?.triggerClassAnim?.(secTarget, 'shake-soft', 380, { fullOnly: true, respectExam: true });
        }
      } else if (sEval.status === 'correct') {
        const fbTarget = document.getElementById('law-stage1-feedback')
          || document.querySelector('#view-law .law-stage-card .law-check-note.ok');
        if (fbTarget) {
          window.FX?.triggerClassAnim?.(fbTarget, 'stage-pass-pop', 360, { fullOnly: true, respectExam: true });
        }
      }
    }

    function toggleHint() {
      if (!runner) return;
      const willShow = !runner.hintShown[runner.idx];
      runner.hintShown[runner.idx] = willShow;
      renderRunner();
      if (willShow) {
        const box = document.getElementById('law-hint-box');
        if (box) window.FX?.triggerClassAnim?.(box, 'law-stage-enter-next', 300);
      }
    }

    function switchModeInRunner(nextMode) {
      if (!runner) return;
      stopRunnerTimer();
      runner.mode = nextMode;
      runner.examSubmitted = false;
      if (nextMode === 'exam') {
        runner.examSnapshot = null;
        runner.elapsedSec = 0;
        runner.examEndsAt = null;
        runner.examPausedAt = null;
        runner.results = {};
        runner.stage = 1;
        startRunnerTimer();
      }
      renderRunner();
    }

    function toggleAltAnswer() {
      if (!runner) return;
      const nextShow = !runner.altShown[runner.idx];
      runner.altShown[runner.idx] = nextShow;
      renderRunner();
      const body = document.getElementById('law-model-answer-body');
      if (body) window.FX?.triggerClassAnim?.(body, nextShow ? 'law-stage-enter-next' : 'law-stage-enter-prev', 300);
    }

    function revealTableCell(r, c) {
      if (!runner) return;
      runner.tableRevealed[`${runner.idx}::${r}::${c}`] = true;
      renderRunner();
      const td = document.querySelector(`[data-tbl-cell="${r}::${c}"]`);
      if (td) window.FX?.triggerClassAnim?.(td, 'stage-pass-pop', 300, { fullOnly: true, respectExam: true });
    }

    function revealAllTableCells() {
      if (!runner) return;
      const nextAll = !runner.learnShowTableAll[runner.idx];
      runner.learnShowTableAll[runner.idx] = nextAll;
      renderRunner();
      if (nextAll) {
        const wrap = document.getElementById('law-comp-table-wrap');
        if (wrap) window.FX?.triggerClassAnim?.(wrap, 'law-stage-enter-next', 280);
      }
    }

    function recordQuestionOutcome(item, res, mode, nowIso) {
      const k = qKey(item.paperId, item.q.id);
      const prevStat = isPlainObj(lawProgress.stats[k]) ? lawProgress.stats[k] : { attempts: 0, bestPct: 0 };
      lawProgress.stats[k] = {
        attempts: (prevStat.attempts || 0) + 1,
        bestPct: Math.max(prevStat.bestPct || 0, res.pct),
        lastPct: res.pct,
        lastMode: mode,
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
        if (isPlainObj(lawProgress.queueTombstones)) delete lawProgress.queueTombstones[k];
      } else {
        // Scored >= 75% with right verdict & zero wrong sections → advance SM-2!
        if (lawProgress.queue[k]) {
          const sm = SM2.computeNext(lawProgress.queue[k], true, false);
          if (sm.interval >= 3) markQueueDeleted(k, nowIso);
          else lawProgress.queue[k] = Object.assign({}, lawProgress.queue[k], sm, { lastTriedAt: nowIso, lastEstPct: res.pct });
        }
        if (res.pct >= 85) {
          lawProgress.mastered[k] = { v: true, t: nowIso };
        }
      }
    }

    async function checkCurrentAnswer() {
      if (!runner) return;
      const activeRunner = runner;
      const item = activeRunner.items[activeRunner.idx];
      if (!item) return;
      const d = getDraft();
      const res = evaluateLawAnswer(item.q, d);
      activeRunner.results[activeRunner.idx] = res;
      activeRunner.stage = 4;

      recordQuestionOutcome(item, res, 'practice', new Date().toISOString());
      await saveProgress();
      if (runner !== activeRunner) return;
      renderRunner();
      const card = document.getElementById('law-result-anchor');
      if (card) {
        window.FX?.triggerClassAnim?.(card, 'law-stage-enter-next', 320);
        card.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }

    function retryCurrent() {
      if (!runner) return;
      if (!runner.aiReqIds) runner.aiReqIds = {};
      runner.aiReqIds[runner.idx] = ++aiReqCounter;
      runner.aiLoading[runner.idx] = false;
      delete runner.results[runner.idx];
      delete runner.aiResults[runner.idx];
      delete runner.aiErrors[runner.idx];
      delete runner.stage1Checked[runner.idx];
      runner.stage = 1;
      renderRunner();
    }

    async function gradeLearnItem(known) {
      if (!runner) return;
      const activeRunner = runner;
      const item = activeRunner.items[activeRunner.idx];
      if (!item) return;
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
        if (isPlainObj(lawProgress.queueTombstones)) delete lawProgress.queueTombstones[k];
        hooks.toast(`↻ Added Q${item.q.id} to Review Queue!`);
      }
      await saveProgress();
      if (runner !== activeRunner) return;
      if (activeRunner.idx < activeRunner.items.length - 1) {
        activeRunner.idx++;
        activeRunner.stage = 1;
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
        markQueueDeleted(k);
        hooks.toast(`Removed Q${item.q.id} from queue.`);
      } else {
        const sm = SM2.computeNext(null, false, false);
        lawProgress.queue[k] = {
          paperId: item.paperId, qId: item.q.id, act: item.q.act,
          wrongSections: [], expectedSections: item.q.sections || [],
          lastEstPct: 0, lastTriedAt: new Date().toISOString(),
          interval: sm.interval, ease: sm.ease, stage: sm.stage, dueAt: sm.dueAt
        };
        if (isPlainObj(lawProgress.queueTombstones)) delete lawProgress.queueTombstones[k];
        hooks.toast(`Added Q${item.q.id} to Review Queue.`);
      }
      saveProgress();
      renderRunner();
    }

    function jumpIdx(i) {
      const num = Number(i);
      if (!runner || !Number.isFinite(num) || !runner.items.length) return;
      const clamped = Math.max(0, Math.min(runner.items.length - 1, Math.trunc(num)));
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
      if (!runner || runner.examSubmitted) return;
      const activeRunner = runner;
      syncExamElapsed();
      stopRunnerTimer();
      activeRunner.examSubmitted = true;
      activeRunner.examPausedAt = null;
      let earned = 0, total = 0;
      const nowIso = new Date().toISOString();
      const hasNonOr = activeRunner.items.some(it => !it.q.isOr);
      activeRunner.items.forEach((it, i) => {
        if (hasNonOr && it.q.isOr) return;
        const d = activeRunner.drafts[i] || {};
        const res = evaluateLawAnswer(it.q, d);
        activeRunner.results[i] = res;
        earned += res.estMarks;
        total += Number(it.q.marks || 0);
        recordQuestionOutcome(it, res, 'exam', nowIso);
      });
      lawProgress.attempts.unshift({
        id: `law-${Date.now()}`,
        title: activeRunner.title,
        date: nowIso,
        earned: Math.round(earned * 2) / 2,
        total,
        pct: total > 0 ? Math.round((earned / total) * 100) : 0,
        elapsedSec: activeRunner.elapsedSec
      });
      lawProgress.attempts = lawProgress.attempts.slice(0, 30);
      await saveProgress();
      if (runner !== activeRunner) return;
      renderRunner();
      window.scrollTo({ top: 0, behavior: 'instant' });
    }

    /* ---------- AI EXAMINER (GEMINI INTERACTIONS API v1beta) ---------- */
    async function checkWithGeminiAI(targetIdx = null) {
      if (!runner) return;
      const activeRunner = runner;
      const i = targetIdx !== null ? targetIdx : activeRunner.idx;
      const item = activeRunner.items[i];
      if (!item || activeRunner.aiLoading[i]) return;
      const key = getGeminiKey();
      if (!key) {
        hooks.toast('Add your Gemini API key in AI Settings (device-local only), or use Copy Prompt!');
        openAiKeyModal();
        return;
      }
      if (!activeRunner.aiReqIds) activeRunner.aiReqIds = {};
      const reqId = ++aiReqCounter;
      activeRunner.aiReqIds[i] = reqId;
      activeRunner.aiLoading[i] = true;
      activeRunner.aiErrors[i] = '';
      renderRunner();
      const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
      const timerId = ctrl ? setTimeout(() => ctrl.abort(), 45000) : null;
      try {
        const payload = buildGeminiRequestPayload(item.q, getDraft(i), getGeminiModel());
        const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': key
          },
          body: JSON.stringify(payload),
          signal: ctrl ? ctrl.signal : undefined
        });
        const rawText = await res.text();
        let data = null;
        try { data = rawText ? JSON.parse(rawText) : null; } catch {}
        if (!res.ok) {
          const msg = (data && data.error && data.error.message) || `HTTP ${res.status}`;
          throw new Error(msg);
        }
        if (data && data.status && data.status !== 'completed') {
          throw new Error(`Gemini returned incomplete status: ${data.status}`);
        }
        const jsonStr = extractInteractionJsonText(data);
        if (!jsonStr) throw new Error('Empty response from Gemini Interactions API.');
        const parsed = JSON.parse(jsonStr);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || parsed.estimatedMarks === undefined || parsed.outOf === undefined) {
          throw new Error('Malformed JSON grade returned by Gemini.');
        }
        if (activeRunner.aiReqIds[i] !== reqId) return;
        activeRunner.aiResults[i] = parsed;
        if (runner === activeRunner) {
          hooks.toast(`✨ AI Examiner graded Q${item.q.id}: ${parsed.estimatedMarks}/${parsed.outOf}`);
        }
      } catch (err) {
        if (activeRunner.aiReqIds[i] !== reqId) return;
        const msg = err && err.name === 'AbortError' ? 'Request timed out after 45s' : (err?.message || String(err));
        activeRunner.aiErrors[i] = `${msg}. You can still use the built-in Offline Auto-Checker or "Copy AI Review Prompt".`;
        if (runner === activeRunner) hooks.toast(`AI Check failed: ${msg}`);
      } finally {
        if (timerId) clearTimeout(timerId);
        if (activeRunner.aiReqIds[i] === reqId) {
          activeRunner.aiLoading[i] = false;
          if (runner === activeRunner) renderRunner();
        }
      }
    }

    async function copyReviewPrompt(targetIdx = null) {
      if (!runner) return;
      const i = targetIdx !== null ? targetIdx : runner.idx;
      const item = runner.items[i];
      if (!item) return;
      const txt = buildCopyReviewPrompt(item.q, getDraft(i));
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
          Your Gemini API key is stored <strong>only in this device's <code>localStorage</code></strong> — it is <strong>excluded</strong> from Cloud Sync (<code>progress.json</code>), and only included in local Backup <code>.json</code> files if you check the opt-in box.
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
      const keyEl = document.getElementById(keyId);
      const key = (keyEl ? keyEl.value : getGeminiKey()).trim();
      const model = document.getElementById(modId)?.value || getGeminiModel();
      const st = document.getElementById(stId);
      if (!key) { if (st) st.innerHTML = '<span style="color:var(--red);">Enter an API key first.</span>'; return; }
      if (st) st.innerHTML = '<span style="color:var(--accent);">Testing Interactions API…</span>';
      const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
      const timerId = ctrl ? setTimeout(() => ctrl.abort(), 20000) : null;
      try {
        const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({ model, input: 'Reply with exactly: OK', store: false }),
          signal: ctrl ? ctrl.signal : undefined
        });
        const txt = await res.text();
        let data = null; try { data = JSON.parse(txt); } catch {}
        if (!res.ok) throw new Error((data && data.error && data.error.message) || `HTTP ${res.status}`);
        if (data && data.status && data.status !== 'completed') {
          throw new Error(`Gemini returned status: ${data.status}`);
        }
        const out = extractInteractionJsonText(data);
        if (!out) throw new Error('Empty response from Gemini Interactions API (key not saved).');
        setGeminiKey(key); setGeminiModel(model);
        const msgHtml = `<span style="color:var(--green);">✓ Connected (${escHtml(model)}): ${escHtml(out.slice(0, 40))}</span>`;
        if (src === 'tab') {
          renderView();
          const freshSt = document.getElementById(stId);
          if (freshSt) freshSt.innerHTML = msgHtml;
        } else if (st) {
          st.innerHTML = msgHtml;
        }
      } catch (err) {
        const msg = err && err.name === 'AbortError' ? 'Connection test timed out after 20s' : (err?.message || String(err));
        if (st) st.innerHTML = `<span style="color:var(--red);">✗ ${escHtml(msg)}</span>`;
      } finally {
        if (timerId) clearTimeout(timerId);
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
      if (!firstQ || typeof firstQ !== 'object' || Array.isArray(firstQ) || (!firstQ.modelAnswer && !firstQ.question)) {
        throw new Error('Not a valid P2 descriptive law JSON (missing question / modelAnswer).');
      }
      const meta = obj.meta || {};
      const id = slugify(meta.id || meta.title || `p2-law-${Date.now()}`) || `p2-law-${Date.now()}`;
      const collidesWithBuiltIn = getAllPapers().some(p => p && p.builtIn && p.id === id);
      const cleanPaper = {
        id: collidesWithBuiltIn ? `${id}-custom` : id,
        title: String(meta.title || 'Imported Paper 2: Business Laws'),
        subject: String(meta.subject || 'CA Foundation • Paper 2'),
        paperType: String(meta.paperType || 'PYQ'),
        examMonth: String(meta.examMonth || ''),
        examYear: meta.examYear || null,
        durationMinutes: Number(meta.durationMinutes) || 180,
        totalMarks: Number(meta.totalMarks) || 100,
        builtIn: false,
        questions: obj.questions.filter(q => q && typeof q === 'object' && !Array.isArray(q))
      };
      if (!cleanPaper.questions.length) {
        throw new Error('No valid question objects found in JSON.');
      }
      const existing = customLawPapers.filter(p => p.id !== cleanPaper.id);
      customLawPapers = [cleanPaper, ...existing];
      await StorageDB.put('meta', { key: 'lawPapers', value: customLawPapers.filter(p => !p.builtIn) });
      hooks.toast(`✓ Imported ${cleanPaper.title} (${cleanPaper.questions.length} sub-Qs)!`);
      subTab = 'papers';
      renderView();
    }

    /* ---------- RENDERERS ---------- */
    function renderReferenceHost(hostId = 'ref-law-host', opts = {}) {
      const host = document.getElementById(hostId);
      if (!host) return;
      const instantPills = opts.instantPills !== false;
      const instantRefModePill = opts.instantRefModePill !== undefined ? !!opts.instantRefModePill : instantPills;
      const prevRefModePill = !instantRefModePill ? preserveSlidePill(document.getElementById('law-ref-mode-tabs')) : null;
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
          <div class="ref-sub-toggle" id="law-ref-mode-tabs" role="tablist" aria-label="Law Sections View">
            <button type="button" role="tab" aria-selected="${refMode === 'browse'}" data-ref-mode="browse" class="btn btn-sm ${refMode === 'browse' ? 'btn-primary active' : 'btn-ghost'}" onclick="LawStudio.setRefMode(this.dataset.refMode)">⚖ Atlas (${counts.totalSections})</button>
            <button type="button" role="tab" aria-selected="${refMode === 'cards'}" data-ref-mode="cards" class="btn btn-sm ${refMode === 'cards' ? 'btn-purple active' : 'btn-ghost'}" onclick="LawStudio.setRefMode(this.dataset.refMode)">⚡ Cards &amp; Quiz</button>
          </div>
        </div>
        <div id="law-ref-body">${bodyHtml}</div>
      `;
      if (prevRefModePill) attachPreservedPill(document.getElementById('law-ref-mode-tabs'), prevRefModePill);
      bindPillResize();
      syncLawPills(instantPills, { refModeInstant: instantRefModePill });
      if (opts.settleRefBody) {
        const refBody = document.getElementById('law-ref-body');
        if (refBody) window.FX?.triggerClassAnim?.(refBody, 'filter-settle', 260);
      }
      if (refMode === 'cards') bindLawCardSwipe();
      else destroyCardSwipe();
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
      renderReferenceHost('ref-law-host', {
        instantPills: true,
        instantRefModePill: same ? true : false,
        settleRefBody: !same
      });
      if (hooks.onAfterInnerSwitch) hooks.onAfterInnerSwitch(`ref:law:${refMode}`, { resetScroll: !!opts.resetScroll, mounted: 'refLaw' });
    }

    function renderView(opts = {}) {
      const root = document.getElementById('view-law');
      if (!root) return;
      if (runner) {
        renderRunner(opts);
        return;
      }
      if (!['papers', 'roadmap', 'queue', 'ai'].includes(subTab)) subTab = 'papers';
      const instantHubPill = opts.instantPills !== false;
      const prevHubPill = !instantHubPill ? preserveSlidePill(document.getElementById('law-hub-tabs')) : null;
      const counts = getCounts();
      const papers = getAllPapers();
      const masteredPct = counts.total ? Math.round((counts.mastered / counts.total) * 100) : 0;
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
            <button type="button" class="btn btn-sm btn-amber" data-paper-id="${escHtml(papers[0]?.id || '')}" onclick="LawStudio.launchPaper(this.dataset.paperId, 'learn')">📖 Learn Mode</button>
            <button type="button" class="btn btn-sm btn-primary" data-paper-id="${escHtml(papers[0]?.id || '')}" onclick="LawStudio.launchPaper(this.dataset.paperId, 'practice')">✍️ Practice</button>
          </div>
        </div>

        <div class="grid-4 mb-3">
          <div class="stat-card cascade-item" style="--stagger-i:0;--kpi-accent:var(--purple);">
            <div class="stat-label"><span>Sub-Questions</span><span>⚖</span></div>
            <div class="stat-val" data-law-count="${counts.total}">${counts.total}</div>
            <div class="stat-sub">${papers.length} paper(s) loaded</div>
          </div>
          <div class="stat-card cascade-item" style="--stagger-i:1;--kpi-accent:var(--green);">
            <div class="stat-label"><span>Mastered</span><span>✓</span></div>
            <div class="stat-val" style="color:var(--green);" data-law-count="${masteredPct}" data-law-suffix="%">${masteredPct}%</div>
            <div class="stat-sub">${counts.mastered} / ${counts.total} learned</div>
            <div class="bento-spark"><div class="bento-spark-fill" style="width:${masteredPct}%;"></div></div>
          </div>
          <div class="stat-card cascade-item" style="--stagger-i:2;--kpi-accent:var(--red);">
            <div class="stat-label"><span>Wrong-Sec Queue</span><span>🎯</span></div>
            <div class="stat-val" style="color:var(--red);" data-law-count="${counts.dueCount}">${counts.dueCount}</div>
            <div class="stat-sub">${counts.queue} total in review</div>
          </div>
          <div class="stat-card cascade-item" style="--stagger-i:3;--kpi-accent:var(--amber);">
            <div class="stat-label"><span>Starred</span><span>★</span></div>
            <div class="stat-val" style="color:var(--amber);" data-law-count="${counts.starred}">${counts.starred}</div>
            <div class="stat-sub">Quick exam revision</div>
          </div>
        </div>

        <div class="card mb-3" style="padding:10px 12px;">
          <div id="law-hub-tabs" class="law-hub-tabs flex" role="tablist" aria-label="Business Laws Hub tabs" style="gap:6px;">
            ${tabs.map(t => `<button type="button" role="tab" aria-selected="${subTab === t.id}" data-tab="${escHtml(t.id)}" class="btn btn-sm law-hub-tab ${subTab === t.id ? 'btn-primary active' : 'btn-ghost'}" onclick="LawStudio.switchTab(this.dataset.tab)">${escHtml(t.label)}</button>`).join('')}
          </div>
        </div>

        <div id="law-hub-body">${bodyHtml}</div>
      `;
      if (prevHubPill) attachPreservedPill(document.getElementById('law-hub-tabs'), prevHubPill);
      bindPillResize();
      syncLawPills(true, { hubInstant: instantHubPill });
      if (opts.settleHubBody) {
        const hubBody = document.getElementById('law-hub-body');
        if (hubBody) window.FX?.triggerClassAnim?.(hubBody, 'filter-settle', 260);
      }
      animateLawHubStats();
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
          <div class="ex-card" style="--card-accent:var(--amber);" data-paper-id="${escHtml(papers[0]?.id || '')}" onclick="LawStudio.launchPaper(this.dataset.paperId, 'learn')">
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
        const acts = [...new Set(qs.map(q => q.act || '').filter(Boolean))];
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
                <button class="btn btn-sm btn-primary" data-paper-id="${escHtml(p.id)}" onclick="LawStudio.launchPaper(this.dataset.paperId, 'practice')">✍️ Practice</button>
                <button class="btn btn-sm btn-amber" data-paper-id="${escHtml(p.id)}" onclick="LawStudio.launchPaper(this.dataset.paperId, 'learn')">📖 Learn</button>
                <button class="btn btn-sm btn-exam" data-paper-id="${escHtml(p.id)}" onclick="LawStudio.launchPaper(this.dataset.paperId, 'exam')">⏱ Exam</button>
                <button class="btn btn-sm btn-ghost" data-paper-id="${escHtml(p.id)}" onclick="LawStudio.launchPaper(this.dataset.paperId, 'practice', (x) => x.q.parentQ === 1, 'Compulsory Q1 Drill')">Q1 Only</button>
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
                    ${SECTION_DICT[r.act] ? `<button class="btn btn-sm btn-ghost" data-act="${escHtml(r.act)}" onclick="LawStudio.openActSections(this.dataset.act)">⚖ Sections</button>` : ''}
                    <button class="btn btn-sm btn-amber" ${!r.total ? 'disabled' : ''} data-act="${escHtml(r.act)}" onclick="LawStudio.launchAct(this.dataset.act, 'learn')">📖 Learn</button>
                    <button class="btn btn-sm btn-primary" ${!r.total ? 'disabled' : ''} data-act="${escHtml(r.act)}" onclick="LawStudio.launchAct(this.dataset.act, 'practice')">✍️ Drill →</button>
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
      if (hooks.onOpenReference) hooks.onOpenReference('browse', { force: true, resetScroll: true });
      else { refMode = 'browse'; renderReferenceHost(); }
    }

    /* ---------- NATURAL STATUTORY SORTING & LAZY DETAIL CACHE ---------- */
    const STRICT_MULTI_ROMAN_RE = /^(?:ii|iii|iv|vi|vii|viii|ix|xi|xii|xiii|xiv|xv|xvi|xvii|xviii|xix|xx)$/i;
    const SCHEDULE_ORD_MAP = {
      first: 1, second: 2, third: 3, fourth: 4, fifth: 5,
      sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10
    };

    function romanToInt(str) {
      const s = String(str || '').trim().toLowerCase();
      if (!s || !/^(?:xx?|x?)(?:ix|iv|v?i{0,3})$/.test(s)) return 0;
      const vals = { i: 1, v: 5, x: 10 };
      let total = 0;
      for (let i = 0; i < s.length; i++) {
        const cur = vals[s[i]] || 0;
        const next = vals[s[i + 1]] || 0;
        total += cur < next ? -cur : cur;
      }
      return total;
    }

    function parseParenGroup(rawTok, depth) {
      const raw = String(rawTok || '').trim();
      const low = raw.toLowerCase();
      const numMatch = low.match(/^(\d+)([a-z]*)$/);
      if (numMatch) {
        return {
          raw: low,
          depth,
          isNum: true,
          numVal: Number(numMatch[1]),
          numSuffix: numMatch[2] || '',
          romanVal: 0,
          isStrictRoman: false,
          alphaHead: '',
          alphaTail: ''
        };
      }
      const alphaMatch = low.match(/^([a-z])([a-z]*)$/);
      return {
        raw: low,
        depth,
        isNum: false,
        numVal: 0,
        numSuffix: '',
        romanVal: romanToInt(low),
        isStrictRoman: STRICT_MULTI_ROMAN_RE.test(low),
        alphaHead: alphaMatch ? alphaMatch[1] : low,
        alphaTail: alphaMatch ? (alphaMatch[2] || '') : ''
      };
    }

    function parseLawSectionSortKey(rawKey) {
      let s = String(rawKey || '').trim().replace(/^(?:sections?|secs?\.?)\s+/i, '');
      const res = {
        raw: String(rawKey || ''),
        category: 3, // 0=section, 1=Rule, 2=Schedule, 3=other Act
        baseNum: 0,
        baseLetter: '',
        groups: [],
        tailKind: 0, // 0=none, 1=proviso, 2=explanation, 3=para, 4=other
        tailNum: 0,
        tailText: '',
        parentPrefixes: []
      };

      let work = s;
      const ruleMatch = work.match(/^Rule\s+(\d+)([A-Za-z]?)(.*)$/i);
      if (ruleMatch) {
        res.category = 1;
        res.baseNum = Number(ruleMatch[1]);
        res.baseLetter = (ruleMatch[2] || '').toUpperCase();
        work = (ruleMatch[3] || '').trim();
      } else {
        const ordSched = work.match(/^(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\s+schedule\b(.*)$/i);
        const numSched = !ordSched && work.match(/^schedule\s+([ivxlcdm]+|\d+)\b(.*)$/i);
        if (ordSched) {
          res.category = 2;
          res.baseNum = SCHEDULE_ORD_MAP[ordSched[1].toLowerCase()] || 99;
          res.tailText = (ordSched[2] || '').trim().toLowerCase();
          return res;
        }
        if (numSched) {
          res.category = 2;
          res.baseNum = /^\d+$/.test(numSched[1]) ? Number(numSched[1]) : (romanToInt(numSched[1]) || 99);
          res.tailText = (numSched[2] || '').trim().toLowerCase();
          return res;
        }
        const secMatch = work.match(/^(\d+)([A-Za-z]?)(.*)$/);
        if (secMatch) {
          res.category = 0;
          res.baseNum = Number(secMatch[1]);
          res.baseLetter = (secMatch[2] || '').toUpperCase();
          work = (secMatch[3] || '').trim();
        } else {
          res.tailText = work.toLowerCase();
          return res;
        }
      }

      const grpBlock = work.match(/^((?:\([^)]+\)\s*)+)(.*)$/);
      if (grpBlock) {
        const matches = [...grpBlock[1].matchAll(/\(([^)]+)\)/g)];
        let pref = `${res.category}:${res.baseNum}${res.baseLetter}`;
        res.parentPrefixes.push(pref);
        matches.forEach((m, idx) => {
          const g = parseParenGroup(m[1], idx);
          res.groups.push(g);
          pref += `(${g.raw})`;
          res.parentPrefixes.push(pref);
        });
        work = (grpBlock[2] || '').trim();
      } else {
        res.parentPrefixes.push(`${res.category}:${res.baseNum}${res.baseLetter}`);
      }

      if (work) {
        const wLow = work.toLowerCase();
        const numTail = wLow.match(/\b(\d+)\b/);
        res.tailNum = numTail ? Number(numTail[1]) : 0;
        if (/\bproviso\b/.test(wLow)) res.tailKind = 1;
        else if (/\bexplanation\b|\bexpl\./.test(wLow)) res.tailKind = 2;
        else if (/\bpara(?:graph)?\b/.test(wLow)) res.tailKind = 3;
        else res.tailKind = 4;
        res.tailText = wLow;
      }
      return res;
    }

    function compareSectionGroup(a, b, forceRoman) {
      if (a.isNum !== b.isNum) return a.isNum ? -1 : 1;
      if (a.isNum) {
        if (a.numVal !== b.numVal) return a.numVal - b.numVal;
        return a.numSuffix.localeCompare(b.numSuffix);
      }
      const useRoman = (forceRoman || a.depth >= 2 || a.isStrictRoman || b.isStrictRoman) && a.romanVal > 0 && b.romanVal > 0;
      if (useRoman) {
        if (a.romanVal !== b.romanVal) return a.romanVal - b.romanVal;
      } else {
        if (a.alphaHead !== b.alphaHead) return a.alphaHead.localeCompare(b.alphaHead);
        if (a.alphaTail !== b.alphaTail) return a.alphaTail.localeCompare(b.alphaTail);
      }
      return a.raw.localeCompare(b.raw);
    }

    function compareParsedLawSections(a, b, romanParents) {
      if (a.category !== b.category) return a.category - b.category;
      if (a.baseNum !== b.baseNum) return a.baseNum - b.baseNum;
      if (a.baseLetter !== b.baseLetter) return a.baseLetter.localeCompare(b.baseLetter);
      const topRank = x => x.groups.length > 0 ? 1 : (x.tailKind > 0 ? 2 : 0);
      const ra = topRank(a), rb = topRank(b);
      if (ra !== rb) return ra - rb;
      const minLen = Math.min(a.groups.length, b.groups.length);
      for (let i = 0; i < minLen; i++) {
        const pKey = a.parentPrefixes[i] || '';
        const forceRoman = !!(romanParents && romanParents.has(`${pKey}::${i}`));
        const diff = compareSectionGroup(a.groups[i], b.groups[i], forceRoman);
        if (diff !== 0) return diff;
      }
      if (a.groups.length !== b.groups.length) return a.groups.length - b.groups.length;
      if (a.tailKind !== b.tailKind) return a.tailKind - b.tailKind;
      if (a.tailNum !== b.tailNum) return a.tailNum - b.tailNum;
      if (a.tailText !== b.tailText) return a.tailText.localeCompare(b.tailText);
      return a.raw.localeCompare(b.raw);
    }

    function compareLawSections(a, b) {
      return compareParsedLawSections(parseLawSectionSortKey(a), parseLawSectionSortKey(b), null);
    }

    function sortActSectionKeys(keys) {
      const parsed = (keys || []).map(k => ({ k, p: parseLawSectionSortKey(k) }));
      const romanParents = new Set();
      parsed.forEach(({ p }) => {
        p.groups.forEach((g, idx) => {
          if (idx >= 1 && !g.isNum && g.isStrictRoman) {
            romanParents.add(`${p.parentPrefixes[idx]}::${idx}`);
          }
        });
      });
      parsed.sort((x, y) => compareParsedLawSections(x.p, y.p, romanParents));
      return parsed.map(x => x.k);
    }

    function expandKey(act, sec) {
      return `${act}||${normalizeSecToken(sec).toLowerCase()}`;
    }

    function resolveCanonicalSec(act, sec) {
      const map = SECTION_DICT[act];
      if (!map) return '';
      const raw = String(sec || '').trim();
      if (map[raw] !== undefined) return raw;
      const norm = normalizeSecToken(raw);
      if (map[norm] !== undefined) return norm;
      const target = norm.toLowerCase();
      for (const k of Object.keys(map)) {
        if (normalizeSecToken(k).toLowerCase() === target) return k;
      }
      return '';
    }

    function formatDetailsValue(val) {
      if (!val) return '';
      if (typeof val === 'string') return val.trim();
      if (Array.isArray(val)) {
        return val.map(x => String(x || '').trim()).filter(Boolean).map(x => `• ${x}`).join('\n');
      }
      if (isPlainObj(val)) {
        return Object.entries(val)
          .filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== '')
          .map(([k, v]) => {
            const label = k.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase());
            const body = Array.isArray(v) ? v.map(x => String(x || '').trim()).filter(Boolean).join('; ') : String(v).trim();
            return `${label}: ${body}`;
          }).join('\n');
      }
      return '';
    }

    function getSectionDetails(act, sec) {
      const root = window.LAW_SECTION_DETAILS;
      if (!isPlainObj(root)) return '';
      const actMap = root[act];
      if (!isPlainObj(actMap)) return '';
      if (actMap[sec] !== undefined) return formatDetailsValue(actMap[sec]);
      const norm = normalizeSecToken(sec);
      if (actMap[norm] !== undefined) return formatDetailsValue(actMap[norm]);
      const target = norm.toLowerCase();
      for (const k of Object.keys(actMap)) {
        if (normalizeSecToken(k).toLowerCase() === target) return formatDetailsValue(actMap[k]);
      }
      return '';
    }

    function getParentCandidates(sec) {
      const raw = String(sec || '').trim();
      if (!raw) return [];
      const out = [];
      const seen = new Set();
      const push = (cand) => {
        const clean = normalizeSecToken(cand);
        const low = clean.toLowerCase();
        if (clean && low !== normalizeSecToken(raw).toLowerCase() && !seen.has(low)) {
          seen.add(low);
          out.push(clean);
        }
      };
      // Strip trailing Explanation / Proviso / Para
      const withoutTail = raw.replace(/\s+(?:Explanation|Proviso|Para(?:graph)?)\b.*$/i, '').trim();
      if (withoutTail && withoutTail !== raw) push(withoutTail);
      // Peel nested paren groups from innermost outward: 142(1)(b) -> 142(1) -> 142; Rule 3(1) -> Rule 3
      let cur = normalizeSecToken(withoutTail || raw);
      while (/\([^)]*\)$/.test(cur)) {
        cur = cur.replace(/\([^)]*\)$/, '').trim();
        if (cur) push(cur);
      }
      return out;
    }

    function getParentSectionKey(act, sec) {
      const map = SECTION_DICT[act];
      if (!map) return '';
      const cands = getParentCandidates(sec);
      for (const c of cands) {
        const resolved = resolveCanonicalSec(act, c);
        if (resolved) return resolved;
      }
      return '';
    }

    function formatDisplaySession(sessionStr) {
      return String(sessionStr || '').replace(/^([A-Za-z]{3})'(\d{2})$/, "$1 '$2");
    }

    function fingerprintText(txt) {
      return String(txt || '').toLowerCase().replace(/[^a-z0-9₹%]+/g, ' ').trim();
    }

    function trimExcerpt(txt, maxLen = 220) {
      const s = String(txt || '').replace(/\s+/g, ' ').trim();
      if (s.length <= maxLen) return s;
      const slice = s.slice(0, maxLen);
      const cut = slice.lastIndexOf(' ');
      return (cut > maxLen * 0.65 ? slice.slice(0, cut) : slice).trim() + '…';
    }

    function buildPyqSectionMap(papers) {
      const qToPaper = new Map();
      const seenLinks = new Set();
      (papers || []).forEach(p => (p.questions || []).forEach(q => {
        [...(q.sections || []), ...(q.alternateSections || [])].forEach(s => {
          const norm = normalizeSecToken(s).toLowerCase();
          if (!norm) return;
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

    function computeDetailsSig() {
      const d = window.LAW_SECTION_DETAILS;
      if (!isPlainObj(d)) return '0';
      return Object.keys(d).map(a => `${a}:${isPlainObj(d[a]) ? Object.keys(d[a]).length : 0}`).join('|');
    }

    function ensureSectionIndexCache(papers) {
      const paperList = papers || [];
      const pSig = paperList.map(p => `${p.id}:${(p.questions || []).length}`).join('|');
      const dSig = Object.keys(SECTION_DICT).map(a => `${a}:${Object.keys(SECTION_DICT[a] || {}).length}`).join('|');
      const detRef = window.LAW_SECTION_DETAILS || null;
      const sig = `${pSig}#${dSig}#${computeDetailsSig()}`;
      if (secCachePyqMap && secCacheSig === sig && secCacheDetailsRef === detRef) return;

      secCacheSig = sig;
      secCacheDetailsRef = detRef;
      secCachePyqMap = buildPyqSectionMap(paperList);
      secCacheTrapMap = null; // built lazily on first expand
      secCacheRelationsByAct = null; // built lazily on first expand
      secCacheSortedByAct = new Map();
      secCacheSearchMap = new Map();

      Object.entries(SECTION_DICT).forEach(([act, map]) => {
        const sortedKeys = sortActSectionKeys(Object.keys(map || {}));
        secCacheSortedByAct.set(act, sortedKeys);
        sortedKeys.forEach(sec => {
          const normLow = normalizeSecToken(sec).toLowerCase();
          const mapKey = `${act}::${normLow}`;
          const badge = formatSecBadge(sec);
          const desc = map[sec] || '';
          const detailsTxt = getSectionDetails(act, sec);
          const linked = secCachePyqMap.get(mapKey) || [];
          let provChunk = '';
          if (linked.length) {
            const seenP = new Set();
            const parts = [];
            for (const l of linked) {
              const pTxt = String((l.q && l.q.modelAnswer && l.q.modelAnswer.provision) || '').trim();
              if (!pTxt) continue;
              const fp = pTxt.slice(0, 80).toLowerCase();
              if (seenP.has(fp)) continue;
              seenP.add(fp);
              parts.push(pTxt.slice(0, 420));
              if (parts.length >= 4) break;
            }
            provChunk = parts.join(' ');
          }
          secCacheSearchMap.set(mapKey, `${act} ${badge} sec ${sec} ${desc} ${detailsTxt} ${provChunk}`.toLowerCase());
        });
      });
    }

    function getCachedPyqMap(papers) {
      ensureSectionIndexCache(papers);
      return secCachePyqMap;
    }

    function getSortedSectionKeys(act, papers) {
      ensureSectionIndexCache(papers || getAllPapers());
      return secCacheSortedByAct.get(act) || sortActSectionKeys(Object.keys(SECTION_DICT[act] || {}));
    }

    function getActRelations(act) {
      ensureSectionIndexCache(getAllPapers());
      if (!secCacheRelationsByAct) secCacheRelationsByAct = new Map();
      if (secCacheRelationsByAct.has(act)) return secCacheRelationsByAct.get(act);
      const sortedKeys = secCacheSortedByAct.get(act) || sortActSectionKeys(Object.keys(SECTION_DICT[act] || {}));
      const parentOf = new Map();
      const childrenOf = new Map();
      sortedKeys.forEach(sec => {
        const parent = getParentSectionKey(act, sec);
        if (parent) {
          parentOf.set(sec, parent);
          if (!childrenOf.has(parent)) childrenOf.set(parent, []);
          childrenOf.get(parent).push(sec);
        }
      });
      const rel = { parentOf, childrenOf };
      secCacheRelationsByAct.set(act, rel);
      return rel;
    }

    function getTrapMap(papers) {
      ensureSectionIndexCache(papers);
      if (secCacheTrapMap) return secCacheTrapMap;
      const map = new Map();
      (papers || []).forEach(p => (p.questions || []).forEach(q => {
        if (!q.commonWrongSections || typeof q.commonWrongSections !== 'object') return;
        const session = shortSessionLabel(p);
        Object.entries(q.commonWrongSections).forEach(([ws, reason]) => {
          const text = String(reason || '').trim();
          if (!text) return;
          const norm = normalizeSecToken(ws).toLowerCase();
          if (!norm) return;
          const k = `${q.act}::${norm}`;
          if (!map.has(k)) map.set(k, []);
          map.get(k).push({ paperId: p.id, session, q, reason: text });
        });
      }));
      secCacheTrapMap = map;
      return map;
    }

    function childMentionRegex(childSec) {
      const m = String(childSec || '').match(/(\([^)]+\))$/);
      const tailMatch = !m && String(childSec || '').match(/\b(Explanation\s+\d+|Proviso)\b/i);
      if (m) {
        const clean = escapeRegExp(String(childSec || '').trim());
        const tok = escapeRegExp(m[1]);
        return new RegExp(`(?:${clean}|${tok})`, 'i');
      }
      if (tailMatch) return new RegExp(escapeRegExp(tailMatch[1]), 'i');
      return null;
    }

    function harvestProvisionDetails(act, sec, papers) {
      const pList = papers || getAllPapers();
      const pyqMap = getCachedPyqMap(pList);
      const normLow = normalizeSecToken(sec).toLowerCase();
      const exactLinked = pyqMap.get(`${act}::${normLow}`) || [];
      const detailsText = getSectionDetails(act, sec);

      const dedupeProvisions = (links) => {
        const out = [];
        const byFp = new Map();
        (links || []).forEach(l => {
          const txt = String((l.q && l.q.modelAnswer && l.q.modelAnswer.provision) || '').trim();
          if (!txt) return;
          const fp = fingerprintText(txt);
          if (!fp) return;
          if (byFp.has(fp)) {
            byFp.get(fp).sources.push({ paperId: l.paperId, session: l.session, qId: l.q.id });
          } else {
            const entry = { text: txt, sources: [{ paperId: l.paperId, session: l.session, qId: l.q.id }] };
            byFp.set(fp, entry);
            out.push(entry);
          }
        });
        return out;
      };

      let provisions = dedupeProvisions(exactLinked);
      let isParentFallback = false;
      let fallbackParentSec = '';
      let parentLinkedCount = 0;

      if (!provisions.length) {
        const cands = getParentCandidates(sec);
        for (const cand of cands) {
          const pLinks = pyqMap.get(`${act}::${cand.toLowerCase()}`) || [];
          if (!pLinks.length) continue;
          parentLinkedCount = pLinks.length;
          fallbackParentSec = resolveCanonicalSec(act, cand) || cand;
          const mentionRe = childMentionRegex(sec);
          const specific = mentionRe
            ? pLinks.filter(l => {
              const ma = l.q && l.q.modelAnswer;
              return mentionRe.test(`${(ma && ma.provision) || ''} ${(ma && ma.explanation) || ''}`);
            })
            : [];
          const pickedLinks = specific.length ? specific : pLinks;
          provisions = dedupeProvisions(pickedLinks).slice(0, 2);
          if (provisions.length) {
            isParentFallback = true;
            break;
          }
        }
      }

      // Deduplicate syllabusNote / syllabusUpdate from exact-linked PYQs
      const syllabusNotes = [];
      const seenSyl = new Set();
      exactLinked.forEach(l => {
        const raw = String((l.q && (l.q.syllabusUpdate || l.q.syllabusNote)) || '').trim();
        if (!raw) return;
        const fp = fingerprintText(raw);
        if (seenSyl.has(fp)) return;
        seenSyl.add(fp);
        syllabusNotes.push({ text: raw, source: { paperId: l.paperId, session: l.session, qId: l.q.id } });
      });

      // Deduplicate commonWrongSections traps matching this EXACT (act, sec)
      const trapMap = getTrapMap(pList);
      const rawTraps = trapMap.get(`${act}::${normLow}`) || [];
      const traps = [];
      const trapsByFp = new Map();
      rawTraps.forEach(t => {
        const fp = fingerprintText(t.reason);
        if (!fp) return;
        const src = {
          paperId: t.paperId,
          session: t.session,
          qId: t.q.id,
          expected: (t.q.sections || []).slice(0, 2).join(', ')
        };
        if (trapsByFp.has(fp)) {
          trapsByFp.get(fp).sources.push(src);
        } else {
          const item = { reason: t.reason, sources: [src] };
          trapsByFp.set(fp, item);
          traps.push(item);
        }
      });

      return { detailsText, provisions, isParentFallback, fallbackParentSec, syllabusNotes, exactLinked, parentLinkedCount, traps };
    }

    function renderAttrChipsHtml(sources, limit = 4) {
      const shown = (sources || []).slice(0, limit);
      const extra = Math.max(0, (sources || []).length - shown.length);
      return `${shown.map(s => {
        const sess = formatDisplaySession(s.session);
        const lbl = `${sess ? `${sess} · ` : ''}Q${s.qId}${s.expected ? ` (asked ${s.expected})` : ''}`;
        return `<button type="button" class="law-sec-attr-chip" data-paper-id="${escHtml(s.paperId)}" data-qid="${escHtml(s.qId)}" onclick="LawStudio.launchSingleQuestion(this.dataset.paperId, this.dataset.qid, 'practice')" title="Practice this question">${escHtml(lbl)}</button>`;
      }).join('')}${extra ? `<span class="muted" style="font-size:10.6px;align-self:center;">+${extra} more</span>` : ''}`;
    }

    function renderTrapItemHtml(t) {
      return `
        <div class="law-sec-trap-box">
          <div class="law-sec-trap-head">
            <span>⚠ Exam Trap</span>
            ${renderAttrChipsHtml(t.sources, 3)}
          </div>
          <div>${escHtml(t.reason)}</div>
        </div>`;
    }

    function renderPyqDetailItemHtml(l) {
      const q = l.q || {};
      const ma = q.modelAnswer || {};
      const sess = formatDisplaySession(l.session);
      const askTxt = trimExcerpt(q.question || q.facts || '', 190);
      const appTxt = trimExcerpt(ma.explanation || ma.application || '', 230);
      const verdictTxt = trimExcerpt(ma.conclusion || ma.verdict || '', 170);
      return `
        <div class="law-sec-pyq-item">
          <div class="law-sec-pyq-top">
            <div class="flex" style="gap:5px;">
              <span class="pill pill-blue" style="font-size:10.8px;padding:2px 8px;">${escHtml(sess ? `${sess} · ` : '')}Q${escHtml(q.id)}</span>
              ${q.marks ? `<span class="pill" style="font-size:10.4px;padding:2px 7px;">${escHtml(String(q.marks))}M</span>` : ''}
            </div>
            <div class="flex" style="gap:5px;">
              <button type="button" class="btn btn-sm btn-ghost" style="min-height:26px;padding:1px 8px;font-size:11px;" data-paper-id="${escHtml(l.paperId)}" data-qid="${escHtml(q.id)}" onclick="LawStudio.launchSingleQuestion(this.dataset.paperId, this.dataset.qid, 'learn')">📖 Learn</button>
              <button type="button" class="btn btn-sm btn-primary" style="min-height:26px;padding:1px 9px;font-size:11px;" data-paper-id="${escHtml(l.paperId)}" data-qid="${escHtml(q.id)}" onclick="LawStudio.launchSingleQuestion(this.dataset.paperId, this.dataset.qid, 'practice')">Practice Q →</button>
            </div>
          </div>
          ${askTxt ? `<div class="law-sec-pyq-ask">${escHtml(askTxt)}</div>` : ''}
          ${appTxt ? `<div class="law-sec-pyq-excerpt"><strong>Application:</strong> ${escHtml(appTxt)}</div>` : ''}
          ${verdictTxt ? `<div class="law-sec-pyq-excerpt is-verdict"><strong>Verdict:</strong> ${escHtml(verdictTxt)}</div>` : ''}
        </div>`;
    }

    function buildSectionDetailDrawerHtml(act, sec, papers) {
      const pList = papers || getAllPapers();
      const rel = getActRelations(act);
      const parentSec = rel.parentOf.get(sec) || '';
      const childSecs = rel.childrenOf.get(sec) || [];
      const h = harvestProvisionDetails(act, sec, pList);
      const liveNote = getSectionNote(act, sec);
      const badge = formatSecBadge(sec);

      const relBlockHtml = (parentSec || childSecs.length) ? `
        <div class="law-sec-drawer-block">
          <div class="law-sec-drawer-head">
            <span>🧩 ${parentSec && childSecs.length ? 'Parent &amp; Sub-Sections' : (parentSec ? 'Parent Section' : `Related Sub-Sections (${childSecs.length})`)}</span>
          </div>
          <div class="law-sec-rel-row">
            ${parentSec ? `<button type="button" class="law-sec-jump-pill is-parent" data-act="${escHtml(act)}" data-sec="${escHtml(parentSec)}" onclick="LawStudio.jumpToSectionCard(this.dataset.act, this.dataset.sec)">↑ Parent: ${escHtml(formatSecBadge(parentSec))}</button>` : ''}
            ${childSecs.map(cs => `<button type="button" class="law-sec-jump-pill" data-act="${escHtml(act)}" data-sec="${escHtml(cs)}" onclick="LawStudio.jumpToSectionCard(this.dataset.act, this.dataset.sec)">${escHtml(formatSecBadge(cs))}</button>`).join('')}
          </div>
        </div>` : '';

      const provBlocks = [];
      if (h.detailsText) {
        provBlocks.push(`
          <div class="law-sec-prov-card is-bareact">
            <div class="law-sec-attr-row">
              <span class="pill pill-blue" style="font-size:10.4px;padding:2px 7px;">Bare Act / Syllabus Detail</span>
            </div>
            <div class="law-sec-prov-text">${escHtml(h.detailsText)}</div>
          </div>`);
      }
      if (h.provisions.length) {
        h.provisions.forEach(pv => {
          provBlocks.push(`
            <div class="law-sec-prov-card ${h.isParentFallback ? 'is-parent' : ''}">
              <div class="law-sec-attr-row">
                ${h.isParentFallback ? `<span class="pill pill-amber" style="font-size:10.4px;padding:2px 7px;">From parent ${escHtml(formatSecBadge(h.fallbackParentSec))}</span>` : `<span class="pill pill-purple" style="font-size:10.4px;padding:2px 7px;">ICAI Provision</span>`}
                ${renderAttrChipsHtml(pv.sources, 4)}
              </div>
              <div class="law-sec-prov-text">${escHtml(pv.text)}</div>
            </div>`);
        });
      }
      const sylVisible = h.syllabusNotes.slice(0, 3);
      const sylExtra = h.syllabusNotes.slice(3);
      const sylHtml = h.syllabusNotes.length ? `
        ${sylVisible.map(sn => `
          <div class="law-sec-syllabus-box">
            <div class="law-sec-attr-row">
              <strong style="font-size:10.8px;color:var(--green);">🆕 Syllabus / Exam Note</strong>
              ${renderAttrChipsHtml([sn.source], 1)}
            </div>
            <div>${escHtml(sn.text)}</div>
          </div>`).join('')}
        ${sylExtra.length ? `<details class="law-sec-more-details"><summary>Show ${sylExtra.length} more syllabus note${sylExtra.length === 1 ? '' : 's'}</summary>${sylExtra.map(sn => `
          <div class="law-sec-syllabus-box mb-1">
            <div class="law-sec-attr-row">
              <strong style="font-size:10.8px;color:var(--green);">🆕 Syllabus / Exam Note</strong>
              ${renderAttrChipsHtml([sn.source], 1)}
            </div>
            <div>${escHtml(sn.text)}</div>
          </div>`).join('')}</details>` : ''}` : '';

      const fullProvHtml = `
        <div class="law-sec-drawer-block">
          <div class="law-sec-drawer-head">
            <span>📖 Full Provision &amp; Details</span>
            ${h.isParentFallback ? `<span class="muted" style="font-size:10.8px;font-weight:600;">No exact PYQ cites ${escHtml(badge)}</span>` : ''}
          </div>
          ${provBlocks.length ? provBlocks.join('') : `<div class="muted" style="font-size:12.6px;line-height:1.5;">Bare-Act summary shown above. No past-paper excerpt cites this exact clause yet — tap <strong>+ Add Note</strong> below to save your own memory hook.</div>`}
          ${sylHtml}
        </div>`;

      const pyqVisible = h.exactLinked.slice(0, 6);
      const pyqExtra = h.exactLinked.slice(6);
      const pyqBlockHtml = h.exactLinked.length ? `
        <div class="law-sec-drawer-block">
          <div class="law-sec-drawer-head">
            <span>🎯 Tested in PYQs (${h.exactLinked.length})</span>
          </div>
          <div class="law-sec-pyq-list">
            ${pyqVisible.map(renderPyqDetailItemHtml).join('')}
          </div>
          ${pyqExtra.length ? `<details class="law-sec-more-details"><summary>Show ${pyqExtra.length} more PYQ${pyqExtra.length === 1 ? '' : 's'}</summary><div class="law-sec-pyq-list">${pyqExtra.map(renderPyqDetailItemHtml).join('')}</div></details>` : ''}
        </div>` : (h.parentLinkedCount && h.fallbackParentSec ? `
        <div class="law-sec-drawer-block" style="padding:9px 12px;">
          <div class="flex-between" style="gap:8px;">
            <span class="muted" style="font-size:12.2px;">Not cited directly in loaded PYQs — parent <strong>${escHtml(formatSecBadge(h.fallbackParentSec))}</strong> appears in ${h.parentLinkedCount} PYQ${h.parentLinkedCount === 1 ? '' : 's'}.</span>
            <button type="button" class="law-sec-jump-pill is-parent" data-act="${escHtml(act)}" data-sec="${escHtml(h.fallbackParentSec)}" onclick="LawStudio.jumpToSectionCard(this.dataset.act, this.dataset.sec)">Open ${escHtml(formatSecBadge(h.fallbackParentSec))} →</button>
          </div>
        </div>` : '');

      const trapVisible = h.traps.slice(0, 4);
      const trapExtra = h.traps.slice(4);
      const trapBlockHtml = h.traps.length ? `
        <div class="law-sec-drawer-block">
          <div class="law-sec-drawer-head">
            <span style="color:var(--amber);">⚠ Common Exam Traps (${h.traps.length})</span>
            <span class="muted" style="font-size:10.8px;font-weight:600;">Questions where students confuse ${escHtml(badge)}</span>
          </div>
          ${trapVisible.map(renderTrapItemHtml).join('')}
          ${trapExtra.length ? `<details class="law-sec-more-details"><summary>Show ${trapExtra.length} more exam trap${trapExtra.length === 1 ? '' : 's'}</summary><div style="display:flex;flex-direction:column;gap:6px;">${trapExtra.map(renderTrapItemHtml).join('')}</div></details>` : ''}
        </div>` : '';

      return `
        <div class="law-sec-drawer">
          ${relBlockHtml}
          ${fullProvHtml}
          ${pyqBlockHtml}
          ${trapBlockHtml}
          <div class="law-sec-actions-row">
            <div class="flex" style="gap:6px;">
              <button type="button" class="btn btn-sm ${liveNote ? 'btn-primary' : 'btn-ghost'}" data-act="${escHtml(act)}" data-sec="${escHtml(sec)}" onclick="LawStudio.openSectionNoteBtn(this)">${liveNote ? '📝 Edit Note' : '📝 Add Note'}</button>
              <button type="button" class="btn btn-sm btn-purple" data-act="${escHtml(act)}" data-sec="${escHtml(sec)}" onclick="LawStudio.drillSectionCard(this.dataset.act, this.dataset.sec)">⚡ Drill Card</button>
            </div>
            <button type="button" class="btn btn-sm btn-ghost" data-act="${escHtml(act)}" data-sec="${escHtml(sec)}" onclick="LawStudio.toggleSectionExpand(this.dataset.act, this.dataset.sec)">Collapse ▴</button>
          </div>
        </div>`;
    }

    function findSectionCardEl(act, sec) {
      const targetKey = expandKey(act, sec);
      const listEl = document.getElementById('law-sec-index-list');
      if (!listEl) return null;
      const cards = listEl.querySelectorAll('.law-sec-card');
      for (let i = 0; i < cards.length; i++) {
        if (cards[i].dataset && cards[i].dataset.secKey === targetKey) return cards[i];
      }
      return null;
    }

    function cancelSectionCloseTimer(key) {
      const t = sectionCloseTimers.get(key);
      if (t !== undefined) {
        clearTimeout(t);
        sectionCloseTimers.delete(key);
      }
    }

    function updateExpandBtnVisual(btn, isOpen) {
      if (!btn) return;
      btn.classList.toggle('active', isOpen);
      btn.setAttribute('aria-expanded', String(isOpen));
      const lbl = btn.querySelector ? btn.querySelector('.law-chev-lbl') : null;
      if (lbl) {
        lbl.textContent = isOpen ? 'Hide' : 'Details';
      } else {
        btn.innerHTML = `<span class="law-chev" aria-hidden="true">▾</span> <span class="law-chev-lbl">${isOpen ? 'Hide' : 'Details'}</span>`;
      }
    }

    function toggleSectionExpand(act, sec) {
      if (!act || !sec) return false;
      const canon = resolveCanonicalSec(act, sec) || sec;
      const key = expandKey(act, canon);
      const willOpen = !expandedSectionKeys.has(key);
      const card = findSectionCardEl(act, canon);

      if (willOpen) {
        expandedSectionKeys.add(key);
        cancelSectionCloseTimer(key);
        if (!card) return true;
        card.classList.remove('is-closing');
        card.classList.add('is-expanded');
        const bodyHit = card.querySelector('.law-sec-expand-hit');
        if (bodyHit) bodyHit.setAttribute('aria-expanded', 'true');
        updateExpandBtnVisual(card.querySelector('.law-sec-expand-btn'), true);
        const slot = card.querySelector('.law-sec-drawer-slot');
        if (slot) {
          slot.innerHTML = buildSectionDetailDrawerHtml(act, canon, getAllPapers());
        }
        return true;
      }

      expandedSectionKeys.delete(key);
      cancelSectionCloseTimer(key);
      if (!card) return false;
      card.classList.remove('is-expanded');
      const bodyHit = card.querySelector('.law-sec-expand-hit');
      if (bodyHit) bodyHit.setAttribute('aria-expanded', 'false');
      updateExpandBtnVisual(card.querySelector('.law-sec-expand-btn'), false);
      const slot = card.querySelector('.law-sec-drawer-slot');
      if (window.FX?.getMotionLevel?.() === 'reduced') {
        card.classList.remove('is-closing');
        if (slot) slot.innerHTML = '';
      } else {
        card.classList.add('is-closing');
        const timerId = setTimeout(() => {
          sectionCloseTimers.delete(key);
          if (expandedSectionKeys.has(key)) return;
          card.classList.remove('is-closing');
          if (slot) slot.innerHTML = '';
          const liveCard = findSectionCardEl(act, canon);
          if (liveCard && liveCard !== card && !expandedSectionKeys.has(key)) {
            liveCard.classList.remove('is-closing');
            const liveSlot = liveCard.querySelector('.law-sec-drawer-slot');
            if (liveSlot) liveSlot.innerHTML = '';
          }
        }, 175);
        sectionCloseTimers.set(key, timerId);
      }
      return false;
    }

    function getFilteredSectionRows(papers) {
      const pList = papers || getAllPapers();
      ensureSectionIndexCache(pList);
      const qLow = secQuery.trim().toLowerCase();
      const rows = [];
      Object.entries(SECTION_DICT).forEach(([act, map]) => {
        if (secActFilter !== 'ALL' && secActFilter !== 'STARRED' && act !== secActFilter) return;
        const sortedKeys = secCacheSortedByAct.get(act) || sortActSectionKeys(Object.keys(map || {}));
        sortedKeys.forEach(sec => {
          const desc = map[sec];
          const starred = isSecStarred(act, sec);
          const note = getSectionNote(act, sec);
          const updated = isUpdatedProvision(desc);
          if (secActFilter === 'STARRED' && !starred) return;
          if (secModeFilter === 'starred' && !starred) return;
          if (secModeFilter === 'noted' && !note) return;
          if (secModeFilter === 'updated' && !updated) return;
          const normLow = normalizeSecToken(sec).toLowerCase();
          const mapKey = `${act}::${normLow}`;
          const linked = secCachePyqMap.get(mapKey) || [];
          if (secModeFilter === 'pyq' && !linked.length) return;
          const badge = formatSecBadge(sec);
          if (!qLow) {
            rows.push({ act, sec, badge, desc, linked, starred, note, updated });
          } else {
            const hay = secCacheSearchMap.get(mapKey) || `${act} ${badge} sec ${sec} ${desc}`.toLowerCase();
            if (hay.includes(qLow) || (note && note.toLowerCase().includes(qLow))) {
              rows.push({ act, sec, badge, desc, linked, starred, note, updated });
            }
          }
        });
      });
      return rows;
    }

    function jumpToSectionCard(act, sec) {
      if (!act || !sec || !SECTION_DICT[act]) return false;
      const canon = resolveCanonicalSec(act, sec);
      if (!canon) return false;
      const key = expandKey(act, canon);
      cancelSectionCloseTimer(key);
      const existingCard = findSectionCardEl(act, canon);
      if (existingCard) existingCard.classList.remove('is-closing');
      expandedSectionKeys.add(key);

      if (secActFilter !== act) {
        if (secActFilter !== 'ALL') {
          secActFilter = act;
        } else {
          const allIdx = getFilteredSectionRows(getAllPapers()).findIndex(r => r.act === act && r.sec === canon);
          if (allIdx >= 80 || allIdx === -1) secActFilter = act;
        }
      }
      if (secModeFilter !== 'all') {
        const curRows = getFilteredSectionRows(getAllPapers());
        if (!curRows.some(r => r.act === act && r.sec === canon)) secModeFilter = 'all';
      }
      if (secQuery.trim()) {
        const curRows = getFilteredSectionRows(getAllPapers());
        if (!curRows.some(r => r.act === act && r.sec === canon)) {
          secQuery = '';
          const inp = document.getElementById('law-sec-search');
          if (inp) inp.value = '';
        }
      }
      const papers = getAllPapers();
      const rows = getFilteredSectionRows(papers);
      const targetIdx = rows.findIndex(r => r.act === act && r.sec === canon);
      if (targetIdx >= secVisibleLimit) {
        secVisibleLimit = Math.ceil((targetIdx + 1) / 80) * 80;
      }
      if (hooks.onOpenReference && !document.getElementById('law-sec-index-list')) {
        hooks.onOpenReference('browse', { force: true, resetScroll: false });
      } else {
        refreshSectionTabChrome();
      }
      const alignToCard = () => {
        const card = findSectionCardEl(act, canon);
        if (!card) return null;
        card.scrollIntoView({ behavior: 'auto', block: 'start' });
        return card;
      };
      requestAnimationFrame(() => {
        const card = alignToCard();
        if (!card) return;
        card.classList.remove('is-jump-flash');
        void card.offsetWidth;
        card.classList.add('is-jump-flash');
        setTimeout(() => card.classList.remove('is-jump-flash'), 1300);
        window.FX?.triggerClassAnim?.(card, 'jump-arrive-glow', 1100, { fullOnly: true, respectExam: true });
        // Re-align once content-visibility:auto resolves heights of cards above
        requestAnimationFrame(() => {
          const c2 = findSectionCardEl(act, canon);
          if (c2) {
            const sm = parseFloat(getComputedStyle(c2).scrollMarginTop) || 68;
            if (Math.abs(c2.getBoundingClientRect().top - sm) > 20) {
              c2.scrollIntoView({ behavior: 'auto', block: 'start' });
            }
          }
        });
      });
      return true;
    }

    function drillSectionCard(act, sec) {
      if (!act || !sec || !SECTION_DICT[act]) return false;
      const canon = resolveCanonicalSec(act, sec) || sec;
      const { pool, all } = buildActCardsPool(act);
      const target = pool.find(x => x.act === act && x.sec === canon) || all.find(x => x.act === act && x.sec === canon);
      if (!target) return false;
      cardsDeckKey = act;
      cardsMode = 'sec2law';
      const rest = pool.filter(x => x.uid !== target.uid).sort(() => Math.random() - 0.5);
      const limit = cardsSize >= 999 ? (1 + rest.length) : Math.max(1, cardsSize);
      const items = [target, ...rest.slice(0, limit - 1)].map(it => Object.assign({}, it));
      cardsSession = { items, idx: 0, flipped: false, score: 0, missed: [], done: false };
      if (hooks.onOpenReference) hooks.onOpenReference('cards', { force: true, resetScroll: true });
      else { refMode = 'cards'; renderReferenceHost(); window.scrollTo({ top: 0, behavior: 'instant' }); }
      return true;
    }

    function refreshSectionTabChrome(opts = {}) {
      const papers = getAllPapers();
      const tabsEl = document.getElementById('law-sec-act-tabs');
      if (tabsEl) setHtmlKeepingSlidePill(tabsEl, buildSectionActTabsHtml());
      const modeEl = document.getElementById('law-sec-mode-bar');
      if (modeEl) setHtmlKeepingSlidePill(modeEl, buildSectionModeBarHtml(papers));
      const actBarEl = document.getElementById('law-act-note-slot');
      if (actBarEl) actBarEl.innerHTML = buildActNoteBarHtml();
      const listEl = document.getElementById('law-sec-index-list');
      if (listEl) listEl.innerHTML = buildSectionIndexCardsHtml(papers);
      syncLawPills(opts.instantPills !== false);
    }

    function setSectionTab(tabKey) {
      secActFilter = tabKey || 'ALL';
      secVisibleLimit = 80;
      if (tabKey === 'STARRED') secModeFilter = 'all';
      refreshSectionTabChrome({ instantPills: false });
      const listWrap = document.getElementById('law-sec-index-list');
      if (listWrap) window.FX?.triggerClassAnim?.(listWrap, 'filter-settle', 260);
    }

    function setSectionMode(mode) {
      secModeFilter = mode || 'all';
      secVisibleLimit = 80;
      if (secActFilter === 'STARRED' && mode === 'starred') secModeFilter = 'all';
      refreshSectionTabChrome({ instantPills: false });
      const listWrap = document.getElementById('law-sec-index-list');
      if (listWrap) window.FX?.triggerClassAnim?.(listWrap, 'filter-settle', 260);
    }

    function loadMoreSections(showAll = false) {
      secVisibleLimit = showAll ? 10000 : (secVisibleLimit + 80);
      const listEl = document.getElementById('law-sec-index-list');
      if (listEl) listEl.innerHTML = buildSectionIndexCardsHtml(getAllPapers());
    }

    function clearSectionFilters() {
      if (secSearchDebounceTimer) { clearTimeout(secSearchDebounceTimer); secSearchDebounceTimer = null; }
      secQuery = '';
      secModeFilter = 'all';
      secVisibleLimit = 80;
      const inp = document.getElementById('law-sec-search');
      if (inp) inp.value = '';
      refreshSectionTabChrome({ instantPills: false });
      const listWrap = document.getElementById('law-sec-index-list');
      if (listWrap) window.FX?.triggerClassAnim?.(listWrap, 'filter-settle', 260);
    }

    function scheduleSectionSearch(qVal) {
      const next = String(qVal ?? '');
      if (secSearchDebounceTimer) { clearTimeout(secSearchDebounceTimer); secSearchDebounceTimer = null; }
      if (!next.trim()) {
        updateSectionFilter('', null);
        return;
      }
      secSearchDebounceTimer = setTimeout(() => {
        secSearchDebounceTimer = null;
        updateSectionFilter(next, null);
      }, 90);
    }

    function updateSectionFilter(qVal, actVal) {
      const papers = getAllPapers();
      if (qVal !== null) {
        if (secSearchDebounceTimer) { clearTimeout(secSearchDebounceTimer); secSearchDebounceTimer = null; }
        secQuery = qVal;
        secVisibleLimit = 80;
        const inp = document.getElementById('law-sec-search');
        if (inp && inp.value !== secQuery) inp.value = secQuery;
      }
      if (actVal !== null) {
        secActFilter = actVal;
        secVisibleLimit = 80;
        if (actVal === 'STARRED') secModeFilter = 'all';
      }
      const tabsEl = document.getElementById('law-sec-act-tabs');
      if (tabsEl && actVal !== null) setHtmlKeepingSlidePill(tabsEl, buildSectionActTabsHtml());
      const modeEl = document.getElementById('law-sec-mode-bar');
      if (modeEl && actVal !== null) setHtmlKeepingSlidePill(modeEl, buildSectionModeBarHtml(papers));
      const actBarEl = document.getElementById('law-act-note-slot');
      if (actBarEl && actVal !== null) actBarEl.innerHTML = buildActNoteBarHtml();
      const listEl = document.getElementById('law-sec-index-list');
      if (listEl) listEl.innerHTML = buildSectionIndexCardsHtml(papers);
      if (actVal !== null) {
        syncLawPills(false);
        if (listEl) window.FX?.triggerClassAnim?.(listEl, 'filter-settle', 260);
      }
    }

    function toggleStarSection(act, sec) {
      const k = secStarKey(act, sec);
      const map = safeCopyMap(lawProgress.starredSections);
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
      const papers = getAllPapers();
      const tabsEl = document.getElementById('law-sec-act-tabs');
      if (tabsEl) setHtmlKeepingSlidePill(tabsEl, buildSectionActTabsHtml());
      let animTarget = btn;
      if (secActFilter === 'STARRED' || secModeFilter === 'starred') {
        const modeEl = document.getElementById('law-sec-mode-bar');
        if (modeEl) setHtmlKeepingSlidePill(modeEl, buildSectionModeBarHtml(papers));
        const listEl = document.getElementById('law-sec-index-list');
        if (listEl) {
          listEl.innerHTML = buildSectionIndexCardsHtml(papers);
          if (isNow) {
            animTarget = null;
            const stars = listEl.querySelectorAll ? listEl.querySelectorAll('.law-star-btn') : [];
            for (let i = 0; i < stars.length; i++) {
              const el = stars[i];
              if (el.dataset && el.dataset.act === act && el.dataset.sec === sec) {
                animTarget = el;
                break;
              }
            }
          }
        }
      } else {
        btn.classList.toggle('active', isNow);
        btn.setAttribute('aria-pressed', String(isNow));
        btn.setAttribute('aria-label', `${isNow ? 'Unstar' : 'Star'} ${formatSecBadge(sec)}`);
        btn.title = isNow ? 'Remove star' : 'Star as important';
        btn.textContent = isNow ? '★' : '☆';
        const card = btn.closest ? btn.closest('.gloss-card') : null;
        if (card) {
          card.classList.toggle('is-starred', isNow);
          const isUpd = btn.dataset.updated === '1';
          const hasPyq = btn.dataset.pyq === '1';
          card.style.setProperty('--gloss-accent', isNow ? 'var(--amber)' : (isUpd ? 'var(--green)' : (hasPyq ? 'var(--purple)' : 'var(--accent)')));
        }
      }
      syncLawPills(true);
      if (isNow && animTarget) {
        window.FX?.triggerClassAnim?.(animTarget, 'star-pop', 440, { fullOnly: true, respectExam: true });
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
            <button type="button" id="law-note-save-btn" class="btn btn-success btn-sm" onclick="LawStudio.saveNoteFromModal(this)">Save Note</button>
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
            <button type="button" id="law-note-save-btn" class="btn btn-success btn-sm" onclick="LawStudio.saveNoteFromModal(this)">Save Note</button>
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
      const refHost = document.getElementById('ref-law-host');
      const refVisible = !!(refHost && !refHost.classList.contains('hidden'));
      if (refVisible && document.getElementById('law-sec-index-list')) refreshSectionTabChrome();
      else if (refVisible && document.getElementById('law-cards-stage')) renderCardsStageOnly();
      if (runner) renderRunner();
      if (hooks.onRefStatsChanged) hooks.onRefStatsChanged();
      if (hooks.onNotesChanged) hooks.onNotesChanged();
    }

    function saveNoteFromModal(btn = null) {
      if (!activeNoteTarget) return;
      const txt = (document.getElementById('law-note-textarea')?.value || '').trim();
      const target = activeNoteTarget;
      const saveBtn = btn || document.getElementById('law-note-save-btn');
      if (saveBtn) {
        window.FX?.morphButtonLabel?.(saveBtn, '✓ Saved', 1200);
      }
      if (target.kind === 'section') setSectionNote(target.act, target.sec, txt);
      else setActNote(target.act, txt);
      hooks.closeModal();
      refreshAfterLawNoteEdit();
      if (target.kind === 'section') {
        const canon = resolveCanonicalSec(target.act, target.sec) || target.sec;
        const cardEl = findSectionCardEl(target.act, canon) || document.getElementById('law-flash-inner');
        if (cardEl) {
          window.FX?.triggerClassAnim?.(cardEl, 'card-saved-pulse', 900, { fullOnly: true, respectExam: true });
        }
      } else {
        const actBar = document.querySelector('#law-act-note-slot .act-note-bar');
        if (actBar) {
          window.FX?.triggerClassAnim?.(actBar, 'card-saved-pulse', 900, { fullOnly: true, respectExam: true });
        }
      }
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
      const actCardsDeck = (secActFilter && secModeFilter !== 'all')
        ? `${secActFilter}::${secModeFilter.toUpperCase()}`
        : secActFilter;
      return `
        <div class="act-note-bar mb-3">
          <div style="min-width:0;flex:1 1 200px;">
            <div style="font-size:11.6px;font-weight:800;color:var(--accent);letter-spacing:0.02em;">📝 ${escHtml(short)} — PERSONAL ACT NOTE</div>
            <div class="muted" style="font-size:12.8px;margin-top:2px;white-space:pre-line;line-height:1.48;">${note ? escHtml(note) : `Add your own summary, mnemonics, key exceptions, or revision cheat lines for ${escHtml(short)}.`}</div>
          </div>
          <div class="flex" style="gap:6px;flex-shrink:0;">
            <button type="button" class="btn btn-sm ${note ? 'btn-primary' : 'btn-ghost'}" data-act="${escHtml(secActFilter)}" onclick="LawStudio.openActNoteBtn(this)">${note ? 'Edit Note' : '+ Act Note'}</button>
            <button type="button" class="btn btn-sm btn-purple" data-deck="${escHtml(actCardsDeck)}" onclick="LawStudio.openActCards(this.dataset.deck)">⚡ Cards</button>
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
      const qToPaper = getCachedPyqMap(papers);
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
      const deckForBtn = secActFilter === 'STARRED'
        ? (secModeFilter !== 'all' ? `STARRED::${secModeFilter.toUpperCase()}` : 'STARRED')
        : (secActFilter !== 'ALL' && secModeFilter !== 'all'
          ? `${secActFilter}::${secModeFilter.toUpperCase()}`
          : (secModeFilter !== 'all' ? secModeFilter.toUpperCase() : secActFilter));
      return `
        <button type="button" aria-pressed="${secModeFilter === 'all'}" data-mode="all" class="btn btn-sm sec-mode-btn ${secModeFilter === 'all' ? 'btn-primary active' : 'btn-ghost'}" onclick="LawStudio.setSectionMode(this.dataset.mode)">All</button>
        ${secActFilter !== 'STARRED' ? `<button type="button" aria-pressed="${secModeFilter === 'starred'}" data-mode="starred" class="btn btn-sm sec-mode-btn ${secModeFilter === 'starred' ? 'btn-amber active' : 'btn-ghost'}" onclick="LawStudio.setSectionMode(this.dataset.mode)">★ Starred</button>` : ''}
        <button type="button" aria-pressed="${secModeFilter === 'noted'}" data-mode="noted" class="btn btn-sm sec-mode-btn ${secModeFilter === 'noted' ? 'btn-primary active' : 'btn-ghost'}" onclick="LawStudio.setSectionMode(this.dataset.mode)">📝 Noted${notedTotal ? ` (${notedTotal})` : ''}</button>
        <button type="button" aria-pressed="${secModeFilter === 'pyq'}" data-mode="pyq" class="btn btn-sm sec-mode-btn ${secModeFilter === 'pyq' ? 'btn-purple active' : 'btn-ghost'}" onclick="LawStudio.setSectionMode(this.dataset.mode)">PYQs (${pyqTotal})</button>
        <button type="button" aria-pressed="${secModeFilter === 'updated'}" data-mode="updated" class="btn btn-sm sec-mode-btn ${secModeFilter === 'updated' ? 'btn-success active' : 'btn-ghost'}" onclick="LawStudio.setSectionMode(this.dataset.mode)">🆕 Updated${updTotal ? ` (${updTotal})` : ''}</button>
        <button type="button" class="btn btn-sm btn-ghost" data-deck="${escHtml(deckForBtn)}" onclick="LawStudio.openActCards(this.dataset.deck)" title="Practice these provisions as flashcards">⚡ Cards</button>`;
    }

    function buildSectionIndexCardsHtml(papers) {
      const pList = papers || getAllPapers();
      const rows = getFilteredSectionRows(pList);
      if (!rows.length) {
        if (secActFilter === 'STARRED' || secModeFilter === 'starred') {
          return `<div class="card muted" style="text-align:center;padding:24px 16px;">No starred sections here yet. Tap <strong>☆</strong> on any section card to bookmark important provisions!</div>`;
        }
        if (secModeFilter === 'noted') {
          return `<div class="card muted" style="text-align:center;padding:24px 16px;">No section notes here yet. Tap <strong>📝</strong> on any section card to save your own memory hooks or exam traps!</div>`;
        }
        return `<div class="card muted" style="text-align:center;padding:24px 16px;">No sections matched your filter. Try "32(2)", "69(2)", "caveat", or "small company". <button type="button" class="btn btn-sm btn-ghost mt-2" onclick="LawStudio.clearSectionFilters()">Clear filters</button></div>`;
      }
      const totalMatched = rows.length;
      const shown = rows.slice(0, secVisibleLimit);
      const remaining = totalMatched - shown.length;
      return `
        <div class="flex-between mb-2" style="padding:0 2px;">
          <span class="muted" style="font-size:12px;">Showing <strong>${shown.length}</strong> of <strong>${totalMatched}</strong> provisions${secActFilter !== 'ALL' && secActFilter !== 'STARRED' ? ` in <strong>${escHtml(shortActLabel(secActFilter))}</strong>` : ''} · Tap any card for full details</span>
          ${(secQuery || secModeFilter !== 'all') ? `<button type="button" class="btn btn-sm btn-ghost" style="min-height:26px;padding:1px 8px;font-size:11.4px;" onclick="LawStudio.clearSectionFilters()">Reset filters</button>` : ''}
        </div>
        <div class="gloss-grid">${shown.map(r => {
          const sKey = expandKey(r.act, r.sec);
          const isOpen = expandedSectionKeys.has(sKey);
          const accent = r.starred ? 'var(--amber)' : (r.updated ? 'var(--green)' : (r.linked.length ? 'var(--purple)' : 'var(--accent)'));
          return `
          <div class="gloss-card law-sec-card ${r.starred ? 'is-starred' : ''} ${r.note ? 'is-noted' : ''} ${isOpen ? 'is-expanded' : ''}" data-sec-key="${escHtml(sKey)}" style="--gloss-accent:${accent};">
            <div class="law-sec-head">
              <div class="law-sec-badges">
                <span class="pill pill-purple" style="font-weight:800;">${escHtml(r.badge)}</span>
                ${r.linked.length ? `<span class="pill pill-blue" style="font-size:10.6px;padding:2px 7px;">PYQ ×${r.linked.length}</span>` : ''}
                ${r.updated ? `<span class="pill pill-green" style="font-size:10.2px;padding:2px 6px;">Updated</span>` : ''}
                <span class="muted" style="font-size:11.2px;">${escHtml(shortActLabel(r.act))}</span>
              </div>
              <div class="flex" style="gap:4px;flex-wrap:nowrap;flex-shrink:0;">
                <button type="button" class="law-note-btn ${r.note ? 'active' : ''}" aria-label="${r.note ? 'Edit note for' : 'Add note for'} ${escHtml(r.badge)}" title="${r.note ? 'Edit personal note' : 'Add personal note'}" data-act="${escHtml(r.act)}" data-sec="${escHtml(r.sec)}" onclick="LawStudio.openSectionNoteBtn(this)">📝</button>
                <button type="button" class="law-star-btn ${r.starred ? 'active' : ''}" aria-pressed="${r.starred}" aria-label="${r.starred ? 'Unstar' : 'Star'} ${escHtml(r.badge)}" title="${r.starred ? 'Remove star' : 'Star as important'}" data-act="${escHtml(r.act)}" data-sec="${escHtml(r.sec)}" data-pyq="${r.linked.length ? '1' : '0'}" data-updated="${r.updated ? '1' : '0'}" onclick="LawStudio.toggleStarSectionBtn(this)">${r.starred ? '★' : '☆'}</button>
              </div>
            </div>
            <div class="gloss-def-text law-sec-expand-hit" role="button" tabindex="0" aria-expanded="${isOpen}" data-act="${escHtml(r.act)}" data-sec="${escHtml(r.sec)}" onclick="LawStudio.toggleSectionExpand(this.dataset.act, this.dataset.sec)" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();LawStudio.toggleSectionExpand(this.dataset.act, this.dataset.sec);}">${escHtml(r.desc)}</div>
            ${r.note ? `<button type="button" class="note-snippet" data-act="${escHtml(r.act)}" data-sec="${escHtml(r.sec)}" onclick="LawStudio.openSectionNoteBtn(this)" title="Edit your note">📝 ${escHtml(r.note)}</button>` : ''}
            <div class="law-sec-foot">
              <div class="law-sec-pyq-chips">
                ${r.linked.slice(0, 6).map(l => `<button type="button" class="btn btn-sm btn-ghost" style="min-height:26px;padding:1px 8px;font-size:11.2px;" data-paper-id="${escHtml(l.paperId)}" data-qid="${escHtml(l.q.id)}" onclick="LawStudio.launchSingleQuestion(this.dataset.paperId, this.dataset.qid, 'practice')">Q${escHtml(l.q.id)}${l.session ? ` · ${escHtml(l.session)}` : ''}</button>`).join('')}
                ${r.linked.length > 6 ? `<span class="muted" style="font-size:11px;align-self:center;">+${r.linked.length - 6} more</span>` : ''}
              </div>
              <button type="button" class="law-sec-expand-btn ${isOpen ? 'active' : ''}" aria-expanded="${isOpen}" data-act="${escHtml(r.act)}" data-sec="${escHtml(r.sec)}" onclick="LawStudio.toggleSectionExpand(this.dataset.act, this.dataset.sec)"><span class="law-chev" aria-hidden="true">▾</span> <span class="law-chev-lbl">${isOpen ? 'Hide' : 'Details'}</span></button>
            </div>
            <div class="law-sec-drawer-slot">${isOpen ? buildSectionDetailDrawerHtml(r.act, r.sec, pList) : ''}</div>
          </div>`;
        }).join('')}</div>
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
              <input id="law-sec-search" type="text" value="${escHtml(secQuery)}" placeholder="Search section # (e.g. 32(2)), provision text, or note..." oninput="LawStudio.scheduleSectionSearch(this.value)" />
            </div>
            <div id="law-sec-mode-bar" class="law-sec-mode-bar">${buildSectionModeBarHtml(papers)}</div>
          </div>
          <div class="muted mt-2" style="font-size:11.6px;">Strictly your <strong>6 CA Foundation Paper 2 syllabus Acts</strong> · Tap a card or <strong>▾ Details</strong> for full provision, PYQs &amp; exam traps.</div>
        </div>
        <div id="law-act-note-slot">${buildActNoteBarHtml()}</div>
        <div id="law-sec-index-list">${buildSectionIndexCardsHtml(papers)}</div>`;
    }

    /* ---------- ACT & SECTION 3D FLASHCARDS + 4-OPTION QUIZ ---------- */
    function buildActCardsPool(deckKey, papers = getAllPapers()) {
      const qToPaper = getCachedPyqMap(papers);
      const all = [];
      Object.entries(SECTION_DICT).forEach(([act, map]) => {
        const sortedKeys = getSortedSectionKeys(act, papers);
        sortedKeys.forEach(sec => {
          const desc = map[sec];
          const badge = formatSecBadge(sec);
          const linked = qToPaper.get(`${act}::${normalizeSecToken(sec).toLowerCase()}`) || [];
          const starred = isSecStarred(act, sec);
          const note = getSectionNote(act, sec);
          const updated = isUpdatedProvision(desc);
          all.push({ act, shortAct: shortActLabel(act), sec, badge, desc, linked, starred, note, updated, uid: secStarKey(act, sec) });
        });
      });
      if (deckKey && deckKey.includes('::')) {
        const [actPart, modePart] = deckKey.split('::');
        let pool = actPart === 'STARRED'
          ? all.filter(x => x.starred)
          : (SECTION_DICT[actPart] ? all.filter(x => x.act === actPart) : all);
        if (modePart === 'STARRED') pool = pool.filter(x => x.starred);
        else if (modePart === 'PYQ') pool = pool.filter(x => x.linked.length > 0);
        else if (modePart === 'NOTED') pool = pool.filter(x => !!x.note);
        else if (modePart === 'UPDATED') pool = pool.filter(x => x.updated);
        return { pool, all };
      }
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
      startActCardsSession(deckKey || 'ALL', mode || cardsMode || 'sec2law', null);
      if (hooks.onOpenReference) hooks.onOpenReference('cards', { force: true, resetScroll: true });
      else { refMode = 'cards'; renderReferenceHost(); window.scrollTo({ top: 0, behavior: 'instant' }); }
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
      if (!cardsSession || cardsSession.done || cardsMode === 'quiz' || !cardsSession.flipped) return;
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
      const nextCardEl = document.getElementById('law-flash-inner');
      if (nextCardEl) window.FX?.triggerClassAnim?.(nextCardEl, 'flash-enter-in', 320);
    }

    function answerActQuiz(choiceIdx) {
      if (!cardsSession || cardsSession.done || cardsMode !== 'quiz') return;
      const cur = cardsSession.items[cardsSession.idx];
      const idx = Number(choiceIdx);
      if (!cur || cur.pickedIdx !== null || !Number.isInteger(idx) || idx < 0 || idx >= (cur.choices || []).length) return;
      cur.pickedIdx = idx;
      if (idx === cur.correctIdx) cardsSession.score++;
      else cardsSession.missed.push(cur);
      renderCardsStageOnly();
    }

    function nextActCard() {
      if (!cardsSession || cardsSession.done) return;
      if (cardsMode === 'quiz') {
        const cur = cardsSession.items[cardsSession.idx];
        if (!cur || cur.pickedIdx === null) return;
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
      const nextCardEl = document.getElementById('law-flash-inner');
      if (nextCardEl) window.FX?.triggerClassAnim?.(nextCardEl, 'flash-enter-in', 320);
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
      const sel = document.getElementById('law-cards-deck-select');
      if (sel && sel.options) {
        const counts = getCounts();
        for (let i = 0; i < sel.options.length; i++) {
          const opt = sel.options[i];
          if (opt.value === 'STARRED') opt.textContent = `★ Starred Sections (${counts.starredSections})`;
          else if (opt.value === 'NOTED') opt.textContent = `📝 Noted Sections (${counts.notedSections})`;
        }
      }
      const shuffleBtn = document.getElementById('law-cards-shuffle-btn');
      if (shuffleBtn) shuffleBtn.dataset.deck = cardsDeckKey;
      const el = document.getElementById('law-cards-stage');
      if (el) el.innerHTML = buildCardsStageInner();
      bindLawCardSwipe();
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
          <div class="muted mb-3" style="font-size:13px;">${s.score === s.items.length ? 'Every single section nailed!' : s.missed.length ? `${s.missed.length} provision${s.missed.length === 1 ? '' : 's'} missed${cardsMode !== 'quiz' ? ' (auto-starred for revision!)' : '.'}` : `${s.items.length - s.score} provision${s.items.length - s.score === 1 ? '' : 's'} unanswered.`}</div>
          <div class="flex" style="justify-content:center;">
            ${s.missed.length ? `<button type="button" class="btn btn-amber btn-sm" onclick="LawStudio.retryMissedActCards()">↻ Retry ${s.missed.length} Missed</button>` : ''}
            <button type="button" class="btn btn-primary btn-sm" data-deck="${escHtml(cardsDeckKey)}" onclick="LawStudio.setCardsConfig('deck', this.dataset.deck)">↻ New Shuffle</button>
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
                ${cur.linked.slice(0, 4).map(l => `<button type="button" class="btn btn-sm btn-ghost" style="min-height:25px;padding:1px 7px;font-size:11px;" data-paper-id="${escHtml(l.paperId)}" data-qid="${escHtml(l.q.id)}" onclick="LawStudio.launchSingleQuestion(this.dataset.paperId, this.dataset.qid, 'practice')">Q${escHtml(l.q.id)}${l.session ? ` · ${escHtml(l.session)}` : ''}</button>`).join('')}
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
                ${cur.linked.slice(0, 4).map(l => `<button type="button" class="btn btn-sm btn-ghost" style="min-height:25px;padding:1px 7px;font-size:11px;" data-paper-id="${escHtml(l.paperId)}" data-qid="${escHtml(l.q.id)}" onclick="LawStudio.launchSingleQuestion(this.dataset.paperId, this.dataset.qid, 'practice')">Q${escHtml(l.q.id)}${l.session ? ` · ${escHtml(l.session)}` : ''}</button>`).join('')}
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
      let combinedOpt = '';
      if (cardsDeckKey && cardsDeckKey.includes('::')) {
        const [actPart, modePart] = cardsDeckKey.split('::');
        const modeNames = { PYQ: 'PYQs', STARRED: 'Starred', NOTED: 'Noted', UPDATED: 'Updated' };
        const actLabel = actPart === 'STARRED' ? '★ Starred' : shortActLabel(actPart);
        combinedOpt = `<option value="${escHtml(cardsDeckKey)}" selected>${escHtml(actLabel)} · ${escHtml(modeNames[modePart] || modePart)}</option>`;
      }
      return `
        <div class="card mb-3" style="padding:12px 13px;">
          <div class="law-cards-toolbar">
            <select id="law-cards-deck-select" aria-label="Act Flashcard Deck" onchange="LawStudio.setCardsConfig('deck', this.value)">
              ${combinedOpt}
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
            <button type="button" id="law-cards-shuffle-btn" class="btn btn-sm btn-ghost" data-deck="${escHtml(cardsDeckKey)}" onclick="LawStudio.setCardsConfig('deck', (document.getElementById('law-cards-deck-select') || {}).value || this.dataset.deck)">↻ Shuffle</button>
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
            ${entries.map(({ meta, hit }) => {
              const qTxt = String(hit.q.question || '');
              return `
              <div class="surface-row flex-between" style="border-left:3px solid ${SM2.isDueToday(meta) ? 'var(--red)' : 'var(--amber)'};">
                <div style="flex:1 1 250px;min-width:0;">
                  <div class="flex" style="gap:6px;margin-bottom:4px;">
                    <span class="pill pill-purple">Q${escHtml(hit.q.id)} · ${hit.q.marks}M</span>
                    <span class="pill ${SM2.isDueToday(meta) ? 'pill-red' : 'pill-amber'}">${escHtml(SM2.formatDueLabel(meta))}</span>
                    ${(meta.wrongSections || []).length ? `<span class="pill pill-red">✗ Wrote: ${escHtml(meta.wrongSections.map(formatSecBadge).join(', '))}</span>` : ''}
                    ${(meta.expectedSections || []).length ? `<span class="pill pill-green">✓ Right: ${escHtml(meta.expectedSections.join(', '))}</span>` : ''}
                  </div>
                  <div style="font-size:13.4px;color:var(--text-0);font-weight:600;">${escHtml(qTxt.slice(0, 140))}${qTxt.length > 140 ? '…' : ''}</div>
                </div>
                <div class="flex">
                  <button class="btn btn-sm btn-amber" data-paper-id="${escHtml(hit.paper.id)}" data-qid="${escHtml(hit.q.id)}" onclick="LawStudio.launchSingleQuestion(this.dataset.paperId, this.dataset.qid, 'learn')">📖 Learn</button>
                  <button class="btn btn-sm btn-primary" data-paper-id="${escHtml(hit.paper.id)}" data-qid="${escHtml(hit.q.id)}" onclick="LawStudio.launchSingleQuestion(this.dataset.paperId, this.dataset.qid, 'practice')">Retry</button>
                </div>
              </div>`;
            }).join('')}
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
              🔒 <strong>Privacy Guarantee:</strong> Your API key stays ONLY in this browser's <code>localStorage</code>. It is excluded from Cloud Sync (GitHub / <code>progress.json</code>), and only included in local Backup <code>.json</code> files if you check the opt-in box.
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
      // Direct conceptual definitions ("Explain the term ...") are independent parts even if they share Act names.
      const DEF_OPEN_RE = /^(?:explain|define|state|distinguish|differentiate|write\s+a\s+short\s+note|enumerate|list|what\s+is|what\s+are)\b/i;
      if (DEF_OPEN_RE.test(fa) && DEF_OPEN_RE.test(fb)) return false;
      const ea = fqEntityTokens(fa), eb = fqEntityTokens(fb);
      let eInter = 0;
      for (const e of ea) if (eb.has(e)) eInter++;
      if (ea.size > 0 && eb.size > 0 && eInter === 0) return false;
      if (eInter >= 2) return true;
      const ta = fqContentTokens(fa), tb = fqContentTokens(fb);
      let cInter = 0;
      for (const w of ta) if (tb.has(w)) cInter++;
      return cInter >= Math.min(4, Math.min(ta.size, tb.size)) && fqTokenOverlap(ta, tb) >= 0.5;
    }

    function splitSentencesSafe(txt) {
      const PRE_PARTY_RE = /\b(?:to|by|from|of|for|with|and|or|at|in|on|than|as|into|against|between|gave|give|paid|pay|sold|sell|told|tell|asked|ask|sued|sue|owed|owe|indorsed|endorsed|delivered|deliver|appointed|appoint|nominated|nominate)\s+$/i;
      const VERB_NEXT_RE = /^\s+(?:is|was|are|were|has|had|have|can|could|may|might|will|would|shall|should|did|does|do|must)\b/i;
      const PARTY_SENT_RE = /^\s+[A-Z]\s+(?:is|was|are|were|has|had|can|could|may|will|would|shall|should|did|does|and|or|in|on|at|to|from|paid|sold|bought|refused|died|filed|agreed)\b/;
      const protectedTxt = String(txt || '')
        .replace(/\b(Mr|Mrs|Ms|Dr|Ltd|Pvt|Co|No|Rs|St|vs|etc|e\.g|i\.e|M\/s)\./gi, '$1\u0000')
        .replace(/\b([A-Z])\.(?=\s+[A-Z])/g, (match, letter, offset, full) => {
          const before = full.slice(Math.max(0, offset - 20), offset);
          const after = full.slice(offset + match.length, offset + match.length + 28);
          if (/^\s+[A-Z]\.(?:\s|$)/.test(after)) return `${letter}\u0000`;
          if (PRE_PARTY_RE.test(before) || VERB_NEXT_RE.test(after) || PARTY_SENT_RE.test(after)) return match;
          return `${letter}\u0000`;
        });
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

      // True graph connectedness from siblings[0] so disconnected pairs [A↔B, C↔D] never merge.
      const visited = new Set([0]);
      const stack = [0];
      while (stack.length) {
        const cur = stack.pop();
        for (let j = 0; j < siblings.length; j++) {
          if (!visited.has(j) && pairLooksSharedCase(siblings[cur], siblings[j])) {
            visited.add(j);
            stack.push(j);
          }
        }
      }
      const isSharedCase = visited.size === siblings.length;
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

      // Variable facts across the same shared case: promote/deduplicate ONLY on exact normalized sentence
      // equality across ALL siblings so contradicting or distinguishing sub-part facts are never dropped.
      const normSent = (st) => String(st || '').toLowerCase().replace(/\s+/g, ' ').trim();
      const sentLists = siblings.map(s => splitSentencesSafe(s.facts || ''));
      const sentNorms = sentLists.map(list => list.map(normSent));
      const sharedSents = [];
      const sharedNormSet = new Set();
      const baseList = sentLists[0] || [];
      const neededMatches = siblings.length - 1;

      for (let si = 0; si < baseList.length; si++) {
        const st = baseList[si];
        const sn = sentNorms[0][si];
        if (!sn) break;
        let matchedOthers = 0;
        for (let oi = 1; oi < sentLists.length; oi++) {
          if (sentNorms[oi].includes(sn)) matchedOthers++;
        }
        if (matchedOthers >= neededMatches) {
          sharedSents.push(st);
          sharedNormSet.add(sn);
        } else {
          break; // keep shared setup strictly contiguous from the start
        }
      }

      const sharedFacts = sharedSents.join(' ');
      const parts = siblings.map((s, si) => {
        const extras = [];
        sentLists[si].forEach((st, ti) => {
          if (!sharedNormSet.has(sentNorms[si][ti])) extras.push(st);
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
      const nextVal = !curVal;
      runner.fullQOverrides[runner.idx] = nextVal;
      renderRunner();
      const targetEl = nextVal
        ? (document.getElementById('law-fullq-subparts') || document.getElementById('law-fullq-box'))
        : document.getElementById('law-fullq-box');
      if (targetEl) window.FX?.triggerClassAnim?.(targetEl, 'law-stage-enter-next', 300);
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
      const qAsk = String(q.question || '');

      // Single-part question OR collapsed independent mini-case: unify facts + question inside one FULL QUESTION block
      if (!fq.isMultiPart || !showExpanded) {
        return `
          <div class="law-facts-box law-fullq-box" id="law-fullq-box">
            <div class="flex-between mb-1" style="gap:6px;">
              <span class="law-facts-label" style="margin:0;">${qFacts ? 'FULL QUESTION' : 'QUESTION'}</span>
              ${fq.isMultiPart ? `<button type="button" class="law-fullq-toggle" aria-expanded="false" onclick="LawStudio.toggleFullQuestion()">Show full Q${escHtml(fq.baseGroup)} (${fq.parts.length} parts · ${fq.totalMarks}M) <span class="law-chev" aria-hidden="true" style="display:inline-block;transition:transform 0.22s var(--spring-snap, ease);transform:rotate(0deg);">▾</span></button>` : ''}
            </div>
            ${qFacts ? `<div class="law-fullq-facts">${escHtml(qFacts)}</div>` : ''}
            <div class="q-text law-fullq-ask${qFacts ? ' has-facts' : ''}">${escHtml(qAsk)}</div>
          </div>`;
      }

      // Expanded multi-part FULL QUESTION block (auto-expanded for all shared-case questions!)
      return `
        <div class="law-facts-box law-fullq-box" id="law-fullq-box">
          <div class="flex-between mb-2" style="gap:6px;">
            <span class="law-facts-label" style="margin:0;">FULL QUESTION · Q${escHtml(fq.baseGroup)} (${fq.parts.length} parts · ${fq.totalMarks}M)</span>
            <button type="button" class="law-fullq-toggle active" aria-expanded="true" onclick="LawStudio.toggleFullQuestion()">This part only <span class="law-chev" aria-hidden="true" style="display:inline-block;transition:transform 0.22s var(--spring-snap, ease);transform:rotate(180deg);">▾</span></button>
          </div>
          ${fq.sharedFacts ? `<div class="law-fullq-facts mb-2">${escHtml(fq.sharedFacts)}</div>` : ''}
          <div class="law-subpart-list" id="law-fullq-subparts">
            ${fq.parts.map(pt => {
              const targetIdx = runner.items.findIndex(it => it.paperId === item.paperId && String(it.q.id) === String(pt.q.id));
              const canJump = !pt.isCurrent && targetIdx >= 0;
              return `<div class="law-subpart-row ${pt.isCurrent ? 'is-active' : ''} ${canJump ? 'is-jumpable' : ''}" ${canJump ? `role="button" tabindex="0" data-paper-id="${escHtml(item.paperId)}" data-qid="${escHtml(pt.q.id)}" onclick="LawStudio.jumpToSibling(this.dataset.paperId, this.dataset.qid)" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();LawStudio.jumpToSibling(this.dataset.paperId,this.dataset.qid);}"` : ''}>
                <div class="flex-between" style="gap:6px;margin-bottom:3px;">
                  <div class="flex" style="gap:5px;">
                    <span class="pill ${pt.isCurrent ? 'pill-purple' : ''}" style="font-size:10.6px;padding:1px 7px;font-weight:800;">${pt.isCurrent ? '▶ ' : ''}Q${escHtml(pt.q.id)} · ${pt.q.marks}M</span>
                    ${pt.isCurrent ? '<span class="pill pill-blue" style="font-size:10px;padding:1px 6px;">Answering now</span>' : ''}
                  </div>
                  ${canJump ? '<span class="muted" style="font-size:10.8px;">Jump →</span>' : ''}
                </div>
                ${pt.extraFacts ? `<div class="law-subpart-facts">${escHtml(pt.extraFacts)}</div>` : ''}
                <div class="law-subpart-ask">${escHtml(String(pt.q.question || ''))}</div>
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
          if (runner && stripScrollRafId === null) runner.lastStripScrollLeft = strip.scrollLeft;
        }, { passive: true });
      }

      const isBrandNewFirst = (runner.lastCenteredIdx === -1 && runner.idx === 0 && !forceCenter);
      const shouldCenter = forceCenter || runner.idx !== runner.lastCenteredIdx;
      runner.lastCenteredIdx = runner.idx;
      if (!shouldCenter) return;

      if (stripScrollRafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(stripScrollRafId);
        stripScrollRafId = null;
      }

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
      runner.lastStripScrollLeft = targetLeft;

      const docMotion = document.documentElement && document.documentElement.getAttribute('data-motion');
      const reduced = docMotion === 'reduced' || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches && docMotion !== 'full');

      const move = () => {
        stripScrollRafId = null;
        if (!runner || !strip.isConnected) return;
        if (typeof strip.scrollTo === 'function') {
          strip.scrollTo({ left: targetLeft, behavior: reduced ? 'auto' : 'smooth' });
        } else {
          strip.scrollLeft = targetLeft;
        }
        runner.lastStripScrollLeft = targetLeft;
      };
      if (typeof requestAnimationFrame === 'function') stripScrollRafId = requestAnimationFrame(move);
      else move();
    }

    /* ---------- RUNNER RENDERER (PRACTICE / LEARN / EXAM) ---------- */
    function renderRunner(opts = {}) {
      const root = document.getElementById('view-law');
      if (!root || !runner) return;
      if (runner.mode === 'exam' && runner.examSubmitted) {
        root.innerHTML = renderExamReport();
        return;
      }

      const prevStrip = document.getElementById('law-q-strip');
      if (prevStrip && runner.lastCenteredIdx >= 0 && stripScrollRafId === null) {
        runner.lastStripScrollLeft = prevStrip.scrollLeft;
      }

      const curRunnerKey = `${runner.paperId}::${runner.idx}::${runner.mode}`;
      const sameRunnerQ = curRunnerKey === lastRunnerRenderKey;
      const instantStagePill = !sameRunnerQ || opts.instantPills !== false;
      const prevStagePill = !instantStagePill ? preserveSlidePill(document.getElementById('law-stage-tabs')) : null;
      const prevProgRatio = sameRunnerQ ? lastStepperRatio : 0;
      const stageForProg = Math.min(3, Math.max(1, Number(runner.stage) || 1));
      const nextProgRatio = Number((stageForProg / 3).toFixed(4));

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

      const leftSec = runner.mode === 'exam' ? syncExamElapsed() : Math.max(0, runner.durationSec - runner.elapsedSec);
      const headerHtml = `
        <div class="runner-header mb-3">
          <div class="runner-head-top">
            ${runner.examSnapshot
              ? `<button type="button" class="btn btn-sm btn-primary" onclick="LawStudio.backToExamReport()">← Back to Exam Report</button>`
              : `<button type="button" class="btn btn-sm btn-ghost" onclick="LawStudio.exitRunner()">← P2 Hub</button>`}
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
      const hintOpen = !!(runner.hintShown[runner.idx] && runner.mode === 'practice');
      const qPromptHtml = `
        <div class="q-card mb-3">
          <div class="flex-between mb-2">
            <div class="flex" style="gap:6px;">
              <span class="pill pill-purple">Q${escHtml(q.id)} · ${q.marks} Mark${q.marks === 1 ? '' : 's'}</span>
              <span class="pill">${escHtml(String(q.act || '').replace(/^Ch \d+:\s*/, '').replace(/^The\s+/, ''))}</span>
              <span class="pill">${escHtml(q.type)}</span>
              ${q.isOr ? '<span class="pill pill-amber">OR Choice</span>' : ''}
            </div>
            <div class="flex" style="gap:5px;">
              <button type="button" class="btn btn-sm btn-ghost" onclick="LawStudio.toggleStarCurrent()">${isStar ? '★ Starred' : '☆ Star'}</button>
              <button type="button" class="btn btn-sm btn-ghost" onclick="LawStudio.toggleQueueManual()">${inQueue ? '🎯 In Queue' : '+ Queue'}</button>
              ${runner.mode === 'practice' && q.hint ? `<button type="button" class="btn btn-sm btn-ghost ${hintOpen ? 'active' : ''}" aria-expanded="${hintOpen}" onclick="LawStudio.toggleHint()">💡 Hint <span class="law-chev" aria-hidden="true" style="display:inline-block;transition:transform 0.22s var(--spring-snap, ease);transform:rotate(${hintOpen ? 180 : 0}deg);">▾</span></button>` : ''}
            </div>
          </div>
          ${renderFullQuestionBoxHtml(item, q)}
          ${hintOpen ? `<div class="hint-box mt-2" id="law-hint-box"><strong>💡 Hint:</strong> ${escHtml(q.hint)}</div>` : ''}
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
      if (prevStagePill) attachPreservedPill(document.getElementById('law-stage-tabs'), prevStagePill);
      bindPillResize();
      syncLawPills(true, { stageInstant: instantStagePill });
      const progFill = document.getElementById('law-stage-prog-fill');
      if (progFill) {
        if (sameRunnerQ && prevProgRatio !== nextProgRatio && window.FX?.getMotionLevel?.() !== 'reduced') {
          progFill.style.transform = `scaleX(${prevProgRatio})`;
          void progFill.offsetWidth;
        }
        progFill.style.transform = `scaleX(${nextProgRatio})`;
      }
      lastStepperRatio = nextProgRatio;
      lastRunnerRenderKey = curRunnerKey;
      syncQuestionStripScroll(false);
    }

    function renderPracticeStepper(q, hasResult) {
      const steps = [
        { n: 1, title: 'Provisions & Sections' },
        { n: 2, title: 'Why It Applies' },
        { n: 3, title: 'Final Verdict' }
      ];
      const stageForProg = Math.min(3, Math.max(1, Number(runner.stage) || 1));
      const progRatio = Number((stageForProg / 3).toFixed(4));
      return `
        <div class="mb-3">
          <div class="law-stepper">
            <div class="law-stage-tabs" id="law-stage-tabs" role="tablist" aria-label="Answer stages">
              ${steps.map(s => `
                <button type="button" role="tab" aria-selected="${runner.stage === s.n}" data-stage="${s.n}" class="law-step-btn law-stage-tab ${runner.stage === s.n ? 'active' : ''} ${runner.stage > s.n || hasResult ? 'done' : ''}" onclick="LawStudio.setStage(Number(this.dataset.stage))">
                  <span class="law-step-num">${runner.stage > s.n || hasResult ? '✓' : s.n}</span>
                  <span>${s.title}</span>
                </button>`).join('')}
            </div>
            <button type="button" class="btn btn-sm btn-ghost" onclick="LawStudio.toggleAllStages()" title="View all 3 stages together">${runner.showAllStages ? 'Step View' : 'Show All 3'}</button>
          </div>
          <div class="law-stage-prog" aria-hidden="true"><div class="law-stage-prog-fill" id="law-stage-prog-fill" style="transform:scaleX(${progRatio});"></div></div>
        </div>`;
    }

    function renderStageInputs(q, draft, isExam) {
      const allOpen = isExam || runner.showAllStages || runner.stage === 4;
      const show1 = allOpen || runner.stage === 1;
      const show2 = allOpen || runner.stage === 2;
      const show3 = allOpen || runner.stage === 3;
      const s1Check = !isExam ? runner.stage1Checked[runner.idx] : null;
      const needsSec = (q.sections || []).length > 0;
      const hasAltSec = (q.alternateSections || []).length > 0;
      const verdictNorm = normText(String(draft.verdict || '').trim().replace(/^in the light of the above provisions[,:\s]+/i, '').replace(/\.+$/, ''));

      const stage1 = show1 ? `
        <div class="law-stage-card mb-3">
          <div class="flex-between mb-2">
            <div><span class="pill pill-purple">Stage 1</span> <strong style="font-size:15px;">Provisions &amp; Section(s) Used</strong></div>
            ${!isExam ? `<button type="button" class="btn btn-sm btn-ghost" onclick="LawStudio.checkStage1Now()">Check Section Now</button>` : ''}
          </div>
          <div class="mb-2">
            <label class="field-label">${needsSec ? 'Act / Section Number(s) — e.g. 202, 69(2), 16(1)' : (hasAltSec ? 'Section Number (optional — related/alternate section accepted)' : 'Section Number (optional — pure theory Q)')}</label>
            <input type="text" id="law-inp-sections" value="${escHtml(draft.sections)}" placeholder="${needsSec ? 'Type section numbers (e.g. 157, 160, 161)...' : (hasAltSec ? 'Optional — cite related section(s) if known...' : 'No section required for this theory Q')}" oninput="LawStudio.updateDraftField('sections', this.value)" autocomplete="off" />
            <div class="flex mt-1" id="law-live-sec-chips" style="gap:5px;min-height:22px;">${renderLiveSecChips(draft.sections)}</div>
          </div>
          ${s1Check ? `<div id="law-stage1-feedback">${renderSectionFeedbackBox(q, s1Check)}</div>` : ''}
          <div>
            <label class="field-label">Provision / Legal Rule (in your words or statutory lines)</label>
            <textarea id="law-inp-provision" rows="3" placeholder="State the legal rule or statutory provision under ${escHtml(String(q.act || '').replace(/^Ch \d+:\s*/, ''))}..." oninput="LawStudio.updateDraftField('provision', this.value)">${escHtml(draft.provision)}</textarea>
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
            ${q.verdictOptions.map(opt => {
              const isActive = !!verdictNorm && normText(String(opt || '').trim().replace(/\.+$/, '')) === verdictNorm;
              return `<button type="button" class="law-verdict-chip ${isActive ? 'active' : ''}" data-val="${escHtml(opt)}" onclick="LawStudio.pickVerdictChip(this.dataset.val)">${escHtml(opt)}</button>`;
            }).join('')}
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
      if (!lines.length) return '';
      return `<div class="mb-2" style="display:flex;flex-direction:column;gap:6px;">${lines.join('')}</div>`;
    }

    function renderComparisonTableHtml(q, interactive = true) {
      const tbl = q.comparisonTable;
      if (!tbl || !Array.isArray(tbl.rows) || !tbl.rows.length) return '';
      const allOpen = !!runner.learnShowTableAll[runner.idx];
      return `
        <div class="card mt-3" id="law-comp-table-wrap" style="padding:14px;">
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
                      return `<td data-tbl-cell="${ri}::${ci}">${ci === 0 ? `<strong>${escHtml(cell)}</strong>` : escHtml(cell)}</td>`;
                    }
                    return `<td data-tbl-cell="${ri}::${ci}"><button type="button" class="law-reveal-cell" onclick="LawStudio.revealTableCell(${ri}, ${ci})">Tap to reveal</button></td>`;
                  }).join('')}
                </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>`;
    }

    function renderThreeTopicAnswer(q, isAlternate = false) {
      const ans = (isAlternate && q.alternateAnswer ? q.alternateAnswer : q.modelAnswer) || {};
      const secs = (isAlternate && q.alternateAnswer ? q.alternateAnswer.sections : q.sections) || [];
      const matchingSecNotes = secs.map(s => ({ sec: s, note: getSectionNote(q.act, s) })).filter(x => x.note);
      const actNote = getActNote(q.act);
      return `
        <div class="law-3topic" id="law-model-answer-body">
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
              ${q.alternateAnswer ? `<button type="button" class="btn btn-sm btn-purple" aria-expanded="${showAlt}" onclick="LawStudio.toggleAltAnswer()">${showAlt ? 'Show Main Answer' : 'View Alternate Answer'} <span class="law-chev" aria-hidden="true" style="display:inline-block;transition:transform 0.22s var(--spring-snap, ease);transform:rotate(${showAlt ? 180 : 0}deg);">▾</span></button>` : ''}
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
      const tone = !res.needsQueue ? 'var(--green)' : res.pct >= 45 ? 'var(--amber)' : 'var(--red)';

      return `
        <div class="card mb-3" style="border-color:${tone};">
          <div class="flex-between mb-3">
            <div class="flex" style="gap:8px;">
              <div class="law-score-pill" style="background:${!res.needsQueue ? 'var(--green-dim)' : res.pct >= 45 ? 'var(--amber-dim)' : 'var(--red-dim)'};color:${tone};">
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
            ${q.alternateAnswer ? `<button type="button" class="btn btn-sm btn-purple" aria-expanded="${showAlt}" onclick="LawStudio.toggleAltAnswer()">${showAlt ? 'Show Main Answer' : 'View Alternate Answer'} <span class="law-chev" aria-hidden="true" style="display:inline-block;transition:transform 0.22s var(--spring-snap, ease);transform:rotate(${showAlt ? 180 : 0}deg);">▾</span></button>` : ''}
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
      const ca = (ai && ai.correctedAnswer) || {};
      const good = Array.isArray(ai?.whatWasGood) ? ai.whatWasGood : [];
      const missed = Array.isArray(ai?.missingPoints) ? ai.missingPoints : [];
      return `
        <div class="law-ai-box mb-3">
          <div class="flex-between mb-2">
            <div class="flex" style="gap:6px;">
              <span class="pill pill-purple">✨ Gemini AI Examiner</span>
              <span class="pill ${ai.verdictCorrect ? 'pill-green' : 'pill-red'}">${escHtml(ai.estimatedMarks ?? '—')} / ${escHtml(ai.outOf ?? '—')} Marks</span>
              <span class="pill">Sections: ${escHtml(ai.sectionStatus)}</span>
            </div>
            <span class="muted" style="font-size:11.6px;">Live grade</span>
          </div>
          <div class="mb-2" style="font-size:13.4px;"><strong>Section Check:</strong> ${escHtml(ai.sectionFeedback || '')}</div>
          <div class="grid-2 mb-2" style="gap:8px;">
            <div class="law-check-note ok"><strong>What You Got Right</strong><ul style="margin:4px 0 0 16px;padding:0;">${good.map(x => `<li>${escHtml(x)}</li>`).join('') || '<li>Keep going!</li>'}</ul></div>
            <div class="law-check-note warn"><strong>Missing for Full Marks</strong><ul style="margin:4px 0 0 16px;padding:0;">${missed.map(x => `<li>${escHtml(x)}</li>`).join('') || '<li>Nothing major missed!</li>'}</ul></div>
          </div>
          ${ai.syllabusUpdate ? `<div class="law-sec-note mb-2" style="background:var(--accent-dim);border-color:var(--accent-glow);">📘 <strong>Latest ICAI Syllabus Check:</strong> ${escHtml(ai.syllabusUpdate)}</div>` : ''}
          ${ai.examinerTip ? `<div class="law-sec-note mb-2">💡 <strong>Examiner Tip:</strong> ${escHtml(ai.examinerTip)}</div>` : ''}
          ${ca.provision ? `<details class="mt-1"><summary style="cursor:pointer;font-weight:700;font-size:13px;color:var(--purple);">View AI-Rewritten 3-Topic Answer</summary>
            <div class="mt-2 law-stage-enter-next" style="font-size:12.8px;line-height:1.5;">
              <div><strong>1. Provisions Used:</strong> ${escHtml(ca.provision)}</div>
              <div class="mt-1"><strong>2. Why It Applies:</strong> ${escHtml(ca.explanation || '')}</div>
              <div class="mt-1"><strong>3. Conclusion:</strong> ${escHtml(ca.conclusion || '')}</div>
            </div>
          </details>` : ''}
        </div>`;
    }

    function renderExamReport() {
      const hasNonOr = runner.items.some(it => !it.q.isOr);
      let earned = 0, total = 0;
      const byAct = {};
      const rows = runner.items.map((it, i) => {
        const res = runner.results[i] || evaluateLawAnswer(it.q, runner.drafts[i] || {});
        const actKey = String(it.q.act || 'General');
        const counted = !hasNonOr || !it.q.isOr;
        if (counted) { earned += res.estMarks; total += Number(it.q.marks || 0); }
        if (!byAct[actKey]) byAct[actKey] = { earned: 0, total: 0 };
        if (counted) { byAct[actKey].earned += res.estMarks; byAct[actKey].total += Number(it.q.marks || 0); }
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
              const scoreText = st.total ? `${Math.round(st.earned * 2) / 2}/${st.total} (${ap}%)` : 'OR choice only';
              return `<div class="surface-row"><strong>${escHtml(String(act || '').replace(/^Ch \d+:\s*/, ''))}</strong><div style="font-size:18px;font-weight:800;color:${st.total ? (ap >= 60 ? 'var(--green)' : 'var(--amber)') : 'var(--text-1)'};">${scoreText}</div></div>`;
            }).join('')}
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${rows.map(({ it, i, res }) => {
              const qTxt = String(it.q.question || '');
              return `
              <div class="surface-row flex-between">
                <div style="flex:1 1 240px;min-width:0;">
                  <div class="flex" style="gap:6px;">
                    <span class="pill pill-purple">Q${escHtml(it.q.id)}</span>
                    ${it.q.isOr ? '<span class="pill pill-amber">OR Choice</span>' : ''}
                    <span class="pill ${res.pct >= 70 ? 'pill-green' : 'pill-amber'}">${res.estMarks}/${res.outOf}M</span>
                    ${res.sections.wrong.length ? `<span class="pill pill-red">✗ Wrong sec: ${escHtml(res.sections.wrong.map(w => formatSecBadge(w.typed)).join(', '))}</span>` : ''}
                  </div>
                  <div class="muted" style="font-size:12.5px;margin-top:3px;">${escHtml(qTxt.slice(0, 120))}${qTxt.length > 120 ? '…' : ''}</div>
                </div>
                <button class="btn btn-sm btn-primary" onclick="LawStudio.openExamItemReview(${i})">Inspect &amp; AI Check →</button>
              </div>`;
            }).join('')}
          </div>
        </div>`;
    }

    function openExamItemReview(i) {
      const num = Number(i);
      if (!runner || !Number.isFinite(num) || !runner.items.length) return;
      const idx = Math.max(0, Math.min(runner.items.length - 1, Math.trunc(num)));
      if (!runner.results[idx]) {
        runner.results[idx] = evaluateLawAnswer(runner.items[idx].q, runner.drafts[idx] || {});
      }
      runner.examSnapshot = {
        elapsedSec: runner.elapsedSec,
        examSubmitted: true
      };
      runner.mode = 'practice';
      runner.examSubmitted = false;
      runner.idx = idx;
      runner.stage = 4;
      renderRunner();
      window.scrollTo({ top: 0, behavior: 'instant' });
    }

    function backToExamReport() {
      if (!runner || !runner.examSnapshot) return;
      runner.mode = 'exam';
      runner.examSubmitted = true;
      runner.elapsedSec = runner.examSnapshot.elapsedSec;
      renderRunner();
      window.scrollTo({ top: 0, behavior: 'instant' });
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
      load, renderView, renderReferenceHost, setRefMode, switchTab, exitRunner, syncLawPills,
      launchPaper, launchAct, launchType, launchQueue, launchSingleQuestion,
      openActSections, updateSectionFilter, scheduleSectionSearch, setSectionTab, setSectionMode,
      loadMoreSections, clearSectionFilters, toggleStarSection, toggleStarSectionBtn,
      toggleSectionExpand, jumpToSectionCard, drillSectionCard,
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
      prev, next, jumpIdx, submitExam, openExamItemReview, backToExamReport,
      pauseTimer, resumeTimer,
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
        resolveFullQuestionContext, splitSentencesSafe, getBaseQuestionGroup,
        normalizeLawProgress, matchesNormPattern,
        compareLawSections, parseLawSectionSortKey, sortActSectionKeys,
        getParentSectionKey, getActRelations, getSectionDetails,
        harvestProvisionDetails, buildSectionDetailDrawerHtml, buildSectionIndexCardsHtml,
        getFilteredSectionRows, syncLawPills, bindLawCardSwipe, destroyCardSwipe, animateLawHubStats
      }
    };
  }

  window.createLawStudio = createLawStudio;
})();
