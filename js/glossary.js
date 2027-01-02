/* ICAI PrepStudio v7.0 — Economics-First Glossary Studio (Trigram Indexed, Notes & Option Quiz) */
(() => {
  'use strict';
  const {
    escHtml, renderMathInEl, inferSubjectBucket, normalizeDefObj,
    normFlagVal, normFlagTime, normTextVal, normTextTime
  } = window.ICAI_CORE;

  const HAS_MATH_RE = /\$|\\\(|\\\[/;
  const PAGE_SIZE = 48;
  const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  const MATH_SPLIT_RE = /(\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\$[^$\n]+\$)/g;

  function isUnsafeKey(k) {
    return UNSAFE_KEYS.has(String(k));
  }

  function compareTs(a, b) {
    const aStr = String(a || ''), bStr = String(b || '');
    if (aStr === bStr) return 0;
    const aMs = aStr ? Date.parse(aStr) : NaN;
    const bMs = bStr ? Date.parse(bStr) : NaN;
    const aValid = Number.isFinite(aMs), bValid = Number.isFinite(bMs);
    if (aValid && bValid) return aMs === bMs ? 0 : (aMs > bMs ? 1 : -1);
    if (aValid !== bValid) return aValid ? 1 : -1;
    return aStr > bStr ? 1 : -1;
  }

  function isDeletedCustomEntry(val) {
    if (val === null || val === undefined) return true;
    if (typeof val === 'object') {
      if (val._deleted) return true;
      if ('v' in val && !String(val.v ?? '').trim()) return true;
    }
    return false;
  }

  function unwrapCustomDef(val) {
    if (isDeletedCustomEntry(val)) return { def: '', ch: '' };
    if (val && typeof val === 'object' && 'v' in val && !('def' in val) && !('definition' in val)) {
      return { def: String(val.v ?? '').trim(), ch: String(val.ch || val.chapter || '').trim() };
    }
    return normalizeDefObj(val);
  }

  const BAD_ALIASES = new Set(['rbi', 'govt', 'keynes', 'budget', 'currency', 'india', 'short', 'long', 'price', 'model', 'theory', 'act', 'law', 'tax', 'firm', 'cost', 'rate', 'note']);

  function extractAcronymAlias(term) {
    const m = String(term || '').match(/^([^(]{4,}?)\s*\(([A-Za-z][A-Za-z0-9₀-₉]{1,5})\)$/);
    if (!m) return null;
    const base = m[1].trim();
    const acr = m[2].trim().replace(/[₀-₉]/g, d => String(d.charCodeAt(0) - 0x2080));
    if (acr.length < 2 || acr.length > 5 || BAD_ALIASES.has(acr.toLowerCase())) return null;
    if (!/^[A-Z][A-Z0-9]{1,4}s?$/.test(acr) && !/^[A-Z][a-z]$/.test(acr)) return null;
    const alpha = acr.replace(/[^A-Za-z]/g, '').toUpperCase();
    if (alpha.length >= 2) {
      const words = base.toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
      const initials = new Set(words.map(w => w[0]));
      let hits = 0;
      for (const ch of alpha) if (initials.has(ch)) hits++;
      if (hits === 0) return null;
    }
    return acr;
  }

  function compileTermBoundaryRegex(lowerTerm) {
    const esc = lowerTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const allowPlural = lowerTerm.length >= 5 && /^[a-z0-9][a-z0-9\s-]*[a-z]$/.test(lowerTerm);
    const suffix = allowPlural ? '(?:s|es)?' : '';
    return new RegExp(`(?<![a-z0-9])${esc}${suffix}(?![a-z0-9])`);
  }

  function normAliasPunct(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/[\u2010-\u2015-]+/g, ' ')
      .replace(/[_\u2019'.,:;!?/]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function toSingularPhrase(normStr) {
    if (!normStr) return '';
    const words = normStr.split(' ');
    const last = words[words.length - 1];
    if (!last || last.length < 4) return normStr;
    if (last.endsWith('ies') && last.length > 5) words[words.length - 1] = last.slice(0, -3) + 'y';
    else if (/(?:ss|sh|ch|x|z)es$/.test(last) && last.length > 4) words[words.length - 1] = last.slice(0, -2);
    else if (last.endsWith('s') && !last.endsWith('ss') && !last.endsWith('us') && !last.endsWith('is') && !last.endsWith('ics')) words[words.length - 1] = last.slice(0, -1);
    return words.join(' ');
  }

  function getContentWords(str) {
    const STOP = new Set(['of', 'the', 'to', 'at', 'in', 'on', 'for', 'and', 'or', 'by', 'as', 'an', 'a']);
    return normAliasPunct(str).split(' ').filter(w => w && !STOP.has(w));
  }

  function parenMatchesCanonical(rawParen, canonParen, canonAcr) {
    const rp = String(rawParen || '').trim();
    if (!rp) return false;
    if (canonAcr && rp.toLowerCase() === canonAcr.toLowerCase()) {
      return rp === canonAcr || rp === canonAcr.toUpperCase();
    }
    const rawTokens = normAliasPunct(rp).split(' ').filter(Boolean);
    const canonTokens = new Set(normAliasPunct(canonParen).split(' ').filter(Boolean));
    const canonInitials = getContentWords(canonParen).map(w => w[0]).join('');
    let hits = 0;
    for (const tok of rawTokens) {
      if (canonTokens.has(tok)) hits++;
      else if (tok.length >= 2 && tok.length <= 4 && canonInitials && (canonInitials === tok || canonInitials.includes(tok))) hits++;
    }
    return hits > 0;
  }

  function buildMasterAliasIndex(data) {
    const exactLower = new Set();
    const prefixSet = new Set();
    const aliasCandidates = new Map(); // normKey -> Set<canonLower>
    const acrCandidates = new Map(); // acrLower -> Array<{ canonLower, acr }>
    const metaByLower = new Map(); // canonLower -> { term, baseLower, paren, acr }
    const addCand = (k, target) => {
      if (!k || k.length < 4 || isUnsafeKey(k)) return;
      let s = aliasCandidates.get(k);
      if (!s) { s = new Set(); aliasCandidates.set(k, s); }
      s.add(target);
    };

    const keys = Object.keys(data || {}).filter(k => !isUnsafeKey(k));
    for (const k of keys) {
      const clean = k.trim();
      const lk = clean.toLowerCase();
      exactLower.add(lk);
      const pm = clean.match(/^([^(]+?)\s*\(([^)]+)\)$/);
      const base = pm ? pm[1].trim() : clean;
      const paren = pm ? pm[2].trim() : '';
      const baseLower = base.toLowerCase();
      if (pm) prefixSet.add(baseLower);
      const acr = extractAcronymAlias(clean);
      metaByLower.set(lk, { term: clean, baseLower, paren, acr });
    }

    for (const [lk, info] of metaByLower.entries()) {
      const normFull = normAliasPunct(info.term);
      addCand(normFull, lk);
      addCand(toSingularPhrase(normFull), lk);
      if (info.paren && info.baseLower.length >= 4 && !exactLower.has(info.baseLower)) {
        const normBase = normAliasPunct(info.baseLower);
        addCand(info.baseLower, lk);
        addCand(normBase, lk);
        addCand(toSingularPhrase(normBase), lk);
      }
      if (info.acr) {
        const al = info.acr.toLowerCase();
        if (!exactLower.has(al) && !prefixSet.has(al)) {
          let arr = acrCandidates.get(al);
          if (!arr) { arr = []; acrCandidates.set(al, arr); }
          arr.push({ canonLower: lk, acr: info.acr });
        }
      }
    }

    const ambiguousAliases = new Set([...prefixSet].filter(p => p.length >= 2 && (exactLower.has(p) || [...metaByLower.values()].some(v => v.acr && v.acr.toLowerCase() === p))));
    const aliasMap = new Map();
    for (const [k, set] of aliasCandidates.entries()) {
      if (set.size === 1 && !exactLower.has(k)) {
        const target = [...set][0];
        if (!ambiguousAliases.has(k)) aliasMap.set(k, target);
      } else if (set.size > 1) {
        ambiguousAliases.add(k);
      }
    }

    const acronymMap = new Map();
    for (const [al, arr] of acrCandidates.entries()) {
      if (arr.length === 1 && !ambiguousAliases.has(al)) {
        acronymMap.set(al, arr[0]);
      } else {
        ambiguousAliases.add(al);
      }
    }
    return { exactLower, prefixSet, aliasMap, acronymMap, ambiguousAliases, metaByLower };
  }

  function createGlossaryStudio(hooks) {
    // hooks: { getPapers, getActiveRun, getCustomGlossary, setCustomGlossary, onCustomGlossaryChange, getGlossaryMeta, saveGlossaryMeta, openModal, closeModal, startCustomDrill, toast, scheduleAutoSync }
    let masterEcon = {}; // { term: { def, ch } } from data/econ-glossary.json
    let masterEconLower = new Set();
    let masterAliasIdx = buildMasterAliasIndex({});
    let filter = 'all', letter = 'ALL', showQuants = false, visibleCount = PAGE_SIZE;
    let searchTimer = null, drill = null, quiz = null, gradingCard = false;
    let quizDeck = 'all', quizDir = 'def2term', quizSize = 10;
    let activeNoteTerm = '', activePopoverTerm = '';
    let indexCache = null, indexRev = 0, renderedRev = -1, paperRev = 0, customRev = 0;
    let highlightCache = null, plainPaperCache = null;
    let pillsNeedInstant = true, pillResizeBound = false, pillResizeTimer = null, popoverSeq = 0;

    function getFX() {
      return (typeof window !== 'undefined' && window.FX) || (typeof FX !== 'undefined' ? FX : null);
    }

    function cssEsc(s) {
      const str = String(s ?? '');
      return (typeof CSS !== 'undefined' && typeof CSS.escape === 'function')
        ? CSS.escape(str)
        : str.replace(/([!"#$%&'()*+,.\/:;<=>?@[\\\]^`{|}~])/g, '\\$1');
    }

    function resolveCanonicalMasterKey(rawTerm) {
      const trimmed = String(rawTerm || '').trim();
      if (!trimmed || isUnsafeKey(trimmed)) return null;
      const lk = trimmed.toLowerCase();
      if (isUnsafeKey(lk)) return null;
      if (masterAliasIdx.exactLower.has(lk)) return lk;

      // Standalone uppercase acronym lookup (strictly case-sensitive so lowercase "reer" never matches)
      const acrEntry = masterAliasIdx.acronymMap.get(lk);
      if (acrEntry && (trimmed === acrEntry.acr || trimmed === acrEntry.acr.toUpperCase())) {
        return acrEntry.canonLower;
      }

      // Acronym + descriptive parenthetical form, e.g. "TBT (Technical Barriers)"
      const leadM = trimmed.match(/^([A-Z][A-Z0-9]{1,5})\s*\(([^)]+)\)$/);
      if (leadM) {
        const leadAcr = masterAliasIdx.acronymMap.get(leadM[1].toLowerCase());
        if (leadAcr && (leadM[1] === leadAcr.acr || leadM[1] === leadAcr.acr.toUpperCase())) {
          const info = masterAliasIdx.metaByLower.get(leadAcr.canonLower);
          const innerWords = new Set(getContentWords(leadM[2]));
          const canonWords = getContentWords(info ? info.baseLower : '');
          if (canonWords.some(w => innerWords.has(w))) return leadAcr.canonLower;
        }
      }

      const norm = normAliasPunct(trimmed);
      const sing = toSingularPhrase(norm);
      if (masterAliasIdx.exactLower.has(norm) && !masterAliasIdx.ambiguousAliases.has(norm)) return norm;
      if (sing !== norm && masterAliasIdx.exactLower.has(sing) && !masterAliasIdx.ambiguousAliases.has(sing)) return sing;
      const hitNorm = masterAliasIdx.aliasMap.get(lk) || masterAliasIdx.aliasMap.get(norm) || masterAliasIdx.aliasMap.get(sing);
      if (hitNorm) return hitNorm;

      // Parenthetical variant sharing canonical base + matching parenthetical tokens, e.g. "National Income (NNP_FC)"
      const pm = trimmed.match(/^([^(]{4,}?)\s*\(([^)]+)\)$/);
      if (pm) {
        const baseNorm = normAliasPunct(pm[1]);
        const target = masterAliasIdx.aliasMap.get(baseNorm) || masterAliasIdx.aliasMap.get(toSingularPhrase(baseNorm));
        if (target) {
          const info = masterAliasIdx.metaByLower.get(target);
          if (info && info.paren && parenMatchesCanonical(pm[2], info.paren, info.acr)) {
            return target;
          }
        }
      }
      return null;
    }

    function isGlossaryViewVisible() {
      const el = document.getElementById('view-glossary');
      return !!(el && !el.classList.contains('hidden'));
    }

    function markDirtyIfHidden() {
      if (!isGlossaryViewVisible()) {
        window.App?.markViewDirty?.('refEcon');
      }
    }

    function clearSearchTimer() {
      if (searchTimer) {
        clearTimeout(searchTimer);
        searchTimer = null;
      }
    }

    function setMasterEcon(data) {
      masterEcon = (data && typeof data === 'object') ? data : {};
      masterAliasIdx = buildMasterAliasIndex(masterEcon);
      masterEconLower = masterAliasIdx.exactLower;
      invalidateCache(true);
    }

    function invalidateCache(papersChanged = false) {
      if (papersChanged) paperRev++; else customRev++;
      indexCache = null;
      highlightCache = null;
      plainPaperCache = null;
      renderedRev = -1;
    }

    function getWinningFlagEntries(map) {
      const winners = new Map();
      if (!map || typeof map !== 'object') return winners;
      Object.entries(map).forEach(([k, raw]) => {
        if (isUnsafeKey(k)) return;
        const lk = k.trim().toLowerCase();
        if (!lk || isUnsafeKey(lk)) return;
        const entry = { key: k, v: normFlagVal(raw), t: normFlagTime(raw) };
        const prev = winners.get(lk);
        if (!prev) { winners.set(lk, entry); return; }
        const cmp = compareTs(entry.t, prev.t);
        if (cmp > 0 || (cmp === 0 && entry.v && !prev.v)) winners.set(lk, entry);
      });
      return winners;
    }

    function getLowerFlagSet(map) {
      const s = new Set();
      getWinningFlagEntries(map).forEach((entry, lk) => {
        if (entry.v) s.add(lk);
      });
      return s;
    }

    function getLowerNoteMap(map) {
      const winners = new Map();
      if (map && typeof map === 'object') {
        Object.entries(map).forEach(([k, raw]) => {
          if (isUnsafeKey(k)) return;
          const lk = k.trim().toLowerCase();
          if (!lk || isUnsafeKey(lk)) return;
          const entry = { key: k, v: normTextVal(raw), t: normTextTime(raw) };
          const prev = winners.get(lk);
          if (!prev) { winners.set(lk, entry); return; }
          const cmp = compareTs(entry.t, prev.t);
          if (cmp > 0 || (cmp === 0 && entry.v && !prev.v)) winners.set(lk, entry);
        });
      }
      const out = new Map();
      winners.forEach((entry, lk) => {
        if (entry.v) out.set(lk, entry);
      });
      return out;
    }

    function getNote(term) {
      const gm = hooks.getGlossaryMeta();
      const entry = getLowerNoteMap(gm.notes).get(String(term || '').trim().toLowerCase());
      return entry ? entry.v : '';
    }

    function getAllNotes() {
      const gm = hooks.getGlossaryMeta();
      const noteMap = getLowerNoteMap(gm.notes);
      if (!noteMap.size) return [];
      const merged = getMergedEntries(null, true);
      const out = [];
      noteMap.forEach((entry, lk) => {
        const meta = merged.get(lk);
        out.push({
          term: meta ? meta.term : entry.key,
          ch: meta ? (meta.ch || (meta.subject === 'quants' ? 'Quants' : 'Core Economics')) : 'Economics',
          def: meta ? meta.def : '',
          note: entry.v,
          updatedAt: entry.t
        });
      });
      return out.sort((a, b) => compareTs(b.updatedAt, a.updatedAt) || a.term.localeCompare(b.term));
    }

    function countNotes() {
      return getLowerNoteMap(hooks.getGlossaryMeta().notes).size;
    }

    function setNoteTombstone(map, term, rawText) {
      const cleanTerm = String(term || '').trim();
      const lk = cleanTerm.toLowerCase();
      if (!lk || isUnsafeKey(cleanTerm) || isUnsafeKey(lk)) return '';
      let matchedKey = null;
      Object.keys(map).forEach(k => { if (!isUnsafeKey(k) && k.trim().toLowerCase() === lk) matchedKey = k; });
      const keyToUse = matchedKey || cleanTerm;
      Object.keys(map).forEach(k => { if (!isUnsafeKey(k) && k.trim().toLowerCase() === lk && k !== keyToUse) delete map[k]; });
      const text = String(rawText || '').trim();
      map[keyToUse] = { v: text, t: new Date().toISOString() };
      return text;
    }

    function setFlagTombstone(map, term, val, nowIso = new Date().toISOString()) {
      const cleanTerm = String(term || '').trim();
      const lk = cleanTerm.toLowerCase();
      if (!lk || isUnsafeKey(cleanTerm) || isUnsafeKey(lk)) return !!val;
      let matchedKey = null;
      Object.keys(map).forEach(k => { if (!isUnsafeKey(k) && k.trim().toLowerCase() === lk) matchedKey = k; });
      const keyToUse = matchedKey || cleanTerm;
      Object.keys(map).forEach(k => { if (!isUnsafeKey(k) && k.trim().toLowerCase() === lk && k !== keyToUse) delete map[k]; });
      const next = !!val;
      map[keyToUse] = { v: next, t: nowIso };
      return next;
    }

    function toggleFlagTombstone(map, term) {
      const lk = String(term || '').trim().toLowerCase();
      const winner = getWinningFlagEntries(map).get(lk);
      const next = !(winner && winner.v);
      return setFlagTombstone(map, term, next);
    }

    function getActiveCustomKeysLower(customGlossary) {
      const s = new Set();
      Object.entries(customGlossary || {}).forEach(([k, v]) => {
        if (!isUnsafeKey(k) && !isDeletedCustomEntry(v) && unwrapCustomDef(v).def) {
          s.add(k.trim().toLowerCase());
        }
      });
      return s;
    }

    // Returns rich merged map for Glossary Studio & highlighting:
    // Lowercase key -> { term, def, ch, subject: 'econ'|'quants', isCustom, aliases }
    function getMergedEntries(activePaper = null, includeQuants = false) {
      const papers = hooks.getPapers();
      const customGlossary = hooks.getCustomGlossary();
      const map = new Map();
      const customSet = getActiveCustomKeysLower(customGlossary);

      const attachAlias = (entry, aliasTerm, chHint = '') => {
        if (!entry || !aliasTerm) return;
        const clean = String(aliasTerm).trim();
        if (!clean || clean.toLowerCase() === entry.term.toLowerCase()) return;
        if (!entry.aliases) entry.aliases = [];
        const al = clean.toLowerCase();
        if (!entry.aliases.some(a => a.toLowerCase() === al)) entry.aliases.push(clean);
        if (chHint && !entry.ch) entry.ch = chHint;
      };

      const put = (term, rawVal, chHint = '', subject = 'econ', overwrite = true, isCustomObj = false) => {
        const t = String(term || '').trim();
        const obj = isCustomObj ? unwrapCustomDef(rawVal) : normalizeDefObj(rawVal);
        if (!t || !obj.def || isUnsafeKey(t)) return;
        const lk = t.toLowerCase();
        if (isUnsafeKey(lk)) return;
        const existing = map.get(lk);
        if (existing && !overwrite) {
          if ((obj.ch || chHint) && !existing.ch) existing.ch = obj.ch || chHint;
          if (subject === 'econ') existing.subject = 'econ';
          return;
        }
        map.set(lk, {
          term: t,
          def: obj.def,
          ch: obj.ch || chHint || (existing ? existing.ch : ''),
          subject: (existing && existing.subject === 'econ') ? 'econ' : subject,
          isCustom: customSet.has(lk),
          aliases: existing && existing.aliases ? existing.aliases : []
        });
      };

      // 1. Master Economics dictionary (607 canonical terms covering all 10 Paper 4 chapters)
      Object.entries(masterEcon).forEach(([k, v]) => put(k, v, '', 'econ', true));

      // 2. Library papers first, activePaper LAST so activePaper's definition wins for exact matches
      //    Legacy Econ alias names map onto canonical masterEcon entry without resurrecting duplicates
      const ordered = activePaper ? [...papers.filter(p => p.id !== activePaper.id), activePaper] : papers;
      ordered.forEach(p => {
        if (!p || !p.glossary) return;
        const bucket = inferSubjectBucket(p);
        const subj = bucket === 'Quants' ? 'quants' : 'econ';
        const isActive = !!(activePaper && p.id === activePaper.id);
        if (subj === 'quants' && !includeQuants && !isActive) return;
        Object.entries(p.glossary).forEach(([k, v]) => {
          const t = String(k || '').trim();
          const obj = normalizeDefObj(v);
          if (!t || !obj.def || isUnsafeKey(t)) return;
          const lk = t.toLowerCase();
          if (subj === 'econ' && !masterEconLower.has(lk)) {
            const canonLk = resolveCanonicalMasterKey(t);
            if (canonLk && map.has(canonLk)) {
              attachAlias(map.get(canonLk), t, obj.ch);
              return;
            }
          }
          put(t, v, '', subj, subj === 'econ' || isActive);
        });
      });

      // 3. User-added customGlossary (always compute p3OnlyKeys to avoid converting legacy P3 terms to 'econ')
      const p3OnlyKeys = new Set();
      papers.forEach(p => {
        if (p && p.glossary && inferSubjectBucket(p) === 'Quants') {
          Object.keys(p.glossary).forEach(k => p3OnlyKeys.add(k.trim().toLowerCase()));
        }
      });
      Object.entries(customGlossary || {}).forEach(([k, v]) => {
        if (isUnsafeKey(k) || isDeletedCustomEntry(v)) return;
        const t = k.trim();
        const lk = t.toLowerCase();
        const obj = unwrapCustomDef(v);
        if (!t || !obj.def) return;
        const existing = map.get(lk);
        const isLegacyP3 = p3OnlyKeys.has(lk) && !masterEconLower.has(lk) && (!existing || existing.subject === 'quants');
        if (!isLegacyP3 && !masterEconLower.has(lk)) {
          const canonLk = resolveCanonicalMasterKey(t);
          if (canonLk && map.has(canonLk)) {
            attachAlias(map.get(canonLk), t, obj.ch);
            return;
          }
        }
        put(t, v, '', isLegacyP3 ? 'quants' : 'econ', true, true);
      });

      return map;
    }

    // Plain term -> def map for inline runner highlighter (scoped to active paper & cached!)
    function getPlainGlossaryForPaper(activePaper) {
      const hasGloss = activePaper && activePaper.glossary && Object.keys(activePaper.glossary).length > 0;
      const pKey = `${paperRev}|${customRev}|${hasGloss ? activePaper.id : ''}|${activePaper && inferSubjectBucket(activePaper) === 'Quants' ? 'Q' : 'E'}`;
      if (plainPaperCache && plainPaperCache.key === pKey) return plainPaperCache.map;
      const isQuantsPaper = activePaper && inferSubjectBucket(activePaper) === 'Quants';
      const out = {};
      if (isQuantsPaper) {
        const custom = hooks.getCustomGlossary();
        if (activePaper.glossary) {
          Object.entries(activePaper.glossary).forEach(([k, v]) => {
            if (!isUnsafeKey(k)) {
              const def = normalizeDefObj(v).def;
              if (def) out[k] = def;
            }
          });
        }
        Object.entries(custom || {}).forEach(([k, v]) => {
          if (isUnsafeKey(k) || isDeletedCustomEntry(v)) return;
          if (!masterEconLower.has(k.trim().toLowerCase())) {
            const def = unwrapCustomDef(v).def;
            if (def) out[k] = def;
          }
        });
      } else {
        const merged = getMergedEntries(activePaper, false);
        merged.forEach(e => { if (e.subject !== 'quants') out[e.term] = e.def; });
      }
      plainPaperCache = { key: pKey, map: out };
      return out;
    }

    function getCompiledHighlighter(glossMap) {
      if (highlightCache && highlightCache.src === glossMap) return highlightCache;
      const baseKeys = Object.keys(glossMap).filter(k => k && k.length >= 3).sort((a, b) => b.length - a.length);
      if (!baseKeys.length) { highlightCache = { src: glossMap, regex: null, lowerMap: new Map(), aliasCaseMap: new Map() }; return highlightCache; }
      const lowerMap = new Map(baseKeys.map(k => [k.toLowerCase(), k]));
      const prefixSet = new Set();
      const acrOwners = new Map();
      const baseOwners = new Map();
      for (const k of baseKeys) {
        const pm = k.match(/^([^(]+?)\s*\([^)]*\)$/);
        if (pm) {
          const bl = pm[1].trim().toLowerCase();
          prefixSet.add(bl);
          let bs = baseOwners.get(bl);
          if (!bs) { bs = new Set(); baseOwners.set(bl, bs); }
          bs.add(k);
        }
        const acr = extractAcronymAlias(k);
        if (acr) {
          const al = acr.toLowerCase();
          let as = acrOwners.get(al);
          if (!as) { as = new Set(); acrOwners.set(al, as); }
          as.add(k);
        }
      }
      const aliasCaseMap = new Map();
      const allPatterns = [...baseKeys];
      for (const k of baseKeys) {
        const alias = extractAcronymAlias(k);
        if (alias) {
          const base = k.replace(/\s*\([^)]*\)$/, '').trim();
          if (base.length >= 4) {
            const bl = base.toLowerCase();
            if (!lowerMap.has(bl) && (baseOwners.get(bl)?.size || 0) === 1 && !masterAliasIdx.ambiguousAliases.has(bl)) {
              lowerMap.set(bl, k);
              allPatterns.push(base);
            }
          }
          if (alias.length >= 3) {
            const al = alias.toLowerCase();
            const uniqueOwner = (acrOwners.get(al)?.size || 0) === 1;
            if (uniqueOwner && !lowerMap.has(al) && !prefixSet.has(al) && !masterAliasIdx.ambiguousAliases.has(al)) {
              lowerMap.set(al, k);
              aliasCaseMap.set(al, alias);
              allPatterns.push(alias);
            }
          }
        }
      }
      allPatterns.sort((a, b) => b.length - a.length);
      const pattern = allPatterns.map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
      highlightCache = { src: glossMap, regex: new RegExp(`(?<![A-Za-z0-9])(${pattern})(?![A-Za-z0-9])`, 'gi'), lowerMap, aliasCaseMap };
      return highlightCache;
    }

    function highlightTerms(text, glossMap) {
      if (!text) return { html: '', found: new Set() };
      const { regex, lowerMap, aliasCaseMap } = getCompiledHighlighter(glossMap);
      if (!regex) return { html: escHtml(text), found: new Set() };
      const found = new Set();
      const parts = String(text).split(MATH_SPLIT_RE);
      const html = parts.map((part, idx) => {
        if (idx % 2 === 1 || part.startsWith('$') || part.startsWith('\\(') || part.startsWith('\\[')) return escHtml(part);
        regex.lastIndex = 0;
        let out = '', lastIdx = 0, m;
        while ((m = regex.exec(part)) !== null) {
          const ml = m[0].toLowerCase();
          const expectedAlias = aliasCaseMap.get(ml);
          if (expectedAlias && m[0] !== expectedAlias && m[0] !== expectedAlias.toUpperCase()) continue;
          const origKey = lowerMap.get(ml);
          if (!origKey) continue;
          out += escHtml(part.slice(lastIdx, m.index));
          found.add(origKey);
          out += `<span class="gloss-term" role="button" tabindex="0" data-term="${escHtml(origKey)}" onclick="event.stopPropagation(); App.showGlossaryPopover(event, this.dataset.term)" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();App.showGlossaryPopover(event,this.dataset.term);}">${escHtml(m[0])}</span>`;
          lastIdx = m.index + m[0].length;
        }
        return out + escHtml(part.slice(lastIdx));
      }).join('');
      return { html, found };
    }

    function buildQuestionSearchIndex() {
      const papers = hooks.getPapers();
      const qEntries = [];
      const triMap = new Map();
      for (let pi = 0; pi < papers.length; pi++) {
        const p = papers[pi];
        const pBucket = inferSubjectBucket(p);
        const qs = p.questions || [];
        for (let qi = 0; qi < qs.length; qi++) {
          const q = qs[qi];
          const opts = q.options || {};
          const rawHay = `${q.text || ''} ${opts.A || ''} ${opts.B || ''} ${opts.C || ''} ${opts.D || ''}`;
          const hay = rawHay.toLowerCase();
          const idx = qEntries.length;
          qEntries.push({ paperId: p.id, paperTitle: p.title, subject: pBucket, id: q.id, ch: q.ch || '', text: q.text || '', hay, rawHay });
          const seen = new Set();
          for (let i = 0; i <= hay.length - 3; i++) {
            const tri = hay.slice(i, i + 3);
            if (!seen.has(tri)) {
              seen.add(tri);
              let arr = triMap.get(tri);
              if (!arr) { arr = []; triMap.set(tri, arr); }
              arr.push(idx);
            }
          }
        }
      }
      return { qEntries, triMap };
    }

    function syncMeta(items) {
      const gm = hooks.getGlossaryMeta();
      const starredSet = getLowerFlagSet(gm.starred);
      const knownSet = getLowerFlagSet(gm.known);
      const noteMap = getLowerNoteMap(gm.notes);
      const customSet = getActiveCustomKeysLower(hooks.getCustomGlossary());
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        it.starred = starredSet.has(it.lower);
        it.known = knownSet.has(it.lower);
        it.isCustom = customSet.has(it.lower);
        const ne = noteMap.get(it.lower);
        it.note = ne ? ne.v : '';
      }
    }

    function buildIndex() {
      const run = hooks.getActiveRun();
      const activePaper = run && run.paper ? run.paper : null;
      const activeGlossSig = (activePaper && activePaper.glossary && Object.keys(activePaper.glossary).length > 0)
        ? `${activePaper.id}:${Object.keys(activePaper.glossary).length}`
        : '';
      const cacheKey = `${paperRev}|${customRev}|${activeGlossSig}`;
      if (indexCache && indexCache.cacheKey === cacheKey) {
        syncMeta(indexCache.items);
        return indexCache.items;
      }

      const merged = getMergedEntries(activePaper, true); // Index ALL terms once; hide Quants at filter time!
      const mergedPrefixSet = new Set();
      const mergedAcrOwners = new Map();
      for (const [, e] of merged.entries()) {
        const pm = e.term.match(/^([^(]+?)\s*\([^)]*\)$/);
        if (pm) mergedPrefixSet.add(pm[1].trim().toLowerCase());
        const a = extractAcronymAlias(e.term);
        if (a) {
          const al = a.toLowerCase();
          let s = mergedAcrOwners.get(al);
          if (!s) { s = new Set(); mergedAcrOwners.set(al, s); }
          s.add(e.term.toLowerCase());
        }
      }
      const { qEntries, triMap } = buildQuestionSearchIndex();
      const gm = hooks.getGlossaryMeta();
      const starredSet = getLowerFlagSet(gm.starred);
      const knownSet = getLowerFlagSet(gm.known);
      const noteMap = getLowerNoteMap(gm.notes);
      const items = [];
      let econCount = 0, quantsCount = 0;

      for (const [lower, e] of merged.entries()) {
        if (e.subject === 'quants') quantsCount++; else econCount++;
        const chaptersSet = new Set();
        const matchedQs = [];
        const matchedIdx = new Set();
        let matchCount = 0;
        const probes = [];
        if (lower.length > 0) probes.push({ text: lower, re: compileTermBoundaryRegex(lower), cs: false });
        const alias = extractAcronymAlias(e.term);
        const aliasLower = alias ? alias.toLowerCase() : '';
        const aliasSafe = !!(alias && alias.length >= 2 && !merged.has(aliasLower) && !mergedPrefixSet.has(aliasLower) && (mergedAcrOwners.get(aliasLower)?.size || 0) === 1 && !masterAliasIdx.ambiguousAliases.has(aliasLower));
        if (alias) {
          const base = e.term.replace(/\s*\([^)]*\)$/, '').trim().toLowerCase();
          if (base.length >= 4 && base !== lower && !merged.has(base) && !masterAliasIdx.ambiguousAliases.has(base)) {
            probes.push({ text: base, re: compileTermBoundaryRegex(base), cs: false });
          }
          if (aliasSafe) {
            const escA = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            probes.push({ text: aliasLower, re: new RegExp(`(?<![A-Za-z0-9])${escA}(?![A-Za-z0-9])`), cs: true, rawText: alias });
          }
        }

        for (const probe of probes) {
          const pTxt = probe.text;
          let candidates = null;
          if (pTxt.length >= 3) {
            let bestPosting = null;
            for (let i = 0; i <= pTxt.length - 3; i++) {
              const post = triMap.get(pTxt.slice(i, i + 3));
              if (!post) { bestPosting = []; break; }
              if (!bestPosting || post.length < bestPosting.length) bestPosting = post;
            }
            candidates = bestPosting || [];
          } else {
            candidates = null;
          }
          const runMatch = (qi) => {
            if (matchedIdx.has(qi)) return;
            const qe = qEntries[qi];
            if (e.subject === 'econ' && qe.subject === 'Quants') return;
            const hit = probe.cs
              ? (qe.rawHay.includes(probe.rawText) && probe.re.test(qe.rawHay))
              : (qe.hay.includes(pTxt) && probe.re.test(qe.hay));
            if (hit) {
              matchedIdx.add(qi);
              matchCount++;
              if (qe.ch) chaptersSet.add(qe.ch);
              if (matchedQs.length < 20) matchedQs.push({ paperId: qe.paperId, paperTitle: qe.paperTitle, id: qe.id, ch: qe.ch, text: qe.text });
            }
          };
          if (candidates !== null) {
            for (let i = 0; i < candidates.length; i++) runMatch(candidates[i]);
          } else {
            for (let i = 0; i < qEntries.length; i++) runMatch(i);
          }
        }

        if (e.ch && !chaptersSet.has(e.ch)) chaptersSet.add(e.ch);
        const chapters = [...chaptersSet];
        const firstCh = (e.term[0] || '#').toUpperCase();
        const ne = noteMap.get(lower);
        const aliasTokens = [];
        if (aliasSafe) aliasTokens.push(aliasLower);
        if (Array.isArray(e.aliases) && e.aliases.length) {
          for (const a of e.aliases) aliasTokens.push(String(a).toLowerCase());
        }
        const strippedBase = e.term.replace(/\s*\([^)]*\)$/, '').trim().toLowerCase();
        if (strippedBase && strippedBase !== lower && !masterAliasIdx.ambiguousAliases.has(strippedBase)) {
          aliasTokens.push(strippedBase);
        }
        const aliasSearch = aliasTokens.length ? ` ${aliasTokens.join(' ')}` : '';
        items.push({
          term: e.term, lower, def: e.def, subject: e.subject,
          aliases: e.aliases || [],
          letter: /[A-Z]/.test(firstCh) ? firstCh : '#',
          chapters,
          primaryCh: e.ch || chapters[0] || (e.subject === 'quants' ? 'Quants Reference' : 'Core Economics'),
          matchedQs, matchCount,
          searchText: `${lower}${aliasSearch} ${e.def.toLowerCase()} ${chapters.join(' ').toLowerCase()}`,
          hasMath: HAS_MATH_RE.test(e.def),
          isCustom: e.isCustom,
          starred: starredSet.has(lower),
          known: knownSet.has(lower),
          note: ne ? ne.v : ''
        });
      }

      items.sort((a, b) => a.term.localeCompare(b.term));
      indexRev++;
      const chEcon = [...new Set(items.filter(x => x.subject !== 'quants').flatMap(x => x.chapters))].sort();
      const chAll = [...new Set(items.flatMap(x => x.chapters))].sort();
      const lettersEcon = new Set(items.filter(x => x.subject !== 'quants').map(x => x.letter));
      const lettersAll = new Set(items.map(x => x.letter));
      indexCache = {
        cacheKey, rev: indexRev, items, econCount, quantsCount,
        chEcon, chAll, lettersEcon, lettersAll,
        byLower: new Map(items.map(x => [x.lower, x]))
      };
      return items;
    }

    function getScopeItems(prebuiltAll = null) {
      const all = prebuiltAll || buildIndex();
      return showQuants ? all : all.filter(x => x.subject !== 'quants');
    }

    function updateKpis(scopeItems, animateKpis = false) {
      const total = scopeItems.length;
      let knownCnt = 0, starCnt = 0, customCnt = 0, noteCnt = 0;
      for (let i = 0; i < total; i++) {
        if (scopeItems[i].known) knownCnt++;
        if (scopeItems[i].starred) starCnt++;
        if (scopeItems[i].isCustom) customCnt++;
        if (scopeItems[i].note) noteCnt++;
      }
      const knownPct = total ? Math.round((knownCnt / total) * 100) : 0;
      const setNum = (id, val, opts) => {
        const el = document.getElementById(id); if (!el) return;
        const fx = getFX();
        if (animateKpis && typeof fx?.animateNumber === 'function') fx.animateNumber(el, val, opts);
        else { if (el._animRaf && typeof cancelAnimationFrame === 'function') { cancelAnimationFrame(el._animRaf); el._animRaf = null; } el.textContent = opts && opts.suffix ? `${val}${opts.suffix}` : val; }
      };
      setNum('gl-kpi-total', total);
      setNum('gl-kpi-known', knownPct, { suffix: '%' });
      setNum('gl-kpi-star', starCnt);
      setNum('gl-kpi-custom', customCnt);
      const subEl = document.getElementById('gl-kpi-known-sub');
      if (subEl) subEl.textContent = `${knownCnt} / ${total} terms known`;
      const noteSubEl = document.getElementById('gl-kpi-note-sub');
      if (noteSubEl) noteSubEl.textContent = `${noteCnt} with personal note${noteCnt === 1 ? '' : 's'}`;
      const spEl = document.getElementById('spark-gl-known');
      if (spEl) spEl.style.width = `${knownPct}%`;
      const qBtn = document.getElementById('btn-gl-toggle-quants');
      if (qBtn && indexCache) {
        qBtn.textContent = showQuants ? `Hide Quants (${indexCache.quantsCount})` : `+ Quants (${indexCache.quantsCount})`;
        qBtn.className = `btn btn-sm ${showQuants ? 'pill-blue' : 'btn-ghost'}`;
        qBtn.classList.toggle('hidden', indexCache.quantsCount === 0);
      }
    }

    function renderNoteSnippetHtml(term, note) {
      if (!note) return '';
      return `<button type="button" class="note-snippet" data-term="${escHtml(term)}" onclick="App.openGlossaryNoteModal(this.dataset.term)" title="Edit your note">📝 ${escHtml(note)}</button>`;
    }

    function syncCardInPlace(term, animateKpis = false) {
      if (!indexCache) return false;
      const it = indexCache.byLower.get(String(term || '').trim().toLowerCase());
      if (!it) return false;
      syncMeta(indexCache.items);
      updateKpis(getScopeItems(indexCache.items), animateKpis);
      const card = document.querySelector(`#gloss-hub-grid .gloss-card[data-gloss-key="${cssEsc(it.lower)}"]`);
      if (!card) return true;
      card.classList.toggle('is-known', it.known);
      card.classList.toggle('is-starred', it.starred);
      card.classList.toggle('is-noted', !!it.note);
      const sBtn = card.querySelector('.gl-star-btn');
      if (sBtn) {
        sBtn.className = `btn btn-sm gl-star-btn ${it.starred ? 'pill-amber' : 'btn-ghost'}`;
        sBtn.textContent = it.starred ? '★' : '☆';
      }
      const kBtn = card.querySelector('.gl-known-btn');
      if (kBtn) {
        kBtn.className = `btn btn-sm gl-known-btn ${it.known ? 'pill-green' : 'btn-ghost'}`;
        kBtn.textContent = it.known ? '✓ Known' : '○';
      }
      const nBtn = card.querySelector('.gl-note-btn');
      if (nBtn) {
        nBtn.className = `btn btn-sm gl-note-btn ${it.note ? 'pill-blue' : 'btn-ghost'}`;
        nBtn.title = it.note ? 'Edit personal note' : 'Add personal note';
      }
      const slot = card.querySelector('.gl-note-slot');
      if (slot) slot.innerHTML = renderNoteSnippetHtml(it.term, it.note);
      return true;
    }

    function syncQuizFeedbackIfCurrent(term) {
      if (!quiz || quiz.done || !quiz.items.length) return;
      const cur = quiz.items[quiz.idx];
      if (!cur || cur.pickedIdx === null) return;
      if (cur.target.lower !== String(term || '').trim().toLowerCase()) return;
      const stage = document.getElementById('gloss-quiz-stage');
      if (!stage || stage.classList.contains('hidden')) return;
      const gm = hooks.getGlossaryMeta();
      const lk = cur.target.lower;
      const isStar = getLowerFlagSet(gm.starred).has(lk);
      const isKnown = getLowerFlagSet(gm.known).has(lk);
      const sBtn = stage.querySelector('.gl-quiz-star-btn');
      if (sBtn) {
        sBtn.className = `btn btn-sm gl-quiz-star-btn ${isStar ? 'pill-amber' : 'btn-ghost'}`;
        sBtn.textContent = isStar ? '★ Starred' : '☆ Star';
      }
      const kBtn = stage.querySelector('.gl-quiz-known-btn');
      if (kBtn) {
        kBtn.className = `btn btn-sm gl-quiz-known-btn ${isKnown ? 'pill-green' : 'btn-success'}`;
        kBtn.textContent = isKnown ? '✓ Known' : '○ Mark Known';
      }
    }

    function bindPillResize() {
      if (pillResizeBound || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
      pillResizeBound = true;
      window.addEventListener('resize', () => {
        if (pillResizeTimer) clearTimeout(pillResizeTimer);
        pillResizeTimer = setTimeout(() => {
          pillResizeTimer = null;
          if (isGlossaryViewVisible()) syncGlossaryPills(true);
        }, 80);
      });
    }

    function syncGlossaryPills(instant = false) {
      const fx = getFX();
      if (typeof fx?.moveActivePill !== 'function') return;
      const useInstant = !!instant || pillsNeedInstant;
      const filterBar = document.getElementById('gl-filter-pills');
      if (filterBar) {
        const activeFilterBtn = filterBar.querySelector?.(`button[data-gf="${cssEsc(filter)}"]`)
          || filterBar.querySelector?.('button.btn-primary[data-gf]')
          || null;
        fx.moveActivePill(filterBar, activeFilterBtn, { instant: useInstant });
      }
      const rail = document.getElementById('gl-az-rail');
      if (rail) {
        const activeLetterBtn = rail.querySelector?.(`.az-btn[data-letter="${cssEsc(letter)}"]`)
          || rail.querySelector?.('.az-btn.active')
          || null;
        fx.moveActivePill(rail, activeLetterBtn, { instant: useInstant });
      }
      if (isGlossaryViewVisible()) pillsNeedInstant = false;
    }

    function pulseGridSettle() {
      const grid = document.getElementById('gloss-hub-grid');
      if (grid) getFX()?.triggerClassAnim?.(grid, 'filter-settle', 250);
    }

    function popKnownButtons(lk, fromPopover = false) {
      const fx = getFX();
      if (typeof fx?.triggerClassAnim !== 'function') return;
      if (fromPopover) {
        const popBtn = document.querySelector('#gloss-popover .gl-pop-known-btn');
        if (popBtn && (popBtn.dataset?.term || '').trim().toLowerCase() === lk) {
          fx.triggerClassAnim(popBtn, 'known-pop', 400, { fullOnly: true, respectExam: true });
        }
      }
      const gridBtns = document.querySelectorAll('#gloss-hub-grid .gl-known-btn');
      for (const btn of gridBtns) {
        if ((btn.dataset?.term || '').trim().toLowerCase() === lk) {
          fx.triggerClassAnim(btn, 'known-pop', 400, { fullOnly: true, respectExam: true });
          break;
        }
      }
      const quizBtn = document.querySelector('#gloss-quiz-stage .gl-quiz-known-btn');
      if (quizBtn && (quizBtn.dataset?.term || '').trim().toLowerCase() === lk) {
        fx.triggerClassAnim(quizBtn, 'known-pop', 400, { fullOnly: true, respectExam: true });
      }
    }

    async function toggleStar(term, fromPopover = false) {
      const gm = hooks.getGlossaryMeta();
      if (!gm.starred) gm.starred = {};
      const next = toggleFlagTombstone(gm.starred, term);
      await hooks.saveGlossaryMeta();
      if (hooks.scheduleAutoSync) hooks.scheduleAutoSync();
      const lk = String(term || '').trim().toLowerCase();
      if (fromPopover) {
        renderPopoverActions(term);
        if (next === true) {
          const popBtn = document.querySelector('#gloss-popover .gl-pop-star-btn');
          if (popBtn && (popBtn.dataset?.term || '').trim().toLowerCase() === lk) {
            getFX()?.triggerClassAnim?.(popBtn, 'star-pop', 440, { fullOnly: true, respectExam: true });
          }
        }
      }
      if (isGlossaryViewVisible()) {
        if (filter === 'starred' || !syncCardInPlace(term)) renderHub(false);
        if (next === true) {
          const gridBtns = document.querySelectorAll('#gloss-hub-grid .gl-star-btn');
          for (const btn of gridBtns) {
            if ((btn.dataset?.term || '').trim().toLowerCase() === lk) {
              getFX()?.triggerClassAnim?.(btn, 'star-pop', 440, { fullOnly: true, respectExam: true });
              break;
            }
          }
        }
        syncQuizFeedbackIfCurrent(term);
      } else {
        markDirtyIfHidden();
      }
      window.App?.syncRefSwitchBadges?.();
      hooks.toast(next ? `★ Starred "${term}"` : `Unstarred "${term}"`);
    }

    async function toggleKnown(term, fromPopover = false) {
      const gm = hooks.getGlossaryMeta();
      if (!gm.known) gm.known = {};
      const next = toggleFlagTombstone(gm.known, term);
      await hooks.saveGlossaryMeta();
      if (hooks.scheduleAutoSync) hooks.scheduleAutoSync();
      const lk = String(term || '').trim().toLowerCase();
      if (fromPopover) renderPopoverActions(term);
      if (isGlossaryViewVisible()) {
        if (filter === 'known' || filter === 'unmastered' || !syncCardInPlace(term, true)) renderHub(true);
        syncQuizFeedbackIfCurrent(term);
        if (next === true) popKnownButtons(lk, fromPopover);
      } else {
        if (fromPopover && next === true) popKnownButtons(lk, true);
        markDirtyIfHidden();
      }
      window.App?.syncRefSwitchBadges?.();
      hooks.toast(next ? `✓ Marked "${term}" as mastered!` : `Moved "${term}" back to To Learn`);
    }

    function scheduleSearch() {
      const q = (document.getElementById('gl-search-input')?.value || '');
      document.getElementById('gl-search-clear')?.classList.toggle('hidden', !q);
      clearSearchTimer();
      searchTimer = setTimeout(() => { searchTimer = null; visibleCount = PAGE_SIZE; renderHub(false); }, 95);
    }

    function clearSearch() {
      clearSearchTimer();
      const inp = document.getElementById('gl-search-input');
      if (inp) inp.value = '';
      document.getElementById('gl-search-clear')?.classList.add('hidden');
      visibleCount = PAGE_SIZE;
      renderHub(false);
      inp?.focus();
    }

    function toggleShowQuants() {
      clearSearchTimer();
      showQuants = !showQuants;
      if (!showQuants && indexCache) {
        if (letter !== 'ALL' && !indexCache.lettersEcon.has(letter)) letter = 'ALL';
        const chSel = document.getElementById('gl-chapter-filter');
        if (chSel && chSel.value !== 'ALL' && !indexCache.chEcon.includes(chSel.value)) chSel.value = 'ALL';
      }
      visibleCount = PAGE_SIZE;
      renderedRev = -1;
      renderHub(false);
      pulseGridSettle();
    }

    function onFilterChange() { clearSearchTimer(); visibleCount = PAGE_SIZE; renderHub(false); pulseGridSettle(); }
    function setFilter(f) {
      clearSearchTimer();
      filter = f; visibleCount = PAGE_SIZE;
      document.querySelectorAll('#gl-filter-pills button[data-gf]').forEach(b => {
        b.className = `btn btn-sm ${b.dataset.gf === f ? 'btn-primary' : 'btn-ghost'}`;
      });
      renderHub(false);
      pulseGridSettle();
    }
    function setLetter(l) {
      clearSearchTimer();
      letter = l; visibleCount = PAGE_SIZE;
      document.querySelectorAll('#gl-az-rail .az-btn').forEach(b => b.classList.toggle('active', b.dataset.letter === l));
      renderHub(false);
      pulseGridSettle();
    }
    function resetFilters() {
      clearSearchTimer();
      filter = 'all'; letter = 'ALL'; visibleCount = PAGE_SIZE;
      const inp = document.getElementById('gl-search-input'); if (inp) inp.value = '';
      document.getElementById('gl-search-clear')?.classList.add('hidden');
      const chSel = document.getElementById('gl-chapter-filter'); if (chSel) chSel.value = 'ALL';
      document.querySelectorAll('#gl-filter-pills button[data-gf]').forEach(b => { b.className = `btn btn-sm ${b.dataset.gf === 'all' ? 'btn-primary' : 'btn-ghost'}`; });
      renderHub(false);
      pulseGridSettle();
    }

    function setChapter(ch) {
      clearSearchTimer();
      filter = 'all'; letter = 'ALL'; visibleCount = PAGE_SIZE;
      const inp = document.getElementById('gl-search-input'); if (inp) inp.value = '';
      document.getElementById('gl-search-clear')?.classList.add('hidden');
      document.querySelectorAll('#gl-filter-pills button[data-gf]').forEach(b => { b.className = `btn btn-sm ${b.dataset.gf === 'all' ? 'btn-primary' : 'btn-ghost'}`; });
      buildIndex();
      ensureControlsSynced();
      const chSel = document.getElementById('gl-chapter-filter');
      if (chSel) chSel.value = ch || 'ALL';
      renderHub(false);
      pulseGridSettle();
    }

    function showMore() { clearSearchTimer(); visibleCount += PAGE_SIZE; renderHub(false); }
    function showAll() { clearSearchTimer(); visibleCount = Number.MAX_SAFE_INTEGER; renderHub(false); }

    function getFilteredItems(prebuiltScope = null) {
      const scope = prebuiltScope || getScopeItems();
      const q = (document.getElementById('gl-search-input')?.value || '').trim().toLowerCase();
      const ch = document.getElementById('gl-chapter-filter')?.value || 'ALL';
      return scope.filter(it => {
        if (filter === 'starred' && !it.starred) return false;
        if (filter === 'noted' && !it.note) return false;
        if (filter === 'known' && !it.known) return false;
        if (filter === 'unmastered' && it.known) return false;
        if (filter === 'custom' && !it.isCustom) return false;
        if (letter !== 'ALL' && it.letter !== letter) return false;
        if (ch !== 'ALL' && !it.chapters.includes(ch)) return false;
        if (q && !it.searchText.includes(q) && !(it.note && it.note.toLowerCase().includes(q))) return false;
        return true;
      });
    }

    function ensureControlsSynced() {
      if (!indexCache) return false;
      let railRebuilt = false;
      const chSel = document.getElementById('gl-chapter-filter');
      const chList = showQuants ? indexCache.chAll : indexCache.chEcon;
      const lettersPresent = showQuants ? indexCache.lettersAll : indexCache.lettersEcon;
      if (chSel && chSel.dataset.rev !== `${indexCache.rev}|${showQuants}`) {
        const curCh = chSel.value;
        chSel.innerHTML = `<option value="ALL">All Chapters (${chList.length})</option>` +
          chList.map(c => `<option value="${escHtml(c)}" ${c === curCh ? 'selected' : ''}>${escHtml(c)}</option>`).join('');
        chSel.dataset.rev = `${indexCache.rev}|${showQuants}`;
      }
      const rail = document.getElementById('gl-az-rail');
      if (rail) {
        if (rail.dataset.rev !== `${indexCache.rev}|${showQuants}`) {
          const letters = ['ALL', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''), '#'];
          rail.innerHTML = letters.map(l => {
            const has = l === 'ALL' || lettersPresent.has(l);
            return `<button type="button" class="az-btn ${letter === l ? 'active' : ''}" data-letter="${l}" ${has ? '' : 'disabled'} onclick="App.setGlossaryLetter('${l}')">${l}</button>`;
          }).join('');
          rail.dataset.rev = `${indexCache.rev}|${showQuants}`;
          railRebuilt = true;
        } else {
          rail.querySelectorAll('.az-btn').forEach(b => b.classList.toggle('active', b.dataset.letter === letter));
        }
      }
      return railRebuilt;
    }

    function renderHub(animateKpis = false) {
      bindPillResize();
      const all = buildIndex();
      const scope = getScopeItems(all);
      const grid = document.getElementById('gloss-hub-grid');
      if (!grid) {
        syncGlossaryPills(pillsNeedInstant);
        return;
      }
      renderedRev = indexCache.rev;
      updateKpis(scope, animateKpis);
      const railRebuilt = ensureControlsSynced();

      const filtered = getFilteredItems(scope);
      const countEl = document.getElementById('gl-result-count');
      if (countEl) countEl.textContent = filtered.length === scope.length ? `${scope.length} terms` : `${filtered.length} / ${scope.length}`;

      if (!filtered.length) {
        document.getElementById('gloss-pagination')?.classList.add('hidden');
        grid.innerHTML = `<div class="card" style="grid-column:1/-1;text-align:center;padding:28px;"><div style="font-size:28px;margin-bottom:6px;">🔎</div><div style="font-weight:700;margin-bottom:4px;">${filter === 'noted' ? 'No glossary notes saved yet' : 'No Economics terms match your filters'}</div><div class="muted mb-3" style="font-size:13px;">${filter === 'noted' ? 'Tap 📝 on any term card to jot down exam examples, mnemonics, or traps.' : 'Clear your search/letter filter or add this concept to your custom dictionary.'}</div><div class="flex" style="justify-content:center;"><button type="button" class="btn btn-sm" onclick="App.resetGlossaryFilters()">Reset Filters</button><button type="button" class="btn btn-sm btn-primary" onclick="App.openAddTermModal()">+ Add Custom Term</button></div></div>`;
        syncGlossaryPills(railRebuilt || pillsNeedInstant);
        return;
      }

      const shown = filtered.slice(0, visibleCount);
      grid.innerHTML = shown.map(it => {
        const chTag = `<span class="pill" style="font-size:10.4px;padding:2px 7px;">${escHtml(it.primaryCh)}</span>`;
        const qTag = it.subject === 'quants' ? `<span class="pill pill-purple" style="font-size:10.2px;padding:2px 6px;">Quants</span>` : '';
        const refTag = it.matchCount > 0
          ? `<button type="button" class="pill pill-blue" style="font-size:10.5px;padding:2px 8px;cursor:pointer;" data-term="${escHtml(it.term)}" onclick="App.previewTermQuestions(this.dataset.term)">${it.matchCount} Q${it.matchCount === 1 ? '' : 's'}</button>`
          : `<span class="pill" style="font-size:10.2px;padding:2px 7px;opacity:0.75;">Reference</span>`;
        return `<article class="gloss-card ${it.known ? 'is-known' : ''} ${it.starred ? 'is-starred' : ''} ${it.note ? 'is-noted' : ''}" data-gloss-key="${escHtml(it.lower)}">
          <div class="flex-between" style="align-items:flex-start;gap:8px;flex-wrap:nowrap;">
            <div style="min-width:0;">
              <div class="gloss-term-title">${escHtml(it.term)}</div>
              <div class="flex mt-2" style="gap:4px;">
                ${it.isCustom ? '<span class="pill pill-purple" style="font-size:10.2px;padding:2px 6px;">Custom</span>' : ''}
                ${qTag}
                ${chTag}
                ${refTag}
              </div>
            </div>
            <div class="flex" style="gap:4px;flex-wrap:nowrap;flex-shrink:0;">
              <button type="button" class="btn btn-sm gl-note-btn ${it.note ? 'pill-blue' : 'btn-ghost'}" style="min-height:29px;padding:2px 7px;" data-term="${escHtml(it.term)}" onclick="App.openGlossaryNoteModal(this.dataset.term)" title="${it.note ? 'Edit personal note' : 'Add personal note'}">📝</button>
              <button type="button" class="btn btn-sm gl-star-btn ${it.starred ? 'pill-amber' : 'btn-ghost'}" style="min-height:29px;padding:2px 8px;" data-term="${escHtml(it.term)}" onclick="App.toggleGlossaryStar(this.dataset.term)" title="Star priority term">${it.starred ? '★' : '☆'}</button>
              <button type="button" class="btn btn-sm gl-known-btn ${it.known ? 'pill-green' : 'btn-ghost'}" style="min-height:29px;padding:2px 8px;" data-term="${escHtml(it.term)}" onclick="App.toggleGlossaryKnown(this.dataset.term)" title="Mark mastered">${it.known ? '✓ Known' : '○'}</button>
            </div>
          </div>
          <div class="gloss-def-text">${escHtml(it.def)}</div>
          <div class="gl-note-slot">${renderNoteSnippetHtml(it.term, it.note)}</div>
          <div class="flex-between mt-2" style="padding-top:7px;border-top:1px dashed var(--border);margin-top:auto;">
            <span class="muted" style="font-size:11.2px;">${it.matchCount > 0 ? `Appears in ${it.matchCount} MCQ${it.matchCount === 1 ? '' : 's'}` : 'ICAI Economics concept'}</span>
            <div class="flex" style="gap:5px;">
              ${it.isCustom ? `<button type="button" class="btn btn-sm btn-danger-ghost" style="min-height:26px;padding:1px 7px;font-size:11px;" data-term="${escHtml(it.term)}" onclick="App.deleteCustomTerm(this.dataset.term)">Del</button>` : ''}
              <button type="button" class="btn btn-sm btn-ghost" style="min-height:26px;padding:1px 8px;font-size:11px;" data-term="${escHtml(it.term)}" onclick="App.drillGlossaryTerm(this.dataset.term)">Flashcard</button>
            </div>
          </div>
        </article>`;
      }).join('');

      if (shown.some(it => it.hasMath)) renderMathInEl(grid);

      const pag = document.getElementById('gloss-pagination');
      if (pag) {
        if (filtered.length > shown.length) {
          const rem = filtered.length - shown.length;
          pag.classList.remove('hidden');
          pag.innerHTML = `<span class="muted" style="font-size:12.8px;">Showing <strong>${shown.length}</strong> of <strong>${filtered.length}</strong> Economics terms</span>
            <div class="flex"><button type="button" class="btn btn-sm btn-primary" onclick="App.showMoreGlossary()">Load ${Math.min(PAGE_SIZE, rem)} more</button><button type="button" class="btn btn-sm btn-ghost" onclick="App.showAllGlossary()">Show all (${filtered.length})</button></div>`;
        } else pag.classList.add('hidden');
      }
      syncGlossaryPills(railRebuilt || pillsNeedInstant);
    }

    function drillSingleTerm(term) {
      const it = buildIndex().find(x => x.lower === String(term || '').trim().toLowerCase());
      if (!it) return;
      toggleQuiz(false);
      drill = { deck: [it], idx: 0, flipped: false };
      document.getElementById('gloss-drill-stage')?.classList.remove('hidden');
      renderDrillCard();
      document.getElementById('gloss-drill-stage')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    function previewTermQuestions(term) {
      const it = buildIndex().find(x => x.lower === String(term || '').trim().toLowerCase());
      if (!it || !it.matchedQs.length) return hooks.toast('No matching MCQs found yet.');
      const listHtml = it.matchedQs.slice(0, 12).map(q => `<div class="surface-row">
        <div class="flex-between mb-1"><span class="pill pill-blue">${escHtml(q.paperTitle)} · Q${escHtml(q.id)}</span><span class="pill">${escHtml(q.ch || 'General')}</span></div>
        <div style="font-size:13.4px;color:var(--text-1);line-height:1.5;">${escHtml(q.text)}</div>
      </div>`).join('');
      const modalBody = `<p class="muted mt-0" style="font-size:13px;"><strong>Definition:</strong> ${escHtml(it.def)}</p>
        <div class="flex-between mb-2"><span class="muted" style="font-size:12.2px;">Showing ${Math.min(12, it.matchedQs.length)} of ${it.matchCount} linked question(s)</span>
        <button type="button" class="btn btn-sm btn-primary" data-term="${escHtml(it.term)}" onclick="App.drillTermQuestions(this.dataset.term)">Practice These Qs →</button></div>
        <div style="display:flex;flex-direction:column;gap:8px;max-height:54vh;overflow-y:auto;">${listHtml}</div>`;
      hooks.openModal(`📖 "${it.term}" — Linked ICAI Questions (${it.matchCount})`, modalBody);
      renderMathInEl(document.getElementById('modal-body'));
    }

    function drillTermQuestions(term) {
      const it = buildIndex().find(x => x.lower === String(term || '').trim().toLowerCase());
      if (!it || !it.matchedQs.length) return;
      hooks.closeModal();
      const papers = hooks.getPapers();
      const seen = new Set();
      const list = [];
      for (const m of it.matchedQs) {
        const key = `${m.paperId}::${m.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const p = papers.find(x => x.id === m.paperId);
        const q = p && (p.questions || []).find(x => String(x.id) === String(m.id));
        if (p && q) list.push({ ...q, _srcPaperId: p.id, _srcPaperTitle: p.title, _origId: q.id, id: list.length + 1 });
      }
      if (!list.length) return hooks.toast('No linked questions found in library.');
      hooks.startCustomDrill(`Term Drill: ${it.term}`, list, 'practice', 'normal');
    }

    function toggleDrill(force) {
      const stage = document.getElementById('gloss-drill-stage'); if (!stage) return;
      const shouldOpen = typeof force === 'boolean' ? force : stage.classList.contains('hidden');
      if (!shouldOpen) { stage.classList.add('hidden'); drill = null; return; }
      toggleQuiz(false);
      const scope = getScopeItems();
      const filtered = getFilteredItems(scope);
      const isFiltered = filter !== 'all' || letter !== 'ALL' || (document.getElementById('gl-chapter-filter')?.value || 'ALL') !== 'ALL' || !!(document.getElementById('gl-search-input')?.value || '').trim();
      const pool = isFiltered ? filtered : (scope.filter(x => x.starred && !x.known).length ? scope.filter(x => x.starred && !x.known) : scope.filter(x => !x.known));
      if (!pool.length) return hooks.toast('No terms match the current deck! Try resetting filters or unmarking mastered terms.');
      drill = { deck: [...pool].sort(() => Math.random() - 0.5).slice(0, 20), idx: 0, flipped: false };
      stage.classList.remove('hidden');
      renderDrillCard();
      stage.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    function renderDrillCard() {
      if (!drill || !drill.deck.length) return;
      const it = drill.deck[drill.idx];
      drill.flipped = false;
      document.getElementById('gl-flash-inner')?.classList.remove('flipped');
      document.getElementById('gl-drill-progress').textContent = `Card ${drill.idx + 1} / ${drill.deck.length}`;
      document.getElementById('gl-drill-ch').textContent = it.primaryCh;
      document.getElementById('gl-drill-term').textContent = it.term;
      const defEl = document.getElementById('gl-drill-def');
      defEl.textContent = it.def;
      const noteEl = document.getElementById('gl-drill-note');
      if (noteEl) {
        const curNote = getNote(it.term);
        noteEl.textContent = curNote ? `📝 ${curNote}` : '';
        noteEl.classList.toggle('hidden', !curNote);
      }
      if (it.hasMath) renderMathInEl(defEl);
    }

    function flipCard() {
      if (!drill) return;
      drill.flipped = !drill.flipped;
      document.getElementById('gl-flash-inner')?.classList.toggle('flipped', drill.flipped);
    }

    async function gradeCard(gotIt) {
      if (!drill || gradingCard) return;
      const curDrill = drill;
      const idx = curDrill.idx;
      const it = curDrill.deck[idx];
      if (!it) return;
      gradingCard = true;
      try {
        const gm = hooks.getGlossaryMeta();
        if (!gm.known) gm.known = {};
        if (!gm.starred) gm.starred = {};
        const nowIso = new Date().toISOString();
        if (gotIt) {
          setFlagTombstone(gm.known, it.term, true, nowIso);
        } else {
          setFlagTombstone(gm.starred, it.term, true, nowIso);
          setFlagTombstone(gm.known, it.term, false, nowIso);
        }
        await hooks.saveGlossaryMeta();
        if (hooks.scheduleAutoSync) hooks.scheduleAutoSync();
        window.App?.syncRefSwitchBadges?.();
        if (drill !== curDrill || curDrill.idx !== idx) {
          markDirtyIfHidden();
          return;
        }
        if (curDrill.idx + 1 >= curDrill.deck.length) {
          getFX()?.confetti?.({ count: 48, spread: 1.0 });
          hooks.toast(`Finished ${curDrill.deck.length}-term Economics recall deck!`);
          toggleDrill(false);
          if (isGlossaryViewVisible()) renderHub(true);
          else markDirtyIfHidden();
          return;
        }
        curDrill.idx++;
        renderDrillCard();
        if (isGlossaryViewVisible()) {
          if (['known', 'unmastered', 'starred'].includes(filter) || !syncCardInPlace(it.term, !!gotIt)) renderHub(!!gotIt);
          if (gotIt) popKnownButtons(it.term.trim().toLowerCase(), false);
        } else {
          markDirtyIfHidden();
        }
      } finally {
        gradingCard = false;
      }
    }

    /* ---------- ECONOMICS 4-OPTION MCQ QUIZ ---------- */
    function buildQuizPool(prebuiltScope = null) {
      const scope = prebuiltScope || getScopeItems();
      if (quizDeck === 'starred') return scope.filter(x => x.starred);
      if (quizDeck === 'noted') return scope.filter(x => x.note);
      if (quizDeck === 'unmastered') return scope.filter(x => !x.known);
      if (quizDeck === 'filtered') return getFilteredItems(scope);
      return scope;
    }

    function makeQuizQuestion(target, allPool) {
      const sameCh = allPool.filter(x => x.lower !== target.lower && x.primaryCh === target.primaryCh);
      const otherPool = allPool.filter(x => x.lower !== target.lower && x.primaryCh !== target.primaryCh);
      const shuffledSame = [...sameCh].sort(() => Math.random() - 0.5);
      const shuffledOther = [...otherPool].sort(() => Math.random() - 0.5);
      const distractors = [...shuffledSame, ...shuffledOther].slice(0, 3);
      const choices = [target, ...distractors].sort(() => Math.random() - 0.5);
      return {
        target,
        choices,
        correctIdx: choices.findIndex(c => c.lower === target.lower),
        pickedIdx: null
      };
    }

    function renderQuizTooFewHtml() {
      return `<div class="flex-between mb-2">
        <span class="pill pill-amber">🎲 Econ Option Quiz</span>
        <button type="button" class="btn btn-sm btn-ghost" onclick="App.toggleGlossaryQuiz(false)">✕ Exit</button>
      </div>
      <div class="muted" style="text-align:center;padding:16px;">Load at least 4 Economics terms to run Option Quiz.</div>`;
    }

    function toggleQuiz(force) {
      const stage = document.getElementById('gloss-quiz-stage'); if (!stage) return;
      const shouldOpen = typeof force === 'boolean' ? force : stage.classList.contains('hidden');
      if (!shouldOpen) { stage.classList.add('hidden'); quiz = null; return; }
      toggleDrill(false);
      stage.classList.remove('hidden');
      startQuiz();
      stage.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    function setQuizConfig(kind, val) {
      if (kind === 'deck') quizDeck = val;
      if (kind === 'dir') quizDir = val;
      if (kind === 'size') quizSize = Number(val) || 10;
      startQuiz();
    }

    function startQuiz() {
      const stage = document.getElementById('gloss-quiz-stage');
      if (!stage) return;
      const scope = getScopeItems();
      if (scope.length < 4) {
        stage.innerHTML = renderQuizTooFewHtml();
        quiz = null;
        return;
      }
      const pool = buildQuizPool(scope);
      if (!pool.length) {
        quiz = { items: [], idx: 0, score: 0, missed: [], done: false };
        renderQuizStage();
        return;
      }
      const shuffled = [...pool].sort(() => Math.random() - 0.5);
      const targetItems = quizSize >= 999 ? shuffled : shuffled.slice(0, quizSize);
      const items = targetItems.map(t => makeQuizQuestion(t, scope));
      quiz = { items, idx: 0, score: 0, missed: [], done: false };
      renderQuizStage();
    }

    function answerQuiz(i) {
      if (!quiz || quiz.done || !quiz.items.length) return;
      const cur = quiz.items[quiz.idx];
      if (!cur || cur.pickedIdx !== null) return;
      if (!Number.isInteger(i) || i < 0 || i >= cur.choices.length) return;
      cur.pickedIdx = i;
      if (i === cur.correctIdx) quiz.score++;
      else quiz.missed.push(cur.target);
      renderQuizStage();
    }

    function nextQuiz() {
      if (!quiz || quiz.done || !quiz.items.length) return;
      const cur = quiz.items[quiz.idx];
      if (!cur || cur.pickedIdx === null) return;
      if (quiz.idx + 1 >= quiz.items.length) {
        quiz.done = true;
        if (quiz.score / Math.max(1, quiz.items.length) >= 0.7) getFX()?.confetti?.({ count: 44, spread: 1.0 });
        renderQuizStage();
        return;
      }
      quiz.idx++;
      renderQuizStage();
    }

    function retryMissedQuiz() {
      if (!quiz || !quiz.missed.length) return;
      const scope = getScopeItems();
      if (scope.length < 4) {
        const stage = document.getElementById('gloss-quiz-stage');
        if (stage) stage.innerHTML = renderQuizTooFewHtml();
        quiz = null;
        return;
      }
      const items = [...quiz.missed].sort(() => Math.random() - 0.5).map(t => makeQuizQuestion(t, scope));
      quiz = { items, idx: 0, score: 0, missed: [], done: false };
      renderQuizStage();
    }

    function renderQuizStage() {
      const stage = document.getElementById('gloss-quiz-stage');
      if (!stage) return;
      const toolbar = `
        <div class="flex-between mb-2">
          <div class="flex" style="gap:6px;">
            <span class="pill pill-amber">🎲 Econ Option Quiz</span>
            ${quiz && quiz.items.length && !quiz.done ? `<span class="muted" style="font-size:12.4px;">Q ${quiz.idx + 1} / ${quiz.items.length} · Score ${quiz.score}</span>` : ''}
          </div>
          <button type="button" class="btn btn-sm btn-ghost" onclick="App.toggleGlossaryQuiz(false)">✕ Exit</button>
        </div>
        <div class="flex mb-3" style="gap:6px;flex-wrap:wrap;">
          <select aria-label="Quiz Deck" style="max-width:155px;min-height:34px;font-size:12.4px;" onchange="App.setGlossaryQuizConfig('deck', this.value)">
            <option value="all" ${quizDeck === 'all' ? 'selected' : ''}>All Econ Terms</option>
            <option value="starred" ${quizDeck === 'starred' ? 'selected' : ''}>★ Starred</option>
            <option value="noted" ${quizDeck === 'noted' ? 'selected' : ''}>📝 Noted</option>
            <option value="unmastered" ${quizDeck === 'unmastered' ? 'selected' : ''}>To Learn</option>
            <option value="filtered" ${quizDeck === 'filtered' ? 'selected' : ''}>Current Filter</option>
          </select>
          <select aria-label="Quiz Direction" style="max-width:150px;min-height:34px;font-size:12.4px;" onchange="App.setGlossaryQuizConfig('dir', this.value)">
            <option value="def2term" ${quizDir === 'def2term' ? 'selected' : ''}>Def → Pick Term</option>
            <option value="term2def" ${quizDir === 'term2def' ? 'selected' : ''}>Term → Pick Def</option>
          </select>
          <select aria-label="Quiz Size" style="max-width:96px;min-height:34px;font-size:12.4px;" onchange="App.setGlossaryQuizConfig('size', this.value)">
            <option value="10" ${quizSize === 10 ? 'selected' : ''}>10 Qs</option>
            <option value="20" ${quizSize === 20 ? 'selected' : ''}>20 Qs</option>
            <option value="999" ${quizSize >= 999 ? 'selected' : ''}>All</option>
          </select>
          <button type="button" class="btn btn-sm btn-ghost" onclick="App.startGlossaryQuiz()">↻ Shuffle</button>
        </div>`;

      if (!quiz || !quiz.items.length) {
        stage.innerHTML = `${toolbar}<div class="muted" style="text-align:center;padding:18px;">No terms in this deck yet. Switch to <strong>All Econ Terms</strong> or star/note some concepts first!</div>`;
        return;
      }

      if (quiz.done) {
        const pct = Math.round((quiz.score / quiz.items.length) * 100);
        const cleanSweep = quiz.score === quiz.items.length && !quiz.missed.length;
        stage.innerHTML = `${toolbar}
          <div style="text-align:center;padding:18px 8px;">
            <div style="font-size:32px;margin-bottom:6px;">${pct >= 80 ? '🎉' : pct >= 50 ? '💪' : '📚'}</div>
            <h3 style="margin:0 0 4px 0;font-size:20px;">Score: ${quiz.score} / ${quiz.items.length} (${pct}%)</h3>
            <div class="muted mb-3" style="font-size:13px;">${cleanSweep ? 'Clean sweep! Every term nailed.' : (quiz.missed.length ? `${quiz.missed.length} term${quiz.missed.length === 1 ? '' : 's'} missed — retry them while fresh!` : 'Quiz completed — keep revising!')}</div>
            <div class="flex" style="justify-content:center;">
              ${quiz.missed.length ? `<button type="button" class="btn btn-amber btn-sm" onclick="App.retryMissedGlossaryQuiz()">↻ Retry ${quiz.missed.length} Missed</button>` : ''}
              <button type="button" class="btn btn-primary btn-sm" onclick="App.startGlossaryQuiz()">Play Again</button>
            </div>
          </div>`;
        return;
      }

      const cur = quiz.items[quiz.idx];
      const answered = cur.pickedIdx !== null;
      const letters = ['A', 'B', 'C', 'D'];
      const curNote = getNote(cur.target.term);
      const isRight = answered && cur.pickedIdx === cur.correctIdx;
      const gm = hooks.getGlossaryMeta();
      const isStar = answered && getLowerFlagSet(gm.starred).has(cur.target.lower);
      const isKnown = answered && getLowerFlagSet(gm.known).has(cur.target.lower);

      stage.innerHTML = `${toolbar}
        <div class="surface-row mb-3">
          <div class="flex-between mb-1">
            <span class="pill" style="font-size:10.8px;">${escHtml(cur.target.primaryCh)}</span>
            <span class="muted" style="font-size:11.4px;">${quizDir === 'def2term' ? 'Pick the matching concept' : 'Pick the matching definition'}</span>
          </div>
          <div style="font-size:${quizDir === 'def2term' ? '14.6px' : '19px'};font-weight:${quizDir === 'def2term' ? '500' : '800'};color:var(--text-0);line-height:1.55;">
            ${escHtml(quizDir === 'def2term' ? cur.target.def : cur.target.term)}
          </div>
        </div>
        <div class="quiz-opt-grid mb-3">
          ${cur.choices.map((c, idx) => {
            let cls = 'quiz-opt-btn';
            if (answered) {
              if (idx === cur.correctIdx) cls += ' is-correct';
              else if (idx === cur.pickedIdx) cls += ' is-wrong';
            }
            const label = quizDir === 'def2term' ? c.term : c.def;
            return `<button type="button" class="${cls}" ${answered ? 'disabled' : ''} onclick="App.answerGlossaryQuiz(${idx})">
              <span class="quiz-opt-key">${letters[idx]}</span>
              <span>${escHtml(label)}</span>
            </button>`;
          }).join('')}
        </div>
        ${answered ? `
          <div class="law-check-note ${isRight ? 'ok' : 'bad'} mb-2">
            <strong>${isRight ? '✓ Correct!' : `✗ Right answer: ${escHtml(cur.target.term)}`}</strong>
            <div style="font-size:12.8px;margin-top:3px;">${escHtml(cur.target.def)}</div>
            ${curNote ? `<div class="note-snippet mt-2" style="cursor:default;">📝 ${escHtml(curNote)}</div>` : ''}
          </div>
          <div class="flex-between">
            <div class="flex" style="gap:6px;">
              <button type="button" class="btn btn-sm gl-quiz-star-btn ${isStar ? 'pill-amber' : 'btn-ghost'}" data-term="${escHtml(cur.target.term)}" onclick="App.toggleGlossaryStar(this.dataset.term)">${isStar ? '★ Starred' : '☆ Star'}</button>
              <button type="button" class="btn btn-sm btn-ghost" data-term="${escHtml(cur.target.term)}" onclick="App.openGlossaryNoteModal(this.dataset.term)">📝 Note</button>
              ${isRight ? `<button type="button" class="btn btn-sm gl-quiz-known-btn ${isKnown ? 'pill-green' : 'btn-success'}" data-term="${escHtml(cur.target.term)}" onclick="App.toggleGlossaryKnown(this.dataset.term)">${isKnown ? '✓ Known' : '○ Mark Known'}</button>` : ''}
            </div>
            <button type="button" class="btn btn-primary btn-sm" onclick="App.nextGlossaryQuiz()">${quiz.idx + 1 >= quiz.items.length ? 'Finish →' : 'Next →'}</button>
          </div>` : ''}`;
      if (cur.target.hasMath || cur.choices.some(c => c.hasMath)) renderMathInEl(stage);
    }

    /* ---------- PERSONAL GLOSSARY TERM NOTE MODAL ---------- */
    function openNoteModal(term) {
      const clean = String(term || '').trim();
      if (!clean) return;
      activeNoteTerm = clean;
      const curNote = getNote(clean);
      const entry = getMergedEntries(null, true).get(clean.toLowerCase());
      hooks.openModal(`📝 Note — ${clean}`, `
        ${entry ? `<div class="surface-row mb-3" style="font-size:12.6px;line-height:1.5;">
          <span class="pill mb-1" style="font-size:10.4px;">${escHtml(entry.ch || 'Economics')}</span><br/>
          <span class="muted">${escHtml(entry.def)}</span>
        </div>` : ''}
        <label class="field-label">Your Personal Exam Note / Example / Trap</label>
        <textarea id="gl-note-textarea" rows="4" placeholder="e.g., Giffen goods: upward-sloping demand; negative income effect > substitution effect. Always ask if inferior good first!">${escHtml(curNote)}</textarea>
        <div class="muted mt-1" style="font-size:11.6px;">Synced automatically across devices via <code>progress.json</code> &amp; visible in <strong>My Notes</strong>.</div>
        <div class="flex-between mt-3">
          ${curNote ? `<button type="button" class="btn btn-danger-ghost btn-sm" onclick="App.clearGlossaryNote()">Delete Note</button>` : '<span></span>'}
          <div class="flex" style="gap:6px;">
            <button type="button" class="btn btn-ghost btn-sm" onclick="App.closeModal()">Cancel</button>
            <button type="button" class="btn btn-success btn-sm" id="gl-note-save-btn" onclick="App.saveGlossaryNote()">Save Note</button>
          </div>
        </div>`);
      renderMathInEl(document.getElementById('modal-body'));
      setTimeout(() => document.getElementById('gl-note-textarea')?.focus(), 40);
    }

    async function saveNoteFromModal() {
      const savedTerm = activeNoteTerm;
      if (!savedTerm) return;
      activeNoteTerm = '';
      const txt = (document.getElementById('gl-note-textarea')?.value || '').trim();
      const gm = hooks.getGlossaryMeta();
      if (!gm.notes) gm.notes = {};
      setNoteTombstone(gm.notes, savedTerm, txt);
      await hooks.saveGlossaryMeta();
      if (hooks.scheduleAutoSync) hooks.scheduleAutoSync();
      const fx = getFX();
      const saveBtn = document.getElementById('gl-note-save-btn');
      if (txt && saveBtn) fx?.morphButtonLabel?.(saveBtn, '✓ Saved', 1200);
      hooks.closeModal();
      refreshAfterNoteEdit(savedTerm);
      if (txt && isGlossaryViewVisible()) {
        const cardEl = document.querySelector(`#gloss-hub-grid .gloss-card[data-gloss-key="${cssEsc(savedTerm.trim().toLowerCase())}"]`);
        if (cardEl) fx?.triggerClassAnim?.(cardEl, 'card-saved-pulse', 900, { fullOnly: true, respectExam: true });
      }
      hooks.toast(txt ? `📝 Saved note for "${savedTerm}"` : `Removed note for "${savedTerm}"`);
    }

    async function clearNoteFromModal() {
      const savedTerm = activeNoteTerm;
      if (!savedTerm) return;
      activeNoteTerm = '';
      const gm = hooks.getGlossaryMeta();
      if (!gm.notes) gm.notes = {};
      setNoteTombstone(gm.notes, savedTerm, '');
      await hooks.saveGlossaryMeta();
      if (hooks.scheduleAutoSync) hooks.scheduleAutoSync();
      hooks.closeModal();
      refreshAfterNoteEdit(savedTerm);
      hooks.toast(`Deleted note for "${savedTerm}"`);
    }

    function refreshAfterNoteEdit(term) {
      const termLower = String(term || '').trim().toLowerCase();
      if (isGlossaryViewVisible()) {
        if (filter === 'noted' || !syncCardInPlace(term)) renderHub(false);
        if (drill && drill.deck[drill.idx] && drill.deck[drill.idx].term.toLowerCase() === termLower) renderDrillCard();
        if (quiz && !quiz.done && quiz.items[quiz.idx] && quiz.items[quiz.idx].target.term.toLowerCase() === termLower) renderQuizStage();
      } else {
        markDirtyIfHidden();
      }
      if (document.getElementById('gloss-popover')?.classList.contains('show') && activePopoverTerm && activePopoverTerm === termLower) {
        renderPopoverActions(term);
      }
      if (hooks.onNotesChanged) hooks.onNotesChanged();
    }

    function openAddTermModal() {
      hooks.openModal('Add Custom Economics Term', `<div style="display:flex;flex-direction:column;gap:10px;">
        <div><label class="field-label">Term / Concept Name</label><input type="text" id="new-term-name" placeholder="e.g., Giffen Paradox" /></div>
        <div><label class="field-label">Exam-Ready Definition (supports $LaTeX$)</label><textarea id="new-term-def" rows="3" placeholder="Concise 1–2 sentence definition..."></textarea></div>
        <div class="flex-between mt-2"><button class="btn btn-ghost" onclick="App.closeModal()">Cancel</button><button class="btn btn-success" onclick="App.saveCustomTerm()">Save Term</button></div>
      </div>`);
    }

    async function saveCustomTerm() {
      const term = (document.getElementById('new-term-name')?.value || '').trim();
      const def = (document.getElementById('new-term-def')?.value || '').trim();
      if (!term || !def) return hooks.toast('Enter both term and definition.');
      if (isUnsafeKey(term) || isUnsafeKey(term.toLowerCase())) return hooks.toast('Invalid term name.');
      const cg = Object.assign({}, hooks.getCustomGlossary());
      const lk = term.toLowerCase();
      Object.keys(cg).forEach(k => { if (!isUnsafeKey(k) && k.trim().toLowerCase() === lk) delete cg[k]; });
      const nowIso = new Date().toISOString();
      cg[term] = def; // Keep plain string for backward compatibility with older iPads
      await hooks.setCustomGlossary(cg, { [lk]: nowIso });
      if (hooks.onCustomGlossaryChange) await hooks.onCustomGlossaryChange(term, def, nowIso);
      invalidateCache(false);
      hooks.closeModal();
      if (isGlossaryViewVisible()) renderHub(false);
      else markDirtyIfHidden();
      window.App?.syncRefSwitchBadges?.();
      if (hooks.scheduleAutoSync) hooks.scheduleAutoSync();
      hooks.toast(`Added "${term}" to your Economics Glossary!`);
    }

    async function deleteCustomTerm(term) {
      const cleanTerm = String(term || '').trim();
      if (!cleanTerm || !confirm(`Remove custom term "${cleanTerm}"?`)) return;
      const cg = Object.assign({}, hooks.getCustomGlossary());
      const lk = cleanTerm.toLowerCase();
      Object.keys(cg).forEach(k => { if (!isUnsafeKey(k) && k.trim().toLowerCase() === lk) delete cg[k]; });
      if (!isUnsafeKey(cleanTerm)) cg[cleanTerm] = { _deleted: true, t: new Date().toISOString() };
      await hooks.setCustomGlossary(cg);
      invalidateCache(false);
      if (isGlossaryViewVisible()) renderHub(false);
      else markDirtyIfHidden();
      window.App?.syncRefSwitchBadges?.();
      if (hooks.scheduleAutoSync) hooks.scheduleAutoSync();
      hooks.toast(`Removed "${cleanTerm}"`);
    }

    function renderPopoverActions(term) {
      const actEl = document.getElementById('gloss-pop-actions'); if (!actEl) return;
      const gm = hooks.getGlossaryMeta();
      const isStar = getLowerFlagSet(gm.starred).has(term.trim().toLowerCase());
      const isKnown = getLowerFlagSet(gm.known).has(term.trim().toLowerCase());
      const curNote = getNote(term);
      actEl.innerHTML = `
        <button type="button" class="btn btn-sm gl-pop-star-btn ${isStar ? 'pill-amber' : 'btn-ghost'}" style="min-height:28px;padding:2px 9px;" data-term="${escHtml(term)}" onclick="App.toggleGlossaryStar(this.dataset.term, true)">${isStar ? '★ Starred' : '☆ Star'}</button>
        <button type="button" class="btn btn-sm gl-pop-known-btn ${isKnown ? 'pill-green' : 'btn-ghost'}" style="min-height:28px;padding:2px 9px;" data-term="${escHtml(term)}" onclick="App.toggleGlossaryKnown(this.dataset.term, true)">${isKnown ? '✓ Known' : '○ Mark Known'}</button>
        <button type="button" class="btn btn-sm ${curNote ? 'pill-blue' : 'btn-ghost'}" style="min-height:28px;padding:2px 9px;" data-term="${escHtml(term)}" onclick="App.openGlossaryNoteModal(this.dataset.term)">${curNote ? '📝 Edit Note' : '📝 Note'}</button>`;
      const popNoteEl = document.getElementById('gloss-pop-note');
      if (popNoteEl) {
        popNoteEl.textContent = curNote ? `📝 ${curNote}` : '';
        popNoteEl.classList.toggle('hidden', !curNote);
      }
    }

    function showPopover(ev, term) {
      const run = hooks.getActiveRun();
      const merged = getMergedEntries(run ? run.paper : null, true);
      const rawLower = String(term || '').trim().toLowerCase();
      let entry = merged.get(rawLower);
      if (!entry) {
        const canonLk = resolveCanonicalMasterKey(term);
        if (canonLk) entry = merged.get(canonLk);
      }
      if (!entry) return;
      const pop = document.getElementById('gloss-popover');
      if (!pop) return;
      popoverSeq++;
      getFX()?.cancelClose?.(pop, 'is-closing');
      activePopoverTerm = entry.term.trim().toLowerCase();
      document.getElementById('gloss-pop-title').textContent = entry.term + (entry.ch ? ` · ${entry.ch}` : '');
      const bodyEl = document.getElementById('gloss-pop-body');
      const curNote = getNote(entry.term);
      bodyEl.innerHTML = `${escHtml(entry.def)}<div id="gloss-pop-note" class="note-snippet mt-2 ${curNote ? '' : 'hidden'}" style="cursor:default;">${curNote ? `📝 ${escHtml(curNote)}` : ''}</div>`;
      renderMathInEl(bodyEl);
      renderPopoverActions(entry.term);

      const vv = window.visualViewport;
      const vvLeft = vv ? vv.offsetLeft : 0;
      const vvTop = vv ? vv.offsetTop : 0;
      const vw = vv ? vv.width : window.innerWidth;
      const vh = vv ? vv.height : window.innerHeight;
      const pad = 14;
      pop.style.maxHeight = `${Math.max(120, vh - pad * 2)}px`;
      pop.style.overflowY = 'auto';
      pop.style.left = `${vvLeft + pad}px`;
      pop.style.top = `${vvTop + pad}px`;
      pop.classList.add('show');

      const anchor = ev && (ev.currentTarget || ev.target);
      const hasAnchor = !!(anchor && typeof anchor.getBoundingClientRect === 'function');
      const rect = hasAnchor
        ? anchor.getBoundingClientRect()
        : { left: vvLeft + 24, bottom: vvTop + 100, top: vvTop + 100, width: 0, height: 0 };
      const pW = pop.offsetWidth || Math.min(350, vw - pad * 2);
      const pH = pop.offsetHeight || 170;
      const maxL = Math.max(vvLeft + pad, vvLeft + vw - pW - pad);
      const left = Math.min(maxL, Math.max(vvLeft + pad, rect.left));
      let top = rect.bottom + 8;
      let placedAbove = false;
      if (top + pH > vvTop + vh - pad) {
        top = rect.top - pH - 8;
        placedAbove = true;
      }
      const maxT = Math.max(vvTop + pad, vvTop + vh - pH - pad);
      top = Math.min(maxT, Math.max(vvTop + pad, top));
      if (hasAnchor && Number.isFinite(rect.left)) {
        const anchorCx = rect.left + (Number.isFinite(rect.width) ? rect.width * 0.5 : 0);
        const relX = Math.round(Math.max(12, Math.min(pW - 12, anchorCx - left)));
        pop.style.transformOrigin = `${relX}px ${placedAbove ? 'bottom' : 'top'}`;
      } else {
        pop.style.transformOrigin = `center ${placedAbove ? 'bottom' : 'top'}`;
      }
      pop.style.left = `${left}px`;
      pop.style.top = `${top}px`;
    }

    function hidePopover() {
      activePopoverTerm = '';
      const pop = document.getElementById('gloss-popover');
      if (!pop) return;
      const seq = popoverSeq;
      if (!pop.classList.contains('show')) {
        getFX()?.cancelClose?.(pop, 'is-closing');
        return;
      }
      const finish = () => {
        if (popoverSeq !== seq || activePopoverTerm) return;
        pop.classList.remove('show');
      };
      const fx = getFX();
      if (typeof fx?.animateClose === 'function') {
        fx.animateClose(pop, 'is-closing', 145, finish);
      } else {
        finish();
      }
    }

    function searchQuick(query, limit = 8) {
      const q = String(query || '').trim().toLowerCase();
      if (!q) return [];
      const scope = getScopeItems();
      const exact = [], prefix = [], termHit = [], body = [];
      for (const it of scope) {
        if (it.lower === q) exact.push(it);
        else if (it.lower.startsWith(q)) prefix.push(it);
        else if (it.lower.includes(q)) termHit.push(it);
        else if (it.searchText.includes(q) || (it.note && it.note.toLowerCase().includes(q))) body.push(it);
      }
      return [...exact, ...prefix, ...termHit, ...body].slice(0, limit);
    }

    function getCounts() {
      const idx = buildIndex();
      const gm = hooks.getGlossaryMeta();
      const knownSet = getLowerFlagSet(gm.known);
      const starredSet = getLowerFlagSet(gm.starred);
      let known = 0, starred = 0;
      for (let i = 0; i < idx.length; i++) {
        const it = idx[i];
        if (it.subject === 'quants') continue;
        if (knownSet.has(it.lower)) known++;
        if (starredSet.has(it.lower)) starred++;
      }
      return { total: idx.length, econ: indexCache.econCount, quants: indexCache.quantsCount, known, starred, notes: countNotes() };
    }

    const isQuizOpen = () => {
      const st = document.getElementById('gloss-quiz-stage');
      return !!quiz || !!(st && !st.classList.contains('hidden'));
    };

    return {
      setMasterEcon, invalidateCache,
      getPlainGlossaryForPaper, highlightTerms,
      getMergedEntries, buildIndex, getFilteredItems, getCounts, searchQuick,
      getNote, getAllNotes, countNotes,
      openNoteModal, saveNoteFromModal, clearNoteFromModal,
      renderHub, scheduleSearch, clearSearch, toggleShowQuants,
      onFilterChange, setFilter, setLetter, setChapter, resetFilters, showMore, showAll,
      syncGlossaryPills,
      toggleStar, toggleKnown, drillSingleTerm, previewTermQuestions, drillTermQuestions,
      toggleDrill, flipCard, gradeCard, isDrillActive: () => !!drill,
      toggleQuiz, setQuizConfig, startQuiz, answerQuiz, nextQuiz, retryMissedQuiz,
      isQuizActive: () => !!quiz && !quiz.done,
      isQuizOpen,
      openAddTermModal, saveCustomTerm, deleteCustomTerm,
      showPopover, hidePopover,
      _test: { buildQuizPool, makeQuizQuestion, getNote, getAllNotes, setNoteTombstone, setFlagTombstone, getLowerFlagSet, getLowerNoteMap, resolveCanonicalMasterKey }
    };
  }

  window.createGlossaryStudio = createGlossaryStudio;
})();
