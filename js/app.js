/* ICAI PrepStudio v7.9 — Main Application Engine */
(() => {
  'use strict';

  const {
    CAUSE_TAGS, CHAPTERS_P4, CHAPTERS_P3, WEIGHTS_P4, WEIGHTS_P3,
    THEMES, AI_ENRICHER_PROMPT, GITHUB_ACTION_YAML,
    escHtml, fmtSec, fmtHMS, normalizeAnswers, isAnswerCorrect, slugify, getLocalDateStr,
    mergeFlagMaps, mergeTextMaps, normTextVal, normTextTime, renderMathInEl, sanitizeSVG, renderTablesHtml, renderSvgHtml,
    extractKeyCheck, extractExamSession, inferSubjectBucket, inferPaperType,
    getExamBadgeText, formatExplanationHtml
  } = window.ICAI_CORE;

  const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  const TOMBSTONE_TTL_MS = 60 * 86400000;
  function isSafeKey(k) { return typeof k === 'string' && !UNSAFE_KEYS.has(k); }
  function normOverrideQId(qId) {
    if (qId === undefined || qId === null) return qId;
    const s = String(qId);
    return /^\d+$/.test(s) ? Number(s) : qId;
  }
  function safeAssign(target, ...sources) {
    for (const src of sources) {
      if (!src || typeof src !== 'object') continue;
      for (const k of Object.keys(src)) {
        if (!UNSAFE_KEYS.has(k)) target[k] = src[k];
      }
    }
    return target;
  }
  function parseTsMs(v) {
    if (!v) return 0;
    const ms = Date.parse(String(v));
    return Number.isFinite(ms) ? ms : 0;
  }
  function compareIso(a, b) {
    const sa = a ? String(a) : '', sb = b ? String(b) : '';
    if (sa === sb) return 0;
    if (!sa) return -1;
    if (!sb) return 1;
    const ma = parseTsMs(sa), mb = parseTsMs(sb);
    if (ma && mb && ma !== mb) return ma > mb ? 1 : -1;
    return sa > sb ? 1 : -1;
  }
  function maxIso(...vals) {
    let best = '';
    for (const v of vals) {
      if (!v) continue;
      const sv = String(v);
      if (!best || compareIso(sv, best) > 0) best = sv;
    }
    return best;
  }
  function getItemTs(it, fallbackField) {
    if (!it || typeof it !== 'object') return '';
    return maxIso(it.updatedAt, it.learnedAt, fallbackField ? it[fallbackField] : '');
  }
  function formatInlineMd(raw) {
    const s = String(raw ?? '');
    const codeTokens = [];
    const mathTokens = [];
    let tokenized = s.replace(/`([^`\n]+)`/g, (_, code) => {
      const idx = codeTokens.length;
      codeTokens.push(`<code>${escHtml(code)}</code>`);
      return `\uE000C${idx}\uE001`;
    });
    tokenized = tokenized.replace(/(\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\$[^$\n]+?\$)/g, (m) => {
      const idx = mathTokens.length;
      mathTokens.push(escHtml(m));
      return `\uE000M${idx}\uE001`;
    });
    let h = escHtml(tokenized);
    h = h.replace(/\*\*([^*\n]+?)\*\*/g, '<strong>$1</strong>');
    h = h.replace(/(^|[^\w*\uE001])\*([^*\s](?:[^*\n]*?[^*\s])?)\*(?![\w*\uE000])/g, '$1<em>$2</em>');
    return h.replace(/\uE000([MC])(\d+)\uE001/g, (_, kind, idx) => (kind === 'M' ? mathTokens[Number(idx)] : codeTokens[Number(idx)]));
  }
  function isFlagOn(v) { return v === true || (v && typeof v === 'object' && !!v.v); }
  function flagTime(v) { return (v && typeof v === 'object' && v.t) ? String(v.t) : ''; }

  const App = (() => {
    let builtinPaper = { id: 'builtin-empty', title: 'ICAI January 2026 — Paper 4: Business Economics', subject: 'CA Foundation • Paper 4', paperType: 'PYQ', durationMinutes: 120, positiveMarks: 1, negativeMarks: 0.25, builtIn: true, questions: [], glossary: {} };
    let formulasData = { p4: [], p3: [], quizBank: [] };

    let papers = [], attempts = [], mistakes = {}, skipped = {}, bookmarks = {}, notes = {}, overrides = {};
    let customGlossary = {}, customGlossaryMeta = {}, customGlossaryTombstones = {}, savedSession = null, cloudConfig = null, streakData = { count: 0, lastDate: '' };
    let glossaryMeta = { starred: {}, known: {}, notes: {} };
    let examDate = '', examDateUpdatedAt = '', dailyGoal = 30, dailyGoalUpdatedAt = '', dailyGoalExplicit = false, dailyLog = {}; // { 'YYYY-MM-DD': count }
    let uiTheme = 'cobalt', uiMotion = 'full', currentView = 'home', formulaTab = 'p4';
    let readinessSubject = 'Economics', revTriage = 'NEEDS_LEARN', paletteFilter = 'all';
    let notesFilter = 'ALL'; // 'ALL' | 'ACTS' | 'SECTIONS' | 'GLOSSARY'
    let refPanel = 'picker'; // 'picker' | 'law' | 'econ'
    let lastRefPanel = 'picker'; // remembered when returning via Reference nav button
    let viewScrollY = {}; // per-tab / per-subtab scroll offset memory
    const mountedViews = { law: false, refLaw: false, refEcon: false };
    const dirtyViews = { law: true, refLaw: true, refEcon: true };
    let installPromptEvent = null, handlingPopState = false, suppressNextPop = false, suppressPopTimer = null;

    let run = null, tickHandle = null, lastTickMs = 0, activeReport = null, reviewFilter = 'all';
    let finishingSession = false, gradingLock = false;
    let syncInFlight = null, paperPullInFlight = null, syncDirtyRetry = false;
    let parsedPdfDraft = null, batchStagedPapers = [];
    let charts = {}, modalChart = null, fontScaleIdx = 1, svgRegistry = {};
    let noteSaveTimer = null, pendingNoteWrite = null, toastTimer = null;
    let formulaQuiz = null, cmdkItems = [], cmdkIdx = 0;
    let lastGoalPct = null, lastTopbarCenterMode = '', pillResizeTimer = null, lastHeroHeadline = '';
    let flashSwipeBinding = null, lastShownView = null, lastPalettePopIdx = -1, lastPapersFilterKey = '';
    const cloudDoneTimers = new WeakMap();
    const FONT_SCALES = [0.92, 1, 1.15];
    const GAUGE_CIRC = 289.03;
    const GOAL_CIRC = 226.19; // 2 * pi * 36
    const VIEW_NAV_ORDER = { home: 0, law: 1, papers: 2, revision: 3, history: 3.5, ref: 4, notes: 4.5 };
    const REF_PANEL_ORDER = { picker: 0, law: 1, econ: 2, notes: 3 };

    function computeNavDir(prevKey, nextKey, orderMap) {
      if (!prevKey || !nextKey || prevKey === nextKey) return null;
      if (prevKey === 'runner' || nextKey === 'runner') return null;
      const a = orderMap[prevKey], b = orderMap[nextKey];
      if (typeof a === 'number' && typeof b === 'number') {
        return b > a ? 'next' : (b < a ? 'prev' : 'fade');
      }
      return 'fade';
    }

    function morphBtnLabel(btn, label = '✓ Copied', ms = 1300) {
      if (!btn || typeof FX.morphButtonLabel !== 'function') return;
      const labelSpan = btn.querySelector?.('[data-btn-label], .btn-label');
      const nonRippleChildren = btn.children
        ? Array.from(btn.children).filter(c => !c.classList?.contains('tap-ripple-layer'))
        : [];
      const target = labelSpan || (nonRippleChildren.length === 0 ? btn : null);
      if (!target) return;
      FX.morphButtonLabel(target, label, ms, 'btn-morph-done');
    }

    function spinThemeIcons() {
      document.querySelectorAll('.theme-quick-btn').forEach(btn => {
        FX.triggerClassAnim?.(btn, 'theme-icon-spin', 440, { fullOnly: true, respectExam: true });
      });
    }

    function clearFlashcardSwipe() {
      if (flashSwipeBinding && typeof flashSwipeBinding.destroy === 'function') {
        try { flashSwipeBinding.destroy(); } catch {}
      }
      flashSwipeBinding = null;
    }

    function bindFlashcardSwipe() {
      clearFlashcardSwipe();
      const cardEl = document.getElementById('flash-inner');
      if (!cardEl || typeof FX.attachSwipeCard !== 'function') return;
      flashSwipeBinding = FX.attachSwipeCard(cardEl, {
        onSwipeRight: () => gradeFlashcard(true),
        onSwipeLeft: () => gradeFlashcard(false),
        disabledFn: () => !run || run.exercise !== 'flashcard' || gradingLock || finishingSession
      });
    }

    function markViewDirty(key) {
      if (key && Object.prototype.hasOwnProperty.call(dirtyViews, key)) dirtyViews[key] = true;
    }

    function readScrollY() {
      return Number(window.scrollY || window.pageYOffset || (document.documentElement && document.documentElement.scrollTop) || 0);
    }

    function getActiveScrollKey() {
      if (currentView === 'law') {
        const sub = (typeof LawStudio !== 'undefined' && LawStudio)
          ? (LawStudio.isRunnerActive && LawStudio.isRunnerActive() ? 'runner' : (LawStudio.getSubTab ? LawStudio.getSubTab() : 'papers'))
          : 'papers';
        return `law:${sub}`;
      }
      if (currentView === 'ref') {
        if (refPanel === 'law') {
          const rm = (typeof LawStudio !== 'undefined' && LawStudio && LawStudio.getRefMode) ? LawStudio.getRefMode() : 'browse';
          return `ref:law:${rm}`;
        }
        return `ref:${refPanel}`;
      }
      return currentView || 'home';
    }

    function saveCurrentScroll(explicitKey = null) {
      const k = explicitKey || getActiveScrollKey();
      if (k) viewScrollY[k] = readScrollY();
    }

    function restoreScrollFor(key, reset = false) {
      const targetY = reset ? 0 : Math.max(0, Number(viewScrollY[key] || 0));
      const apply = () => {
        try { window.scrollTo({ top: targetY, behavior: 'instant' }); }
        catch { try { window.scrollTo(0, targetY); } catch {} }
      };
      apply();
      if (targetY > 0 && typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => apply());
      }
    }

    function setExamLockButtons(locked) {
      document.querySelectorAll('.lock-in-exam').forEach(el => { el.disabled = !!locked; });
    }

    function resetZenButton() {
      const bz = document.getElementById('btn-zen');
      if (bz) { bz.textContent = '⛶ Zen'; bz.classList.remove('tool-active'); }
    }

    function leaveViewForSwitch(targetView) {
      if (run && run.mode === 'exam' && targetView !== 'runner') {
        toast('Disabled during CBT Exam Mode. Use Pause or Submit.');
        return false;
      }
      saveCurrentScroll();
      if (currentView === 'law' && targetView !== 'law') {
        LawStudio.pauseTimer?.();
      }
      if (currentView === 'runner' && targetView !== 'runner') {
        if (run) {
          run.paused = false;
          document.getElementById('pause-overlay')?.classList.remove('open');
          const snap = buildSessionSnapshot(run);
          persistActiveSession(snap);
          resetRunnerShell();
          run = null;
        } else {
          flushPendingNote();
        }
      } else {
        flushPendingNote();
      }
      Glossary.hidePopover();
      return true;
    }

    async function writeTombstone(store, keyOrId, extra = {}) {
      const iso = new Date().toISOString();
      if (store === 'attempts') {
        await StorageDB.put('attempts', Object.assign({ id: keyOrId, deleted: true, date: iso, updatedAt: iso }, extra));
      } else if (store === 'mistakes') {
        await StorageDB.put('mistakes', Object.assign({ key: keyOrId, deleted: true, lastMissed: iso, updatedAt: iso }, extra));
      } else if (store === 'skipped') {
        await StorageDB.put('skipped', Object.assign({ key: keyOrId, deleted: true, lastSkipped: iso, updatedAt: iso }, extra));
      } else if (store === 'bookmarks') {
        await StorageDB.put('bookmarks', Object.assign({ key: keyOrId, deleted: true, savedAt: iso, updatedAt: iso }, extra));
      } else {
        await StorageDB.put(store, Object.assign({ key: keyOrId, deleted: true, updatedAt: iso }, extra));
      }
    }

    const onNotesChanged = () => {
      if (!(currentView === 'ref' && refPanel === 'law')) dirtyViews.refLaw = true;
      if (!(currentView === 'ref' && refPanel === 'econ')) dirtyViews.refEcon = true;
      if (currentView === 'notes') renderNotesHub();
      if (currentView === 'home') renderHome(false);
      if (currentView === 'ref') {
        if (refPanel === 'picker') renderRefPicker();
        syncRefSwitchBadges();
      }
    };

    const Glossary = window.createGlossaryStudio({
      getPapers: () => papers,
      getActiveRun: () => run,
      getCustomGlossary: () => customGlossary,
      setCustomGlossary: async (next, tsArg) => {
        const prev = customGlossary || {};
        const prevMeta = customGlossaryMeta || {};
        const incoming = (next && typeof next === 'object') ? next : {};
        const nextClean = {};
        const nextMeta = safeAssign({}, prevMeta);
        const nowIso = (tsArg && typeof tsArg === 'string') ? tsArg : new Date().toISOString();
        const tsMap = (tsArg && typeof tsArg === 'object' && !Array.isArray(tsArg)) ? normalizeCaseMap(tsArg) : null;
        const nextTomb = safeAssign({}, customGlossaryTombstones);
        const incomingLower = new Set();
        const prevByLower = new Map();
        for (const [ok, ov] of Object.entries(prev)) {
          if (!isSafeKey(ok)) continue;
          if (ov && typeof ov === 'object' && ov._deleted) continue;
          prevByLower.set(ok.trim().toLowerCase(), { key: ok, val: ov });
        }
        for (const [k, v] of Object.entries(incoming)) {
          if (!isSafeKey(k)) continue;
          const lk = k.trim().toLowerCase();
          const mapTs = (tsMap && tsMap.get(lk)) ? String(tsMap.get(lk)) : '';
          if (v && typeof v === 'object' && v._deleted) {
            nextTomb[lk] = maxIso(nextTomb[lk], v.t || mapTs || nowIso);
            delete nextMeta[lk];
            continue;
          }
          incomingLower.add(lk);
          const cleanVal = (v && typeof v === 'object')
            ? String(v.def || v.definition || '').trim()
            : String(v ?? '');
          nextClean[k] = cleanVal;
          const prevEntry = prevByLower.get(lk);
          const prevStr = prevEntry
            ? (typeof prevEntry.val === 'object' ? String(prevEntry.val.def || prevEntry.val.definition || '').trim() : String(prevEntry.val ?? ''))
            : undefined;
          const changed = !prevEntry || prevEntry.key !== k || prevStr !== cleanVal;
          const objTs = (v && typeof v === 'object' && (v.updatedAt || v.t)) ? String(v.updatedAt || v.t) : '';
          if (changed || mapTs || objTs || !nextMeta[lk] || nextTomb[lk]) {
            nextMeta[lk] = maxIso(objTs, mapTs) || nowIso;
          }
          if (nextTomb[lk]) delete nextTomb[lk];
        }
        for (const oldK of Object.keys(prev)) {
          const lk = oldK.trim().toLowerCase();
          if (!incomingLower.has(lk)) {
            if (!nextTomb[lk]) nextTomb[lk] = (tsMap && tsMap.get(lk)) ? String(tsMap.get(lk)) : nowIso;
            delete nextMeta[lk];
          }
        }
        customGlossary = nextClean;
        customGlossaryMeta = nextMeta;
        customGlossaryTombstones = nextTomb;
        await StorageDB.put('meta', { key: 'customGlossary', value: customGlossary });
        await StorageDB.put('meta', { key: 'customGlossaryMeta', value: customGlossaryMeta });
        await StorageDB.put('meta', { key: 'customGlossaryTombstones', value: customGlossaryTombstones });
      },
      getGlossaryMeta: () => glossaryMeta,
      saveGlossaryMeta: () => StorageDB.put('meta', { key: 'glossaryMeta', value: glossaryMeta }),
      openModal, closeModal,
      startCustomDrill: (title, qs, mode, exercise) => {
        startSession({ paper: { id: `gloss-drill-${Date.now()}`, title, subject: 'CA Foundation • Paper 4', positiveMarks: 1, negativeMarks: 0.25, glossary: {} }, questions: qs, mode, exercise, durationSec: qs.length * 72, isRevision: true });
      },
      toast,
      scheduleAutoSync: () => maybeAutoSync(),
      onNotesChanged
    });

    const LawStudio = window.createLawStudio({
      toast,
      openModal,
      closeModal,
      scheduleAutoSync: () => maybeAutoSync(),
      onNotesChanged,
      onOpenReference: (mode, opts) => openRefPanel('law', Object.assign({ lawMode: mode || 'browse' }, opts || {})),
      onOpenRunner: () => {
        if (!leaveViewForSwitch('law')) return false;
        if (currentView !== 'law') {
          currentView = 'law';
          showOnlyView('law');
          FX.updateNavActive('law');
          setExamLockButtons(false);
          document.querySelector('.tabbar-btn[data-view="more"]')?.classList.remove('active');
          syncAllSlidePills(false);
          pushBackSentinel();
        }
        LawStudio.resumeTimer?.();
        return true;
      },
      onBeforeInnerSwitch: (key) => saveCurrentScroll(key),
      onAfterInnerSwitch: (key, opts = {}) => {
        if (opts && opts.mounted) {
          mountedViews[opts.mounted] = true;
          dirtyViews[opts.mounted] = false;
        }
        restoreScrollFor(key, !!(opts && opts.resetScroll));
      },
      onRefStatsChanged: () => {
        if (currentView === 'ref') syncRefSwitchBadges();
      }
    });
    window.LawStudio = LawStudio;

    function toast(msg) {
      const el = document.getElementById('toast'); if (!el) return;
      el.textContent = msg; el.classList.add('show');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => el.classList.remove('show'), 2700);
    }

    function maybeAutoSync() {
      if (!cloudConfig || cloudConfig.autoPushProgress === false || !CloudSync.hasWriteToken(cloudConfig)) return;
      CloudSync.scheduleAutoSync(() => syncProgressAcrossDevices(true), 4500);
    }

    function applyOverridesToPaper(rawPaper) {
      const clonedQs = (rawPaper.questions || []).map(origQ => {
        const key = `${rawPaper.id}::${origQ.id}`;
        const ov = overrides[key];
        const origAns = origQ._origCorrectAnswer !== undefined
          ? (Array.isArray(origQ._origCorrectAnswer) ? [...origQ._origCorrectAnswer] : origQ._origCorrectAnswer)
          : (Array.isArray(origQ.correctAnswer) ? [...origQ.correctAnswer] : origQ.correctAnswer);
        const q = safeAssign({}, origQ, { options: safeAssign({}, origQ.options || {}), _origCorrectAnswer: origAns });
        if (!ov) return q;
        if (ov.text !== undefined) q.text = ov.text;
        if (ov.ch !== undefined) q.ch = ov.ch;
        if (ov.options) q.options = safeAssign({}, q.options, ov.options);
        if (ov.correctAnswer !== undefined) { q.correctAnswer = Array.isArray(ov.correctAnswer) ? [...ov.correctAnswer] : ov.correctAnswer; q._overridden = true; }
        if (ov.explanation !== undefined) q.explanation = ov.explanation;
        if (ov.hint !== undefined) q.hint = ov.hint;
        if (ov.svgPlacement === 'explanation' && q.svg && !q.explanationSvg) {
          q.explanationSvg = q.svg; q.explanationSvgCaption = q.svgCaption || ''; delete q.svg; delete q.svgCaption;
        } else if (ov.svgPlacement === 'stem' && q.explanationSvg && !q.svg) {
          q.svg = q.explanationSvg; q.svgCaption = q.explanationSvgCaption || ''; delete q.explanationSvg; delete q.explanationSvgCaption;
        }
        return q;
      });
      return safeAssign({}, rawPaper, { questions: clonedQs });
    }

    async function touchDailyStreak() {
      const today = getLocalDateStr();
      if (streakData.lastDate === today) return;
      const yDate = new Date(); yDate.setDate(yDate.getDate() - 1);
      streakData = { count: streakData.lastDate === getLocalDateStr(yDate) ? ((Number(streakData.count) || 0) + 1) : 1, lastDate: today };
      await StorageDB.put('meta', { key: 'studyStreak', value: streakData });
    }

    async function bumpDailyGoal(count = 1) {
      const today = getLocalDateStr();
      dailyLog[today] = (Number(dailyLog[today]) || 0) + (Number(count) || 0);
      await StorageDB.put('meta', { key: 'dailyLog', value: dailyLog });
      await touchDailyStreak();
    }

    /* ---------- APPEARANCE, SIDEBAR & INIT ---------- */
    function syncThemeQuickLabels() {
      const isLight = uiTheme === 'daylight';
      document.querySelectorAll('.theme-quick-btn').forEach(btn => {
        btn.textContent = isLight ? '🌙' : '☀️';
        btn.title = isLight ? 'Switch to Dark Theme' : 'Switch to Daylight Paper';
      });
      document.querySelectorAll('.theme-quick-label').forEach(el => {
        el.textContent = isLight ? 'Dark Theme' : 'Daylight Paper';
      });
    }

    function applyAppearance(theme, motion, opts = {}) {
      uiTheme = THEMES.some(t => t.id === theme) ? theme : 'cobalt';
      uiMotion = ['full', 'subtle', 'reduced'].includes(motion) ? motion : 'full';
      document.documentElement.setAttribute('data-theme', uiTheme);
      document.documentElement.setAttribute('data-motion', uiMotion);
      const tObj = THEMES.find(t => t.id === uiTheme);
      const metaCol = document.getElementById('meta-theme-color');
      if (metaCol && tObj) metaCol.setAttribute('content', tObj.metaColor);
      if (opts.persist !== false) {
        try { localStorage.setItem('icai_ps_theme', uiTheme); localStorage.setItem('icai_ps_motion', uiMotion); } catch {}
      }
      syncThemeQuickLabels();
    }

    async function quickToggleDaylight() {
      let lastDark = 'cobalt';
      try { lastDark = localStorage.getItem('icai_ps_last_dark') || 'cobalt'; } catch {}
      const rawNext = uiTheme === 'daylight' ? lastDark : 'daylight';
      const nextTheme = THEMES.some(t => t.id === rawNext) ? rawNext : 'cobalt';
      if (uiTheme !== 'daylight') try { localStorage.setItem('icai_ps_last_dark', uiTheme); } catch {}
      if (FX.runThemeTransition) FX.runThemeTransition(() => applyAppearance(nextTheme, uiMotion));
      else applyAppearance(nextTheme, uiMotion);
      spinThemeIcons();
      uiTheme = nextTheme;
      await StorageDB.put('meta', { key: 'uiTheme', value: nextTheme });
      toast(`Theme: ${THEMES.find(t => t.id === nextTheme)?.name}`);
    }

    async function setTheme(themeId) {
      const nextTheme = THEMES.some(t => t.id === themeId) ? themeId : 'cobalt';
      if (nextTheme !== 'daylight') try { localStorage.setItem('icai_ps_last_dark', nextTheme); } catch {}
      if (FX.runThemeTransition) FX.runThemeTransition(() => applyAppearance(nextTheme, uiMotion));
      else applyAppearance(nextTheme, uiMotion);
      spinThemeIcons();
      uiTheme = nextTheme;
      await StorageDB.put('meta', { key: 'uiTheme', value: nextTheme });
      openAppearanceModal();
      toast(`Theme: ${THEMES.find(t => t.id === nextTheme)?.name}`);
    }
    async function setMotion(level) {
      applyAppearance(uiTheme, level);
      await StorageDB.put('meta', { key: 'uiMotion', value: uiMotion });
      openAppearanceModal();
      toast(`Motion set to: ${level.toUpperCase()}`);
    }

    function openSidebarDrawer() {
      closeToolsMenu();
      document.body.classList.add('sidebar-drawer-open');
      document.getElementById('app-sidebar')?.setAttribute('aria-hidden', 'false');
      document.getElementById('sidebar-backdrop')?.setAttribute('aria-hidden', 'false');
      document.getElementById('btn-sidebar-toggle')?.setAttribute('aria-expanded', 'true');
      pushBackSentinel();
    }

    function closeSidebarDrawer() {
      const wasOpen = document.body.classList.contains('sidebar-drawer-open');
      document.body.classList.remove('sidebar-drawer-open');
      document.getElementById('app-sidebar')?.setAttribute('aria-hidden', 'true');
      document.getElementById('sidebar-backdrop')?.setAttribute('aria-hidden', 'true');
      document.getElementById('btn-sidebar-toggle')?.setAttribute('aria-expanded', 'false');
      if (wasOpen) maybeReleaseBackSentinel();
    }

    function toggleSidebar(force) {
      const open = typeof force === 'boolean' ? force : !document.body.classList.contains('sidebar-drawer-open');
      if (open) openSidebarDrawer();
      else closeSidebarDrawer();
    }

    function openToolsMenu() {
      closeSidebarDrawer();
      updateCountdownLabels();
      syncThemeQuickLabels();
      const dd = document.getElementById('tools-dropdown');
      if (!dd) return;
      FX.cancelClose?.(dd, 'is-closing');
      dd.classList.add('open');
      dd.setAttribute('aria-hidden', 'false');
      document.getElementById('btn-tools-menu')?.setAttribute('aria-expanded', 'true');
      pushBackSentinel();
    }

    function closeToolsMenu() {
      const dd = document.getElementById('tools-dropdown');
      if (!dd || !dd.classList.contains('open') || dd.classList.contains('is-closing')) return;
      dd.setAttribute('aria-hidden', 'true');
      document.getElementById('btn-tools-menu')?.setAttribute('aria-expanded', 'false');
      const finish = () => {
        dd.classList.remove('open');
        maybeReleaseBackSentinel();
      };
      if (typeof FX.animateClose === 'function') FX.animateClose(dd, 'is-closing', 140, finish);
      else finish();
    }

    function toggleToolsMenu(force) {
      const dd = document.getElementById('tools-dropdown');
      if (!dd) return;
      const isOpen = dd.classList.contains('open') && !dd.classList.contains('is-closing');
      const open = typeof force === 'boolean' ? force : !isOpen;
      if (open) openToolsMenu();
      else closeToolsMenu();
    }

    function openAppearanceModal() {
      openModal('🎨 Appearance & Motion Studio', `
        <div class="mb-3">
          <div style="font-weight:700;font-size:14.5px;margin-bottom:8px;">Themes (Dark Studio + Daylight Paper)</div>
          <div class="theme-grid">
            ${THEMES.map(t => `<button type="button" class="theme-card ${uiTheme === t.id ? 'active' : ''}" data-theme-id="${escHtml(t.id)}" onclick="App.setTheme(this.dataset.themeId)"><span class="theme-dot" style="background:${escHtml(t.swatch)};"></span><div><div style="font-weight:700;font-size:14px;">${escHtml(t.name)}</div><div class="muted" style="font-size:11.8px;line-height:1.35;">${escHtml(t.desc)}</div></div></button>`).join('')}
          </div>
        </div>
        <div style="border-top:1px solid var(--border);padding-top:14px;">
          <div style="font-weight:700;font-size:14.5px;margin-bottom:6px;">Motion &amp; Exam-Day Restraint</div>
          <p class="muted" style="font-size:12.5px;margin-top:0;">Strict CBT Exam Mode automatically activates quiet restraint regardless of this setting.</p>
          <div class="grid-3">
            <button type="button" class="btn ${uiMotion === 'full' ? 'btn-primary' : 'btn-ghost'}" onclick="App.setMotion('full')">✨ Full Motion</button>
            <button type="button" class="btn ${uiMotion === 'subtle' ? 'btn-primary' : 'btn-ghost'}" onclick="App.setMotion('subtle')">🌊 Subtle</button>
            <button type="button" class="btn ${uiMotion === 'reduced' ? 'btn-primary' : 'btn-ghost'}" onclick="App.setMotion('reduced')">⚡ Reduced</button>
          </div>
        </div>`);
    }

    async function loadExternalData() {
      if (location.protocol === 'file:') return;
      const results = await Promise.allSettled([
        fetch('./data/builtin-paper.json').then(r => r.ok ? r.json() : null),
        fetch('./data/econ-glossary.json').then(r => r.ok ? r.json() : null),
        fetch('./data/formulas.json').then(r => r.ok ? r.json() : null)
      ]);
      if (results[0].status === 'fulfilled' && results[0].value && Array.isArray(results[0].value.questions)) {
        builtinPaper = safeAssign({ builtIn: true }, results[0].value);
      }
      if (results[1].status === 'fulfilled' && results[1].value) {
        Glossary.setMasterEcon(results[1].value);
      }
      if (results[2].status === 'fulfilled' && results[2].value) {
        formulasData = results[2].value;
      }
    }

    async function init() {
      setupAndroidPWA();
      await StorageDB.init();
      OfflinePWA.register();
      if (location.protocol === 'file:') document.getElementById('file-protocol-banner')?.classList.remove('hidden');

      closeSidebarDrawer();
      closeToolsMenu();

      const [savedTheme, savedMotion] = await Promise.all([
        StorageDB.get('meta', 'uiTheme'),
        StorageDB.get('meta', 'uiMotion'),
        loadExternalData(),
        LawStudio.load()
      ]);
      const osReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      applyAppearance(
        (savedTheme && savedTheme.value) || document.documentElement.getAttribute('data-theme') || 'cobalt',
        (savedMotion && savedMotion.value) || document.documentElement.getAttribute('data-motion') || (osReduced ? 'reduced' : 'full'),
        { persist: false }
      );

      cloudConfig = await CloudSync.loadConfig();
      await reloadState();

      const bfMeta = await StorageDB.get('meta', 'v3SkippedBackfilled');
      if ((!bfMeta || !bfMeta.value) && attempts.length && Object.keys(skipped).length === 0) {
        await backfillQueuesFromHistory(true);
      }

      const prEl = document.getElementById('ai-prompt-preview');
      if (prEl) prEl.textContent = AI_ENRICHER_PROMPT;
      updateCloudStatusPill();
      renderHome(true);
      renderFormulaBody();
      FX.updateNavActive('home');
      syncTopbarCenter('home', { instantPills: true });
      FX.initScrollProgress?.();
      FX.initTapRipple?.();
      FX.initCardSpotlight?.();
      if (window.matchMedia) {
        const refMq = window.matchMedia('(min-width: 721px)');
        const quickMq = window.matchMedia('(min-width: 1024px)');
        const onTopbarMq = () => syncTopbarCenter(undefined, { instantPills: true });
        if (refMq.addEventListener) refMq.addEventListener('change', onTopbarMq);
        else if (refMq.addListener) refMq.addListener(onTopbarMq);
        if (quickMq.addEventListener) quickMq.addEventListener('change', onTopbarMq);
        else if (quickMq.addListener) quickMq.addListener(onTopbarMq);
      }
      window.addEventListener('resize', () => {
        if (pillResizeTimer) clearTimeout(pillResizeTimer);
        pillResizeTimer = setTimeout(() => {
          pillResizeTimer = null;
          syncAllSlidePills(true);
        }, 80);
        const p = document.getElementById('palette-panel');
        if (!p) return;
        if (isDesktopPaletteDocked()) {
          try { p.inert = false; } catch {}
          p.removeAttribute('aria-hidden');
        } else {
          syncPaletteInteractivity(p.classList.contains('open'));
        }
      });
      const maybeRetryDirtySync = () => {
        if (!syncDirtyRetry || !cloudConfig || cloudConfig.autoPushProgress === false || !CloudSync.hasWriteToken(cloudConfig)) return;
        CloudSync.scheduleAutoSync(() => syncProgressAcrossDevices(true), 1200);
      };
      window.addEventListener('online', maybeRetryDirtySync);
      window.addEventListener('focus', maybeRetryDirtySync);
      Draggable.initAll();
      setupSwipeGestures();
      setupKeyboardShortcuts();
      setupAndroidBackHandler();
      document.addEventListener('dblclick', (e) => {
        if (!e.target.closest('input, textarea, pre, code, .drag-handle')) e.preventDefault();
      }, { passive: false });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) { flushPendingNote(); if (run) persistActiveSession(); }
        else maybeRetryDirtySync();
      });
      if (cloudConfig.autoPull && (location.protocol !== 'file:' || (cloudConfig.owner && cloudConfig.repo))) {
        pullPapersFromCloud(true);
      }
      document.addEventListener('click', (e) => {
        const dd = document.getElementById('tools-dropdown');
        if (dd && dd.classList.contains('open') && !dd.classList.contains('is-closing')) {
          const btn = document.getElementById('btn-tools-menu');
          if (!dd.contains(e.target) && !(btn && btn.contains(e.target))) closeToolsMenu();
        }
        const pop = document.getElementById('gloss-popover');
        if (!pop || !pop.classList.contains('show')) return;
        if (!pop.contains(e.target) && !e.target.closest('.gloss-term') && !e.target.closest('.gloss-chip-btn')) Glossary.hidePopover();
      });
      handleLaunchParams();
      if (lastShownView === null) lastShownView = currentView || 'home';
    }

    function isStandaloneApp() {
      try {
        return !!(
          (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
          (window.matchMedia && window.matchMedia('(display-mode: minimal-ui)').matches) ||
          window.navigator.standalone === true
        );
      } catch { return false; }
    }

    function setupAndroidPWA() {
      window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        installPromptEvent = e;
        if (currentView === 'home') renderHome(false);
      });
      window.addEventListener('appinstalled', () => {
        installPromptEvent = null;
        toast('📲 ICAI PrepStudio installed on your home screen!');
      });
    }

    async function promptInstallApp() {
      if (isStandaloneApp()) {
        toast('Already running as an installed app!');
        return false;
      }
      if (!installPromptEvent) {
        toast('Open browser menu (⋮) → "Install app" or "Add to Home screen".');
        return false;
      }
      const ev = installPromptEvent;
      installPromptEvent = null;
      try {
        await ev.prompt();
        const choice = await ev.userChoice;
        if (choice && choice.outcome === 'accepted') {
          toast('Installing ICAI PrepStudio…');
          return true;
        }
      } catch {}
      return false;
    }

    function getOpenDrawersByZDesc() {
      return [
        { id: 'calc-drawer', key: 'calc', close: () => toggleCalculator(false) },
        { id: 'formula-drawer', key: 'formula', close: () => toggleFormulaDrawer(false) },
        { id: 'pad-drawer', key: 'pad', close: () => toggleScratchpad(false) }
      ].map(d => {
        const el = document.getElementById(d.id);
        const open = isOverlayOpen(d.id);
        const z = el ? (parseInt(el.style.zIndex || getComputedStyle(el).zIndex || '0', 10) || 0) : 0;
        return { ...d, open, z };
      }).filter(d => d.open).sort((a, b) => b.z - a.z);
    }

    function isOverlayOpen(id) {
      const el = document.getElementById(id);
      return !!(el && el.classList.contains('open') && !el.classList.contains('is-closing'));
    }

    function hasBackableState() {
      return !!(
        isOverlayOpen('cmdk-overlay') ||
        isOverlayOpen('modal-overlay') ||
        document.getElementById('pause-overlay')?.classList.contains('open') ||
        document.getElementById('gloss-popover')?.classList.contains('show') ||
        isOverlayOpen('tools-dropdown') ||
        document.body.classList.contains('sidebar-drawer-open') ||
        document.getElementById('palette-panel')?.classList.contains('open') ||
        getOpenDrawersByZDesc().length > 0 ||
        currentView !== 'home' ||
        (run && currentView === 'runner') ||
        (LawStudio.isRunnerActive && LawStudio.isRunnerActive())
      );
    }

    function pushBackSentinel() {
      try {
        if (handlingPopState || !window.history || !window.history.pushState) return;
        if (!window.history.state || window.history.state.psRole !== 'inner') {
          window.history.pushState({ psRole: 'inner' }, '');
        }
      } catch {}
    }

    function maybeReleaseBackSentinel() {
      try {
        if (handlingPopState || hasBackableState() || !window.history || !window.history.state) return;
        if (window.history.state.psRole === 'inner' && !suppressNextPop && typeof window.history.back === 'function') {
          suppressNextPop = true;
          if (suppressPopTimer) clearTimeout(suppressPopTimer);
          suppressPopTimer = setTimeout(() => { suppressNextPop = false; suppressPopTimer = null; }, 350);
          window.history.back();
        }
      } catch { suppressNextPop = false; }
    }

    function handleAndroidBack() {
      // Close top-most overlay/drawer before leaving the active view
      if (isOverlayOpen('cmdk-overlay')) { closeCommandPalette(); return 'cmdk'; }
      if (isOverlayOpen('modal-overlay')) { closeModal(); return 'modal'; }
      if (document.getElementById('pause-overlay')?.classList.contains('open') && run) { resumeFromPause(); return 'pause'; }
      if (document.getElementById('gloss-popover')?.classList.contains('show')) { Glossary.hidePopover(); return 'popover'; }
      if (isOverlayOpen('tools-dropdown')) { closeToolsMenu(); return 'tools-menu'; }
      if (document.body.classList.contains('sidebar-drawer-open')) { closeSidebarDrawer(); return 'sidebar-drawer'; }
      const openDrawers = getOpenDrawersByZDesc();
      if (openDrawers.length) { openDrawers[0].close(); return openDrawers[0].key; }
      if (document.getElementById('palette-panel')?.classList.contains('open')) { togglePalette(false); return 'palette'; }
      if (currentView === 'law' && LawStudio.isRunnerActive && LawStudio.isRunnerActive()) {
        LawStudio.exitRunner();
        return 'law-runner';
      }
      if (currentView === 'ref') {
        if (refPanel === 'law' && (LawStudio.isCardsOpen?.() || LawStudio.isCardsActive?.() || LawStudio.getRefMode?.() === 'cards')) {
          LawStudio.setRefMode('browse');
          return 'ref-law-cards';
        }
        if (refPanel === 'econ' && (Glossary.isQuizOpen?.() || Glossary.isQuizActive?.())) {
          Glossary.toggleQuiz(false);
          return 'ref-econ-quiz';
        }
        if (refPanel === 'econ' && (Glossary.isDrillOpen?.() || Glossary.isDrillActive?.())) {
          Glossary.toggleDrill(false);
          return 'ref-econ-drill';
        }
        if (refPanel !== 'picker') {
          openRefPanel('picker');
          return 'ref-picker';
        }
      }
      if (currentView === 'runner' && run) {
        if (run.mode === 'exam' && !run.paused) { pauseSession(); return 'mcq-runner'; }
        if (run.paused) { resumeFromPause(); return 'mcq-runner'; }
        saveAndExitRunner();
        return 'mcq-runner-exit';
      }
      if (currentView !== 'home') {
        nav('home');
        return 'home';
      }
      return 'root';
    }

    function setupAndroidBackHandler() {
      try {
        if (!window.history || !window.history.replaceState) return;
        if (!window.history.state || !window.history.state.psRole) {
          window.history.replaceState({ psRole: 'root' }, '');
        }
      } catch {}
      window.addEventListener('popstate', () => {
        if (suppressNextPop) {
          suppressNextPop = false;
          if (suppressPopTimer) { clearTimeout(suppressPopTimer); suppressPopTimer = null; }
          return;
        }
        handlingPopState = true;
        try {
          const handled = handleAndroidBack();
          if (handled && handled !== 'root' && handled !== 'mcq-runner-exit') {
            if (hasBackableState()) {
              window.history.pushState({ psRole: 'inner' }, '');
            }
          }
        } finally {
          handlingPopState = false;
        }
      });
    }

    function handleLaunchParams() {
      try {
        const params = new URLSearchParams(window.location.search || '');
        const view = params.get('view');
        const action = params.get('action');
        if (!view && !action) return;
        if (window.history && window.history.replaceState) {
          window.history.replaceState({ psRole: 'root' }, '', window.location.pathname + window.location.hash);
        }
        if (action === 'act-cards') { openActFlashcards('ALL', 'sec2law'); return; }
        if (action === 'econ-quiz') { openEconOptionQuiz(); return; }
        if (action === 'sections') { LawStudio.openActSections('ALL'); return; }
        if (view && ['home', 'law', 'papers', 'revision', 'ref', 'glossary', 'notes', 'history', 'studio'].includes(view)) {
          nav(view);
        }
      } catch {}
    }

    function setupSwipeGestures() {
      const card = document.getElementById('q-card-swipe'); if (!card) return;
      let startX = 0, startY = 0;
      card.addEventListener('touchstart', (e) => {
        if (!run || e.touches.length !== 1) return;
        if (run.exercise === 'flashcard' && e.target?.closest?.('#flash-inner')) { startX = 0; return; }
        startX = e.touches[0].clientX; startY = e.touches[0].clientY;
      }, { passive: true });
      card.addEventListener('touchend', (e) => {
        if (!run || !startX) return;
        const dx = e.changedTouches[0].clientX - startX, dy = e.changedTouches[0].clientY - startY; startX = 0;
        if (Math.abs(dx) > 68 && Math.abs(dy) < 48) { if (dx < 0) nextQ(); else prevQ(); }
      }, { passive: true });
    }

    function setupKeyboardShortcuts() {
      document.addEventListener('keydown', (e) => {
        // Command Palette: Cmd+K or Ctrl+K anywhere
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
          e.preventDefault();
          if (run && run.mode === 'exam') { toast('Command Palette is disabled in Exam Mode.'); return; }
          toggleCommandPalette();
          return;
        }
        if (e.key === 'Escape') {
          if (isOverlayOpen('cmdk-overlay')) { closeCommandPalette(); return; }
          if (isOverlayOpen('modal-overlay')) { closeModal(); return; }
          if (document.getElementById('pause-overlay')?.classList.contains('open') && run) { resumeFromPause(); return; }
          if (document.getElementById('gloss-popover')?.classList.contains('show')) { Glossary.hidePopover(); return; }
          if (isOverlayOpen('tools-dropdown')) { closeToolsMenu(); return; }
          if (document.body.classList.contains('sidebar-drawer-open')) { closeSidebarDrawer(); return; }
          if (document.getElementById('palette-panel')?.classList.contains('open')) { togglePalette(false); return; }
          const openDrawers = getOpenDrawersByZDesc();
          if (openDrawers.length) { openDrawers[0].close(); return; }
          return;
        }
        // Command palette arrow/enter navigation
        if (document.getElementById('cmdk-overlay')?.classList.contains('open')) {
          if (e.key === 'ArrowDown') { e.preventDefault(); cmdkMove(1); return; }
          if (e.key === 'ArrowUp') { e.preventDefault(); cmdkMove(-1); return; }
          if (e.key === 'Enter') { e.preventDefault(); cmdkRunSelected(); return; }
          return;
        }
        const tag = document.activeElement && document.activeElement.tagName;
        if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;

        const calcOpen = isOverlayOpen('calc-drawer');
        if (calcOpen && Calc.handleKey(e)) return;
        if (isOverlayOpen('modal-overlay')) return;

        const isInteractiveFocus = tag === 'BUTTON' || tag === 'A' || !!document.activeElement?.closest?.('[role="button"]');
        const isActivateKey = e.code === 'Space' || e.key === 'Enter';

        if (e.key === '/' && (currentView === 'papers' || currentView === 'notes' || (currentView === 'ref' && refPanel !== 'picker'))) {
          const inpId = currentView === 'papers' ? 'lib-search'
            : currentView === 'notes' ? 'notes-search-input'
            : refPanel === 'law' ? 'law-sec-search' : 'gl-search-input';
          const inp = document.getElementById(inpId);
          if (inp) { e.preventDefault(); inp.focus(); inp.select(); return; }
        }
        if (currentView === 'ref' && refPanel === 'econ' && Glossary.isQuizActive()) {
          const lk = e.key.toLowerCase();
          if (['a', 'b', 'c', 'd'].includes(lk)) { e.preventDefault(); Glossary.answerQuiz('abcd'.indexOf(lk)); return; }
          if ((e.key === 'Enter' && !isInteractiveFocus) || e.key === 'ArrowRight') { e.preventDefault(); Glossary.nextQuiz(); return; }
          return;
        }
        if (currentView === 'ref' && refPanel === 'econ' && Glossary.isDrillActive()) {
          if (e.code === 'Space' && !isInteractiveFocus) { e.preventDefault(); Glossary.flipCard(); return; }
          if (e.key === '1' || e.key === 'ArrowRight') { e.preventDefault(); Glossary.gradeCard(true); return; }
          if (e.key === '2' || e.key === 'ArrowLeft') { e.preventDefault(); Glossary.gradeCard(false); return; }
          return;
        }
        if (currentView === 'ref' && refPanel === 'law' && LawStudio.isCardsActive()) {
          const lk = e.key.toLowerCase();
          if (LawStudio.getCardsMode() === 'quiz') {
            if (['a', 'b', 'c', 'd'].includes(lk)) { e.preventDefault(); LawStudio.answerActQuiz('abcd'.indexOf(lk)); return; }
            if ((e.key === 'Enter' && !isInteractiveFocus) || e.key === 'ArrowRight') { e.preventDefault(); LawStudio.nextActCard(); return; }
          } else {
            if (e.code === 'Space' && !isInteractiveFocus) { e.preventDefault(); LawStudio.flipActCard(); return; }
            if (e.key === '1' || e.key === 'ArrowRight') { e.preventDefault(); LawStudio.gradeActCard(true); return; }
            if (e.key === '2' || e.key === 'ArrowLeft') { e.preventDefault(); LawStudio.gradeActCard(false); return; }
          }
          return;
        }
        if (!run || document.getElementById('view-runner')?.classList.contains('hidden')) return;

        const k = e.key.toUpperCase();
        if (k === 'P') { e.preventDefault(); if (run.paused) resumeFromPause(); else pauseSession(); return; }
        if (run.paused) return;
        if (isActivateKey && isInteractiveFocus) return;
        if (e.key === '?') { e.preventDefault(); openShortcutsModal(); return; }
        if (run.exercise === 'learn') {
          if (e.code === 'Space') { e.preventDefault(); revealLearnSolution(); return; }
          if (run.learnRevealed && e.key === '1') { e.preventDefault(); gradeLearnCard(true); return; }
          if (run.learnRevealed && e.key === '2') { e.preventDefault(); gradeLearnCard(false); return; }
          return;
        }
        if (run.exercise === 'flashcard' && e.code === 'Space') { e.preventDefault(); flipFlashcard(); return; }
        if (['A', 'B', 'C', 'D'].includes(k) && run.exercise !== 'flashcard') selectOption(k);
        else if (e.key === 'ArrowRight') nextQ();
        else if (e.key === 'ArrowLeft') prevQ();
        else if (k === 'H' && run.mode !== 'exam') toggleHint();
        else if (k === 'M' && run.mode === 'exam') toggleMarkReview();
        else if (k === 'C') toggleCalculator();
        else if (k === 'S') toggleScratchpad();
        else if (k === 'F' && run.mode !== 'exam') toggleFormulaDrawer();
      });
    }

    async function reloadState() {
      overrides = {};
      (await StorageDB.getAll('overrides')).forEach(o => {
        if (o && o.key && !o.deleted) {
          if (o.qId !== undefined && o.qId !== null) o.qId = normOverrideQId(o.qId);
          overrides[o.key] = o;
        }
      });
      const storedPapers = await StorageDB.getAll('papers');
      const customPapers = storedPapers.filter(p => p && p.id && p.id !== builtinPaper.id).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      papers = [builtinPaper, ...customPapers].map(applyOverridesToPaper);
      attempts = (await StorageDB.getAll('attempts')).filter(a => a && a.id && !a.deleted).sort((a, b) => (b.date || '').localeCompare(a.date || ''));

      mistakes = {};
      (await StorageDB.getAll('mistakes')).forEach(m => { if (m && m.key && !m.deleted) mistakes[m.key] = safeAssign({ streak: 0, cause: '', ease: 2.3, interval: 0, stage: 'review' }, m); });
      skipped = {};
      (await StorageDB.getAll('skipped')).forEach(s => { if (s && s.key && !s.deleted) skipped[s.key] = safeAssign({ stage: 'learn', ease: 2.3, interval: 0 }, s); });
      bookmarks = {};
      (await StorageDB.getAll('bookmarks')).forEach(b => { if (b && b.key && !b.deleted) bookmarks[b.key] = b; });
      notes = {};
      (await StorageDB.getAll('notes')).forEach(n => { if (n && n.key && !n.deleted) notes[n.key] = n; });

      const gTombMeta = await StorageDB.get('meta', 'customGlossaryTombstones');
      customGlossaryTombstones = (gTombMeta && gTombMeta.value && typeof gTombMeta.value === 'object') ? safeAssign({}, gTombMeta.value) : {};
      const gMetaTs = await StorageDB.get('meta', 'customGlossaryMeta');
      customGlossaryMeta = (gMetaTs && gMetaTs.value && typeof gMetaTs.value === 'object') ? safeAssign({}, gMetaTs.value) : {};
      const gMeta = await StorageDB.get('meta', 'customGlossary');
      customGlossary = {};
      if (gMeta && gMeta.value && typeof gMeta.value === 'object') {
        Object.entries(gMeta.value).forEach(([k, v]) => {
          if (!isSafeKey(k)) return;
          const lk = k.trim().toLowerCase();
          if (v && typeof v === 'object' && v._deleted) {
            customGlossaryTombstones[lk] = maxIso(customGlossaryTombstones[lk], v.t || new Date().toISOString());
          } else {
            if (v && typeof v === 'object' && (v.updatedAt || v.t)) {
              customGlossaryMeta[lk] = maxIso(customGlossaryMeta[lk], String(v.updatedAt || v.t));
              customGlossary[k] = (v.ch || v.chapter)
                ? { def: String(v.def || v.definition || '').trim(), ch: String(v.ch || v.chapter || '').trim() }
                : String(v.def || v.definition || '').trim();
            } else {
              customGlossary[k] = v;
            }
          }
        });
      }
      const gmMeta = await StorageDB.get('meta', 'glossaryMeta');
      glossaryMeta = safeAssign({ starred: {}, known: {}, notes: {} }, (gmMeta && gmMeta.value) ? gmMeta.value : {});
      if (!glossaryMeta.notes || typeof glossaryMeta.notes !== 'object') glossaryMeta.notes = {};
      const stMeta = await StorageDB.get('meta', 'studyStreak'); streakData = (stMeta && stMeta.value) ? stMeta.value : { count: 0, lastDate: '' };
      const edMeta = await StorageDB.get('meta', 'examDate'); examDate = (edMeta && edMeta.value) || '';
      const edTsMeta = await StorageDB.get('meta', 'examDateUpdatedAt'); examDateUpdatedAt = (edTsMeta && edTsMeta.value) || '';
      const dgMeta = await StorageDB.get('meta', 'dailyGoal');
      dailyGoalExplicit = !!(dgMeta && Number(dgMeta.value));
      dailyGoal = dailyGoalExplicit ? Number(dgMeta.value) : 30;
      const dgTsMeta = await StorageDB.get('meta', 'dailyGoalUpdatedAt'); dailyGoalUpdatedAt = (dgTsMeta && dgTsMeta.value) || '';
      const dlMeta = await StorageDB.get('meta', 'dailyLog'); dailyLog = (dlMeta && dlMeta.value && typeof dlMeta.value === 'object') ? safeAssign({}, dlMeta.value) : {};
      savedSession = (await StorageDB.getAll('sessions')).find(s => s && s.id === 'active') || null;
      Glossary.invalidateCache(true);
      dirtyViews.refEcon = true;
      if (currentView === 'ref' && refPanel === 'econ' && document.activeElement?.id !== 'gl-search-input' && !Glossary.isQuizActive?.() && !Glossary.isDrillActive?.()) {
        Glossary.renderHub(false);
        mountedViews.refEcon = true;
        dirtyViews.refEcon = false;
      }
      updateNavBadges();
      updateCountdownLabels();
    }

    function hasLoadedQuestion(paperMap, paperId, qId) {
      const p = paperMap.get(paperId);
      if (!p || !Array.isArray(p.questions)) return false;
      return p.questions.some(q => String(q.id) === String(qId));
    }

    function getUrgentCounts() {
      const paperMap = new Map(papers.map(p => [p.id, p]));
      const needsLearnSet = new Set();
      const dueReviewSet = new Set();
      const validMistakes = [];
      const validSkipped = [];
      Object.values(mistakes).forEach(m => {
        if (!m || m.deleted || !hasLoadedQuestion(paperMap, m.paperId, m.qId)) return;
        validMistakes.push(m);
        if (SM2.isDueToday(m)) dueReviewSet.add(m.key);
      });
      Object.values(skipped).forEach(s => {
        if (!s || s.deleted || !hasLoadedQuestion(paperMap, s.paperId, s.qId)) return;
        validSkipped.push(s);
        if (SM2.isNeedsLearn(s)) {
          if (!mistakes[s.key] || compareIso(getItemTs(s, 'lastSkipped'), getItemTs(mistakes[s.key], 'lastMissed')) >= 0) {
            needsLearnSet.add(s.key);
          }
        } else if (SM2.isDueToday(s) && !dueReviewSet.has(s.key)) {
          dueReviewSet.add(s.key);
        }
      });
      const needsLearn = needsLearnSet.size;
      const dueReview = [...dueReviewSet].filter(k => !needsLearnSet.has(k)).length;
      return { needsLearn, dueReview, urgent: needsLearn + dueReview, validMistakesCount: validMistakes.length, validSkippedCount: validSkipped.length };
    }

    function updateNavBadges() {
      const { urgent } = getUrgentCounts();
      document.querySelectorAll('.rev-urgent-badge').forEach(b => {
        b.textContent = urgent > 99 ? '99+' : String(urgent);
        b.classList.toggle('hidden', urgent === 0);
      });
    }

    function getDaysLeft() {
      if (!examDate) return null;
      const now = new Date(); now.setHours(0, 0, 0, 0);
      const tgt = new Date(examDate + 'T00:00:00');
      if (isNaN(tgt.getTime())) return null;
      return Math.ceil((tgt.getTime() - now.getTime()) / 86400000);
    }

    function updateCountdownLabels() {
      const days = getDaysLeft();
      const sbVal = document.getElementById('sb-countdown-val');
      const sbSub = document.getElementById('sb-countdown-sub');
      const topPill = document.getElementById('top-countdown-pill');
      if (days === null) {
        if (sbVal) sbVal.textContent = 'Set Exam Date';
        if (sbSub) sbSub.textContent = 'Tap to add countdown';
        if (topPill) topPill.innerHTML = '📅 <span class="tool-text">Exam Date</span>';
      } else if (days > 0) {
        if (sbVal) sbVal.textContent = `${days} day${days === 1 ? '' : 's'} left`;
        if (sbSub) sbSub.textContent = `Exam: ${examDate}`;
        if (topPill) topPill.innerHTML = `⏳ <strong>${days}d</strong> <span class="tool-text">to Exam</span>`;
      } else if (days === 0) {
        if (sbVal) sbVal.textContent = 'Exam Day!';
        if (sbSub) sbSub.textContent = 'You got this.';
        if (topPill) topPill.innerHTML = '🔥 <strong>Exam Day</strong>';
      } else {
        if (sbVal) sbVal.textContent = 'Post-Exam';
        if (sbSub) sbSub.textContent = `Tap to update`;
        if (topPill) topPill.innerHTML = '📅 <span class="tool-text">Update Date</span>';
      }
    }

    function openGoalsModal() {
      openModal('🎯 Exam Countdown & Daily Goal', `
        <div class="grid-2 mb-3">
          <div>
            <label class="field-label">Target CA Foundation Exam Date</label>
            <input type="date" id="goal-exam-date" value="${escHtml(examDate)}" />
          </div>
          <div>
            <label class="field-label">Daily Question Goal (solved + learned)</label>
            <input type="number" id="goal-daily-target" value="${dailyGoal}" min="5" max="300" />
          </div>
        </div>
        <p class="muted" style="font-size:12.6px;margin-top:0;">Tracks solved questions in Practice/Exam AND skipped questions learned in Learn Mode. Syncs across devices via <code>progress.json</code>.</p>
        <div class="flex-between">
          <button class="btn btn-ghost" onclick="App.closeModal()">Cancel</button>
          <button class="btn btn-primary" onclick="App.saveGoals(this)">Save Goals</button>
        </div>`);
    }

    async function saveGoals(btnEl) {
      const nowIso = new Date().toISOString();
      examDate = (document.getElementById('goal-exam-date')?.value || '').trim();
      examDateUpdatedAt = nowIso;
      dailyGoal = Math.max(5, Math.min(300, parseInt(document.getElementById('goal-daily-target')?.value, 10) || 30));
      dailyGoalUpdatedAt = nowIso;
      dailyGoalExplicit = true;
      await StorageDB.put('meta', { key: 'examDate', value: examDate });
      await StorageDB.put('meta', { key: 'examDateUpdatedAt', value: examDateUpdatedAt });
      await StorageDB.put('meta', { key: 'dailyGoal', value: dailyGoal });
      await StorageDB.put('meta', { key: 'dailyGoalUpdatedAt', value: dailyGoalUpdatedAt });
      updateCountdownLabels();
      morphBtnLabel(btnEl || document.querySelector?.('#modal-body button[onclick*="saveGoals"]'), '✓ Saved', 1200);
      closeModal();
      renderHome(false);
      maybeAutoSync();
      toast('Saved exam countdown & daily goal!');
    }

    function updateCloudStatusPill(state = null) {
      const hasWrite = !!(cloudConfig && CloudSync.hasWriteToken(cloudConfig));
      let hasRead = false;
      try {
        const t = cloudConfig ? CloudSync.getProgressTarget(cloudConfig) : null;
        hasRead = !!(cloudConfig && ((cloudConfig.owner && cloudConfig.repo) || (t && t.owner && t.repo)));
      } catch {
        hasRead = !!(cloudConfig && cloudConfig.owner && cloudConfig.repo);
      }
      const restHtml = (btn) => {
        const compact = !!(btn.dataset && btn.dataset.compact);
        if (hasWrite) return compact ? '☁' : '☁ <span class="tool-text">Synced</span>';
        if (hasRead) return compact ? '☁' : '☁ <span class="tool-text">Read</span>';
        return compact ? '☁' : '☁ <span class="tool-text">Sync</span>';
      };
      document.querySelectorAll('.cloud-status-btn').forEach(btn => {
        const prevTimer = cloudDoneTimers.get(btn);
        if (prevTimer) { clearTimeout(prevTimer); cloudDoneTimers.delete(btn); }
        btn.classList.remove('synced', 'syncing', 'sync-done');
        if (state === 'syncing') {
          btn.classList.add('syncing');
          btn.innerHTML = (btn.dataset && btn.dataset.compact) ? '↻' : '↻ <span class="tool-text">Syncing</span>';
          return;
        }
        if (hasWrite) btn.classList.add('synced');
        if (state === 'done') {
          btn.innerHTML = (btn.dataset && btn.dataset.compact) ? '✓' : '✓ <span class="tool-text">Synced</span>';
          FX.triggerClassAnim?.(btn, 'sync-done', 1200, { respectExam: true });
          const timer = setTimeout(() => {
            cloudDoneTimers.delete(btn);
            if (btn.classList.contains('syncing')) return;
            btn.classList.remove('sync-done');
            btn.innerHTML = restHtml(btn);
          }, 1200);
          cloudDoneTimers.set(btn, timer);
          return;
        }
        btn.innerHTML = restHtml(btn);
      });
    }

    const TOP_VIEWS = ['home', 'papers', 'law', 'revision', 'ref', 'notes', 'runner', 'analytics', 'history', 'studio'];

    function syncAllSlidePills(instant = false) {
      const opts = { instant: !!instant };
      const quickNav = document.getElementById('topbar-quick-nav');
      if (quickNav) {
        FX.moveActivePill?.(quickNav, quickNav.querySelector?.('.topbar-qnav-btn.active') || null, opts);
      }
      const refTabs = document.querySelector('#ref-switch-bar .ref-seg-tabs');
      if (refTabs) {
        const variant = refPanel === 'law' ? 'is-law' : (refPanel === 'econ' ? 'is-econ' : '');
        FX.moveActivePill?.(refTabs, refTabs.querySelector?.('.ref-seg-btn.active') || null, { instant: !!instant, variant });
      }
      const tabbar = document.querySelector('.bottom-tabbar');
      if (tabbar) {
        FX.moveActivePill?.(tabbar, tabbar.querySelector?.('.tabbar-btn.active') || null, opts);
      }
      const heroSwitch = document.querySelector('#readiness-hero .subj-switcher');
      if (heroSwitch) {
        FX.moveActivePill?.(heroSwitch, heroSwitch.querySelector?.('.subj-switch-btn.active') || null, opts);
      }
      const revBar = document.getElementById('rev-triage-pills');
      if (revBar) {
        const activeRev = revBar.querySelector?.('button.btn-primary') || revBar.querySelector?.(`button[data-rt="${revTriage}"]`) || null;
        FX.moveActivePill?.(revBar, activeRev, opts);
      }
      const rfBar = document.getElementById('review-filters');
      if (rfBar) {
        const activeRf = rfBar.querySelector?.('button.btn-primary') || rfBar.querySelector?.(`button[data-rf="${reviewFilter}"]`) || null;
        FX.moveActivePill?.(rfBar, activeRf, opts);
      }
      const notesBar = document.getElementById('notes-filter-bar');
      if (notesBar) {
        let activeNoteBtn = null;
        const nBtns = notesBar.querySelectorAll?.('button[data-nf]') || [];
        for (let i = 0; i < nBtns.length; i++) {
          if (nBtns[i]?.dataset?.nf === notesFilter) { activeNoteBtn = nBtns[i]; break; }
        }
        const nVar = (notesFilter === 'ACTS' || notesFilter === 'SECTIONS') ? 'is-purple' : (notesFilter === 'GLOSSARY' ? 'is-green' : '');
        FX.moveActivePill?.(notesBar, activeNoteBtn, { instant: !!instant, variant: nVar });
      }
      const palBar = document.getElementById('pal-filter-bar');
      if (palBar) {
        FX.moveActivePill?.(palBar, palBar.querySelector?.('.pal-filter-btn.active') || null, opts);
      }
    }

    function applyStaggerEl(el, idx, cleanupMs = 720) {
      if (!el || FX.getMotionLevel() === 'reduced') return;
      el.classList?.remove('cascade-item');
      const clamped = Math.min(Math.max(0, Number(idx) || 0), 5);
      el.style?.setProperty?.('--stagger-i', String(clamped));
      if (FX.triggerClassAnim) FX.triggerClassAnim(el, 'stagger-in', cleanupMs);
      else el.classList?.add('stagger-in');
    }

    function animateHeatBars(container) {
      if (!container || FX.getMotionLevel() === 'reduced' || typeof requestAnimationFrame !== 'function') return;
      const fills = container.querySelectorAll?.('.heat-bar-fill') || [];
      if (!fills.length) return;
      const targets = [];
      fills.forEach(fill => {
        const tgt = fill.dataset?.targetWidth || (fill.style && fill.style.width) || '';
        if (tgt && tgt !== '0%') {
          targets.push({ fill, tgt });
          fill.style.width = '0%';
        }
      });
      if (!targets.length) return;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        targets.forEach(({ fill, tgt }) => { if (fill.style) fill.style.width = tgt; });
      }));
    }

    function applyScrollReveals(root, els) {
      if (!root || typeof FX.observeScrollReveals !== 'function') return;
      const reduced = FX.getMotionLevel() === 'reduced';
      (els || []).forEach(el => {
        if (!el || el.classList?.contains('is-revealed')) return;
        el.classList?.add('reveal-on-scroll');
        if (reduced) el.classList?.add('is-revealed');
      });
      FX.observeScrollReveals(root);
    }

    function syncTopbarCenter(viewOverride, opts = {}) {
      const v = viewOverride || currentView || 'home';
      const center = document.getElementById('topbar-center');
      const quickNav = document.getElementById('topbar-quick-nav');
      const bar = document.getElementById('ref-switch-bar');
      const refView = document.getElementById('view-ref');
      const lawHost = document.getElementById('ref-law-host');
      const wideRef = !window.matchMedia || window.matchMedia('(min-width: 721px)').matches;
      const wideQuick = !window.matchMedia || window.matchMedia('(min-width: 1024px)').matches;
      const dockRef = !!(wideRef && v === 'ref' && refPanel !== 'picker' && bar && center);
      const showQuick = !(dockRef || v === 'runner' || !wideQuick);
      const nextCenterMode = dockRef ? 'ref' : (showQuick ? 'quick' : 'none');
      const swappedCenter = (lastTopbarCenterMode === 'quick' && nextCenterMode === 'ref') || (lastTopbarCenterMode === 'ref' && nextCenterMode === 'quick');
      lastTopbarCenterMode = nextCenterMode;

      if (bar) {
        if (dockRef) {
          if (bar.parentElement !== center) center.appendChild(bar);
          bar.classList.add('in-topbar');
        } else {
          if (refView && bar.parentElement !== refView) {
            refView.insertBefore(bar, lawHost || null);
          }
          bar.classList.remove('in-topbar');
        }
      }
      document.body.classList.toggle('has-topbar-ref', dockRef);
      if (quickNav) {
        quickNav.classList.toggle('hidden', !showQuick);
        quickNav.querySelectorAll('.topbar-qnav-btn').forEach(btn => {
          btn.classList.toggle('active', btn.dataset.view === v);
        });
      }
      // Measure & place sliding pills before applying scale morph to avoid scaled bounding rects
      syncAllSlidePills(!!opts.instantPills);
      if (swappedCenter && !opts.instantPills) {
        const targetIsland = nextCenterMode === 'ref' ? bar : quickNav;
        if (targetIsland) FX.triggerClassAnim?.(targetIsland, 'topbar-center-morph', 320);
      }
    }

    function showOnlyView(view, opts = {}) {
      const prevView = lastShownView;
      lastShownView = view;
      const dir = opts.skipTransition ? null : computeNavDir(prevView, view, VIEW_NAV_ORDER);
      const doSwap = () => {
        document.body.classList.toggle('in-runner', view === 'runner');
        TOP_VIEWS.forEach(v => {
          document.getElementById(`view-${v}`)?.classList.toggle('hidden', v !== view);
        });
        syncTopbarCenter(view);
        if (typeof opts.afterSwap === 'function') opts.afterSwap();
      };
      if (dir && typeof FX.runDirectionalViewTransition === 'function' && FX.getMotionLevel?.() !== 'reduced') {
        const hasVT = typeof document.startViewTransition === 'function';
        const vt = FX.runDirectionalViewTransition(doSwap, dir);
        if (!vt && !hasVT && (dir === 'next' || dir === 'prev')) {
          const targetEl = document.getElementById(`view-${view}`);
          if (targetEl) FX.triggerClassAnim?.(targetEl, dir === 'next' ? 'view-enter-next' : 'view-enter-prev', 360);
        }
        return vt;
      }
      doSwap();
      return null;
    }

    function syncRefSwitchBadges() {
      const bar = document.getElementById('ref-switch-bar');
      if (!bar) return;
      const lc = LawStudio.getCounts();
      const gc = Glossary.getCounts();
      const lawBadge = lc.starredSections ? `★${lc.starredSections}` : `${lc.totalSections || 696}`;
      const econPct = gc.econ ? Math.round(((gc.known || 0) / gc.econ) * 100) : 0;
      const econBadge = gc.known ? `${econPct}%` : `${gc.econ || 607}`;
      const noteTot = (lc.notedActs || 0) + (lc.notedSections || 0) + Glossary.countNotes();
      const existingLawBtn = bar.querySelector('.ref-seg-btn.is-law, .ref-seg-btn[data-panel="law"]');
      const existingEconBtn = bar.querySelector('.ref-seg-btn.is-econ, .ref-seg-btn[data-panel="econ"]');
      if (existingLawBtn && existingEconBtn) {
        existingLawBtn.setAttribute('aria-selected', String(refPanel === 'law'));
        existingLawBtn.classList.toggle('active', refPanel === 'law');
        existingLawBtn.classList.toggle('is-law', refPanel === 'law');
        existingEconBtn.setAttribute('aria-selected', String(refPanel === 'econ'));
        existingEconBtn.classList.toggle('active', refPanel === 'econ');
        existingEconBtn.classList.toggle('is-econ', refPanel === 'econ');
        const lawBadgeEl = bar.querySelector('#ref-law-star-badge');
        if (lawBadgeEl) lawBadgeEl.textContent = lawBadge;
        const econBadgeEl = bar.querySelector('#ref-econ-badge') || existingEconBtn.querySelector('.ref-seg-badge');
        if (econBadgeEl) econBadgeEl.textContent = econBadge;
        const notesBtn = bar.querySelector('.ref-notes-btn');
        if (notesBtn) notesBtn.textContent = `📝 ${noteTot ? noteTot : 'Notes'}`;
        syncAllSlidePills(false);
        return;
      }
      bar.innerHTML = `
        <button type="button" class="btn btn-sm btn-ghost ref-back-btn" onclick="App.openRefPanel('picker')" title="Back to Reference Picker">← All</button>
        <div class="ref-seg-tabs" role="tablist" aria-label="Choose Reference">
          <button type="button" role="tab" data-panel="law" aria-selected="${refPanel === 'law'}" class="ref-seg-btn ${refPanel === 'law' ? 'active is-law' : ''}" onclick="App.openRefPanel('law')">
            <span class="ref-seg-label">⚖ Law Sections</span>
            <span class="ref-seg-badge" id="ref-law-star-badge">${lawBadge}</span>
          </button>
          <button type="button" role="tab" data-panel="econ" aria-selected="${refPanel === 'econ'}" class="ref-seg-btn ${refPanel === 'econ' ? 'active is-econ' : ''}" onclick="App.openRefPanel('econ')">
            <span class="ref-seg-label">📖 Econ Glossary</span>
            <span class="ref-seg-badge" id="ref-econ-badge">${econBadge}</span>
          </button>
        </div>
        <button type="button" class="btn btn-sm btn-ghost ref-notes-btn" onclick="App.nav('notes')" title="My Personal Notes">📝 ${noteTot ? noteTot : 'Notes'}</button>
      `;
      syncAllSlidePills(false);
    }

    function renderRefPicker() {
      const el = document.getElementById('ref-picker');
      if (!el) return;
      const lc = LawStudio.getCounts();
      const gc = Glossary.getCounts();
      const econPct = gc.econ ? Math.round(((gc.known || 0) / gc.econ) * 100) : 0;
      const noteTot = (lc.notedActs || 0) + (lc.notedSections || 0) + Glossary.countNotes();
      const glNotes = Glossary.countNotes();
      const lawNotes = (lc.notedActs || 0) + (lc.notedSections || 0);
      el.innerHTML = `
        <div class="flex-between mb-3" style="gap:10px;">
          <div>
            <h2 style="margin:0;font-size:21px;letter-spacing:-0.025em;">Reference Library</h2>
            <div class="muted" style="font-size:13px;">Quick lookup &amp; recall — kept completely separate from solving papers.</div>
          </div>
          <button type="button" class="btn btn-sm btn-ghost" onclick="App.nav('notes')">📝 My Notes${noteTot ? ` (${noteTot})` : ''}</button>
        </div>

        <div class="ref-picker-grid">
          <div class="card ref-picker-card" style="--ref-accent:var(--purple);" onclick="App.openRefPanel('law', { lawMode: 'browse' })" onkeydown="if(event.target===this&&(event.key==='Enter'||event.key===' ')){event.preventDefault();this.click();}" role="button" tabindex="0">
            <div class="flex-between mb-2">
              <span class="pill pill-purple">Paper 2 · 6 Syllabus Acts</span>
              <span class="muted" style="font-size:12px;">${lc.totalSections || 696} provisions</span>
            </div>
            <h3>⚖ Law Sections &amp; Acts</h3>
            <p class="muted">Browse every section across Contract, SOGA, Partnership, LLP, Companies &amp; NI Acts — star key provisions, save notes, and jump straight to linked PYQs.</p>
            <div class="ref-picker-meta">
              <span>★ ${lc.starredSections || 0} starred</span>
              <span>📝 ${lawNotes} noted</span>
              <span>🆕 Amended filter</span>
            </div>
            <div class="flex mt-3" style="gap:7px;">
              <button type="button" class="btn btn-primary btn-sm" onclick="event.stopPropagation(); App.openRefPanel('law', { lawMode: 'browse' })">Browse Sections →</button>
              <button type="button" class="btn btn-purple btn-sm" onclick="event.stopPropagation(); App.openActFlashcards('ALL', 'sec2law')">⚡ Act Cards &amp; Quiz</button>
            </div>
          </div>

          <div class="card ref-picker-card" style="--ref-accent:var(--green);" onclick="App.openRefPanel('econ')" onkeydown="if(event.target===this&&(event.key==='Enter'||event.key===' ')){event.preventDefault();this.click();}" role="button" tabindex="0">
            <div class="flex-between mb-2">
              <span class="pill pill-green">Paper 4 · 10 Chapters</span>
              <span class="muted" style="font-size:12px;">${gc.econ || 607} terms</span>
            </div>
            <h3>📖 Economics Glossary</h3>
            <p class="muted">Instant search across Paper 4 concepts, definitions, personal memory hooks, 3D recall flashcards, and exam-style 4-option MCQ quizzes.</p>
            <div class="ref-picker-meta">
              <span>✓ ${econPct}% mastered</span>
              <span>★ ${gc.starred || 0} starred</span>
              <span>📝 ${glNotes} noted</span>
            </div>
            <div class="flex mt-3" style="gap:7px;">
              <button type="button" class="btn btn-primary btn-sm" onclick="event.stopPropagation(); App.openRefPanel('econ')">Browse Glossary →</button>
              <button type="button" class="btn btn-amber btn-sm" onclick="event.stopPropagation(); App.openEconOptionQuiz()">🎲 Term Quiz</button>
            </div>
          </div>
        </div>

        <div class="ref-picker-tip muted">
          Tip: Inside either view, press <kbd>/</kbd> to search instantly · Use <kbd>⌘K</kbd> anywhere to jump straight to a section or term.
        </div>
      `;
    }

    function openRefPanel(panel = 'picker', opts = {}) {
      if (run && run.mode === 'exam') { toast('Disabled during Exam Mode.'); return false; }
      const next = ['picker', 'law', 'econ'].includes(panel) ? panel : 'picker';
      const prevPanel = refPanel;
      const wasSamePanel = (currentView === 'ref' && refPanel === next);
      const enteringRefView = currentView !== 'ref';
      if (currentView && currentView !== 'ref') {
        if (!leaveViewForSwitch('ref')) return false;
      } else if (currentView) {
        saveCurrentScroll();
      }
      refPanel = next;
      lastRefPanel = next;

      const doRefSwap = () => {
        const pickerEl = document.getElementById('ref-picker');
        const barEl = document.getElementById('ref-switch-bar');
        const lawEl = document.getElementById('ref-law-host');
        const glossEl = document.getElementById('view-glossary');

        pickerEl?.classList.toggle('hidden', next !== 'picker');
        barEl?.classList.toggle('hidden', next === 'picker');
        lawEl?.classList.toggle('hidden', next !== 'law');
        glossEl?.classList.toggle('hidden', next !== 'econ');
        syncTopbarCenter('ref');

        if (next === 'picker') {
          renderRefPicker();
          restoreScrollFor('ref:picker', !!opts.resetScroll);
          if (typeof opts.afterReady === 'function') opts.afterReady();
          return;
        }

        syncRefSwitchBadges();
        if (next === 'law') {
          const wantMode = (opts.lawMode === 'cards' || opts.lawMode === 'browse') ? opts.lawMode : null;
          if (wantMode) {
            if (opts.force || dirtyViews.refLaw || !mountedViews.refLaw || wantMode !== LawStudio.getRefMode()) {
              LawStudio.setRefMode(wantMode, { force: !!opts.force, resetScroll: !!opts.resetScroll });
            } else {
              restoreScrollFor(`ref:law:${LawStudio.getRefMode()}`, !!opts.resetScroll);
            }
          } else if (opts.force || dirtyViews.refLaw || !mountedViews.refLaw) {
            LawStudio.renderReferenceHost();
            mountedViews.refLaw = true;
            dirtyViews.refLaw = false;
            restoreScrollFor(`ref:law:${LawStudio.getRefMode()}`, !!opts.resetScroll);
          } else if (!wasSamePanel || opts.resetScroll) {
            restoreScrollFor(`ref:law:${LawStudio.getRefMode()}`, !!opts.resetScroll);
          }
        } else if (next === 'econ') {
          if (opts.force || dirtyViews.refEcon || !mountedViews.refEcon) {
            Glossary.renderHub(false);
            mountedViews.refEcon = true;
            dirtyViews.refEcon = false;
          }
          if (!wasSamePanel || opts.resetScroll) {
            restoreScrollFor('ref:econ', !!opts.resetScroll);
          }
        }
        if (typeof opts.afterReady === 'function') opts.afterReady();
      };

      if (enteringRefView) {
        currentView = 'ref';
        FX.updateNavActive('ref');
        setExamLockButtons(false);
        document.querySelector('.tabbar-btn[data-view="more"]')?.classList.remove('active');
        pushBackSentinel();
        showOnlyView('ref', { afterSwap: doRefSwap });
        return true;
      }

      const panelDir = wasSamePanel ? null : computeNavDir(prevPanel, next, REF_PANEL_ORDER);
      if (panelDir && typeof FX.runDirectionalViewTransition === 'function' && FX.getMotionLevel?.() !== 'reduced') {
        const hasVT = typeof document.startViewTransition === 'function';
        const vt = FX.runDirectionalViewTransition(doRefSwap, panelDir);
        if (!vt && !hasVT && (panelDir === 'next' || panelDir === 'prev')) {
          const targetEl = next === 'law'
            ? document.getElementById('ref-law-host')
            : (next === 'econ' ? document.getElementById('view-glossary') : document.getElementById('ref-picker'));
          if (targetEl) FX.triggerClassAnim?.(targetEl, panelDir === 'next' ? 'view-enter-next' : 'view-enter-prev', 360);
        }
      } else {
        doRefSwap();
      }
      return true;
    }

    function nav(view, navOpts = {}) {
      closeSidebarDrawer();
      closeToolsMenu();
      if (view === 'glossary') { openRefPanel('econ'); return; }
      if (view !== 'runner' && run && run.mode === 'exam') { toast('Disabled during CBT Exam Mode. Use Pause or Submit.'); return; }
      if (view === 'ref') {
        if (currentView === 'ref') return; // stay exactly where you are inside Reference
        openRefPanel(lastRefPanel || 'picker');
        return;
      }
      if (view === currentView) return; // tapping active tab never resets scroll or focus!
      if (!leaveViewForSwitch(view)) return;
      currentView = view;
      FX.updateNavActive(view);
      // On mobile/iPad portrait bottom tabbar, light up "More" when inside Notes / Heatmap / Paper Studio
      const moreActive = ['notes', 'history', 'studio'].includes(view);
      document.querySelector('.tabbar-btn[data-view="more"]')?.classList.toggle('active', moreActive);

      const inExam = (view === 'runner' && run && run.mode === 'exam');
      setExamLockButtons(inExam);
      if (inExam) toggleFormulaDrawer(false);
      if (view !== 'home') pushBackSentinel();

      showOnlyView(view, {
        afterSwap: () => {
          if (view === 'home') { renderHome(true, true); maybeReleaseBackSentinel(); }
          if (view === 'papers') renderPapersView(true);
          if (view === 'law') {
            if (!mountedViews.law || dirtyViews.law) {
              LawStudio.renderView();
              mountedViews.law = true;
              dirtyViews.law = false;
            }
            LawStudio.resumeTimer?.();
          }
          if (view === 'revision') renderRevisionLab(true);
          if (view === 'notes') renderNotesHub();
          if (view === 'history') renderHistoryAndHeatmap(true);
          syncAllSlidePills(false);
          restoreScrollFor(getActiveScrollKey(), false);
          if (typeof navOpts.afterSwap === 'function') navOpts.afterSwap();
        }
      });
    }

    function openLawTab(tab) {
      if (run && run.mode === 'exam') { toast('Disabled during CBT Exam Mode. Use Pause or Submit.'); return; }
      nav('law', { afterSwap: () => { if (currentView === 'law') LawStudio.switchTab?.(tab); } });
    }

    function openMoreSheet() {
      if (run && run.mode === 'exam') { toast('Disabled during CBT Exam Mode.'); return; }
      const lc = LawStudio.getCounts();
      const noteTot = (lc.notedActs || 0) + (lc.notedSections || 0) + Glossary.countNotes();
      const installCard = !isStandaloneApp() ? `
          <button type="button" class="more-sheet-btn" onclick="App.closeModal(); App.promptInstallApp()">
            <span class="ms-icon">📲</span>
            <span><strong>${installPromptEvent ? 'Install App' : 'Add to Home Screen'}</strong><small>${installPromptEvent ? 'One-tap Android PWA install' : 'Full-screen offline shortcut'}</small></span>
          </button>` : '';
      openModal('⋯ More Tools & Views', `
        <div class="more-sheet-grid">
          ${installCard}
          <button type="button" class="more-sheet-btn" onclick="App.closeModal(); App.nav('notes')">
            <span class="ms-icon">📝</span>
            <span><strong>My Notes</strong><small>${noteTot} saved across Law &amp; Econ</small></span>
          </button>
          <button type="button" class="more-sheet-btn" onclick="App.closeModal(); App.openActFlashcards('ALL', 'sec2law')">
            <span class="ms-icon">⚡</span>
            <span><strong>Act Cards</strong><small>3D flip &amp; 4-option Law quiz</small></span>
          </button>
          <button type="button" class="more-sheet-btn" onclick="App.closeModal(); App.openEconOptionQuiz()">
            <span class="ms-icon">🎲</span>
            <span><strong>Econ Quiz</strong><small>4-option MCQ term drill</small></span>
          </button>
          <button type="button" class="more-sheet-btn" onclick="App.closeModal(); App.nav('history')">
            <span class="ms-icon">📊</span>
            <span><strong>Heatmap &amp; History</strong><small>${attempts.length} attempt${attempts.length === 1 ? '' : 's'} logged</small></span>
          </button>
          <button type="button" class="more-sheet-btn" onclick="App.closeModal(); App.nav('studio')">
            <span class="ms-icon">＋</span>
            <span><strong>Paper Studio</strong><small>Import PYQ / MTP / RTP JSON</small></span>
          </button>
          <button type="button" class="more-sheet-btn" onclick="App.closeModal(); App.openCloudSyncModal()">
            <span class="ms-icon">☁</span>
            <span><strong>Cloud Sync</strong><small>Upload / Download progress</small></span>
          </button>
          <button type="button" class="more-sheet-btn" onclick="App.closeModal(); App.openBackupModal()">
            <span class="ms-icon">💾</span>
            <span><strong>Backup &amp; Restore</strong><small>Full or local-only JSON</small></span>
          </button>
          <button type="button" class="more-sheet-btn" onclick="App.closeModal(); App.openAppearanceModal()">
            <span class="ms-icon">🎨</span>
            <span><strong>Appearance</strong><small>Themes &amp; motion mode</small></span>
          </button>
        </div>`);
    }

    function openActFlashcards(deck = 'ALL', mode = 'sec2law') {
      if (run && run.mode === 'exam') { toast('Disabled during Exam Mode.'); return; }
      LawStudio.openActCards(deck, mode);
    }

    function openEconOptionQuiz() {
      if (run && run.mode === 'exam') { toast('Disabled during Exam Mode.'); return; }
      if (!openRefPanel('econ', { resetScroll: true })) return;
      Glossary.toggleQuiz(true);
    }

    /* ---------- FORMULA DRAWER (WITH PAPER 3 SHORTCUTS & EXAM TRAPS) ---------- */
    function openToolDrawer(el) {
      if (!el) return;
      if (typeof Draggable !== 'undefined' && typeof Draggable.openDrawer === 'function') {
        Draggable.openDrawer(el);
      } else {
        el.classList.add('open');
        Draggable?.bringToFront?.(el);
      }
    }

    function closeToolDrawer(el, onDone = null) {
      if (!el) { if (typeof onDone === 'function') onDone(); return; }
      if (typeof Draggable !== 'undefined' && typeof Draggable.closeDrawer === 'function') {
        Draggable.closeDrawer(el, onDone);
      } else {
        el.classList.remove('open');
        if (typeof onDone === 'function') onDone();
      }
    }

    function syncToolActiveButtons() {
      const calcOpen = isOverlayOpen('calc-drawer');
      const padOpen = isOverlayOpen('pad-drawer');
      const fmOpen = isOverlayOpen('formula-drawer');
      document.getElementById('btn-run-calc')?.classList.toggle('tool-active', !!calcOpen);
      document.getElementById('btn-run-pad')?.classList.toggle('tool-active', !!padOpen);
      document.getElementById('btn-run-formulas')?.classList.toggle('tool-active', !!fmOpen);
      document.getElementById('nav-formulas')?.classList.toggle('tool-active', !!fmOpen);
    }

    function toggleFormulaDrawer(force) {
      if (run && run.mode === 'exam') {
        const elExam = document.getElementById('formula-drawer');
        if (force === false) {
          closeToolDrawer(elExam, () => syncToolActiveButtons());
          syncToolActiveButtons();
          return;
        }
        toast('Formula Sheet is locked in Exam Mode!'); return;
      }
      const el = document.getElementById('formula-drawer'); if (!el) return;
      const wasOpen = isOverlayOpen('formula-drawer');
      const open = typeof force === 'boolean' ? force : !wasOpen;
      if (open) {
        openToolDrawer(el);
        if (!wasOpen) pushBackSentinel();
        if (window.innerWidth < 900) {
          closeToolDrawer(document.getElementById('calc-drawer'));
          closeToolDrawer(document.getElementById('pad-drawer'));
        }
        if (run && run.paper) {
          const b = inferSubjectBucket(run.paper);
          if (b === 'Quants') switchFormulaTab('p3');
          else if (b === 'Economics') switchFormulaTab('p4');
        }
        renderFormulaBody();
      } else {
        if (!el.classList.contains('open') || el.classList.contains('is-closing')) return;
        closeToolDrawer(el, () => {
          syncToolActiveButtons();
          maybeReleaseBackSentinel();
        });
      }
      syncToolActiveButtons();
    }

    function switchFormulaTab(tab) {
      formulaTab = tab;
      document.getElementById('fm-tab-p4').className = `btn btn-sm ${tab === 'p4' ? 'btn-primary' : 'btn-ghost'}`;
      document.getElementById('fm-tab-p3').className = `btn btn-sm ${tab === 'p3' ? 'btn-primary' : 'btn-ghost'}`;
      renderFormulaBody();
    }

    function renderFormulaBody() {
      const q = (document.getElementById('formula-search')?.value || '').trim().toLowerCase();
      const sections = formulasData[formulaTab] || [];
      const body = document.getElementById('formula-body'); if (!body) return;
      const filtered = sections.map(sec => {
        const hitCh = !q || sec.ch.toLowerCase().includes(q);
        const items = (sec.items || []).filter(it => hitCh || it.toLowerCase().includes(q));
        const shortcuts = (sec.shortcuts || []).filter(it => hitCh || it.toLowerCase().includes(q));
        const traps = (sec.traps || []).filter(it => hitCh || it.toLowerCase().includes(q));
        return { ch: sec.ch, weight: sec.weight, items, shortcuts, traps };
      }).filter(sec => sec.items.length || sec.shortcuts.length || sec.traps.length);

      body.innerHTML = filtered.length
        ? filtered.map(sec => `<div class="formula-ch">
            <h4><span>${escHtml(sec.ch)}</span>${sec.weight ? `<span class="pill pill-purple" style="font-size:10.4px;padding:1px 7px;">${sec.weight}% wt</span>` : ''}</h4>
            ${sec.items.map(it => `<div class="formula-item">${formatInlineMd(it)}</div>`).join('')}
            ${sec.shortcuts.map(s => `<div class="formula-note shortcut"><strong>⚡ Trick:</strong> ${formatInlineMd(s)}</div>`).join('')}
            ${sec.traps.map(t => `<div class="formula-note trap"><strong>⚠ Trap:</strong> ${formatInlineMd(t)}</div>`).join('')}
          </div>`).join('')
        : '<div class="muted" style="padding:12px;">No formulas match your filter.</div>';
      renderMathInEl(body);
    }

    /* ---------- WEIGHTED READINESS PROJECTION & QUANTS FINAL-DAYS BOOSTER ---------- */
    function computeChapterAgg(subjectFilter = 'ALL') {
      const chAgg = {};
      attempts.forEach(a => {
        const p = papers.find(x => x.id === a.paperId);
        const b = p ? inferSubjectBucket(p) : (String(a.paperTitle || '').toLowerCase().includes('quant') || String(a.paperTitle || '').toLowerCase().includes('paper 3') ? 'Quants' : 'Economics');
        (a.chapterStats || []).forEach(c => {
          const isP3 = CHAPTERS_P4.includes(c.ch) ? false : (CHAPTERS_P3.includes(c.ch) || b === 'Quants');
          if (subjectFilter === 'Quants' && !isP3) return;
          if (subjectFilter === 'Economics' && isP3) return;
          if (!chAgg[c.ch]) chAgg[c.ch] = { ch: c.ch, correct: 0, total: 0, wrong: 0, skipped: 0, timeSec: 0, subject: isP3 ? 'Quants' : 'Economics' };
          chAgg[c.ch].correct += (c.correct || 0);
          chAgg[c.ch].total += (c.total || 0);
          chAgg[c.ch].wrong += (c.wrong || 0);
          chAgg[c.ch].skipped += (c.skipped || 0);
          chAgg[c.ch].timeSec += (c.timeSec || 0);
        });
      });
      return chAgg;
    }

    function computeProjectedScore(subj) {
      const weights = subj === 'Quants' ? WEIGHTS_P3 : WEIGHTS_P4;
      const agg = computeChapterAgg(subj);
      let projected = 0, coveredWeight = 0;
      const roiList = [];
      Object.entries(weights).forEach(([ch, wt]) => {
        const row = agg[ch];
        if (row && row.total > 0) {
          const acc = row.correct / row.total;
          const netFactor = Math.max(0, (row.correct - row.wrong * 0.25) / row.total);
          projected += wt * netFactor;
          coveredWeight += wt;
          roiList.push({ ch, wt, acc, total: row.total, roi: wt * (1 - acc) });
        } else {
          // Untested chapter assumes baseline 0 in strict readiness, high ROI to cover!
          roiList.push({ ch, wt, acc: null, total: 0, roi: wt * 0.85 });
        }
      });
      roiList.sort((a, b) => b.roi - a.roi);
      const scaled = coveredWeight > 0 ? +projected.toFixed(1) : 0;
      const extrapolated = coveredWeight > 0 ? +Math.min(100, (projected / coveredWeight) * 100).toFixed(1) : 0;
      return { projected: scaled, extrapolated, coveredWeight, roiList };
    }

    function buildReadinessScoreHtml() {
      if (readinessSubject === 'ALL') {
        const p4 = computeProjectedScore('Economics');
        const p3 = computeProjectedScore('Quants');
        const covered = [p4, p3].filter(x => x.coveredWeight > 0);
        const hasAny = covered.length > 0;
        const combined = hasAny ? Math.round((covered.reduce((s, x) => s + x.extrapolated, 0) / covered.length) * 10) / 10 : 0;
        const scopeTag = covered.length === 1 ? (p4.coveredWeight > 0 ? ' · P4 only' : ' · P3 only') : '';
        const badge = combined >= 70 ? '<span class="pill pill-green">Distinction Pace</span>' : combined >= 50 ? '<span class="pill pill-blue">Aggregate ≥50</span>' : combined >= 40 ? '<span class="pill pill-amber">Pass Zone</span>' : '<span class="pill pill-red">Needs Push</span>';
        const valHtml = hasAny ? `<span id="readiness-score-val" data-count-target="${combined}">${combined}</span>` : '—';
        return `<div class="flex-between">
          <div style="font-size:21px;font-weight:800;font-variant-numeric:tabular-nums;">${valHtml}<span class="muted" style="font-size:12px;font-weight:600;"> /100 avg${scopeTag}</span></div>
          ${hasAny ? badge : '<span class="pill">Untested</span>'}
        </div>
        <div class="muted" style="font-size:11.6px;">P4 Econ: <strong>${p4.coveredWeight ? `${p4.extrapolated}%` : '—'}</strong> (${p4.coveredWeight}% wt) · P3 Quants: <strong>${p3.coveredWeight ? `${p3.extrapolated}%` : '—'}</strong> (${p3.coveredWeight}% wt)</div>`;
      }
      const res = computeProjectedScore(readinessSubject);
      const top3 = res.roiList.slice(0, 3);
      const badge = res.extrapolated >= 70 ? '<span class="pill pill-green">Distinction</span>' : res.extrapolated >= 50 ? '<span class="pill pill-blue">Agg ≥50</span>' : res.extrapolated >= 40 ? '<span class="pill pill-amber">Pass ≥40</span>' : '<span class="pill pill-red">&lt;40</span>';
      const valHtml = res.coveredWeight ? `<span id="readiness-score-val" data-count-target="${res.extrapolated}">${res.extrapolated}</span>` : '—';
      return `<div class="flex-between">
        <div style="font-size:21px;font-weight:800;font-variant-numeric:tabular-nums;">${valHtml}<span class="muted" style="font-size:12px;font-weight:600;"> /100 est.</span></div>
        ${res.coveredWeight ? badge : '<span class="pill">Untested</span>'}
      </div>
      <div class="roi-mini-list">${top3.map(r => `<button type="button" class="pill pill-red" style="cursor:pointer;font-size:10.5px;padding:2px 7px;" data-ch="${escHtml(r.ch)}" onclick="App.drillChapter(this.dataset.ch)" title="High-ROI weak/untested chapter">${escHtml(r.ch.split(':')[0])} (${r.wt}% wt) →</button>`).join('')}</div>`;
    }

    function setReadinessSubject(s) {
      readinessSubject = s;
      const hero = document.getElementById('readiness-hero');
      const switcher = hero?.querySelector?.('.subj-switcher');
      const scoreBody = document.getElementById('readiness-score-body');
      if (switcher && scoreBody) {
        switcher.querySelectorAll?.('.subj-switch-btn').forEach(btn => {
          btn.classList.toggle('active', btn.dataset.subj === s);
        });
        scoreBody.innerHTML = buildReadinessScoreHtml();
        syncAllSlidePills(false);
        return;
      }
      renderReadinessHero();
    }

    function renderReadinessHero(forceWordReveal = false) {
      const el = document.getElementById('readiness-hero'); if (!el) return;
      const today = getLocalDateStr();
      const doneToday = Number(dailyLog[today]) || 0;
      const goalPct = Math.min(100, Math.round((doneToday / Math.max(1, dailyGoal)) * 100));
      const { needsLearn, dueReview } = getUrgentCounts();
      const days = getDaysLeft();

      // Mission picker (prioritizes skipped Qs, due review, then Paper 4 Economics!)
      let missionTitle = 'Daily Economics Drill', missionSub = 'Build confidence across high-weight Paper 4 chapters.', missionBtn = '📈 P4 Roadmap →';
      let missionAction = 'roadmap', missionArg = 'Economics';
      if (needsLearn > 0) {
        const batch = Math.min(10, needsLearn);
        missionTitle = `Rescue ${needsLearn} Skipped Question${needsLearn === 1 ? '' : 's'}`;
        missionSub = `You skipped ${needsLearn} Q${needsLearn === 1 ? '' : 's'} you didn't know. Learn ${batch} worked solutions now — then we test you blind tomorrow.`;
        missionBtn = `📖 Learn ${batch} Now →`;
        missionAction = 'learn'; missionArg = String(batch);
      } else if (dueReview > 0) {
        missionTitle = `${dueReview} Review Item${dueReview === 1 ? '' : 's'} Due Today`;
        missionSub = 'Spaced repetition keeps wrong and recently learned concepts locked in memory.';
        missionBtn = '⚡ Clear Due Queue →';
        missionAction = 'due'; missionArg = '';
      } else {
        const p4Top = computeProjectedScore('Economics').roiList[0];
        if (p4Top) {
          missionTitle = `Focus ${p4Top.ch.split(':')[0]} (Paper 4 · ${p4Top.wt}% wt)`;
          missionSub = `Highest marks ROI in Business Economics right now (${p4Top.acc === null ? 'untested' : `${Math.round(p4Top.acc * 100)}% accuracy`}).`;
          missionBtn = `🎯 Drill ${p4Top.ch.split(':')[0]} →`;
          missionAction = 'drill'; missionArg = p4Top.ch;
        }
      }
      const missionWords = String(missionTitle || '').trim().split(/\s+/).filter(Boolean);
      const shouldWordReveal = FX.getMotionLevel() !== 'reduced' && missionWords.length > 0 && missionWords.length <= 8 && (forceWordReveal || missionTitle !== lastHeroHeadline);
      lastHeroHeadline = missionTitle;
      const missionTitleHtml = shouldWordReveal
        ? missionWords.map((w, i) => `<span class="word-reveal" style="--wi:${i}">${escHtml(w)}</span>`).join(' ')
        : escHtml(missionTitle);
      const missionClick = missionAction === 'learn' ? `App.launchLearnSkipped(Number(this.dataset.arg)||10)`
        : missionAction === 'due' ? `App.launchDueToday()`
        : missionAction === 'drill' ? `App.drillChapter(this.dataset.arg)`
        : `App.openRoadmapModal(this.dataset.arg||'Economics')`;

      // Projected score calculation
      const scoreHtml = buildReadinessScoreHtml();

      const prevGoalPct = lastGoalPct;
      const safeGoal = Math.max(1, dailyGoal);
      const exactGoalPct = Math.min(100, (doneToday / safeGoal) * 100);
      const goalDone = doneToday >= safeGoal;
      lastGoalPct = exactGoalPct;
      const crossedGoalComplete = prevGoalPct !== null && prevGoalPct < 100 && goalDone;

      const ringOff = (GOAL_CIRC * (1 - goalPct / 100)).toFixed(2);
      const shouldAnimateRing = goalPct > 0 && FX.getMotionLevel() !== 'reduced' && typeof requestAnimationFrame === 'function';
      const initialRingOff = shouldAnimateRing ? GOAL_CIRC.toFixed(2) : ringOff;
      el.innerHTML = `
        <div class="goal-ring-wrap" onclick="App.openGoalsModal()" title="Tap to edit daily goal & exam date">
          <svg class="goal-ring-svg" viewBox="0 0 92 92"><circle class="goal-ring-bg" cx="46" cy="46" r="36"></circle><circle class="goal-ring-fg" cx="46" cy="46" r="36" stroke-dasharray="${GOAL_CIRC}" stroke-dashoffset="${initialRingOff}" style="stroke:${goalDone ? 'var(--green)' : 'var(--accent)'};"></circle></svg>
          <div class="goal-ring-center">
            <strong style="font-size:17px;line-height:1;">${doneToday}/${dailyGoal}</strong>
            <span class="muted" style="font-size:9.8px;margin-top:2px;">TODAY</span>
          </div>
        </div>
        <div style="min-width:0;">
          <div class="flex mb-1" style="gap:6px;">
            <span class="pill ${needsLearn > 0 ? 'pill-amber' : 'pill-blue'}" style="font-size:10.8px;">${needsLearn > 0 ? 'Next Best Action' : 'Daily Mission'}</span>
            ${days !== null && days >= 0 ? `<button type="button" class="pill pill-amber" style="cursor:pointer;font-size:10.8px;" onclick="App.openGoalsModal()">⏳ ${days === 0 ? 'Exam Day' : `${days}d left`}</button>` : ''}
            <span class="pill pill-green" style="font-size:10.8px;">🔥 ${streakData.count || 0}d streak</span>
          </div>
          <h2 style="margin:2px 0 4px 0;font-size:18.5px;letter-spacing:-0.02em;">${missionTitleHtml}</h2>
          <div class="muted" style="font-size:12.8px;margin-bottom:10px;">${escHtml(missionSub)}</div>
          <div class="flex hero-action-row" style="gap:6px;">
            <button type="button" class="btn btn-sm ${needsLearn > 0 ? 'btn-amber' : 'btn-primary'}" data-arg="${escHtml(missionArg)}" onclick="${missionClick}">${escHtml(missionBtn)}</button>
            <button type="button" class="btn btn-sm btn-purple" onclick="App.openRoadmapModal('Economics')">📈 P4 Roadmap</button>
            <button type="button" class="btn btn-sm btn-purple" onclick="App.openActFlashcards('ALL', 'sec2law')">⚡ Act Cards</button>
            <button type="button" class="btn btn-sm btn-ghost" onclick="App.nav('papers')">📚 MCQs</button>
          </div>
        </div>
        <div class="proj-score-box">
          <div class="flex-between">
            <span class="stat-label" style="font-size:10.2px;">Projected Score</span>
            <div class="subj-switcher">
              ${[['Economics', 'P4'], ['ALL', 'All'], ['Quants', 'P3']].map(([k, lbl]) => `<button type="button" class="subj-switch-btn ${readinessSubject === k ? 'active' : ''}" data-subj="${k}" onclick="App.setReadinessSubject(this.dataset.subj)">${lbl}</button>`).join('')}
            </div>
          </div>
          <div id="readiness-score-body">${scoreHtml}</div>
        </div>`;

      syncAllSlidePills(true);

      if (shouldAnimateRing) {
        const ringFg = el.querySelector?.('.goal-ring-fg');
        if (ringFg) {
          requestAnimationFrame(() => requestAnimationFrame(() => {
            if (el.querySelector && el.querySelector('.goal-ring-fg') !== ringFg) return;
            if (ringFg.style) ringFg.style.strokeDashoffset = ringOff;
            ringFg.setAttribute?.('stroke-dashoffset', ringOff);
          }));
        }
      }
      if (crossedGoalComplete) {
        const ringWrap = el.querySelector?.('.goal-ring-wrap');
        if (ringWrap) {
          FX.triggerClassAnim?.(ringWrap, 'goal-complete-pulse', 900, { fullOnly: true, respectExam: true });
          FX.confetti?.({ originEl: ringWrap, count: 32, spread: 0.78 });
        }
      }
    }

    function openGlossaryChapter(ch) {
      if (run && run.mode === 'exam') { toast('Disabled during Exam Mode.'); return; }
      closeModal();
      openRefPanel('econ', { resetScroll: true, afterReady: () => Glossary.setChapter(ch) });
    }

    function openEconFlashcards() {
      if (run && run.mode === 'exam') { toast('Disabled during Exam Mode.'); return; }
      openRefPanel('econ', { resetScroll: true, afterReady: () => Glossary.toggleDrill(true) });
    }

    function openRoadmapModal(subject = 'Economics') {
      const isEcon = subject !== 'Quants';
      const subj = isEcon ? 'Economics' : 'Quants';
      const weights = isEcon ? WEIGHTS_P4 : WEIGHTS_P3;
      const agg = computeChapterAgg(subj);
      const glossIdx = isEcon ? Glossary.buildIndex() : [];
      const rows = Object.entries(weights).map(([ch, wt]) => {
        const qAvail = papers.filter(p => inferSubjectBucket(p) === subj).reduce((s, p) => s + p.questions.filter(q => q.ch === ch).length, 0);
        const termCnt = isEcon ? glossIdx.filter(it => it.subject !== 'quants' && it.chapters.includes(ch)).length : 0;
        const r = agg[ch];
        const rawAcc = r && r.total ? (r.correct / r.total) : null;
        const acc = rawAcc !== null ? Math.round(rawAcc * 100) : null;
        const roi = wt * (1 - (rawAcc !== null ? rawAcc : 0.15));
        return { ch, wt, qAvail, termCnt, acc, tried: r ? r.total : 0, roi };
      }).sort((a, b) => b.roi - a.roi);

      const topEcon = new Set(['Ch 4: Price Determination', 'Ch 6: National Income']);
      const bigQuants = new Set(['Ch 4: Mathematics of Finance', 'Ch 14: Central Tendency & Dispersion', 'Ch 13: Statistical Description & Sampling', 'Ch 15: Probability', 'Ch 9: Number Series, Coding & Odd Man Out', 'Ch 10: Direction Sense Tests', 'Ch 11: Seating Arrangements', 'Ch 12: Blood Relations']);

      const actionBar = isEcon
        ? `<button type="button" class="btn btn-sm btn-primary" onclick="App.closeModal(); App.openEconFlashcards();">⚡ Econ 3D Cards</button>
           <button type="button" class="btn btn-sm btn-ghost" onclick="App.closeModal(); App.nav('glossary');">📖 Econ Glossary</button>
           <button type="button" class="btn btn-sm btn-ghost" onclick="App.closeModal(); App.toggleFormulaDrawer(true); App.switchFormulaTab('p4');">📐 P4 Formulas</button>`
        : `<button type="button" class="btn btn-sm btn-primary" onclick="App.closeModal(); App.openFormulaQuizModal();">📐 Rapid Formula Quiz</button>
           <button type="button" class="btn btn-sm btn-ghost" onclick="App.closeModal(); App.toggleFormulaDrawer(true); App.switchFormulaTab('p3');">⚡ P3 Shortcuts</button>`;

      openModal(isEcon ? '📈 Paper 4 (Business Economics) ROI Roadmap' : '📈 Paper 3 (Quants) ROI Roadmap', `
        <div class="flex-between mb-3" style="gap:8px;">
          <div class="subj-switcher" style="padding:4px;">
            <button type="button" class="subj-switch-btn ${isEcon ? 'active' : ''}" style="padding:5px 12px;font-size:12.4px;" onclick="App.openRoadmapModal('Economics')">Paper 4: Economics (10 Ch)</button>
            <button type="button" class="subj-switch-btn ${!isEcon ? 'active' : ''}" style="padding:5px 12px;font-size:12.4px;" onclick="App.openRoadmapModal('Quants')">Paper 3: Quants (18 Ch)</button>
          </div>
          <div class="flex" style="gap:6px;">${actionBar}</div>
        </div>
        <div class="muted mb-2" style="font-size:12.8px;">Ranked by <strong>Marks ROI = ICAI Weight % × Gap</strong>. ${isEcon ? 'Tackle top-weighted Economics chapters first — pair Glossary concepts with targeted MCQ drills.' : 'Bank high-weight LR, TVM &amp; Stats chapters first for maximum exam marks.'}</div>
        <div style="display:flex;flex-direction:column;gap:7px;max-height:56vh;overflow-y:auto;">
          ${rows.map((r, i) => {
            const col = r.acc === null ? 'var(--text-2)' : r.acc >= 75 ? 'var(--green)' : r.acc >= 50 ? 'var(--amber)' : 'var(--red)';
            const isTop = isEcon ? topEcon.has(r.ch) : bigQuants.has(r.ch);
            return `<div class="surface-row flex-between" style="gap:10px;">
              <div style="min-width:0;flex:1;">
                <div class="flex" style="gap:6px;">
                  <span class="pill ${i < 4 ? 'pill-amber' : ''}" style="font-size:10.5px;padding:1px 7px;">#${i + 1} · ${r.wt}% wt</span>
                  ${isTop ? `<span class="pill pill-purple" style="font-size:10.2px;padding:1px 6px;">${isEcon ? 'Top Yield (15%)' : 'High Yield'}</span>` : ''}
                  <strong style="font-size:13.2px;">${escHtml(r.ch)}</strong>
                </div>
                <div class="muted mt-1" style="font-size:11.6px;">Accuracy: <strong style="color:${col};">${r.acc === null ? 'Untested' : `${r.acc}% (${r.tried} Qs)`}</strong> · ${r.qAvail} Qs in library${isEcon ? ` · ${r.termCnt} terms` : ''}</div>
              </div>
              <div class="flex" style="gap:5px;flex-shrink:0;">
                ${isEcon ? `<button type="button" class="btn btn-sm btn-ghost" data-ch="${escHtml(r.ch)}" onclick="App.openGlossaryChapter(this.dataset.ch)">📖 Terms</button>` : ''}
                <button type="button" class="btn btn-sm ${r.qAvail ? 'btn-primary' : 'btn-ghost'}" ${r.qAvail ? '' : 'disabled'} data-ch="${escHtml(r.ch)}" onclick="App.closeModal(); App.drillChapter(this.dataset.ch);">${r.qAvail ? 'Drill →' : 'No Qs'}</button>
              </div>
            </div>`;
          }).join('')}
        </div>`, true);
      const modalBody = document.getElementById('modal-body');
      if (modalBody) applyScrollReveals(modalBody, modalBody.querySelectorAll('.surface-row'));
    }

    function openQuantsBoosterModal() { return openRoadmapModal('Quants'); }

    function openFormulaQuizModal(count = 10) {
      const bank = (formulasData.quizBank || []);
      if (!bank.length) { toast('Formula quiz bank unavailable offline yet.'); return; }
      const deck = [...bank].sort(() => Math.random() - 0.5).slice(0, Math.min(count, bank.length));
      formulaQuiz = { deck, idx: 0, score: 0, answered: false, chosen: '', missed: [] };
      renderFormulaQuizModal();
    }

    function renderFormulaQuizModal() {
      if (!formulaQuiz) return;
      if (formulaQuiz.idx >= formulaQuiz.deck.length) {
        const pct = Math.round((formulaQuiz.score / formulaQuiz.deck.length) * 100);
        if (pct >= 70) FX.confetti({ count: 48, spread: 1 });
        openModal('📐 Formula Recall Complete!', `
          <div style="text-align:center;padding:12px 0;">
            <div style="font-size:40px;font-weight:800;color:${pct >= 70 ? 'var(--green)' : 'var(--amber)'};">${formulaQuiz.score} / ${formulaQuiz.deck.length} (${pct}%)</div>
            <p class="muted">High-yield Paper 3 formula speed drill finished.</p>
            <div class="flex mt-3" style="justify-content:center;">
              ${formulaQuiz.missed.length ? `<button class="btn btn-amber" onclick="App.retryMissedFormulas()">↻ Retry ${formulaQuiz.missed.length} Missed</button>` : ''}
              <button class="btn btn-primary" onclick="App.openFormulaQuizModal(15)">New 15-Q Sprint</button>
              <button class="btn btn-ghost" onclick="App.openFormulaQuizModal(30)">All 30 Formulas</button>
            </div>
          </div>`);
        return;
      }
      const item = formulaQuiz.deck[formulaQuiz.idx];
      const chosen = formulaQuiz.chosen;
      openModal(`📐 Rapid Formula Quiz · ${formulaQuiz.idx + 1}/${formulaQuiz.deck.length} (Score: ${formulaQuiz.score})`, `
        <div class="flex-between mb-2">
          <span class="pill pill-purple">${escHtml(item.ch)}</span>
          <div class="flex" style="gap:4px;">
            <button class="btn btn-sm btn-ghost" onclick="App.openFormulaQuizModal(10)">10Q</button>
            <button class="btn btn-sm btn-ghost" onclick="App.openFormulaQuizModal(30)">30Q</button>
          </div>
        </div>
        <div style="font-size:15.5px;font-weight:600;margin-bottom:14px;line-height:1.55;">${formatInlineMd(item.prompt)}</div>
        <div class="options-list">
          ${['A', 'B', 'C', 'D'].map(l => {
            let cls = 'opt-btn';
            if (chosen) {
              if (l === item.correctAnswer) cls += ' correct';
              else if (l === chosen) cls += ' wrong';
            }
            return `<div class="${cls}" role="button" tabindex="0" aria-disabled="${chosen ? 'true' : 'false'}" data-letter="${l}" onclick="App.answerFormulaQuiz(this.dataset.letter)" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();App.answerFormulaQuiz(this.dataset.letter);}"><span class="opt-key">${l}</span><span class="opt-label">${escHtml(item.options[l] || '')}</span></div>`;
          }).join('')}
        </div>
        ${chosen ? `<div class="exp-box mt-3"><strong>${chosen === item.correctAnswer ? '✓ Correct!' : `✗ Answer: (${escHtml(item.correctAnswer)})`}</strong> ${formatInlineMd(item.explanation)}</div>
          <div class="flex-between mt-3"><span></span><button class="btn btn-primary" onclick="App.nextFormulaQuiz()">${formulaQuiz.idx + 1 >= formulaQuiz.deck.length ? 'View Score →' : 'Next Formula →'}</button></div>` : ''}`);
      renderMathInEl(document.getElementById('modal-body'));
    }

    function answerFormulaQuiz(letter) {
      if (!formulaQuiz || formulaQuiz.answered) return;
      const item = formulaQuiz.deck[formulaQuiz.idx];
      formulaQuiz.answered = true; formulaQuiz.chosen = letter;
      if (letter === item.correctAnswer) formulaQuiz.score++;
      else formulaQuiz.missed.push(item);
      bumpDailyGoal(1);
      renderFormulaQuizModal();
    }
    function nextFormulaQuiz() {
      if (!formulaQuiz) return;
      formulaQuiz.idx++; formulaQuiz.answered = false; formulaQuiz.chosen = '';
      renderFormulaQuizModal();
    }
    function retryMissedFormulas() {
      if (!formulaQuiz || !formulaQuiz.missed.length) return;
      formulaQuiz = { deck: [...formulaQuiz.missed], idx: 0, score: 0, answered: false, chosen: '', missed: [] };
      renderFormulaQuizModal();
    }

    /* ---------- GLOBAL COMMAND PALETTE (⌘K) ---------- */
    let lastCmdkFocus = null;
    function toggleCommandPalette() {
      const ov = document.getElementById('cmdk-overlay'); if (!ov) return;
      if (ov.classList.contains('open') && !ov.classList.contains('is-closing')) closeCommandPalette();
      else openCommandPalette();
    }
    function openCommandPalette() {
      if (run && run.mode === 'exam') { toast('Command Palette is disabled in Exam Mode.'); return; }
      const ov = document.getElementById('cmdk-overlay'); if (!ov) return;
      const wasOpen = ov.classList.contains('open');
      if (!wasOpen) lastCmdkFocus = document.activeElement;
      FX.cancelClose?.(ov, 'is-closing');
      pushBackSentinel();
      ov.classList.add('open');
      closeSidebarDrawer();
      closeToolsMenu();
      const inp = document.getElementById('cmdk-input');
      if (inp) { inp.value = ''; inp.focus(); }
      renderCommandPalette('');
    }
    function closeCommandPalette() {
      const ov = document.getElementById('cmdk-overlay');
      if (!ov || !ov.classList.contains('open') || ov.classList.contains('is-closing')) return;
      const finish = () => {
        ov.classList.remove('open');
        if (lastCmdkFocus && typeof lastCmdkFocus.focus === 'function') {
          try { lastCmdkFocus.focus(); } catch {}
        }
        lastCmdkFocus = null;
        maybeReleaseBackSentinel();
      };
      if (typeof FX.animateClose === 'function') FX.animateClose(ov, 'is-closing', 150, finish);
      else finish();
    }

    function buildCommandPaletteItems(query) {
      const q = String(query || '').trim().toLowerCase();
      const { needsLearn, dueReview } = getUrgentCounts();
      const lc = LawStudio.getCounts();
      const noteTot = (lc.notedActs || 0) + (lc.notedSections || 0) + Glossary.countNotes();
      const actions = [
        ...(!isStandaloneApp() ? [{ group: 'Quick Actions', icon: '📲', title: installPromptEvent ? 'Install ICAI PrepStudio App' : 'Add to Android / iPad Home Screen', sub: 'Offline-first standalone app with launcher shortcuts', run: () => promptInstallApp() }] : []),
        { group: 'Quick Actions', icon: '⚖️', title: 'Open Paper 2: Business Laws Studio', sub: `${lc.total} sub-Qs · 3-stage auto-correction & AI Examiner`, run: () => nav('law') },
        { group: 'Quick Actions', icon: '⚡', title: 'P2 Act & Section 3D Flashcards', sub: 'Sec → Law or reverse Law → Sec recall across 6 syllabus Acts', run: () => openActFlashcards('ALL', 'sec2law') },
        { group: 'Quick Actions', icon: '🎲', title: 'P2 Act & Section 4-Option Quiz', sub: 'Fast same-Act distractor MCQ drill for Sections', run: () => openActFlashcards('PYQ', 'quiz') },
        { group: 'Quick Actions', icon: '📖', title: 'P2 Law Learn Mode (Direct Answers)', sub: 'Zero typing — Provisions → Why It Applies → Verdict', run: () => { nav('law'); if (currentView === 'law') LawStudio.launchPaper(LawStudio.getAllPapers()[0]?.id || '', 'learn'); } },
        { group: 'Quick Actions', icon: '📖', title: 'Open Reference Library (Sections & Glossary)', sub: 'Switch cleanly between P2 Law Sections & P4 Econ Glossary', run: () => nav('ref') },
        { group: 'Quick Actions', icon: '⚖', title: 'P2 Law Section Index', sub: `${lc.totalSections || 696} provisions across the 6 syllabus Acts`, run: () => LawStudio.openActSections('ALL') },
        { group: 'Quick Actions', icon: '★', title: `Starred P2 Sections (${lc.starredSections || 0})`, sub: 'Jump straight to your bookmarked provisions', run: () => { LawStudio.openActSections('ALL'); LawStudio.setSectionTab('STARRED'); } },
        { group: 'Quick Actions', icon: '📚', title: 'P3 / P4 MCQ Papers Library', sub: `${papers.length} paper(s) · Quants & Economics PYQs, MTPs, RTPs`, run: () => nav('papers') },
        { group: 'Quick Actions', icon: '📝', title: `My Notes (${noteTot} saved)`, sub: 'All personal P2 Act, Section & Glossary notes in one place', run: () => nav('notes') },
        { group: 'Quick Actions', icon: '🎲', title: 'Economics 4-Option Term Quiz', sub: 'Multiple-choice definition drill for Paper 4', run: () => openEconOptionQuiz() },
        { group: 'Quick Actions', icon: '📖', title: `Rescue Skipped Qs (${needsLearn} waiting)`, sub: 'Solution-first Learn Mode → 24h test', run: () => launchLearnSkipped(10) },
        { group: 'Quick Actions', icon: '⚡', title: `Clear Due Review Queue (${dueReview} due)`, sub: 'SM-2 spaced repetition drill', run: () => launchDueToday() },
        { group: 'Quick Actions', icon: '📈', title: 'Paper 4 (Economics) ROI Roadmap', sub: '10 chapters ranked by weight × gap + Glossary links', run: () => openRoadmapModal('Economics') },
        { group: 'Quick Actions', icon: '📈', title: 'Paper 3 (Quants) ROI Roadmap', sub: '18 chapters ranked by weight × gap', run: () => openRoadmapModal('Quants') },
        { group: 'Quick Actions', icon: '📐', title: 'Quants Rapid Formula Recall Quiz', sub: '30 high-yield Paper 3 formulas', run: () => openFormulaQuizModal(10) },
        { group: 'Quick Actions', icon: '🎲', title: 'Generate Weighted ICAI Mock', sub: 'Paper 3 or Paper 4 exam blueprint', run: () => openWeightedMockModal() },
        { group: 'Quick Actions', icon: '⬆', title: 'Upload Progress to Cloud', sub: 'Push this device’s progress to GitHub', run: () => uploadProgressToCloud(false) },
        { group: 'Quick Actions', icon: '⬇', title: 'Download Progress from Cloud', sub: 'Pull & merge latest progress from another device', run: () => downloadProgressFromCloud(false) },
        { group: 'Quick Actions', icon: uiTheme === 'daylight' ? '🌙' : '☀️', title: uiTheme === 'daylight' ? 'Switch to Dark Studio Theme' : 'Switch to Daylight Paper Theme', sub: 'Appearance toggle', run: () => quickToggleDaylight() },
        { group: 'Quick Actions', icon: '⇄', title: 'Sync Progress Across Devices', sub: 'Merge attempts, P2 notes/stars & glossary notes', run: () => syncProgressAcrossDevices(false) },
        { group: 'Quick Actions', icon: '🎯', title: 'Set Exam Countdown & Daily Goal', sub: examDate ? `Current: ${examDate} · ${dailyGoal} Qs/day` : `Daily goal: ${dailyGoal} Qs`, run: () => openGoalsModal() },
        { group: 'Quick Actions', icon: '✎', title: 'Add Custom Economics Term', sub: 'Save to your Glossary Studio', run: () => Glossary.openAddTermModal() }
      ].filter(a => !q || `${a.title} ${a.sub}`.toLowerCase().includes(q));

      const lawHits = q ? LawStudio.getQuickSearchItems(q, 5).map(h => ({
        group: 'P2 Law Sections', icon: '⚖', title: `Sec ${h.sec} (${h.act.replace(/^Ch \d+:\s*/, '').replace(/^The\s+/, '')})`,
        sub: h.desc.slice(0, 95) + (h.desc.length > 95 ? '…' : ''),
        run: () => {
          LawStudio.openActSections(h.act);
          LawStudio.updateSectionFilter(h.sec, h.act);
          const secInp = document.getElementById('law-sec-search');
          if (secInp) secInp.value = h.sec;
        }
      })) : [];

      const paperHits = papers.filter(p => !q || `${p.title ?? ''} ${p.subject ?? ''} ${p.paperType ?? ''}`.toLowerCase().includes(q))
        .slice(0, q ? 6 : 3).map(p => ({ group: 'Papers', icon: '📄', title: p.title, sub: `${p.questions.length} Qs · ${inferPaperType(p)}`, run: () => openLaunchModal(p.id, 'practice') }));

      const chHits = q ? [...CHAPTERS_P4, ...CHAPTERS_P3].filter(ch => ch.toLowerCase().includes(q)).slice(0, 5)
        .map(ch => ({ group: 'Drill Chapter', icon: '🎯', title: ch, sub: 'Launch focused chapter drill', run: () => drillChapter(ch) })) : [];

      const glossHits = q ? Glossary.searchQuick(q, 6).map(g => ({
        group: 'Economics Glossary', icon: '📖', title: g.term, sub: g.def.slice(0, 95) + (g.def.length > 95 ? '…' : ''),
        run: () => {
          openRefPanel('econ', {
            resetScroll: true,
            afterReady: () => {
              Glossary.resetFilters?.();
              const inp = document.getElementById('gl-search-input');
              if (inp) inp.value = g.term;
              document.getElementById('gl-search-clear')?.classList.remove('hidden');
              if (Glossary.onFilterChange) Glossary.onFilterChange();
              else Glossary.scheduleSearch();
            }
          });
        }
      })) : [];

      const fmTagged = [
        ...(formulasData.p3 || []).map(sec => ({ sec, tab: 'p3' })),
        ...(formulasData.p4 || []).map(sec => ({ sec, tab: 'p4' }))
      ];
      const fmHits = q ? fmTagged
        .filter(({ sec }) => (sec.ch || '').toLowerCase().includes(q)
          || (sec.items || []).some(it => it.toLowerCase().includes(q))
          || (sec.shortcuts || []).some(it => it.toLowerCase().includes(q))
          || (sec.traps || []).some(it => it.toLowerCase().includes(q)))
        .slice(0, 4)
        .map(({ sec, tab }) => ({
          group: 'Formulas', icon: '📐', title: sec.ch,
          sub: (sec.items || [])[0]?.slice(0, 80) || (sec.shortcuts || [])[0]?.slice(0, 80) || 'Open formula sheet',
          run: () => { toggleFormulaDrawer(true); switchFormulaTab(tab); }
        })) : [];

      return [...actions, ...lawHits, ...glossHits, ...paperHits, ...chHits, ...fmHits];
    }

    function renderCommandPalette(query) {
      cmdkItems = buildCommandPaletteItems(query);
      cmdkIdx = 0;
      const resEl = document.getElementById('cmdk-results'); if (!resEl) return;
      if (!cmdkItems.length) { resEl.innerHTML = '<div class="muted" style="padding:20px;text-align:center;">No matches found. Try searching "TVM", "GDP", or "Skipped".</div>'; return; }
      const useStagger = FX.getMotionLevel?.() !== 'reduced';
      let lastGroup = '';
      resEl.innerHTML = cmdkItems.map((it, i) => {
        const hdr = it.group !== lastGroup ? `<div class="cmdk-group">${escHtml(it.group)}</div>` : '';
        lastGroup = it.group;
        const staggerCls = (useStagger && i < 6) ? ' stagger-in' : '';
        const staggerStyle = (useStagger && i < 6) ? ` style="--stagger-i:${i}"` : '';
        return `${hdr}<button type="button" class="cmdk-item${i === 0 ? ' active' : ''}${staggerCls}"${staggerStyle} data-idx="${i}" onclick="App.cmdkSelect(${i})">
          <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1;">
            <span style="font-size:16px;flex-shrink:0;">${it.icon}</span>
            <div style="min-width:0;"><div style="font-weight:650;font-size:13.6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escHtml(it.title)}</div><div class="muted" style="font-size:11.6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escHtml(it.sub)}</div></div>
          </div><span class="muted" style="font-size:11px;">↵</span>
        </button>`;
      }).join('');
    }
    function cmdkMove(delta) {
      if (!cmdkItems.length) return;
      cmdkIdx = (cmdkIdx + delta + cmdkItems.length) % cmdkItems.length;
      document.querySelectorAll('#cmdk-results .cmdk-item').forEach((el, i) => {
        const on = i === cmdkIdx;
        el.classList.toggle('active', on);
        if (on) el.scrollIntoView({ block: 'nearest' });
      });
    }
    function cmdkSelect(i) {
      const it = cmdkItems[i];
      closeCommandPalette();
      if (it && it.run) it.run();
    }
    function cmdkRunSelected() { cmdkSelect(cmdkIdx); }

    /* ---------- WEIGHTED MOCK GENERATOR ---------- */
    function openWeightedMockModal() {
      const econCount = papers.filter(p => inferSubjectBucket(p) === 'Economics').reduce((s, p) => s + p.questions.length, 0);
      const quantCount = papers.filter(p => inferSubjectBucket(p) === 'Quants').reduce((s, p) => s + p.questions.length, 0);
      openModal('🎲 ICAI Weighted Mock Generator', `
        <p class="muted mt-0" style="font-size:13.2px;">Builds a fresh mock pulling questions across loaded PYQs, MTPs &amp; RTPs weighted to official ICAI chapter percentages.</p>
        <div class="grid-2 mb-3">
          <div><label class="field-label">Target Paper</label><select id="wm-subject"><option value="Economics">Paper 4: Business Economics (${econCount} Qs)</option><option value="Quants">Paper 3: Quantitative Aptitude (${quantCount} Qs)</option></select></div>
          <div><label class="field-label">Mock Size</label><select id="wm-count"><option value="100">Full Mock (100 Qs · 120 min)</option><option value="50">Half Sprint (50 Qs · 60 min)</option><option value="25">Quick Diagnostic (25 Qs · 30 min)</option></select></div>
        </div>
        <div class="grid-2 mb-3">
          <div><label class="field-label">Question Priority</label><select id="wm-priority"><option value="unseen">Unseen Questions First</option><option value="weak">Wrong &amp; Skipped First</option><option value="balanced">Random Balanced Mix</option></select></div>
          <div><label class="field-label">Session Mode</label><select id="wm-mode"><option value="exam">Strict CBT Exam (No Help)</option><option value="practice">Guided Practice (Instant Feedback)</option></select></div>
        </div>
        <div class="flex-between"><button class="btn btn-ghost" onclick="App.closeModal()">Cancel</button><button class="btn btn-purple" onclick="App.confirmWeightedMock()">Generate &amp; Start →</button></div>`);
    }

    function confirmWeightedMock() {
      const subj = document.getElementById('wm-subject').value;
      const targetN = parseInt(document.getElementById('wm-count').value, 10) || 100;
      const priority = document.getElementById('wm-priority').value;
      const mode = document.getElementById('wm-mode').value;
      const matchingPapers = papers.filter(p => inferSubjectBucket(p) === subj);
      if (!matchingPapers.length) { toast(`No ${subj} papers loaded yet.`); return; }
      const seenKeys = new Set();
      attempts.forEach(a => (a.items || []).forEach(it => seenKeys.add(`${it.paperId || a.paperId}::${it.origId !== undefined ? it.origId : it.id}`)));
      const byChapter = {}, allPool = [];
      matchingPapers.forEach(p => p.questions.forEach(q => {
        const gKey = `${p.id}::${q.id}`;
        let score = Math.random();
        if (priority === 'unseen' && !seenKeys.has(gKey)) score += 10;
        if (priority === 'weak' && (mistakes[gKey] || skipped[gKey])) score += 10;
        const item = safeAssign({}, q, { _srcPaperId: p.id, _srcPaperTitle: p.title, _key: gKey, _prio: score });
        const ch = q.ch || 'General';
        if (!byChapter[ch]) byChapter[ch] = [];
        byChapter[ch].push(item); allPool.push(item);
      }));
      Object.values(byChapter).forEach(arr => arr.sort((a, b) => b._prio - a._prio));
      allPool.sort((a, b) => b._prio - a._prio);
      const weights = subj === 'Quants' ? WEIGHTS_P3 : WEIGHTS_P4;
      const picked = [], usedKeys = new Set();
      for (const [ch, pct] of Object.entries(weights)) {
        const quota = Math.max(1, Math.round((pct / 100) * targetN));
        let pickedInCh = 0;
        for (const item of (byChapter[ch] || [])) {
          if (picked.length >= targetN || pickedInCh >= quota) break;
          if (!usedKeys.has(item._key)) { usedKeys.add(item._key); picked.push(item); pickedInCh++; }
        }
      }
      for (const item of allPool) {
        if (picked.length >= targetN) break;
        if (!usedKeys.has(item._key)) { usedKeys.add(item._key); picked.push(item); }
      }
      if (!picked.length) return toast('Not enough questions available.');
      picked.sort(() => Math.random() - 0.5);
      const mockQs = picked.map((q, idx) => safeAssign({}, q, { _origId: q.id, id: idx + 1 }));
      closeModal();
      startSession({ paper: { id: `wmock-${subj.toLowerCase()}-${Date.now()}`, title: `Weighted ${subj} Mock (${mockQs.length} Qs)`, subject: subj === 'Quants' ? 'CA Foundation • Paper 3' : 'CA Foundation • Paper 4', positiveMarks: 1, negativeMarks: 0.25, glossary: {} }, questions: mockQs, mode, exercise: 'standard', durationSec: Math.round(mockQs.length * 1.2) * 60, isRevision: true });
    }

    /* ---------- UNIFIED HOME HUB (P2 + P3 + P4) ---------- */
    function renderHome(animateKpis = false, playStagger = animateKpis) {
      const shouldStagger = !!playStagger && FX.getMotionLevel() !== 'reduced';
      renderReadinessHero(shouldStagger);
      if (shouldStagger) {
        applyStaggerEl(document.getElementById('readiness-hero'), 0);
        const quickCard = document.querySelector('#view-home .quick-strip')?.closest?.('.card');
        if (quickCard) applyStaggerEl(quickCard, 4);
        document.querySelectorAll('#view-home .grid-5 .stat-card').forEach((tile, i) => applyStaggerEl(tile, i));
      }
      const homeView = document.getElementById('view-home');
      const kpiWrap = homeView?.querySelector?.('.grid-5');
      if (homeView && kpiWrap) applyScrollReveals(homeView, [kpiWrap]);
      const { needsLearn, dueReview, validMistakesCount, validSkippedCount } = getUrgentCounts();
      const mCount = validMistakesCount, sCount = validSkippedCount;
      const bCount = Object.keys(bookmarks).length;
      const lc = LawStudio.getCounts();
      const glNotesCount = Glossary.countNotes();
      const totalNotesCount = (lc.notedActs || 0) + (lc.notedSections || 0) + glNotesCount;
      const allPapersCount = papers.length + (lc.papers || 0);

      const setK = (id, v, opts) => {
        const el = document.getElementById(id); if (!el) return;
        if (el.dataset) el.dataset.countTarget = String(v);
        if (animateKpis) FX.animateNumber(el, v, opts);
        else { if (el._animRaf) { cancelAnimationFrame(el._animRaf); el._animRaf = null; } el.textContent = opts && opts.suffix ? `${v}${opts.suffix}` : v; }
      };
      setK('kpi-papers', allPapersCount);
      setK('kpi-attempts', attempts.length);
      setK('kpi-mistakes', needsLearn + dueReview + (lc.dueCount || 0));
      setK('kpi-bookmarks', bCount + (lc.starredSections || 0));
      setK('kpi-streak', streakData.count || 0, { suffix: 'd' });
      const rsEl = document.getElementById('readiness-score-val');
      if (rsEl && rsEl.dataset?.countTarget !== undefined && rsEl.dataset.countTarget !== '') {
        const rsVal = Number(rsEl.dataset.countTarget);
        if (Number.isFinite(rsVal)) {
          const dec = Number.isInteger(rsVal) ? 0 : 1;
          if (animateKpis) FX.animateNumber(rsEl, rsVal, { decimals: dec, duration: 600 });
          else { if (rsEl._animRaf) { cancelAnimationFrame(rsEl._animRaf); rsEl._animRaf = null; } rsEl.textContent = dec ? rsVal.toFixed(dec) : String(rsVal); }
        }
      }

      const subPapers = document.getElementById('kpi-papers-sub');
      if (subPapers) subPapers.textContent = `${lc.papers || 0} P2 · ${papers.length} P3/P4`;
      document.getElementById('kpi-skipped-sub').textContent = `${mCount} wrong · ${sCount} skip · ${lc.dueCount || 0} P2`;
      const nSub = document.getElementById('kpi-notes-sub');
      if (nSub) nSub.textContent = `${totalNotesCount} note${totalNotesCount === 1 ? '' : 's'} · ${lc.starredSections || 0} P2 ★`;
      document.getElementById('kpi-streak-sub').textContent = streakData.lastDate ? `Active ${streakData.lastDate}` : 'Start a session today';
      let bestPct = 0;
      if (attempts.length) {
        const best = attempts.reduce((acc, a) => (a.pct > acc.pct ? a : acc), attempts[0]);
        bestPct = Math.max(0, Math.min(100, best.pct));
        document.getElementById('kpi-best-sub').textContent = `Best: ${best.score}/${best.maxMarks} (${best.pct}%)`;
      } else document.getElementById('kpi-best-sub').textContent = 'Best: —';

      document.getElementById('spark-papers').style.width = `${Math.min(100, allPapersCount * 8)}%`;
      document.getElementById('spark-best').style.width = `${bestPct}%`;
      document.getElementById('spark-queue').style.width = `${Math.min(100, (mCount + sCount + (lc.dueCount || 0)) * 1.5)}%`;
      document.getElementById('spark-star').style.width = `${Math.min(100, (bCount + (lc.starredSections || 0)) * 5)}%`;
      document.getElementById('spark-streak').style.width = `${Math.min(100, (streakData.count || 0) * 14)}%`;

      const notesBtn = document.getElementById('home-btn-notes');
      if (notesBtn) notesBtn.textContent = `📝 My Notes${totalNotesCount ? ` (${totalNotesCount})` : ''}`;

      const resBanner = document.getElementById('resume-banner');
      if (savedSession) {
        const ansLen = Object.keys(savedSession.answers || {}).length;
        const totLen = (savedSession.qIds || []).length || 1;
        const pctDone = Math.max(0, Math.min(100, Math.round((ansLen / totLen) * 100)));
        document.getElementById('resume-details').textContent = `${savedSession.paperTitle} · ${savedSession.exercise === 'learn' ? 'Learn Mode' : (savedSession.mode === 'exam' ? 'Exam' : 'Practice')} · ${Math.min(ansLen, totLen)}/${totLen} done (${pctDone}%)${savedSession.elapsedSec ? ` · ${fmtHMS(savedSession.elapsedSec)}` : ''}`;
        document.getElementById('resume-progress-fill').style.width = `${pctDone}%`;
        resBanner.classList.remove('hidden');
      } else resBanner.classList.add('hidden');

      // Unified 3-Subject Hub Cards
      const gridEl = document.getElementById('home-subject-grid');
      if (gridEl) {
        const p3Papers = papers.filter(p => inferSubjectBucket(p) === 'Quants');
        const p4Papers = papers.filter(p => inferSubjectBucket(p) === 'Economics');
        const p3Qs = p3Papers.reduce((s, p) => s + (p.questions || []).length, 0);
        const p4Qs = p4Papers.reduce((s, p) => s + (p.questions || []).length, 0);
        const lawMastPct = lc.total ? Math.round((lc.mastered / lc.total) * 100) : 0;
        const p3Est = computeProjectedScore('Quants');
        const p4Est = computeProjectedScore('Economics');
        const glCount = Glossary.getCounts().econ || 0;
        const subjStaggerCls = shouldStagger ? ' stagger-in' : '';

        gridEl.innerHTML = `
          <div class="home-subj-card${subjStaggerCls}" style="--stagger-i:1;--card-accent:var(--purple);">
            <div class="flex-between">
              <span class="pill pill-purple">Paper 2 · Descriptive</span>
              <span class="muted" style="font-size:11.6px;">${lc.dueCount ? `${lc.dueCount} due` : `${lc.starredSections || 0} ★ secs`}</span>
            </div>
            <h3>Business Laws</h3>
            <div class="muted" style="font-size:12.2px;">${lc.papers || 0} PYQs · ${lc.total} Qs · ${lawMastPct}% mastered</div>
            <div class="paper-progress-bar"><div class="paper-progress-fill" style="width:${lawMastPct}%;background:var(--purple);"></div></div>
            <div class="flex home-subj-actions mt-2">
              <button type="button" class="btn btn-sm btn-primary" onclick="App.nav('law')">Open P2</button>
              <button type="button" class="btn btn-sm btn-purple" onclick="App.openActFlashcards('ALL', 'sec2law')">⚡ Cards</button>
              <button type="button" class="btn btn-sm btn-ghost" onclick="LawStudio.openActSections('ALL')">⚖ Secs</button>
            </div>
          </div>

          <div class="home-subj-card${subjStaggerCls}" style="--stagger-i:2;--card-accent:var(--accent);">
            <div class="flex-between">
              <span class="pill pill-blue">Paper 3 · MCQ</span>
              <span class="muted" style="font-size:11.6px;">${p3Est.coveredWeight ? `Est ${p3Est.extrapolated}%` : 'Ready'}</span>
            </div>
            <h3>Quantitative Aptitude</h3>
            <div class="muted" style="font-size:12.2px;">${p3Papers.length} paper${p3Papers.length === 1 ? '' : 's'} · ${p3Qs} Qs · 30 formulas</div>
            <div class="paper-progress-bar"><div class="paper-progress-fill" style="width:${p3Est.coveredWeight ? Math.max(0, Math.min(100, p3Est.extrapolated)) : 0}%;background:var(--accent);"></div></div>
            <div class="flex home-subj-actions mt-2">
              <button type="button" class="btn btn-sm btn-primary" onclick="App.openPapersFiltered('Quants')">P3 Papers</button>
              <button type="button" class="btn btn-sm btn-ghost" onclick="App.openFormulaQuizModal(10)">📐 Formulas</button>
              <button type="button" class="btn btn-sm btn-ghost" onclick="App.openRoadmapModal('Quants')">ROI</button>
            </div>
          </div>

          <div class="home-subj-card${subjStaggerCls}" style="--stagger-i:3;--card-accent:var(--green);">
            <div class="flex-between">
              <span class="pill pill-green">Paper 4 · MCQ</span>
              <span class="muted" style="font-size:11.6px;">${p4Est.coveredWeight ? `Est ${p4Est.extrapolated}%` : `${glNotesCount} noted`}</span>
            </div>
            <h3>Business Economics</h3>
            <div class="muted" style="font-size:12.2px;">${p4Papers.length} paper${p4Papers.length === 1 ? '' : 's'} · ${p4Qs} Qs · ${glCount} terms</div>
            <div class="paper-progress-bar"><div class="paper-progress-fill" style="width:${p4Est.coveredWeight ? Math.max(0, Math.min(100, p4Est.extrapolated)) : 0}%;background:var(--green);"></div></div>
            <div class="flex home-subj-actions mt-2">
              <button type="button" class="btn btn-sm btn-primary" onclick="App.openPapersFiltered('Economics')">P4 Papers</button>
              <button type="button" class="btn btn-sm btn-amber" onclick="App.openEconOptionQuiz()">🎲 Quiz</button>
              <button type="button" class="btn btn-sm btn-ghost" onclick="App.openRefPanel('econ')">Glossary</button>
            </div>
          </div>`;
      }
    }

    function openPapersFiltered(subj = 'ALL') {
      if (run && run.mode === 'exam') { toast('Disabled during CBT Exam Mode. Use Pause or Submit.'); return; }
      const sel = document.getElementById('lib-filter-subj');
      if (sel) sel.value = subj;
      if (currentView === 'papers') renderPapersView(true);
      else nav('papers');
    }

    /* ---------- DEDICATED PAPER 3 & 4 MCQ LIBRARY ---------- */
    function renderPapersView(playStagger = false) {
      const qSearch = (document.getElementById('lib-search')?.value || '').trim().toLowerCase();
      const subjFilter = document.getElementById('lib-filter-subj')?.value || 'ALL';
      const typeFilter = document.getElementById('lib-filter-type')?.value || 'ALL';
      const filterKey = `${subjFilter}|${typeFilter}`;
      const filterChanged = !!(lastPapersFilterKey && lastPapersFilterKey !== filterKey);
      lastPapersFilterKey = filterKey;
      const shouldStagger = !!playStagger && FX.getMotionLevel() !== 'reduced';
      const filtered = papers.filter(p => {
        if (subjFilter !== 'ALL' && inferSubjectBucket(p) !== subjFilter) return false;
        if (typeFilter !== 'ALL' && inferPaperType(p) !== String(typeFilter).toUpperCase()) return false;
        if (qSearch && !`${p.title ?? ''} ${p.subject ?? ''} ${p.examMonth ?? ''} ${p.examYear ?? ''} ${p.paperType ?? ''}`.toLowerCase().includes(qSearch)) return false;
        return true;
      });
      const listEl = document.getElementById('papers-list');
      if (!listEl) return;
      if (!filtered.length) {
        listEl.innerHTML = '<div class="card muted" style="grid-column:1/-1;">No papers match your filter. Clear filters or import in <strong>Paper Studio</strong>.</div>';
        if (filterChanged && !shouldStagger) FX.triggerClassAnim?.(listEl, 'filter-settle', 250);
        return;
      }
      listEl.innerHTML = filtered.map((p, idx) => {
        const qCount = p.questions.length;
        const tblCount = p.questions.filter(q => q.table || (q.tables && q.tables.length)).length;
        const svgCount = p.questions.filter(q => q.svg || q.explanationSvg).length;
        const flagCount = p.questions.filter(q => extractKeyCheck(q)).length;
        const chCount = new Set(p.questions.map(q => q.ch || 'General')).size;
        const pAttempts = attempts.filter(a => a.paperId === p.id);
        const lastAttempt = pAttempts[0] || null;
        const bestAttempt = pAttempts.length > 1 ? pAttempts.reduce((acc, a) => (Number(a.pct || 0) > Number(acc.pct || 0) ? a : acc), pAttempts[0]) : null;
        const rawLastPct = lastAttempt ? Number(lastAttempt.pct || 0) : 0;
        const lastPctBar = Math.max(0, Math.min(100, rawLastPct));
        const barCol = rawLastPct >= 70 ? 'var(--green)' : rawLastPct >= 40 ? 'var(--amber)' : 'var(--red)';
        const weakCh = lastAttempt && Array.isArray(lastAttempt.chapterStats)
          ? lastAttempt.chapterStats.filter(c => c.total > 0 && (c.correct / c.total) < 0.6).sort((a, b) => (a.correct / a.total) - (b.correct / b.total))[0] : null;
        const examBadge = getExamBadgeText(p), pType = inferPaperType(p), bucket = inferSubjectBucket(p);
        const accentColor = bucket === 'Quants' ? 'var(--purple)' : pType === 'MTP' || pType === 'RTP' ? 'var(--amber)' : 'var(--accent)';
        const staggerCls = (shouldStagger && idx < 6) ? ' stagger-in' : '';
        return `<div class="paper-card${staggerCls}" style="--stagger-i:${Math.min(idx, 5)};--card-accent:${accentColor};">
          <div class="flex-between">
            <div class="flex" style="gap:5px;">
              <span class="pill ${p.builtIn ? 'pill-blue' : 'pill-purple'}">${p.builtIn ? 'Built-In' : (p.cloudFile ? '☁ Synced' : 'Local')}</span>
              <span class="pill ${pType === 'PYQ' ? 'pill-green' : 'pill-amber'}">${escHtml(pType)}</span>
              ${examBadge ? `<span class="pill">📅 ${escHtml(examBadge)}</span>` : ''}
            </div>
            <span class="muted" style="font-size:12px;">${escHtml(bucket === 'Quants' ? 'Paper 3' : bucket === 'Economics' ? 'Paper 4' : p.subject || '')}</span>
          </div>
          <div>
            <h3 style="margin:0 0 6px 0;font-size:15.2px;letter-spacing:-0.015em;">${escHtml(p.title)}</h3>
            <div class="paper-meta">
              <span class="pill">${qCount} Qs</span>
              <span class="pill">${p.durationMinutes || 120}m</span>
              <span class="pill">${chCount} Ch</span>
              ${tblCount ? `<span class="pill pill-green">${tblCount} Tbl</span>` : ''}
              ${svgCount ? `<span class="pill pill-amber">${svgCount} SVG</span>` : ''}
              ${flagCount ? `<span class="pill pill-red">⚠ ${flagCount} Flag</span>` : ''}
              ${weakCh ? `<button type="button" class="pill pill-red" style="cursor:pointer;" data-ch="${escHtml(weakCh.ch)}" onclick="App.drillChapter(this.dataset.ch)">Focus: ${escHtml(weakCh.ch.split(':')[0])} →</button>` : ''}
            </div>
          </div>
          <div class="muted" style="font-size:12.2px;">
            ${lastAttempt ? `Last: <strong style="color:var(--text-0);">${lastAttempt.score}/${lastAttempt.maxMarks}</strong> (${rawLastPct.toFixed(1)}%)${bestAttempt ? ` · Best: <strong style="color:var(--green);">${Number(bestAttempt.pct || 0).toFixed(1)}%</strong>` : ''}<div class="paper-progress-bar"><div class="paper-progress-fill" style="width:${lastPctBar}%;background:${barCol};"></div></div>` : 'Ready — +1 / −0.25 ICAI marking'}
          </div>
          <div class="flex" style="margin-top:auto;padding-top:4px;">
            <button class="btn btn-primary" style="flex:1;" data-paper-id="${escHtml(p.id)}" onclick="App.openLaunchModal(this.dataset.paperId, 'practice')">Practice</button>
            <button class="btn btn-exam" style="flex:1;" data-paper-id="${escHtml(p.id)}" onclick="App.openLaunchModal(this.dataset.paperId, 'exam')">CBT Exam</button>
            ${!p.builtIn ? `<button class="btn btn-danger-ghost btn-sm" data-paper-id="${escHtml(p.id)}" onclick="App.deleteCustomPaper(this.dataset.paperId)" title="Delete paper" aria-label="Delete paper">🗑</button>` : ''}
          </div>
        </div>`;
      }).join('');
      if (filterChanged && !shouldStagger) FX.triggerClassAnim?.(listEl, 'filter-settle', 250);
    }

    /* ---------- UNIFIED MY NOTES HUB (P2 Acts + P2 Sections + Econ Glossary) ---------- */
    function setNotesFilter(f) {
      const next = f || 'ALL';
      const changed = next !== notesFilter;
      notesFilter = next;
      renderNotesHub();
      if (changed) FX.triggerClassAnim?.(document.getElementById('notes-list-container'), 'filter-settle', 250);
    }

    function renderNotesHub() {
      const root = document.getElementById('view-notes');
      if (!root) return;
      if (!document.getElementById('notes-search-input') || !document.getElementById('notes-list-container')) {
        root.innerHTML = `
          <div class="flex-between mb-3">
            <div>
              <h2 style="margin:0;font-size:20px;letter-spacing:-0.02em;">My Personal Notes</h2>
              <div class="muted" style="font-size:13px;">All your exam notes across Paper 2 Acts, Sections &amp; Economics Glossary — synced across devices.</div>
            </div>
            <div class="flex">
              <button type="button" id="notes-btn-copy-all" class="btn btn-sm btn-ghost" onclick="App.copyAllNotesMarkdown(this)">📋 Copy All</button>
              <button type="button" id="notes-btn-drill-secs" class="btn btn-sm btn-purple" onclick="App.openActFlashcards('NOTED', 'sec2law')">⚡ Drill Noted Secs</button>
            </div>
          </div>

          <div class="card mb-3" style="padding:11px 13px;">
            <div class="filter-toolbar">
              <div class="filter-inputs" style="flex:1 1 240px;">
                <input type="text" id="notes-search-input" placeholder="Search all notes (/)..." oninput="App.renderNotesHub()" />
              </div>
              <div class="filter-actions" id="notes-filter-bar">
                <button type="button" data-nf="ALL" class="btn btn-sm btn-primary" onclick="App.setNotesFilter('ALL')">All (0)</button>
                <button type="button" data-nf="ACTS" class="btn btn-sm btn-ghost" onclick="App.setNotesFilter('ACTS')">Acts (0)</button>
                <button type="button" data-nf="SECTIONS" class="btn btn-sm btn-ghost" onclick="App.setNotesFilter('SECTIONS')">Sections (0)</button>
                <button type="button" data-nf="GLOSSARY" class="btn btn-sm btn-ghost" onclick="App.setNotesFilter('GLOSSARY')">Glossary (0)</button>
              </div>
            </div>
          </div>

          <div id="notes-list-container"></div>
        `;
      }

      const searchEl = document.getElementById('notes-search-input');
      const listEl = document.getElementById('notes-list-container');
      if (!listEl) return;
      const rawQ = searchEl ? searchEl.value : '';
      const qLow = rawQ.trim().toLowerCase();
      const lawNotes = LawStudio.getAllNotes();
      const glNotes = Glossary.getAllNotes();
      const actNotes = lawNotes.actNotes.filter(x => !qLow || `${x.act} ${x.shortAct} ${x.note}`.toLowerCase().includes(qLow));
      const secNotes = lawNotes.sectionNotes.filter(x => !qLow || `${x.act} ${x.shortAct} ${x.badge} ${x.desc} ${x.note}`.toLowerCase().includes(qLow));
      const econNotes = glNotes.filter(x => !qLow || `${x.term} ${x.ch} ${x.def} ${x.note}`.toLowerCase().includes(qLow));
      const totalAll = lawNotes.actNotes.length + lawNotes.sectionNotes.length + glNotes.length;

      const copyBtn = document.getElementById('notes-btn-copy-all');
      if (copyBtn) copyBtn.disabled = !totalAll;
      const drillBtn = document.getElementById('notes-btn-drill-secs');
      if (drillBtn) drillBtn.disabled = !lawNotes.sectionNotes.length;

      const filterBar = document.getElementById('notes-filter-bar');
      if (filterBar) {
        const meta = {
          ALL: { label: `All (${totalAll})`, activeCls: 'btn-primary' },
          ACTS: { label: `Acts (${lawNotes.actNotes.length})`, activeCls: 'btn-purple' },
          SECTIONS: { label: `Sections (${lawNotes.sectionNotes.length})`, activeCls: 'btn-purple' },
          GLOSSARY: { label: `Glossary (${glNotes.length})`, activeCls: 'btn-success' }
        };
        filterBar.querySelectorAll('button[data-nf]').forEach(btn => {
          const k = btn.dataset.nf;
          if (!meta[k]) return;
          btn.textContent = meta[k].label;
          btn.className = `btn btn-sm ${notesFilter === k ? meta[k].activeCls : 'btn-ghost'}`;
        });
        syncAllSlidePills(false);
      }

      const showActs = (notesFilter === 'ALL' || notesFilter === 'ACTS') && actNotes.length;
      const showSecs = (notesFilter === 'ALL' || notesFilter === 'SECTIONS') && secNotes.length;
      const showGloss = (notesFilter === 'ALL' || notesFilter === 'GLOSSARY') && econNotes.length;

      listEl.innerHTML = !totalAll ? `<div class="card" style="text-align:center;padding:34px 18px;">
          <div style="font-size:34px;margin-bottom:8px;">📝</div>
          <h3 style="margin:0 0 6px 0;">No personal notes yet</h3>
          <p class="muted" style="margin:0 0 14px 0;font-size:13.2px;">Tap <strong>📝</strong> on any Paper 2 Act tab, Section card, or Economics Glossary term to jot down memory hooks, exam traps &amp; examples.</p>
          <div class="flex" style="justify-content:center;">
            <button type="button" class="btn btn-sm btn-purple" onclick="LawStudio.openActSections('ALL')">Open Law Sections</button>
            <button type="button" class="btn btn-sm btn-primary" onclick="App.openRefPanel('econ')">Open Econ Glossary</button>
          </div>
        </div>` : (!showActs && !showSecs && !showGloss ? `<div class="card muted" style="text-align:center;padding:24px;">No notes match this search/filter.</div>` : `
          ${showActs ? `<div class="notes-section-head"><span>⚖ Paper 2 — Act Notes (${actNotes.length})</span></div>
          <div class="gloss-grid mb-3">${actNotes.map(n => `
            <div class="gloss-card is-noted" style="--gloss-accent:var(--purple);">
              <div class="flex-between">
                <strong style="font-size:14.4px;">${escHtml(n.shortAct)}</strong>
                <div class="flex" style="gap:5px;">
                  <button type="button" class="btn btn-sm btn-ghost" style="min-height:27px;padding:2px 8px;" data-act="${escHtml(n.act)}" onclick="LawStudio.openActNoteBtn(this)">Edit</button>
                  <button type="button" class="btn btn-sm btn-ghost" style="min-height:27px;padding:2px 8px;" data-act="${escHtml(n.act)}" onclick="LawStudio.openActSections(this.dataset.act)">Open</button>
                </div>
              </div>
              <div class="gloss-def-text" style="white-space:pre-line;color:var(--text-0);">${escHtml(n.note)}</div>
            </div>`).join('')}</div>` : ''}

          ${showSecs ? `<div class="notes-section-head"><span>📌 Paper 2 — Section Notes (${secNotes.length})</span></div>
          <div class="gloss-grid mb-3">${secNotes.map(n => `
            <div class="gloss-card is-noted" style="--gloss-accent:var(--accent);">
              <div class="flex-between">
                <div class="flex" style="gap:6px;"><span class="pill pill-purple" style="font-weight:800;">${escHtml(n.badge)}</span><span class="muted" style="font-size:11.6px;">${escHtml(n.shortAct)}</span></div>
                <button type="button" class="btn btn-sm btn-ghost" style="min-height:27px;padding:2px 8px;" data-act="${escHtml(n.act)}" data-sec="${escHtml(n.sec)}" onclick="LawStudio.openSectionNoteBtn(this)">Edit</button>
              </div>
              <div class="muted" style="font-size:12px;line-height:1.45;">${escHtml(n.desc.slice(0, 140))}${n.desc.length > 140 ? '…' : ''}</div>
              <div class="note-snippet" style="cursor:default;">📝 ${escHtml(n.note)}</div>
            </div>`).join('')}</div>` : ''}

          ${showGloss ? `<div class="notes-section-head"><span>📖 Economics Glossary Notes (${econNotes.length})</span></div>
          <div class="gloss-grid mb-3">${econNotes.map(n => `
            <div class="gloss-card is-noted" style="--gloss-accent:var(--green);">
              <div class="flex-between">
                <div><strong style="font-size:14.4px;">${escHtml(n.term)}</strong> <span class="pill" style="font-size:10px;padding:1px 6px;">${escHtml(n.ch)}</span></div>
                <button type="button" class="btn btn-sm btn-ghost" style="min-height:27px;padding:2px 8px;" data-term="${escHtml(n.term)}" onclick="App.openGlossaryNoteModal(this.dataset.term)">Edit</button>
              </div>
              ${n.def ? `<div class="muted" style="font-size:12px;line-height:1.45;">${escHtml(n.def.slice(0, 140))}${n.def.length > 140 ? '…' : ''}</div>` : ''}
              <div class="note-snippet" style="cursor:default;">📝 ${escHtml(n.note)}</div>
            </div>`).join('')}</div>` : ''}
        `);
    }

    function copyAllNotesMarkdown(btnEl) {
      const ln = LawStudio.getAllNotes();
      const gn = Glossary.getAllNotes();
      const indentMd = s => String(s || '').replace(/\r?\n/g, '\n  ');
      const lines = ['# ICAI Foundation — My Personal Notes', ''];
      if (ln.actNotes.length) {
        lines.push('## Paper 2 — Act Notes');
        ln.actNotes.forEach(n => lines.push(`- **${n.act}:** ${indentMd(n.note)}`));
        lines.push('');
      }
      if (ln.sectionNotes.length) {
        lines.push('## Paper 2 — Section Notes');
        ln.sectionNotes.forEach(n => lines.push(`- **${n.badge} (${n.shortAct}):** ${indentMd(n.note)}`));
        lines.push('');
      }
      if (gn.length) {
        lines.push('## Economics Glossary Notes');
        gn.forEach(n => lines.push(`- **${n.term} (${n.ch}):** ${indentMd(n.note)}`));
      }
      const txt = lines.join('\n');
      const targetBtn = btnEl || document.getElementById('notes-btn-copy-all');
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(() => {
          morphBtnLabel(targetBtn, '✓ Copied', 1300);
          toast('📋 Copied all personal notes!');
        }, () => toast('Clipboard unavailable.'));
      } else {
        openModal('📋 Copy Notes', `<textarea rows="12" style="width:100%;">${escHtml(txt)}</textarea>`);
      }
    }

    async function deleteCustomPaper(paperId) {
      const p = papers.find(x => x.id === paperId); if (!p || p.builtIn) return;
      const isCloudPaper = !!p.cloudFile;
      const canCloud = !!(cloudConfig && cloudConfig.owner && cloudConfig.repo && cloudConfig.token && isCloudPaper);
      if (!confirm(`Delete "${p.title}" from your local library?`)) return;
      let deletedCloud = false, cloudErr = '';
      if (canCloud && confirm(`Also delete "${p.title}" from your Cloud repo?\n\nOK = delete locally AND from GitHub\nCancel = delete locally only`)) {
        try {
          await CloudSync.deletePaperFromCloud(cloudConfig, p);
          deletedCloud = true;
        } catch (err) {
          cloudErr = err.message || 'Cloud error';
        }
      }
      await StorageDB.del('papers', paperId);
      if (savedSession && savedSession.paperId === paperId) {
        await StorageDB.del('sessions', 'active');
        savedSession = null;
      }
      const shouldTombstoneProgress = !isCloudPaper || deletedCloud;
      if (shouldTombstoneProgress) {
        const prefix = `${paperId}::`;
        for (const [store, map] of [['mistakes', mistakes], ['skipped', skipped], ['bookmarks', bookmarks], ['notes', notes], ['overrides', overrides]]) {
          for (const [k, item] of Object.entries(map)) {
            if ((item && item.paperId === paperId) || String(k).startsWith(prefix)) {
              await writeTombstone(store, k, { paperId, qId: item?.qId });
            }
          }
        }
      }
      await reloadState(); renderPapersView(); renderHome(false);
      if (shouldTombstoneProgress) maybeAutoSync();
      if (deletedCloud) toast('Deleted locally & from GitHub!');
      else if (cloudErr) toast(`Deleted locally (Cloud delete failed: ${cloudErr}; progress kept safe).`);
      else if (isCloudPaper) toast('Paper removed locally (progress kept for cloud sync).');
      else toast('Paper removed locally.');
    }

    /* ---------- QUICK EDITOR & KEY CHECK ---------- */
    function normSortedKey(arr) { return [...normalizeAnswers(arr)].sort().join(','); }
    function getKeyCheckBannerState(q, kc) {
      const activeArr = [...new Set(normalizeAnswers(q?.correctAnswer))];
      const aiArr = [...new Set(normalizeAnswers(kc?.aiSuggestedKey))];
      const dualIncludesAi = activeArr.length > 1 && aiArr.length === 1 && activeArr.includes(aiArr[0]);
      const isUsingAi = aiArr.length > 0 && normSortedKey(activeArr) === normSortedKey(aiArr);
      return { activeArr, aiArr, dualIncludesAi, isUsingAi };
    }
    async function toggleKeyCheckSwitch(paperId, qId) {
      const p = papers.find(x => x.id === paperId); if (!p) return;
      const q = p.questions.find(x => String(x.id) === String(qId)); if (!q) return;
      const kc = extractKeyCheck(q);
      if (!kc || !kc.aiSuggestedKey.length) { openQuickEditor(paperId, qId); return; }
      const activeArr = [...new Set(normalizeAnswers(q.correctAnswer))];
      const origArr = Array.isArray(q._origCorrectAnswer) ? [...new Set(normalizeAnswers(q._origCorrectAnswer))] : [];
      const officialArr = origArr.length > 1 ? origArr : (kc.officialKey.length ? [...new Set(normalizeAnswers(kc.officialKey))] : origArr);
      const aiArr = [...new Set(normalizeAnswers(kc.aiSuggestedKey))];
      if (activeArr.length > 1 && aiArr.length === 1 && activeArr.includes(aiArr[0])) {
        toast(`Both keys (${activeArr.join('/')}) are already accepted — use Edit to change.`);
        return;
      }
      const useOfficial = normSortedKey(activeArr) === normSortedKey(aiArr)
        && normSortedKey(activeArr) !== normSortedKey(officialArr);
      const nextAns = useOfficial
        ? (officialArr.length > 1 ? officialArr : officialArr[0])
        : (aiArr.length > 1 ? aiArr : aiArr[0]);
      const cleanQId = normOverrideQId(qId);
      const key = `${paperId}::${cleanQId}`;
      const ov = safeAssign({}, overrides[key] || { key, paperId, qId: cleanQId }, { qId: cleanQId, correctAnswer: nextAns, updatedAt: new Date().toISOString() });
      await StorageDB.put('overrides', ov);
      await reloadState();
      await syncActiveRunAndReportAfterEdit(paperId, qId);
      maybeAutoSync();
      toast(useOfficial ? `Switched to Official Key (${normalizeAnswers(nextAns).join('/')})` : `Switched to AI Key (${normalizeAnswers(nextAns).join('/')})`);
    }

    function openQuickEditorCurrent() {
      if (!run) return;
      const q = run.questions[run.idx];
      openQuickEditor(q._srcPaperId || run.paperId, q._origId !== undefined ? q._origId : q.id);
    }

    function openQuickEditor(paperId, qId) {
      const p = papers.find(x => x.id === paperId); if (!p) return toast('Source paper not found.');
      const q = p.questions.find(x => String(x.id) === String(qId)); if (!q) return toast('Question not found.');
      const key = `${paperId}::${qId}`, hasOv = !!overrides[key], kc = extractKeyCheck(q);
      const chList = inferSubjectBucket(p) === 'Quants' ? CHAPTERS_P3 : CHAPTERS_P4;
      const curAns = normalizeAnswers(q.correctAnswer).join(', ');
      const svgPlacement = q.svg ? 'stem' : (q.explanationSvg ? 'explanation' : 'none');
      const canPushCloud = !!(!p.builtIn && cloudConfig && cloudConfig.owner && cloudConfig.repo && cloudConfig.token);
      openModal(`✏️ Quick-Edit Q${q.id}`, `
        <div class="muted mb-2" style="font-size:12.5px;">Editing <strong>${escHtml(p.title)}</strong> · Q${escHtml(q.id)} ${hasOv ? '<span class="pill pill-amber">Override Active</span>' : ''}</div>
        ${kc ? `<div class="key-switch-banner"><div style="flex:1;"><strong>AI Key Flag:</strong> Official (${escHtml(kc.officialKey.join('/'))}) vs AI (${escHtml(kc.aiSuggestedKey.join('/') || '?')}) — ${escHtml(kc.reason)}</div>${kc.aiSuggestedKey.length ? `<button type="button" class="btn btn-sm btn-amber" data-ai-key="${escHtml(kc.aiSuggestedKey.join(', '))}" onclick="document.getElementById('qe-ans').value=this.dataset.aiKey">Apply AI Key</button>` : ''}</div>` : ''}
        <div class="grid-2 mb-2">
          <div><label class="field-label">Correct Answer (A–D or C, D)</label><input type="text" id="qe-ans" value="${escHtml(curAns)}" /></div>
          <div><label class="field-label">Chapter</label><select id="qe-ch">${[...new Set([q.ch || 'General', ...chList])].map(c => `<option value="${escHtml(c)}" ${c === q.ch ? 'selected' : ''}>${escHtml(c)}</option>`).join('')}</select></div>
        </div>
        <div class="mb-2"><label class="field-label">Question Stem</label><textarea id="qe-text" rows="3">${escHtml(q.text)}</textarea></div>
        <div class="grid-2 mb-2">
          <div><label class="field-label">Option A</label><input type="text" id="qe-optA" value="${escHtml(q.options.A ?? '')}" /></div>
          <div><label class="field-label">Option B</label><input type="text" id="qe-optB" value="${escHtml(q.options.B ?? '')}" /></div>
          <div><label class="field-label">Option C</label><input type="text" id="qe-optC" value="${escHtml(q.options.C ?? '')}" /></div>
          <div><label class="field-label">Option D</label><input type="text" id="qe-optD" value="${escHtml(q.options.D ?? '')}" /></div>
        </div>
        <div class="mb-2"><label class="field-label">Explanation</label><textarea id="qe-exp" rows="3">${escHtml(q.explanation || '')}</textarea></div>
        ${svgPlacement !== 'none' ? `<div class="surface-row mb-3"><label class="field-label">SVG Placement</label><select id="qe-svg-place"><option value="stem" ${svgPlacement === 'stem' ? 'selected' : ''}>In Question Stem</option><option value="explanation" ${svgPlacement === 'explanation' ? 'selected' : ''}>In Explanation Only</option></select></div>` : ''}
        <div class="flex-between mt-3">
          <div>${hasOv ? `<button type="button" class="btn btn-sm btn-danger-ghost" data-paper-id="${escHtml(paperId)}" data-q-id="${escHtml(qId)}" onclick="App.resetQuestionOverride(this.dataset.paperId, this.dataset.qId)">Reset</button>` : ''}</div>
          <div class="flex">
            <button type="button" class="btn btn-ghost" onclick="App.closeModal()">Cancel</button>
            <button type="button" class="btn btn-primary" data-paper-id="${escHtml(paperId)}" data-q-id="${escHtml(qId)}" onclick="App.saveQuickEdit(this.dataset.paperId, this.dataset.qId, false)">Save</button>
            ${canPushCloud ? `<button type="button" class="btn btn-success" data-paper-id="${escHtml(paperId)}" data-q-id="${escHtml(qId)}" onclick="App.saveQuickEdit(this.dataset.paperId, this.dataset.qId, true)">Save &amp; Push</button>` : ''}
          </div>
        </div>`);
    }

    async function saveQuickEdit(paperId, qId, pushCloud = false) {
      const ansList = [...new Set(normalizeAnswers(document.getElementById('qe-ans').value))];
      if (!ansList.length) return toast('Enter a valid answer letter (A–D).');
      const svgSel = document.getElementById('qe-svg-place');
      const cleanQId = normOverrideQId(qId);
      const key = `${paperId}::${cleanQId}`;
      const prevOv = overrides[key];
      const ov = {
        key, paperId, qId: cleanQId, correctAnswer: ansList.length > 1 ? ansList : ansList[0],
        ch: document.getElementById('qe-ch').value, text: document.getElementById('qe-text').value.trim(),
        options: { A: document.getElementById('qe-optA').value, B: document.getElementById('qe-optB').value, C: document.getElementById('qe-optC').value, D: document.getElementById('qe-optD').value },
        explanation: document.getElementById('qe-exp').value.trim(),
        ...(prevOv && prevOv.hint !== undefined ? { hint: prevOv.hint } : {}),
        ...(svgSel ? { svgPlacement: svgSel.value } : {}), updatedAt: new Date().toISOString()
      };
      await StorageDB.put('overrides', ov);
      await reloadState();
      if (pushCloud) {
        const up = papers.find(x => x.id === paperId);
        if (up && !up.builtIn && cloudConfig && cloudConfig.owner && cloudConfig.repo && cloudConfig.token) {
          try {
            const rawPaper = await StorageDB.get('papers', paperId);
            const cleanQuestions = (up.questions || []).map(qq => {
              const c = safeAssign({}, qq);
              delete c._origCorrectAnswer;
              delete c._overridden;
              return c;
            });
            const pushCopy = safeAssign({}, rawPaper || up, { questions: cleanQuestions });
            const manifestRes = await CloudSync.pushPapersAndUpdateManifest(cloudConfig, [pushCopy]);
            if (rawPaper) {
              rawPaper.questions = cleanQuestions;
              if (pushCopy.cloudFile) rawPaper.cloudFile = pushCopy.cloudFile;
              const pushedEntry = manifestRes && Array.isArray(manifestRes.papers)
                ? manifestRes.papers.find(x => x && x.id === paperId)
                : null;
              const resCloudTs = manifestRes && manifestRes.cloudUpdatedAt;
              const mappedCloudTs = (resCloudTs && typeof resCloudTs === 'object')
                ? resCloudTs[paperId]
                : (typeof resCloudTs === 'string' ? resCloudTs : '');
              rawPaper.cloudUpdatedAt = mappedCloudTs
                || (manifestRes && manifestRes.cloudUpdatedAtMap && manifestRes.cloudUpdatedAtMap[paperId])
                || (pushedEntry && pushedEntry.updatedAt)
                || pushCopy.cloudUpdatedAt
                || new Date().toISOString();
              await StorageDB.put('papers', rawPaper);
              await reloadState();
            }
            maybeAutoSync();
            toast('☁ Saved & pushed!');
          } catch (err) { toast(`Saved locally (${err.message})`); maybeAutoSync(); }
        } else { toast('Question updated!'); maybeAutoSync(); }
      } else { toast('Question updated!'); maybeAutoSync(); }
      closeModal();
      await syncActiveRunAndReportAfterEdit(paperId, qId);
    }

    async function resetQuestionOverride(paperId, qId) {
      const cleanQId = normOverrideQId(qId);
      await writeTombstone('overrides', `${paperId}::${cleanQId}`, { paperId, qId: cleanQId });
      await reloadState(); closeModal(); await syncActiveRunAndReportAfterEdit(paperId, qId);
      maybeAutoSync();
      toast('Reverted to original PDF data.');
    }

    async function syncActiveRunAndReportAfterEdit(paperId, qId) {
      const p = papers.find(x => x.id === paperId);
      const updatedQ = p && p.questions.find(x => String(x.id) === String(qId));
      const cleanQId = normOverrideQId(qId);
      const gKey = `${paperId}::${cleanQId}`;
      const nowIso = new Date().toISOString();
      const reconciledKeys = new Set();
      let leitnerChanged = false;
      const reconcileKeyCorrectness = async (isNowRight, paperTitle) => {
        if (reconciledKeys.has(gKey)) return;
        reconciledKeys.add(gKey);
        if (isNowRight) {
          if (mistakes[gKey]) {
            delete mistakes[gKey];
            await writeTombstone('mistakes', gKey, { paperId, qId: cleanQId, lastMissed: nowIso });
            leitnerChanged = true;
          }
          if (skipped[gKey]) {
            delete skipped[gKey];
            await writeTombstone('skipped', gKey, { paperId, qId: cleanQId, lastSkipped: nowIso });
            leitnerChanged = true;
          }
        } else {
          if (skipped[gKey]) {
            delete skipped[gKey];
            await writeTombstone('skipped', gKey, { paperId, qId: cleanQId, lastSkipped: nowIso });
            leitnerChanged = true;
          }
          const prev = mistakes[gKey];
          const sm = SM2.computeNext(prev, false);
          const entry = safeAssign({
            key: gKey, paperId, paperTitle: paperTitle || p?.title || '',
            qId: cleanQId, ch: updatedQ.ch || 'General',
            misses: (prev ? (prev.misses || 0) : 0) + 1, streak: 0,
            cause: prev ? (prev.cause || '') : '', lastMissed: nowIso, updatedAt: nowIso
          }, sm);
          mistakes[gKey] = entry;
          await StorageDB.put('mistakes', entry);
          leitnerChanged = true;
        }
      };

      let rerenderRun = false;
      if (run && updatedQ) {
        const rightSet = new Set(normalizeAnswers(updatedQ.correctAnswer));
        const nextQs = [];
        for (const q of run.questions) {
          if ((q._srcPaperId || run.paperId) === paperId && String(q._origId !== undefined ? q._origId : q.id) === String(qId)) {
            if (run.mode !== 'exam' && run.exercise !== 'learn' && run.answers[q.id]) {
              const wasRight = isAnswerCorrect(q, run.answers[q.id]);
              const isNowRight = isAnswerCorrect(updatedQ, run.answers[q.id]);
              if (wasRight !== isNowRight) {
                await reconcileKeyCorrectness(isNowRight, q._srcPaperTitle || run.paperTitle);
              }
            }
            if (run.eliminated5050 && run.eliminated5050[q.id] && run.eliminated5050[q.id].some(l => rightSet.has(l))) {
              delete run.eliminated5050[q.id];
            }
            nextQs.push(safeAssign({}, updatedQ, { id: q.id, _origId: q._origId, _srcPaperId: q._srcPaperId, _srcPaperTitle: q._srcPaperTitle, _key: q._key }));
          } else {
            nextQs.push(q);
          }
        }
        run.questions = nextQs;
        rerenderRun = !document.getElementById('view-runner')?.classList.contains('hidden');
      }

      let reportChanged = false;
      if (activeReport && updatedQ) {
        let correct = 0, wrong = 0, skippedCnt = 0; const chMap = {};
        const pos = activeReport.positiveMarks ?? p?.positiveMarks ?? 1;
        const neg = activeReport.negativeMarks ?? (activeReport.exercise === 'learn' ? 0 : (p?.negativeMarks ?? 0.25));
        const nextItems = [];
        for (const it of (activeReport.items || [])) {
          const nextIt = safeAssign({}, it);
          if ((it.paperId || activeReport.paperId) === paperId && String(it.origId !== undefined ? it.origId : it.id) === String(qId)) {
            const prevStatus = it.status;
            nextIt.correctAnswer = updatedQ.correctAnswer; nextIt.ch = updatedQ.ch;
            nextIt.status = !nextIt.chosen ? 'skipped' : (isAnswerCorrect(updatedQ, nextIt.chosen) ? 'correct' : 'wrong');
            reportChanged = true;
            if (nextIt.chosen && prevStatus !== nextIt.status) {
              await reconcileKeyCorrectness(nextIt.status === 'correct', p?.title || activeReport.paperTitle);
            }
          }
          const ch = nextIt.ch || 'General';
          if (!chMap[ch]) chMap[ch] = { ch, total: 0, correct: 0, wrong: 0, skipped: 0, timeSec: 0 };
          chMap[ch].total++; chMap[ch].timeSec += (nextIt.timeSec || 0);
          if (nextIt.status === 'correct') { correct++; chMap[ch].correct++; }
          else if (nextIt.status === 'wrong') { wrong++; chMap[ch].wrong++; }
          else { skippedCnt++; chMap[ch].skipped++; }
          nextItems.push(nextIt);
        }
        activeReport.items = nextItems;
        if (reportChanged) {
          const maxMarks = activeReport.items.length * pos, negLost = +(wrong * neg).toFixed(2);
          Object.assign(activeReport, { positiveMarks: pos, negativeMarks: neg, correct, wrong, skipped: skippedCnt, maxMarks, negLost, score: +((correct * pos) - negLost).toFixed(2), pct: maxMarks > 0 ? +((((correct * pos) - negLost) / maxMarks) * 100).toFixed(1) : 0, accuracy: (correct + wrong) > 0 ? +((correct / (correct + wrong)) * 100).toFixed(1) : 0, chapterStats: Object.values(chMap) });
          await StorageDB.put('attempts', activeReport);
        }
      }
      if (reportChanged || leitnerChanged) {
        await reloadState();
        updateNavBadges();
      }
      if (rerenderRun) renderCurrentQuestion(0);
      if (reportChanged && !document.getElementById('view-analytics')?.classList.contains('hidden')) openAnalytics(activeReport, false);
      if (!document.getElementById('view-revision')?.classList.contains('hidden')) renderRevisionLab();
    }

    /* ---------- REVISION LAB, SM-2 TRIAGE & SKIPPED LEARN MODE ---------- */
    function inferSyntheticSubject(qs) {
      const buckets = new Set();
      (qs || []).forEach(q => {
        if (!q) return;
        const srcP = q._srcPaperId ? papers.find(x => x.id === q._srcPaperId) : null;
        if (srcP) {
          const b = inferSubjectBucket(srcP);
          if (b === 'Quants' || b === 'Economics') { buckets.add(b); return; }
        }
        if (CHAPTERS_P4.includes(q.ch)) buckets.add('Economics');
        else if (CHAPTERS_P3.includes(q.ch)) buckets.add('Quants');
      });
      if (buckets.size === 1) {
        return buckets.has('Quants') ? 'CA Foundation • Paper 3' : 'CA Foundation • Paper 4';
      }
      return 'CA Foundation';
    }

    function collectQuestionsByFilter(filterKey) {
      const paperMap = new Map(papers.map(p => [p.id, p]));
      const out = [], seen = new Set();
      const pushRef = (paperId, qId, extra = {}) => {
        const key = `${paperId}::${qId}`; if (seen.has(key)) return;
        const p = paperMap.get(paperId); if (!p) return;
        const q = p.questions.find(x => String(x.id) === String(qId)); if (!q) return;
        seen.add(key);
        out.push(safeAssign({}, q, { _srcPaperId: p.id, _srcPaperTitle: p.title, _key: key, _origId: q.id }, extra));
      };
      const isActiveNeedsLearn = (s) => SM2.isNeedsLearn(s) && (!mistakes[s.key] || compareIso(getItemTs(s, 'lastSkipped'), getItemTs(mistakes[s.key], 'lastMissed')) >= 0);
      if (filterKey === 'NEEDS_LEARN') Object.values(skipped).filter(isActiveNeedsLearn).forEach(s => pushRef(s.paperId, s.qId, { _tag: 'LEARN', _meta: s }));
      else if (filterKey === 'DUE_TODAY') {
        const activeLearnKeys = new Set(Object.values(skipped).filter(isActiveNeedsLearn).map(s => s.key));
        Object.values(skipped).filter(s => !SM2.isNeedsLearn(s) && !activeLearnKeys.has(s.key) && SM2.isDueToday(s)).forEach(s => pushRef(s.paperId, s.qId, { _tag: 'DUE_SKIP', _meta: s }));
        Object.values(mistakes).filter(m => !activeLearnKeys.has(m.key) && SM2.isDueToday(m)).forEach(m => pushRef(m.paperId, m.qId, { _tag: 'WRONG', _streak: m.streak || 0, _meta: m }));
      }
      else if (filterKey === 'UPCOMING') {
        Object.values(skipped).filter(s => SM2.isUpcoming(s)).forEach(s => pushRef(s.paperId, s.qId, { _tag: 'UPCOMING', _meta: s }));
        Object.values(mistakes).filter(m => SM2.isUpcoming(m)).forEach(m => pushRef(m.paperId, m.qId, { _tag: 'UPCOMING', _meta: m }));
      }
      else if (filterKey === 'WRONG') Object.values(mistakes).forEach(m => pushRef(m.paperId, m.qId, { _tag: 'WRONG', _streak: m.streak || 0, _meta: m }));
      else if (filterKey === 'SKIPPED') Object.values(skipped).forEach(s => pushRef(s.paperId, s.qId, { _tag: 'SKIPPED', _meta: s }));
      else if (filterKey === 'ALL_QUEUE') {
        Object.values(mistakes).forEach(m => pushRef(m.paperId, m.qId, { _tag: 'WRONG', _streak: m.streak || 0, _meta: m }));
        Object.values(skipped).forEach(s => pushRef(s.paperId, s.qId, { _tag: 'SKIPPED', _meta: s }));
      }
      else if (filterKey === 'TIMETRAP') attempts.forEach(a => (a.items || []).forEach(it => { if (it.timeSec > 72) pushRef(it.paperId || a.paperId, it.origId !== undefined ? it.origId : it.id, { _tag: 'TIMETRAP', _lastTime: it.timeSec }); }));
      else if (filterKey === 'BOOKMARKS') Object.values(bookmarks).forEach(b => pushRef(b.paperId, b.qId, { _tag: 'STARRED' }));
      else if (filterKey === 'ALL_LIBRARY') papers.forEach(p => p.questions.forEach(q => pushRef(p.id, q.id, { _tag: 'LIB' })));
      return out;
    }

    function setRevTriage(key) {
      const changed = key !== revTriage;
      revTriage = key;
      document.querySelectorAll('#rev-triage-pills button').forEach(b => {
        b.className = `btn btn-sm ${b.dataset.rt === key ? 'btn-primary' : 'btn-ghost'}`;
      });
      renderRevisionLab();
      if (changed) FX.triggerClassAnim?.(document.getElementById('rev-queue-list'), 'filter-settle', 250);
    }

    function renderRevisionLab(animateBars = false) {
      const learnQs = collectQuestionsByFilter('NEEDS_LEARN');
      const dueQs = collectQuestionsByFilter('DUE_TODAY');
      const wrongQs = collectQuestionsByFilter('WRONG');
      const skipQs = collectQuestionsByFilter('SKIPPED');
      const trapQs = collectQuestionsByFilter('TIMETRAP');
      const starQs = collectQuestionsByFilter('BOOKMARKS');
      const upcomingQs = collectQuestionsByFilter('UPCOMING');
      const pool = collectQuestionsByFilter(revTriage);

      FX.animateNumber(document.getElementById('rev-cnt-learn'), learnQs.length);
      FX.animateNumber(document.getElementById('rev-cnt-due'), dueQs.length);
      FX.animateNumber(document.getElementById('rev-cnt-wrong'), wrongQs.length);
      FX.animateNumber(document.getElementById('rev-cnt-upcoming'), upcomingQs.length);

      document.querySelectorAll('#rev-triage-pills button').forEach(b => {
        const k = b.dataset.rt;
        const cntMap = { NEEDS_LEARN: learnQs.length, DUE_TODAY: dueQs.length, WRONG: wrongQs.length, SKIPPED: skipQs.length, TIMETRAP: trapQs.length, BOOKMARKS: starQs.length, UPCOMING: upcomingQs.length, ALL_LIBRARY: '' };
        const lbl = b.dataset.label;
        b.textContent = cntMap[k] !== '' ? `${lbl} (${cntMap[k]})` : lbl;
        b.className = `btn btn-sm ${revTriage === k ? 'btn-primary' : 'btn-ghost'}`;
      });
      syncAllSlidePills(false);

      const visualPool = (pool.length ? pool : collectQuestionsByFilter('ALL_LIBRARY')).filter(q =>
        q.table || (q.tables && q.tables.length) || q.svg || q.explanationSvg || /\$|\\frac|[₹%]|\d+\s*(crores|units|ratio|index|gdp|mr|mc|afc|avc)/i.test(q.text)
      );
      document.getElementById('ex-cnt-learn').textContent = `${learnQs.length} waiting`;
      document.getElementById('ex-cnt-leitner').textContent = `${pool.length} Qs`;
      document.getElementById('ex-cnt-flash').textContent = `${pool.length} Qs`;
      document.getElementById('ex-cnt-fifty').textContent = `${pool.length} Qs`;
      document.getElementById('ex-cnt-blitz').textContent = `${pool.length || trapQs.length} Qs`;
      document.getElementById('ex-cnt-visual').textContent = `${visualPool.length} Qs`;

      const causeCounts = {}; CAUSE_TAGS.forEach(t => { causeCounts[t] = 0; });
      let totalTagged = 0;
      Object.values(mistakes).forEach(m => { if (m.cause && causeCounts[m.cause] !== undefined) { causeCounts[m.cause]++; totalTagged++; } });
      const causeEl = document.getElementById('rev-cause-bars');
      const shouldAnimBars = !!animateBars && FX.getMotionLevel() !== 'reduced' && typeof requestAnimationFrame === 'function';
      if (causeEl) {
        causeEl.innerHTML = CAUSE_TAGS.map(t => {
          const c = causeCounts[t], pct = totalTagged ? Math.round((c / totalTagged) * 100) : 0;
          return `<div><div class="flex-between" style="font-size:12.5px;"><span>${escHtml(t)}</span><span class="muted">${c} (${pct}%)</span></div><div class="heat-bar" style="margin-top:3px;"><div class="heat-bar-fill" data-target-width="${pct}%" style="width:${shouldAnimBars ? 0 : pct}%;background:var(--amber);"></div></div></div>`;
        }).join('');
        if (shouldAnimBars) animateHeatBars(causeEl);
      }

      const listEl = document.getElementById('rev-queue-list');
      const revView = document.getElementById('view-revision');
      const queueCard = listEl?.closest?.('.card');
      if (revView && queueCard) applyScrollReveals(revView, [queueCard]);
      document.getElementById('rev-list-title').textContent = `Queue View (${pool.length} Qs)`;
      if (!pool.length) {
        listEl.innerHTML = `<div class="muted" style="font-size:13.5px;">Nothing in this bucket right now! ${revTriage === 'NEEDS_LEARN' ? 'Awesome — zero unlearned skipped questions.' : 'Try switching triage tabs or hit <strong>↻ Sync from History</strong>.'}</div>`;
        return;
      }
      listEl.innerHTML = pool.slice(0, 60).map(q => {
        const m = mistakes[q._key], s = skipped[q._key];
        const tagPill = q._tag === 'LEARN' ? `<span class="pill pill-amber">Needs Learning</span>`
          : q._tag === 'DUE_SKIP' ? `<span class="pill pill-blue">Blind Test Due</span>`
          : q._tag === 'UPCOMING' ? `<span class="pill pill-green">${escHtml(SM2.formatDueLabel(m || s))}</span>`
          : q._tag === 'WRONG' ? `<span class="pill pill-red">Wrong ${m?.misses || 1}× · ${m?.streak >= 1 ? '● ○' : '○ ○'}</span>`
          : q._tag === 'SKIPPED' ? `<span class="pill pill-amber">Skipped</span>`
          : q._tag === 'TIMETRAP' ? `<span class="pill pill-blue">Slow (${q._lastTime}s)</span>`
          : q._tag === 'STARRED' ? `<span class="pill pill-purple">★ Starred</span>` : `<span class="pill">Library</span>`;
        const fullTxt = String(q.text || '');
        let previewTxt = fullTxt.length > 150 ? fullTxt.slice(0, 150) + '…' : fullTxt;
        if (fullTxt.length > 150 && ((fullTxt.slice(0, 150).match(/\$/g) || []).length % 2 === 1)) {
          const ci = fullTxt.indexOf('$', 150); if (ci > 0 && ci < 260) previewTxt = fullTxt.slice(0, ci + 1) + '…';
        }
        return `<div class="surface-row flex-between" style="align-items:flex-start;gap:10px;">
          <div style="flex:1;min-width:210px;">
            <div class="flex mb-1" style="gap:5px;">${tagPill}<span class="pill">${escHtml(q.ch)}</span>${m?.cause ? `<span class="pill pill-amber">${escHtml(m.cause)}</span>` : ''}</div>
            <div style="font-size:13.6px;color:var(--text-1);">${escHtml(previewTxt)}</div>
            ${notes[q._key]?.text ? `<div class="muted mt-1" style="font-size:12px;">📝 ${escHtml(notes[q._key].text)}</div>` : ''}
          </div>
          <div class="flex" style="gap:5px;">
            <button class="btn btn-sm btn-ghost" data-paper-id="${escHtml(q._srcPaperId)}" data-q-id="${escHtml(q._origId)}" onclick="App.openQuickEditor(this.dataset.paperId, this.dataset.qId)" aria-label="Edit question">✏️</button>
            ${m ? `<button class="btn btn-sm btn-ghost" data-key="${escHtml(q._key)}" onclick="App.graduateMistakeManual(this.dataset.key)">Mastered</button>` : ''}
            ${s && SM2.isNeedsLearn(s) ? `<button class="btn btn-sm btn-amber" data-paper-id="${escHtml(q._srcPaperId)}" data-q-id="${escHtml(q._origId)}" onclick="App.launchSingleLearn(this.dataset.paperId, this.dataset.qId)">Learn</button>` : ''}
          </div>
        </div>`;
      }).join('');
      renderMathInEl(listEl);
    }

    function launchLearnSkipped(batchSize = 10) {
      const qs = collectQuestionsByFilter('NEEDS_LEARN');
      const pool = qs.length ? qs : collectQuestionsByFilter('SKIPPED');
      if (!pool.length) { toast('Zero skipped questions waiting — nice work!'); return; }
      const deck = pool.slice(0, batchSize).map((q, i) => safeAssign({}, q, { id: i + 1 }));
      startSession({
        paper: { id: `learn-skipped-${Date.now()}`, title: `Learn Skipped Qs (${deck.length} Solutions)`, subject: inferSyntheticSubject(deck), positiveMarks: 1, negativeMarks: 0, glossary: {} },
        questions: deck, mode: 'practice', exercise: 'learn', durationSec: deck.length * 120, isRevision: true
      });
    }

    function launchSingleLearn(paperId, qId) {
      const p = papers.find(x => x.id === paperId); const q = p && p.questions.find(x => String(x.id) === String(qId));
      if (!q) return;
      startSession({
        paper: { id: `learn-one-${Date.now()}`, title: `Learn Q${q.id}`, subject: inferSubjectBucket(p) === 'Quants' ? 'CA Foundation • Paper 3' : 'CA Foundation • Paper 4', positiveMarks: 1, negativeMarks: 0, glossary: {} },
        questions: [safeAssign({}, q, { _srcPaperId: p.id, _srcPaperTitle: p.title, _origId: q.id, _key: `${p.id}::${q.id}`, id: 1 })],
        mode: 'practice', exercise: 'learn', durationSec: 180, isRevision: true
      });
    }

    function launchDueToday() {
      const due = collectQuestionsByFilter('DUE_TODAY');
      if (!due.length) { if (Object.keys(skipped).length) return launchLearnSkipped(10); toast('All caught up for today!'); return; }
      const deck = due.slice(0, 20).map((q, i) => safeAssign({}, q, { id: i + 1 }));
      startSession({
        paper: { id: `due-today-${Date.now()}`, title: `Due Today Review (${deck.length} Qs)`, subject: inferSyntheticSubject(deck), positiveMarks: 1, negativeMarks: 0.25, glossary: {} },
        questions: deck, mode: 'practice', exercise: 'leitner', durationSec: deck.length * 72, isRevision: true
      });
    }

    function launchRevisionExercise(exType) {
      if (exType === 'learn') return launchLearnSkipped(10);
      let pool = collectQuestionsByFilter(revTriage);
      if (exType === 'visual') {
        const base = pool.length ? pool : collectQuestionsByFilter('ALL_LIBRARY');
        pool = base.filter(q => q.table || (q.tables && q.tables.length) || q.svg || q.explanationSvg || /\$|\\frac|[₹%]|\d+\s*(crores|units|ratio|index|gdp|mr|mc|afc|avc)/i.test(q.text));
      } else if (!pool.length) {
        if (exType === 'blitz') pool = collectQuestionsByFilter('TIMETRAP');
        if (!pool.length) { toast('Queue empty — launching with 20 shuffled Library Qs!'); pool = collectQuestionsByFilter('ALL_LIBRARY').sort(() => Math.random() - 0.5).slice(0, 20); }
      }
      if (!pool.length) return toast('No matching questions available.');
      const deck = pool.map((q, i) => safeAssign({}, q, { id: i + 1 }));
      const titles = { leitner: 'SM-2 Mastery Queue', flashcard: '3D Active Recall Flashcards', fifty: '50-50 Elimination Drill', blitz: '45s Speed Blitz', visual: 'Numerical, Table & Graph Lab' };
      startSession({ paper: { id: `rev-${exType}`, title: titles[exType], subject: inferSyntheticSubject(deck), positiveMarks: 1, negativeMarks: 0.25, glossary: {} }, questions: deck, mode: 'practice', exercise: exType, durationSec: exType === 'blitz' ? deck.length * 45 : deck.length * 72, isRevision: true });
    }

    async function graduateMistakeManual(key) {
      const prev = mistakes[key];
      await writeTombstone('mistakes', key, { paperId: prev?.paperId, qId: prev?.qId });
      await reloadState(); renderRevisionLab(); maybeAutoSync(); toast('Marked mastered!');
    }
    async function clearSkippedQueue() {
      const entries = Object.values(skipped);
      if (!entries.length) return toast('Already empty.');
      if (!confirm('Clear all tracked skipped questions?')) return;
      for (const s of entries) {
        await writeTombstone('skipped', s.key, { paperId: s.paperId, qId: s.qId });
      }
      await reloadState(); renderRevisionLab(); maybeAutoSync(); toast('Skipped list cleared.');
    }

    async function backfillQueuesFromHistory(silent = false) {
      const chrono = [...attempts].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
      if (!chrono.length) { if (!silent) toast('No past attempts found.'); return 0; }
      const paperMap = new Map(papers.map(p => [p.id, p])), derivedSkipped = {};
      for (const att of chrono) {
        for (const it of (att.items || [])) {
          const pId = it.paperId || att.paperId, p = paperMap.get(pId); if (!p) continue;
          const qId = it.origId !== undefined ? it.origId : it.id;
          const key = `${pId}::${qId}`;
          if (it.status === 'skipped') {
            const prev = derivedSkipped[key];
            const ts = att.date || new Date().toISOString();
            derivedSkipped[key] = { key, paperId: pId, paperTitle: p.title || att.paperTitle || 'Paper', qId, ch: it.ch || 'General', timesSkipped: (prev ? prev.timesSkipped : 0) + 1, stage: 'learn', ease: 2.3, interval: 0, dueAt: new Date().toISOString(), lastSkipped: ts, updatedAt: ts };
          } else if (it.status === 'correct' || it.status === 'wrong') delete derivedSkipped[key];
        }
      }
      let added = 0;
      for (const [k, entry] of Object.entries(derivedSkipped)) {
        if (!skipped[k]) {
          added++;
          await StorageDB.put('skipped', entry);
        }
      }
      await StorageDB.put('meta', { key: 'v3SkippedBackfilled', value: true });
      await reloadState();
      if (!document.getElementById('view-revision')?.classList.contains('hidden')) renderRevisionLab();
      if (!document.getElementById('view-home')?.classList.contains('hidden')) renderHome(false);
      if (!silent) toast(added ? `Synced ${added} skipped Qs from History!` : `Up to date (${Object.keys(skipped).length} skipped).`);
      return added;
    }

    /* ---------- LAUNCH MODAL ---------- */
    function openLaunchModal(paperId, mode) {
      const p = papers.find(x => x.id === paperId); if (!p) return;
      const chapters = [...new Set(p.questions.map(q => q.ch || 'General'))];
      const defMin = p.durationMinutes || 120;
      openModal(`Start: ${p.title}`, `
        <div class="grid-2 mb-3">
          <div><label class="field-label">Mode</label><select id="ln-mode" onchange="App.syncLaunchModeUI()"><option value="practice" ${mode === 'practice' ? 'selected' : ''}>Guided Practice (Hints, Formulas &amp; Skip→Learn)</option><option value="exam" ${mode === 'exam' ? 'selected' : ''}>Strict CBT Exam (No Help, Countdown)</option></select></div>
          <div><label class="field-label">Timer (Minutes)</label><input type="number" id="ln-mins" value="${defMin}" min="5" max="300" /></div>
        </div>
        <div class="grid-2 mb-3">
          <div><label class="field-label">Chapter Filter</label><select id="ln-ch"><option value="ALL">All Chapters (${p.questions.length} Qs)</option>${chapters.map(c => `<option value="${escHtml(c)}">${escHtml(c)} (${p.questions.filter(q => (q.ch || 'General') === c).length})</option>`).join('')}</select></div>
          <div><label class="field-label">Question Order</label><select id="ln-order"><option value="seq">Sequential</option><option value="shuf">Shuffled</option></select></div>
        </div>
        <div class="flex-between"><button class="btn btn-ghost" onclick="App.closeModal()">Cancel</button><button class="btn ${mode === 'exam' ? 'btn-exam' : 'btn-primary'}" id="ln-start-btn" data-paper-id="${escHtml(p.id)}" onclick="App.confirmLaunch(this.dataset.paperId)">${mode === 'exam' ? 'Start CBT Exam →' : 'Start Practice →'}</button></div>`);
      syncLaunchModeUI();
    }
    function syncLaunchModeUI() {
      const m = document.getElementById('ln-mode')?.value || 'practice', btn = document.getElementById('ln-start-btn');
      if (!btn) return;
      btn.className = `btn ${m === 'exam' ? 'btn-exam' : 'btn-primary'}`;
      btn.textContent = m === 'exam' ? 'Start CBT Exam →' : 'Start Practice →';
    }
    function confirmLaunch(paperId) {
      const p = papers.find(x => x.id === paperId); if (!p) return;
      const mode = document.getElementById('ln-mode').value, ch = document.getElementById('ln-ch').value, ord = document.getElementById('ln-order').value;
      const mins = Math.max(5, parseInt(document.getElementById('ln-mins').value, 10) || p.durationMinutes || 120);
      let qs = p.questions.filter(q => ch === 'ALL' || (q.ch || 'General') === ch);
      if (!qs.length) return toast('No questions match that chapter.');
      if (ord === 'shuf') qs = [...qs].sort(() => Math.random() - 0.5);
      closeModal();
      startSession({ paper: p, questions: qs, mode, exercise: 'standard', durationSec: mins * 60 });
    }

    /* ---------- ACTIVE RUNNER ---------- */
    function resetRunnerShell() {
      stopTimer();
      clearFlashcardSwipe();
      lastPalettePopIdx = -1;
      closeSidebarDrawer();
      closeToolsMenu();
      document.getElementById('pause-overlay')?.classList.remove('open');
      document.body.classList.remove('zen-mode', 'exam-restraint');
      resetZenButton();
      togglePalette(false);
      toggleCalculator(false);
      toggleScratchpad(false);
      toggleFormulaDrawer(false);
      if (typeof Pad !== 'undefined' && Pad.setQuestionKey) Pad.setQuestionKey('global');
      setExamLockButtons(false);
      syncToolActiveButtons();
    }

    function startSession({ paper, questions, mode = 'practice', exercise = 'standard', durationSec = 7200, isRevision = false, restore = null }) {
      if (!questions || !questions.length) { toast('No questions available to start.'); return; }
      closeSidebarDrawer();
      closeToolsMenu();
      const isLearn = exercise === 'learn';
      finishingSession = false;
      gradingLock = false;
      run = {
        paper, paperId: paper.id, paperTitle: paper.title, questions, qIds: questions.map(q => q.id),
        mode, exercise, isRevision: !!isRevision,
        idx: restore ? Math.max(0, Math.min(Number(restore.idx) || 0, questions.length - 1)) : 0,
        answers: restore ? (restore.answers || {}) : {},
        confidence: restore ? (restore.confidence || {}) : {},
        marked: restore ? (restore.marked || {}) : {},
        struck: restore ? (restore.struck || {}) : {},
        eliminated5050: restore ? (restore.eliminated5050 || {}) : {},
        visited: restore ? (restore.visited || {}) : {},
        timePerQ: restore ? (restore.timePerQ || {}) : {},
        elapsedSec: restore ? (Number(restore.elapsedSec) || 0) : 0,
        durationSec: restore ? (Number(restore.durationSec) || durationSec) : durationSec,
        startedAt: restore ? (restore.startedAt || new Date().toISOString()) : new Date().toISOString(),
        flashFlipped: false, learnRevealed: false, learnGraded: restore ? (Number(restore.learnGraded) || 0) : 0, paused: false
      };
      paletteFilter = 'all';
      document.querySelectorAll('#pal-filter-bar .pal-filter-btn').forEach(b => b.classList.toggle('active', b.dataset.pf === 'all'));
      document.body.classList.toggle('exam-restraint', mode === 'exam');
      document.body.classList.remove('zen-mode');
      const palEl = document.getElementById('palette-panel');
      if (palEl && isDesktopPaletteDocked()) {
        try { palEl.inert = false; } catch {}
        palEl.removeAttribute('aria-hidden');
      }
      resetZenButton();
      document.getElementById('run-mode-badge').textContent = isLearn ? 'Learn Mode' : (mode === 'exam' ? 'CBT Exam' : exercise === 'blitz' ? '45s Blitz' : exercise === 'flashcard' ? '3D Recall' : exercise === 'fifty' ? '50-50' : 'Practice');
      document.getElementById('run-mode-badge').className = `pill ${isLearn ? 'pill-amber' : mode === 'exam' ? 'pill-red' : 'pill-blue'}`;
      document.getElementById('run-paper-title').textContent = paper.title;
      document.getElementById('btn-run-formulas').classList.toggle('hidden', mode === 'exam');
      document.getElementById('btn-submit-top').classList.toggle('hidden', isLearn);
      setExamLockButtons(mode === 'exam');
      if (mode === 'exam') toggleFormulaDrawer(false);
      syncToolActiveButtons();
      nav('runner');
      renderCurrentQuestion(0);
      startTimer();
      persistActiveSession();
      touchDailyStreak();
    }

    function getQGlobalKey(q) { return q._key || `${q._srcPaperId || run.paperId}::${q._origId !== undefined ? q._origId : q.id}`; }
    function startTimer() {
      stopTimer();
      lastTickMs = Date.now();
      tickHandle = setInterval(() => {
        if (!run || run.paused || finishingSession) return;
        const now = Date.now();
        const deltaSec = Math.floor((now - lastTickMs) / 1000);
        if (deltaSec <= 0) return;
        lastTickMs += deltaSec * 1000;
        const prevBucket = Math.floor(run.elapsedSec / 10);
        run.elapsedSec += deltaSec;
        const q = run.questions[run.idx];
        if (q) run.timePerQ[q.id] = (run.timePerQ[q.id] || 0) + deltaSec;
        updateTimerDisplays();
        if (run.mode === 'exam' && run.elapsedSec >= run.durationSec) { toast('Time is up! Submitting exam...'); finishSession(); return; }
        if (Math.floor(run.elapsedSec / 10) > prevBucket) persistActiveSession();
      }, 1000);
    }
    function stopTimer() { if (tickHandle) { clearInterval(tickHandle); tickHandle = null; } }

    function updateTimerDisplays() {
      if (!run) return;
      const q = run.questions[run.idx]; if (!q) return;
      const qt = run.timePerQ[q.id] || 0;
      const qEl = document.getElementById('q-timer'), ring = document.getElementById('pace-ring-fg');
      const target = run.exercise === 'blitz' ? 45 : 72;
      document.getElementById('q-timer-text').textContent = fmtSec(qt);
      qEl.className = 'timer-chip ' + (qt > target ? 'pace-over' : qt > Math.round(target * 0.72) ? 'pace-warn' : 'pace-ok');
      if (ring) ring.style.strokeDashoffset = (69.115 * Math.min(1, qt / target)).toFixed(2);
      const ov = document.getElementById('overall-timer');
      if (run.mode === 'exam') {
        const rem = Math.max(0, run.durationSec - run.elapsedSec);
        ov.textContent = `⏳ ${fmtHMS(rem)}`; ov.className = 'timer-chip ' + (rem < 300 ? 'pace-over' : rem < 900 ? 'pace-warn' : '');
      } else { ov.textContent = `🕒 ${fmtHMS(run.elapsedSec)}`; ov.className = 'timer-chip'; }
    }

    function getEliminatedFor5050(q) {
      const right = normalizeAnswers(q.correctAnswer);
      const cached = run.eliminated5050[q.id];
      if (Array.isArray(cached) && cached.length && !cached.some(l => right.includes(l))) return cached;
      run.eliminated5050[q.id] = ['A', 'B', 'C', 'D'].filter(l => !right.includes(l)).sort(() => Math.random() - 0.5).slice(0, 2);
      return run.eliminated5050[q.id];
    }

    function renderBoosterExtrasHtml(q) {
      const parts = [];
      if (q.formulaRef) parts.push(`<div class="booster-tip shortcut"><strong>📐 Formula:</strong> ${escHtml(q.formulaRef)}</div>`);
      if (q.shortcut) parts.push(`<div class="booster-tip shortcut"><strong>⚡ Calculator / Trick:</strong> ${escHtml(q.shortcut)}</div>`);
      if (q.trap) parts.push(`<div class="booster-tip trap"><strong>⚠ Exam Trap:</strong> ${escHtml(q.trap)}</div>`);
      return parts.join('');
    }

    function renderCurrentQuestion(slideDir = 0) {
      if (!run) return;
      const q = run.questions[run.idx]; if (!q) return;
      const gKey = getQGlobalKey(q);
      const srcPaperId = q._srcPaperId || run.paperId, srcQId = q._origId !== undefined ? q._origId : q.id;
      run.visited[q.id] = true; run.flashFlipped = false; run.learnRevealed = false; svgRegistry = {};
      Pad.setQuestionKey(gKey);

      const qCard = document.getElementById('q-card-swipe');
      qCard.classList.remove('slide-next', 'slide-prev');
      if (slideDir !== 0 && FX.getMotionLevel() !== 'reduced') { void qCard.offsetWidth; qCard.classList.add(slideDir > 0 ? 'slide-next' : 'slide-prev'); }

      document.getElementById('run-progress-text').textContent = `Q ${run.idx + 1} / ${run.questions.length}`;
      document.getElementById('run-progress-fill').style.width = `${Math.round(((run.idx + 1) / run.questions.length) * 100)}%`;
      document.getElementById('q-num-pill').textContent = `Question ${q.id}`;
      document.getElementById('q-ch-pill').textContent = q.ch || 'General';
      document.getElementById('q-dual-pill').classList.toggle('hidden', !Array.isArray(q.correctAnswer));
      document.getElementById('q-override-pill').classList.toggle('hidden', !q._overridden);

      const mEntry = mistakes[gKey], lp = document.getElementById('q-leitner-pill');
      if (mEntry) { lp.classList.remove('hidden'); lp.textContent = mEntry.streak >= 1 ? 'Mastery: ● ○ (1 more!)' : 'Mastery: ○ ○ (0/2)'; } else lp.classList.add('hidden');

      const isStarred = !!bookmarks[gKey], starBtn = document.getElementById('btn-star-q');
      starBtn.textContent = isStarred ? '★ Starred' : '☆ Star';
      starBtn.className = `btn btn-sm ${isStarred ? 'pill-amber' : 'btn-ghost'}`;
      document.getElementById('btn-note-q').textContent = notes[gKey]?.text ? '📝 Note ●' : '📝 Note';
      document.getElementById('q-note-editor').classList.add('hidden');
      document.getElementById('q-note-input').value = notes[gKey] ? notes[gKey].text : '';

      const isExam = run.mode === 'exam', isFlash = run.exercise === 'flashcard', isLearn = run.exercise === 'learn';
      document.getElementById('btn-hint').classList.toggle('hidden', isExam);
      document.getElementById('btn-edit-q').classList.toggle('hidden', isExam);
      const skipLearnBtn = document.getElementById('btn-skip-learn');
      if (skipLearnBtn) {
        const hasAns = !!run.answers[q.id];
        skipLearnBtn.classList.toggle('hidden', isExam || isLearn || isFlash || hasAns);
        skipLearnBtn.disabled = hasAns;
      }
      document.getElementById('btn-mark-review').classList.toggle('hidden', !isExam);
      document.getElementById('btn-clear-resp').classList.toggle('hidden', !isExam);
      document.getElementById('q-conf-bar').classList.toggle('hidden', isFlash || isLearn);

      if (isExam) {
        const isMarked = !!run.marked[q.id], mBtn = document.getElementById('btn-mark-review');
        mBtn.textContent = isMarked ? '⚑ Marked' : '⚑ Mark';
        mBtn.className = `btn btn-sm ${isMarked ? 'pill-purple' : 'btn-ghost'}`;
      }
      const curConf = run.confidence[q.id] || '';
      document.getElementById('conf-sure').className = `conf-chip ${curConf === 'sure' ? 'active-sure' : ''}`;
      document.getElementById('conf-fifty').className = `conf-chip ${curConf === 'fifty' ? 'active-fifty' : ''}`;
      document.getElementById('conf-guess').className = `conf-chip ${curConf === 'guess' ? 'active-guess' : ''}`;

      const glossPaper = q._srcPaperId ? (papers.find(x => x.id === q._srcPaperId) || run.paper) : run.paper;
      const glossMap = Glossary.getPlainGlossaryForPaper(glossPaper), foundTerms = new Set();
      const qTextEl = document.getElementById('q-text');
      if (!isExam) { const res = Glossary.highlightTerms(q.text, glossMap); qTextEl.innerHTML = res.html; res.found.forEach(t => foundTerms.add(t)); }
      else qTextEl.textContent = q.text;

      document.getElementById('q-table-container').innerHTML = renderTablesHtml(q);
      if (q.svg) {
        const sKey = `cur-stem-${q.id}`;
        svgRegistry[sKey] = { svg: sanitizeSVG(q.svg), caption: q.svgCaption || `Question ${q.id} Diagram` };
        document.getElementById('q-svg-container').innerHTML = renderSvgHtml(q.svg, q.svgCaption, sKey);
      } else document.getElementById('q-svg-container').innerHTML = '';

      const optsEl = document.getElementById('q-options'), flashEl = document.getElementById('flashcard-controls'), learnEl = document.getElementById('learn-controls');
      const chosen = run.answers[q.id], correctList = normalizeAnswers(q.correctAnswer);

      if (isLearn) {
        clearFlashcardSwipe();
        flashEl.classList.add('hidden');
        optsEl.innerHTML = ['A', 'B', 'C', 'D'].map(letter => `<div class="opt-row"><div class="opt-btn learn-opt" data-letter="${letter}" aria-disabled="true"><span class="opt-key">${letter}</span><span class="opt-label" style="flex:1;">${escHtml(q.options[letter] ?? '')}</span></div></div>`).join('');
        learnEl.classList.remove('hidden');
        learnEl.innerHTML = `<div class="learn-stage">
          <div class="flex-between" style="gap:10px;">
            <div><strong>Skipped Question Rescue · Learn Mode</strong><div class="muted" style="font-size:12.6px;">Read the prompt first, think briefly, then reveal the worked solution — zero penalty!</div></div>
            <button type="button" class="btn btn-amber" onclick="App.revealLearnSolution()">📖 Reveal Worked Solution (Space)</button>
          </div>
        </div>`;
      } else if (isFlash) {
        learnEl.classList.add('hidden'); optsEl.innerHTML = '';
        flashEl.classList.remove('hidden');
        document.getElementById('flash-inner')?.classList.remove('flipped', 'flash-exit-right', 'flash-exit-left');
        document.getElementById('flash-ans-line').textContent = `Official Answer: (${correctList.join(' / ')}) — ${correctList.map(l => q.options[l] ?? '').join(' / ')}`;
        document.getElementById('flash-exp-line').innerHTML = `<strong>Explanation:</strong> ${formatExplanationHtml(q.explanation)}${renderBoosterExtrasHtml(q)}`;
        const flashSvgEl = document.getElementById('flash-exp-svg');
        if (q.explanationSvg) {
          const eKey = `flash-exp-${q.id}`; svgRegistry[eKey] = { svg: sanitizeSVG(q.explanationSvg), caption: q.explanationSvgCaption || 'Explanation Diagram' };
          flashSvgEl.innerHTML = renderSvgHtml(q.explanationSvg, q.explanationSvgCaption || 'Explanation Diagram', eKey);
        } else flashSvgEl.innerHTML = '';
        bindFlashcardSwipe();
      } else {
        clearFlashcardSwipe();
        learnEl.classList.add('hidden'); flashEl.classList.add('hidden');
        const locked = (!isExam && !!chosen), struckSet = new Set(run.struck[q.id] || []);
        const elim5050 = run.exercise === 'fifty' ? new Set(getEliminatedFor5050(q)) : new Set();

        // Accessible div[role="button"] wrapper so inline .gloss-term spans NEVER nest inside <button>!
        optsEl.innerHTML = ['A', 'B', 'C', 'D'].map(letter => {
          const optText = String(q.options[letter] ?? '');
          let optHtml = escHtml(optText);
          if (!isExam) { const r = Glossary.highlightTerms(optText, glossMap); optHtml = r.html; r.found.forEach(t => foundTerms.add(t)); }
          let cls = 'opt-btn', keyContent = letter;
          if (elim5050.has(letter)) cls += ' eliminated-5050'; else if (struckSet.has(letter)) cls += ' struck';
          if (isExam) { if (chosen === letter) cls += ' selected'; }
          else if (chosen) {
            if (correctList.includes(letter)) { cls += ' correct'; keyContent = `<svg class="check-svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l4 4L19 7"/></svg>`; }
            else if (chosen === letter) { cls += ' wrong'; keyContent = '✕'; }
          }
          const isDis = locked || elim5050.has(letter);
          return `<div class="opt-row ${elim5050.has(letter) ? 'row-5050-elim' : ''}">
            <div class="${cls}" data-letter="${letter}" role="button" tabindex="${isDis ? -1 : 0}" aria-disabled="${isDis ? 'true' : 'false'}" ${isDis ? '' : `onclick="App.selectOption(this.dataset.letter)" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();App.selectOption(this.dataset.letter);}" oncontextmenu="event.preventDefault(); App.toggleStrike(this.dataset.letter)"`}>
              <span class="opt-key">${keyContent}</span><span class="opt-label" style="flex:1;">${optHtml}</span>
            </div>
            ${!locked && !elim5050.has(letter) ? `<button type="button" class="strike-btn ${struckSet.has(letter) ? 'active' : ''}" data-letter="${letter}" title="Cross out eliminated option" aria-label="Cross out option ${letter}" onclick="App.toggleStrike(this.dataset.letter)">⊘</button>` : ''}
          </div>`;
        }).join('');
      }

      const hintBox = document.getElementById('q-hint-box');
      hintBox.classList.add('hidden');
      hintBox.innerHTML = `<strong>💡 Hint:</strong> ${escHtml(q.hint || 'Eliminate extreme distractors and recall the core ICAI rule.')}`;

      const expBox = document.getElementById('q-exp-box'), causeStrip = document.getElementById('q-cause-strip');
      if (!isExam && !isFlash && !isLearn && chosen) {
        const right = isAnswerCorrect(q, chosen);
        const kc = extractKeyCheck(q);
        let keyBanner = '';
        if (kc) {
          const kcState = getKeyCheckBannerState(q, kc);
          const kcStatus = kcState.dualIncludesAi ? ` · Active <strong>(${escHtml(kcState.activeArr.join('/'))})</strong> already includes AI key` : '';
          const kcAction = kc.aiSuggestedKey.length
            ? (kcState.dualIncludesAi
              ? `<span class="pill pill-green">✓ Both (${escHtml(kcState.activeArr.join('/'))}) Active</span>`
              : `<button type="button" class="btn btn-sm btn-amber" data-paper-id="${escHtml(srcPaperId)}" data-q-id="${escHtml(srcQId)}" onclick="App.toggleKeyCheckSwitch(this.dataset.paperId, this.dataset.qId)">${kcState.isUsingAi ? '↩ Use Official Key' : `✓ Switch to AI Key (${escHtml(kc.aiSuggestedKey.join('/'))})`}</button>`)
            : '';
          keyBanner = `<div class="key-switch-banner"><div style="flex:1;"><strong>⚠ AI Key Verification:</strong> Official <strong>(${escHtml(kc.officialKey.join('/'))})</strong>${kc.aiSuggestedKey.length ? ` vs AI <strong>(${escHtml(kc.aiSuggestedKey.join('/'))})</strong>` : ''}${kcStatus} — ${escHtml(kc.reason)}</div><div class="flex">${kcAction}<button type="button" class="btn btn-sm btn-ghost" data-paper-id="${escHtml(srcPaperId)}" data-q-id="${escHtml(srcQId)}" onclick="App.openQuickEditor(this.dataset.paperId, this.dataset.qId)">✏️ Edit</button></div></div>`;
        }
        let expSvgHtml = '';
        if (q.explanationSvg) {
          const eKey = `cur-exp-${q.id}`; svgRegistry[eKey] = { svg: sanitizeSVG(q.explanationSvg), caption: q.explanationSvgCaption || 'Explanation Diagram' };
          expSvgHtml = `<div class="exp-svg-wrap">${renderSvgHtml(q.explanationSvg, q.explanationSvgCaption || 'Visual Explanation', eKey)}</div>`;
        }
        expBox.classList.remove('hidden');
        expBox.style.borderColor = right ? 'rgba(16,185,129,0.45)' : 'rgba(244,63,94,0.45)';
        expBox.style.background = right ? 'var(--green-dim)' : 'var(--red-dim)';
        expBox.innerHTML = `${keyBanner}<div style="font-weight:700;margin-bottom:5px;color:${right ? 'var(--green)' : 'var(--red)'};">${right ? '✓ Correct!' : `✗ Incorrect — Active Key: (${escHtml(correctList.join(' or '))})`}</div><div><strong>Explanation:</strong> ${formatExplanationHtml(q.explanation)}</div>${renderBoosterExtrasHtml(q)}${expSvgHtml}`;
        if (!right) {
          causeStrip.classList.remove('hidden');
          const curCause = (mistakes[gKey] && mistakes[gKey].cause) || '';
          document.getElementById('q-cause-chips').innerHTML = CAUSE_TAGS.map(t => `<button type="button" class="cause-chip ${curCause === t ? 'active' : ''}" data-key="${escHtml(gKey)}" data-cause="${escHtml(t)}" onclick="App.tagMistakeCause(this.dataset.key, this.dataset.cause, true)">${escHtml(t)}</button>`).join('');
        } else causeStrip.classList.add('hidden');
      } else { expBox.classList.add('hidden'); causeStrip.classList.add('hidden'); }

      const strip = document.getElementById('q-gloss-strip');
      if (!isExam && foundTerms.size > 0) {
        strip.classList.remove('hidden');
        document.getElementById('q-gloss-chips').innerHTML = [...foundTerms].slice(0, 12).map(term => `<button type="button" class="pill pill-blue gloss-chip-btn" style="cursor:pointer;" data-term="${escHtml(term)}" onclick="App.showGlossaryPopover(event, this.dataset.term)">📖 ${escHtml(term)}</button>`).join('');
      } else strip.classList.add('hidden');

      document.getElementById('btn-prev').disabled = run.idx === 0;
      const nextBtn = document.getElementById('btn-next');
      if (isLearn) {
        nextBtn.textContent = run.idx === run.questions.length - 1 ? 'Done Learning →' : 'Skip →';
        nextBtn.onclick = () => run.idx === run.questions.length - 1 ? finishLearnSession() : nextQ();
      } else if (run.idx === run.questions.length - 1) {
        nextBtn.textContent = 'Finish & Submit →'; nextBtn.onclick = () => promptSubmit();
      } else {
        nextBtn.textContent = 'Next →'; nextBtn.onclick = () => nextQ();
      }

      renderMathInEl(qCard);
      updateTimerDisplays();
      renderPalette();
    }

    function revealLearnSolution() {
      if (!run || run.exercise !== 'learn' || run.learnRevealed) return;
      const q = run.questions[run.idx]; if (!q) return;
      const correctList = normalizeAnswers(q.correctAnswer);
      run.learnRevealed = true;
      document.querySelectorAll('#q-options .learn-opt').forEach(el => {
        if (correctList.includes(el.dataset.letter)) el.classList.add('correct');
      });
      let expSvgHtml = '';
      if (q.explanationSvg) {
        const eKey = `learn-exp-${q.id}`; svgRegistry[eKey] = { svg: sanitizeSVG(q.explanationSvg), caption: q.explanationSvgCaption || 'Visual Explanation' };
        expSvgHtml = `<div class="exp-svg-wrap">${renderSvgHtml(q.explanationSvg, q.explanationSvgCaption || 'Visual Explanation', eKey)}</div>`;
      }
      const learnEl = document.getElementById('learn-controls');
      learnEl.innerHTML = `<div class="learn-solution-box">
        <div style="font-weight:800;color:var(--green);margin-bottom:6px;">✓ Answer: (${escHtml(correctList.join(' / '))}) — ${escHtml(correctList.map(l => q.options[l] ?? '').join(' / '))}</div>
        <div style="font-size:14.2px;color:var(--text-0);line-height:1.6;"><strong>Worked Solution:</strong> ${formatExplanationHtml(q.explanation)}</div>
        ${renderBoosterExtrasHtml(q)}${expSvgHtml}
        <div class="flex mt-3" style="padding-top:12px;border-top:1px solid var(--border);gap:8px;">
          <button type="button" class="btn btn-success" style="flex:1;" onclick="App.gradeLearnCard(true)">✓ Learned — Test Tomorrow (1)</button>
          <button type="button" class="btn btn-amber" style="flex:1;" onclick="App.gradeLearnCard(false)">↻ Still Fuzzy — Re-queue (2)</button>
        </div>
      </div>`;
      renderMathInEl(learnEl);
    }

    async function gradeLearnCard(learned) {
      if (!run || run.exercise !== 'learn' || !run.learnRevealed || gradingLock || finishingSession) return;
      gradingLock = true;
      try {
        const q = run.questions[run.idx]; if (!q) return;
        const gKey = getQGlobalKey(q);
        const pId = q._srcPaperId || run.paperId, pTitle = q._srcPaperTitle || run.paperTitle;
        const srcQId = q._origId !== undefined ? q._origId : q.id;
        const nowIso = new Date().toISOString();
        if (learned) {
          const prev = skipped[gKey] || { key: gKey, paperId: pId, paperTitle: pTitle, qId: srcQId, ch: q.ch || 'General', timesSkipped: 1 };
          const sm = SM2.computeNext(prev, true, true);
          const updated = safeAssign({}, prev, sm, { learnedAt: nowIso, updatedAt: nowIso });
          skipped[gKey] = updated;
          await StorageDB.put('skipped', updated);
          if (mistakes[gKey]) {
            delete mistakes[gKey];
            await writeTombstone('mistakes', gKey, { paperId: pId, qId: srcQId, lastMissed: nowIso });
          }
          await bumpDailyGoal(1);
          if (!run) return;
          run.answers[q.id] = normalizeAnswers(q.correctAnswer)[0] || 'A';
          run.learnGraded++;
          toast('✓ Scheduled for blind test in 24h!');
        } else {
          const prev = skipped[gKey] || { key: gKey, paperId: pId, paperTitle: pTitle, qId: srcQId, ch: q.ch || 'General', timesSkipped: 1 };
          const updated = safeAssign({}, prev, { stage: 'learn', dueAt: nowIso, updatedAt: nowIso });
          skipped[gKey] = updated;
          await StorageDB.put('skipped', updated);
          if (!run) return;
          run.questions.push(safeAssign({}, q, { id: run.questions.length + 1 }));
          run.qIds.push(run.questions.length);
          toast('↻ Re-queued at end of deck so you master it!');
        }
        updateNavBadges();
        maybeAutoSync();
        if (run.idx + 1 >= run.questions.length) await finishLearnSession();
        else { run.idx++; renderCurrentQuestion(1); persistActiveSession(); }
      } finally {
        gradingLock = false;
      }
    }

    async function finishLearnSession() {
      if (finishingSession) return;
      finishingSession = true;
      try {
        await flushPendingNote();
        const cnt = run ? run.learnGraded : 0;
        run = null;
        resetRunnerShell();
        closeModal();
        await StorageDB.del('sessions', 'active'); savedSession = null;
        await reloadState();
        if (cnt > 0) FX.confetti({ count: 54, spread: 1.05 });
        toast(cnt ? `🎉 Learned ${cnt} skipped Q${cnt === 1 ? '' : 's'}! Blind test queued for tomorrow.` : 'Learn session ended.');
        nav('revision');
      } finally {
        finishingSession = false;
      }
    }

    async function skipAndLearnLater() {
      if (!run || run.mode === 'exam' || gradingLock || finishingSession) return;
      const q = run.questions[run.idx]; if (!q) return;
      if (run.answers[q.id]) {
        toast('Already answered — cannot move to Learn Queue.');
        return;
      }
      gradingLock = true;
      try {
        const gKey = getQGlobalKey(q);
        const pId = q._srcPaperId || run.paperId, pTitle = q._srcPaperTitle || run.paperTitle;
        const srcQId = q._origId !== undefined ? q._origId : q.id;
        const prev = skipped[gKey];
        const nowIso = new Date().toISOString();
        if (mistakes[gKey]) {
          delete mistakes[gKey];
          await writeTombstone('mistakes', gKey, { paperId: pId, qId: srcQId, lastMissed: nowIso });
        }
        const entry = { key: gKey, paperId: pId, paperTitle: pTitle, qId: srcQId, ch: q.ch || 'General', timesSkipped: (prev ? (prev.timesSkipped || 0) : 0) + 1, stage: 'learn', ease: (prev && prev.ease) || 2.3, interval: 0, dueAt: nowIso, lastSkipped: nowIso, updatedAt: nowIso };
        skipped[gKey] = entry;
        await StorageDB.put('skipped', entry);
        if (!run) return;
        updateNavBadges();
        maybeAutoSync();
        toast('⏭ Saved to Learn Queue — we will remind you!');
        if (run.idx < run.questions.length - 1) nextQ();
        else promptSubmit();
      } finally {
        gradingLock = false;
      }
    }

    function setConfidence(level) {
      if (!run) return;
      const q = run.questions[run.idx]; if (!q) return;
      if (run.confidence[q.id] === level) delete run.confidence[q.id]; else run.confidence[q.id] = level;
      const cur = run.confidence[q.id] || '';
      document.getElementById('conf-sure').className = `conf-chip ${cur === 'sure' ? 'active-sure' : ''}`;
      document.getElementById('conf-fifty').className = `conf-chip ${cur === 'fifty' ? 'active-fifty' : ''}`;
      document.getElementById('conf-guess').className = `conf-chip ${cur === 'guess' ? 'active-guess' : ''}`;
      persistActiveSession();
    }

    async function handleLeitnerUpdate(q, isRight, opts = {}) {
      const gKey = getQGlobalKey(q), pId = q._srcPaperId || run.paperId, pTitle = q._srcPaperTitle || run.paperTitle;
      const srcQId = q._origId !== undefined ? q._origId : q.id;
      const nowIso = new Date().toISOString();
      const silentFx = !!opts.silentFx;
      if (isRight) {
        if (skipped[gKey]) {
          delete skipped[gKey];
          await writeTombstone('skipped', gKey, { paperId: pId, qId: srcQId, lastSkipped: nowIso });
          if (!silentFx) toast('✓ Skipped question conquered!');
        }
        if (mistakes[gKey]) {
          const nextStreak = (mistakes[gKey].streak || 0) + 1;
          if (nextStreak >= 2) {
            delete mistakes[gKey];
            await writeTombstone('mistakes', gKey, { paperId: pId, qId: srcQId, lastMissed: nowIso });
            if (!silentFx) { FX.confetti({ count: 36, spread: 0.85 }); toast('🏆 Mastered & cleared!'); }
          } else {
            const sm = SM2.computeNext(mistakes[gKey], true);
            Object.assign(mistakes[gKey], sm, { streak: nextStreak, lastMissed: nowIso, updatedAt: nowIso });
            await StorageDB.put('mistakes', mistakes[gKey]);
            if (!silentFx) toast(`● ○ 1/2 Streak! Next review ${SM2.formatDueLabel(mistakes[gKey])}`);
          }
        }
      } else {
        if (skipped[gKey]) {
          delete skipped[gKey];
          await writeTombstone('skipped', gKey, { paperId: pId, qId: srcQId, lastSkipped: nowIso });
        }
        const prev = mistakes[gKey];
        const sm = SM2.computeNext(prev, false);
        const entry = safeAssign({ key: gKey, paperId: pId, paperTitle: pTitle, qId: srcQId, ch: q.ch || 'General', misses: (prev ? (prev.misses || 0) : 0) + 1, streak: 0, cause: prev ? (prev.cause || '') : '', lastMissed: nowIso, updatedAt: nowIso }, sm);
        mistakes[gKey] = entry; await StorageDB.put('mistakes', entry);
      }
      updateNavBadges();
    }

    async function selectOption(letter) {
      if (!run || run.paused || finishingSession || run.exercise === 'learn' || run.exercise === 'flashcard') return;
      if (!['A', 'B', 'C', 'D'].includes(letter)) return;
      const q = run.questions[run.idx]; if (!q) return;
      if (run.exercise === 'fifty' && getEliminatedFor5050(q).includes(letter)) return;
      if (run.mode !== 'exam' && run.answers[q.id]) return;
      const firstAns = !run.answers[q.id];
      run.answers[q.id] = letter;
      if (run.mode !== 'exam') {
        await handleLeitnerUpdate(q, isAnswerCorrect(q, letter));
        maybeAutoSync();
      }
      if (firstAns) await bumpDailyGoal(1);
      if (!run) return;
      renderCurrentQuestion(0);
      persistActiveSession();
    }

    function flipFlashcard() { if (!run || run.exercise !== 'flashcard') return; run.flashFlipped = !run.flashFlipped; document.getElementById('flash-inner')?.classList.toggle('flipped', run.flashFlipped); }
    async function gradeFlashcard(gotIt) {
      if (!run || run.exercise !== 'flashcard' || gradingLock || finishingSession) return;
      gradingLock = true;
      try {
        const q = run.questions[run.idx]; if (!q) return;
        const rightSet = normalizeAnswers(q.correctAnswer);
        const rightLetter = rightSet[0] || 'A';
        const wrongLetter = ['A', 'B', 'C', 'D'].find(l => !rightSet.includes(l)) || '';
        const prevAns = run.answers[q.id];
        const firstGrade = !prevAns;
        const wasRight = prevAns ? isAnswerCorrect(q, prevAns) : null;
        const startRun = run;
        const startIdx = run.idx;
        run.answers[q.id] = gotIt ? rightLetter : wrongLetter;
        if (firstGrade) {
          await handleLeitnerUpdate(q, gotIt);
          await bumpDailyGoal(1);
          maybeAutoSync();
        } else if (wasRight !== gotIt) {
          await handleLeitnerUpdate(q, gotIt);
          maybeAutoSync();
        }
        if (!run || run !== startRun || run.idx !== startIdx) return;
        const flashEl = document.getElementById('flash-inner');
        const exitCls = gotIt ? 'flash-exit-right' : 'flash-exit-left';
        const willSlide = !!(flashEl && FX.getMotionLevel() !== 'reduced');
        if (willSlide) {
          flashEl.classList.remove('flash-exit-right', 'flash-exit-left', 'flash-enter-in');
          flashEl.classList.add(exitCls);
          await new Promise(resolve => setTimeout(resolve, 165));
        }
        if (!run || run !== startRun || run.idx !== startIdx) {
          flashEl?.classList.remove('flash-exit-right', 'flash-exit-left');
          return;
        }
        if (run.idx < run.questions.length - 1) {
          nextQ();
          const newCard = document.getElementById('flash-inner');
          if (newCard) {
            newCard.classList.remove('flash-exit-right', 'flash-exit-left');
            FX.triggerClassAnim?.(newCard, 'flash-enter-in', 320);
          }
        } else {
          flashEl?.classList.remove('flash-exit-right', 'flash-exit-left');
          promptSubmit();
        }
      } finally {
        gradingLock = false;
      }
    }

    function toggleStrike(letter) {
      if (!run || run.exercise === 'learn' || run.exercise === 'flashcard') return;
      const q = run.questions[run.idx]; if (!q) return;
      if (run.mode !== 'exam' && run.answers[q.id]) return;
      if (run.exercise === 'fifty' && getEliminatedFor5050(q).includes(letter)) return;
      const set = new Set(run.struck[q.id] || []);
      const on = !set.has(letter);
      if (on) set.add(letter); else set.delete(letter);
      run.struck[q.id] = [...set];
      document.querySelector(`#q-options .opt-btn[data-letter="${letter}"]`)?.classList.toggle('struck', on);
      document.querySelector(`#q-options .strike-btn[data-letter="${letter}"]`)?.classList.toggle('active', on);
      persistActiveSession();
    }
    async function tagMistakeCause(gKey, cause, isRunner) {
      if (!mistakes[gKey]) return;
      const nextCause = mistakes[gKey].cause === cause ? '' : cause;
      mistakes[gKey].cause = nextCause;
      mistakes[gKey].updatedAt = new Date().toISOString();
      await StorageDB.put('mistakes', mistakes[gKey]);
      if (isRunner) {
        document.querySelectorAll('#q-cause-chips .cause-chip').forEach(btn => {
          btn.classList.toggle('active', btn.dataset.cause === nextCause);
        });
      } else if (activeReport) renderReviewList(activeReport);
      maybeAutoSync();
      toast(nextCause ? `Tagged: ${nextCause}` : 'Cause cleared');
    }
    async function toggleBookmarkCurrent() {
      if (!run) return;
      const q = run.questions[run.idx]; if (!q) return;
      const gKey = getQGlobalKey(q);
      const pId = q._srcPaperId || run.paperId, qId = q._origId !== undefined ? q._origId : q.id;
      if (bookmarks[gKey]) {
        delete bookmarks[gKey];
        await writeTombstone('bookmarks', gKey, { paperId: pId, qId });
        toast('Bookmark removed');
      } else {
        const nowIso = new Date().toISOString();
        const entry = { key: gKey, paperId: pId, qId, ch: q.ch || 'General', savedAt: nowIso, updatedAt: nowIso };
        bookmarks[gKey] = entry;
        await StorageDB.put('bookmarks', entry);
        toast('★ Starred!');
      }
      const isStarred = !!bookmarks[gKey], starBtn = document.getElementById('btn-star-q');
      if (starBtn) {
        starBtn.textContent = isStarred ? '★ Starred' : '☆ Star';
        starBtn.className = `btn btn-sm ${isStarred ? 'pill-amber' : 'btn-ghost'}`;
      }
      renderPalette();
      maybeAutoSync();
    }
    async function flushPendingNote() {
      if (noteSaveTimer) { clearTimeout(noteSaveTimer); noteSaveTimer = null; }
      if (!pendingNoteWrite) return;
      const { gKey, paperId, qId, text } = pendingNoteWrite; pendingNoteWrite = null;
      const nowIso = new Date().toISOString();
      if (text) {
        await StorageDB.put('notes', { key: gKey, paperId, qId, text, updatedAt: nowIso });
        FX.triggerClassAnim?.(document.getElementById('btn-note-q'), 'card-saved-pulse', 900, { fullOnly: true, respectExam: true });
      }
      else await writeTombstone('notes', gKey, { paperId, qId });
      maybeAutoSync();
    }
    function toggleNoteEditor() { document.getElementById('q-note-editor')?.classList.toggle('hidden'); }
    function saveCurrentNote() {
      if (!run) return;
      const q = run.questions[run.idx]; if (!q) return;
      const gKey = getQGlobalKey(q), text = document.getElementById('q-note-input').value.trim();
      if (text) notes[gKey] = { key: gKey, paperId: q._srcPaperId || run.paperId, qId: q._origId !== undefined ? q._origId : q.id, text, updatedAt: new Date().toISOString() };
      else delete notes[gKey];
      document.getElementById('btn-note-q').textContent = text ? '📝 Note ●' : '📝 Note';
      pendingNoteWrite = { gKey, paperId: q._srcPaperId || run.paperId, qId: q._origId !== undefined ? q._origId : q.id, text };
      if (noteSaveTimer) clearTimeout(noteSaveTimer);
      noteSaveTimer = setTimeout(() => { flushPendingNote(); }, 300);
    }
    function clearResponse() {
      if (!run || run.mode !== 'exam') return;
      const q = run.questions[run.idx]; if (!q) return;
      delete run.answers[q.id];
      document.querySelectorAll('#q-options .opt-btn.selected').forEach(el => el.classList.remove('selected'));
      renderPalette();
      persistActiveSession();
    }
    function toggleMarkReview() {
      if (!run) return;
      const q = run.questions[run.idx]; if (!q) return;
      const id = q.id;
      if (run.marked[id]) delete run.marked[id]; else run.marked[id] = true;
      const isMarked = !!run.marked[id], mBtn = document.getElementById('btn-mark-review');
      if (mBtn) {
        mBtn.textContent = isMarked ? '⚑ Marked' : '⚑ Mark';
        mBtn.className = `btn btn-sm ${isMarked ? 'pill-purple' : 'btn-ghost'}`;
      }
      renderPalette();
      persistActiveSession();
    }
    function toggleHint() { document.getElementById('q-hint-box')?.classList.toggle('hidden'); }
    function prevQ() { if (!run || run.idx <= 0) return; flushPendingNote(); run.idx--; renderCurrentQuestion(-1); persistActiveSession(); }
    function nextQ() { if (!run || run.idx >= run.questions.length - 1) return; flushPendingNote(); run.idx++; renderCurrentQuestion(1); persistActiveSession(); }
    function jumpToQ(i) { if (!run || i < 0 || i >= run.questions.length) return; flushPendingNote(); const dir = i > run.idx ? 1 : -1; run.idx = i; renderCurrentQuestion(dir); togglePalette(false); persistActiveSession(); }
    function isDesktopPaletteDocked() {
      return typeof window !== 'undefined' && window.innerWidth >= 981 && !document.body.classList.contains('zen-mode');
    }
    function syncPaletteInteractivity(open = false) {
      const p = document.getElementById('palette-panel');
      if (!p) return;
      if (isDesktopPaletteDocked()) {
        try { p.inert = false; } catch {}
        p.removeAttribute('aria-hidden');
      } else {
        p.setAttribute('aria-hidden', String(!open));
        try { p.inert = !open; } catch {}
      }
    }
    function togglePalette(force) {
      const p = document.getElementById('palette-panel'), b = document.getElementById('palette-backdrop');
      if (!p) return;
      const wasOpen = p.classList.contains('open');
      const open = typeof force === 'boolean' ? force : !wasOpen;
      p.classList.toggle('open', open);
      b?.classList.toggle('open', open);
      syncPaletteInteractivity(open);
      if (open && !wasOpen) pushBackSentinel();
      else if (!open && wasOpen) maybeReleaseBackSentinel();
    }
    function toggleCalculator(force) {
      const el = document.getElementById('calc-drawer'); if (!el) return;
      const wasOpen = isOverlayOpen('calc-drawer');
      const open = typeof force === 'boolean' ? force : !wasOpen;
      if (open) {
        openToolDrawer(el);
        if (!wasOpen) pushBackSentinel();
        if (window.innerWidth < 900) {
          closeToolDrawer(document.getElementById('pad-drawer'));
          closeToolDrawer(document.getElementById('formula-drawer'));
        }
        Calc.render();
      } else {
        if (!el.classList.contains('open') || el.classList.contains('is-closing')) return;
        closeToolDrawer(el, () => {
          syncToolActiveButtons();
          maybeReleaseBackSentinel();
        });
      }
      syncToolActiveButtons();
    }
    function toggleScratchpad(force) {
      const el = document.getElementById('pad-drawer'); if (!el) return;
      const wasOpen = isOverlayOpen('pad-drawer');
      const open = typeof force === 'boolean' ? force : !wasOpen;
      if (open) {
        openToolDrawer(el);
        if (!wasOpen) pushBackSentinel();
        if (window.innerWidth < 900) {
          closeToolDrawer(document.getElementById('calc-drawer'));
          closeToolDrawer(document.getElementById('formula-drawer'));
        }
        Pad.ensureInit();
        setTimeout(() => { Pad.resize(); Pad.syncModePill?.(true); }, 60);
      } else {
        if (!el.classList.contains('open') || el.classList.contains('is-closing')) return;
        closeToolDrawer(el, () => {
          syncToolActiveButtons();
          maybeReleaseBackSentinel();
        });
      }
      syncToolActiveButtons();
    }
    function cycleFontSize() { fontScaleIdx = (fontScaleIdx + 1) % FONT_SCALES.length; document.documentElement.style.setProperty('--q-font-scale', FONT_SCALES[fontScaleIdx]); toast(`Text size: ${['Compact', 'Standard', 'Large'][fontScaleIdx]}`); }
    function toggleZenMode() {
      const on = document.body.classList.toggle('zen-mode');
      if (on) { closeSidebarDrawer(); closeToolsMenu(); }
      syncPaletteInteractivity(!!document.getElementById('palette-panel')?.classList.contains('open'));
      const bz = document.getElementById('btn-zen');
      if (bz) { bz.textContent = on ? '✕ Exit Zen' : '⛶ Zen'; bz.classList.toggle('tool-active', on); }
    }
    function setPaletteFilter(f) { paletteFilter = f; document.querySelectorAll('#pal-filter-bar .pal-filter-btn').forEach(b => b.classList.toggle('active', b.dataset.pf === f)); syncAllSlidePills(false); renderPalette(); }
    function jumpNextUnanswered() {
      if (!run) return; const n = run.questions.length;
      for (let off = 1; off <= n; off++) { const idx = (run.idx + off) % n; if (!run.answers[run.questions[idx].id]) { jumpToQ(idx); return; } }
      toast('✓ All questions answered!');
    }

    function renderPalette() {
      if (!run) return;
      const isExam = run.mode === 'exam', isLearn = run.exercise === 'learn';
      let ansCount = 0, markCount = 0, rightCount = 0, wrongCount = 0;
      const htmlItems = [];
      run.questions.forEach((q, i) => {
        const ans = run.answers[q.id], mk = !!run.marked[q.id], vis = !!run.visited[q.id], star = !!bookmarks[getQGlobalKey(q)];
        if (ans) { ansCount++; if (!isExam && !isLearn) { if (isAnswerCorrect(q, ans)) rightCount++; else wrongCount++; } }
        if (mk) markCount++;
        if (paletteFilter === 'unanswered' && ans) return;
        if (paletteFilter === 'marked' && !mk) return;
        if (paletteFilter === 'starred' && !star) return;
        let cls = 'pal-btn'; if (i === run.idx) cls += ' current'; if (star) cls += ' starred';
        if (isExam) { if (ans && mk) cls += ' ans-marked'; else if (mk) cls += ' marked'; else if (ans) cls += ' ans'; else if (vis) cls += ' visited'; }
        else if (isLearn) { if (ans) cls += ' ans'; else if (vis) cls += ' visited'; }
        else { if (ans) cls += isAnswerCorrect(q, ans) ? ' ans' : ' ans-wrong'; else if (vis) cls += ' visited'; }
        htmlItems.push(`<button type="button" class="${cls}" onclick="App.jumpToQ(${i})">${escHtml(q.id)}</button>`);
      });
      const grid = document.getElementById('palette-grid');
      grid.innerHTML = htmlItems.length ? htmlItems.join('') : '<div class="muted" style="grid-column:1/-1;font-size:12px;text-align:center;padding:12px 0;">None in this filter.</div>';
      document.getElementById('pal-stat-ans').textContent = `${ansCount} ${isLearn ? 'Done' : 'Ans'}`;
      document.getElementById('pal-stat-mark').textContent = `${markCount} Mark`;
      document.getElementById('pal-stat-left').textContent = `${run.questions.length - ansCount} Left`;
      const scoreEl = document.getElementById('pal-live-score');
      if (scoreEl) {
        if (!isExam && !isLearn && ansCount > 0) {
          const pos = run.paper?.positiveMarks ?? 1, neg = run.paper?.negativeMarks ?? 0.25;
          const net = +((rightCount * pos) - (wrongCount * neg)).toFixed(2);
          scoreEl.innerHTML = `<span class="muted">Live Score</span><strong style="color:${net >= 0 ? 'var(--green)' : 'var(--red)'};">${net >= 0 ? '+' : ''}${net} (${rightCount}✓ ${wrongCount}✗)</strong>`;
          scoreEl.classList.remove('hidden');
        } else scoreEl.classList.add('hidden');
      }
      const curBtn = grid.querySelector('.pal-btn.current');
      if (curBtn) {
        const top = curBtn.offsetTop - grid.offsetTop, bot = top + curBtn.offsetHeight;
        if (top < grid.scrollTop) grid.scrollTop = Math.max(0, top - 6);
        else if (bot > grid.scrollTop + grid.clientHeight) grid.scrollTop = bot - grid.clientHeight + 6;
        if (run.idx !== lastPalettePopIdx) {
          lastPalettePopIdx = run.idx;
          FX.triggerClassAnim?.(curBtn, 'chip-pop', 280, { fullOnly: true, respectExam: true });
        }
      }
    }

    function pauseSession() {
      if (!run) return;
      run.paused = true; stopTimer(); persistActiveSession();
      pushBackSentinel();
      const total = run.questions.length, answered = Object.keys(run.answers).length;
      document.getElementById('pause-paper-title').textContent = run.paperTitle;
      document.getElementById('pause-time-line').textContent = run.mode === 'exam' ? `Remaining: ${fmtHMS(Math.max(0, run.durationSec - run.elapsedSec))} · Clock frozen` : `Elapsed: ${fmtHMS(run.elapsedSec)} · Question hidden`;
      document.getElementById('pause-stat-ans').textContent = answered;
      document.getElementById('pause-stat-left').textContent = Math.max(0, total - answered);
      document.getElementById('pause-stat-cur').textContent = `#${run.idx + 1}`;
      document.getElementById('pause-overlay').classList.add('open');
    }
    function resumeFromPause() { if (!run) return; run.paused = false; document.getElementById('pause-overlay').classList.remove('open'); startTimer(); toast('▶ Resumed'); }
    function submitFromPause() { if (!run) return; document.getElementById('pause-overlay').classList.remove('open'); run.exercise === 'learn' ? finishLearnSession() : promptSubmit(); }

    function openShortcutsModal() {
      openModal('⌨ Keyboard & iPad Shortcuts', `<div class="q-table-wrap" style="margin-top:0;"><table class="styled-table"><thead><tr><th>Shortcut</th><th>Action</th></tr></thead><tbody>
        <tr><td><strong>⌘K / Ctrl+K</strong></td><td>Open Global Command Palette (search papers, chapters, Econ terms, actions)</td></tr>
        <tr><td><strong>A / B / C / D</strong></td><td>Select option A–D (when Calculator is closed)</td></tr>
        <tr><td><strong>← / →</strong> or Swipe</td><td>Previous / Next question</td></tr>
        <tr><td><strong>Space</strong></td><td>Reveal solution (Learn Mode) or flip 3D Flashcard</td></tr>
        <tr><td><strong>1 / 2</strong></td><td>Grade Learn Mode or Glossary 3D card</td></tr>
        <tr><td><strong>P</strong></td><td>Pause / Resume &amp; freeze timers</td></tr>
        <tr><td><strong>C / F / S</strong></td><td>Toggle Calculator / Formulas / Scratchpad</td></tr>
        <tr><td><strong>H / M</strong></td><td>Hint (Practice) / Mark for Review (Exam)</td></tr>
        <tr><td><strong>/</strong></td><td>Focus Library or Glossary search</td></tr>
        <tr><td><strong>Esc</strong></td><td>Close palette, modal, or drawer</td></tr>
      </tbody></table></div>`);
    }

    function buildSessionSnapshot(r) {
      if (!r) return null;
      return {
        id: 'active', paperId: r.paperId, paperTitle: r.paperTitle,
        qIds: Array.isArray(r.qIds) ? [...r.qIds] : [],
        mode: r.mode, exercise: r.exercise, isRevision: !!r.isRevision,
        customQuestions: r.isRevision ? r.questions : null,
        idx: r.idx,
        answers: safeAssign({}, r.answers),
        confidence: safeAssign({}, r.confidence),
        marked: safeAssign({}, r.marked),
        struck: safeAssign({}, r.struck),
        eliminated5050: safeAssign({}, r.eliminated5050),
        visited: safeAssign({}, r.visited),
        timePerQ: safeAssign({}, r.timePerQ),
        elapsedSec: r.elapsedSec, durationSec: r.durationSec, startedAt: r.startedAt,
        learnGraded: r.learnGraded || 0
      };
    }

    async function persistActiveSession(snapshotRun = null) {
      const snap = snapshotRun
        ? (snapshotRun.id === 'active' ? snapshotRun : buildSessionSnapshot(snapshotRun))
        : buildSessionSnapshot(run);
      if (!snap) return;
      savedSession = snap;
      await flushPendingNote();
      await StorageDB.put('sessions', snap);
    }

    async function saveAndExitRunner() {
      const snap = buildSessionSnapshot(run);
      if (run) run.paused = false;
      await persistActiveSession(snap);
      run = null;
      resetRunnerShell();
      toast('💾 Session saved!'); nav('home');
    }

    function filterMapToValidIds(obj, validIdSet) {
      const out = {};
      if (!obj || typeof obj !== 'object') return out;
      Object.entries(obj).forEach(([k, v]) => {
        if (!UNSAFE_KEYS.has(k) && validIdSet.has(String(k))) out[k] = v;
      });
      return out;
    }

    async function resumeSavedSession() {
      if (!savedSession) return;
      if (savedSession.isRevision && Array.isArray(savedSession.customQuestions) && savedSession.customQuestions.length) {
        const paperMap = new Map(papers.map(p => [p.id, p]));
        const refreshedQs = savedSession.customQuestions.map(origQ => {
          const srcPId = origQ._srcPaperId || savedSession.paperId;
          const srcQId = origQ._origId !== undefined ? origQ._origId : origQ.id;
          const srcP = paperMap.get(srcPId);
          const freshQ = srcP && srcP.questions.find(x => String(x.id) === String(srcQId));
          if (freshQ) {
            return safeAssign({}, freshQ, { id: origQ.id, _origId: origQ._origId !== undefined ? origQ._origId : freshQ.id, _srcPaperId: srcPId, _srcPaperTitle: srcP.title, _key: origQ._key || `${srcPId}::${srcQId}` });
          }
          return origQ;
        });
        const validSet = new Set(refreshedQs.map(q => String(q.id)));
        const sanitizedRestore = safeAssign({}, savedSession, {
          answers: filterMapToValidIds(savedSession.answers, validSet),
          confidence: filterMapToValidIds(savedSession.confidence, validSet),
          marked: filterMapToValidIds(savedSession.marked, validSet),
          struck: filterMapToValidIds(savedSession.struck, validSet),
          eliminated5050: filterMapToValidIds(savedSession.eliminated5050, validSet),
          visited: filterMapToValidIds(savedSession.visited, validSet),
          timePerQ: filterMapToValidIds(savedSession.timePerQ, validSet)
        });
        startSession({ paper: { id: savedSession.paperId, title: savedSession.paperTitle, subject: inferSyntheticSubject(refreshedQs), positiveMarks: 1, negativeMarks: savedSession.exercise === 'learn' ? 0 : 0.25, glossary: {} }, questions: refreshedQs, mode: savedSession.mode, exercise: savedSession.exercise, durationSec: savedSession.durationSec, isRevision: true, restore: sanitizedRestore });
        return;
      }
      const p = papers.find(x => x.id === savedSession.paperId); if (!p) { await discardSavedSession(); return; }
      const qMap = new Map(p.questions.map(q => [String(q.id), q]));
      const qs = (Array.isArray(savedSession.qIds) ? savedSession.qIds : []).map(id => qMap.get(String(id))).filter(Boolean);
      if (!qs.length) { await discardSavedSession(); return; }
      const validSet = new Set(qs.map(q => String(q.id)));
      const sanitizedRestore = safeAssign({}, savedSession, {
        answers: filterMapToValidIds(savedSession.answers, validSet),
        confidence: filterMapToValidIds(savedSession.confidence, validSet),
        marked: filterMapToValidIds(savedSession.marked, validSet),
        struck: filterMapToValidIds(savedSession.struck, validSet),
        eliminated5050: filterMapToValidIds(savedSession.eliminated5050, validSet),
        visited: filterMapToValidIds(savedSession.visited, validSet),
        timePerQ: filterMapToValidIds(savedSession.timePerQ, validSet)
      });
      startSession({ paper: p, questions: qs, mode: savedSession.mode, exercise: savedSession.exercise, durationSec: savedSession.durationSec, restore: sanitizedRestore });
    }
    async function discardSavedSession() {
      await StorageDB.del('sessions', 'active'); savedSession = null;
      if (currentView !== 'runner') { run = null; setExamLockButtons(false); }
      renderHome(false); toast('Saved session cleared.');
    }

    function promptSubmit() {
      if (!run) return;
      if (run.exercise === 'learn') { finishLearnSession(); return; }
      const total = run.questions.length, answered = Object.keys(run.answers).length, marked = Object.keys(run.marked).length;
      openModal('Submit Attempt?', `<div class="grid-3 mb-3">
          <div class="stat-card"><div class="stat-label">Answered</div><div class="stat-val" style="color:var(--green);">${answered}</div></div>
          <div class="stat-card"><div class="stat-label">Skipped</div><div class="stat-val" style="color:var(--amber);">${Math.max(0, total - answered)}</div></div>
          <div class="stat-card"><div class="stat-label">Marked</div><div class="stat-val" style="color:var(--purple);">${marked}</div></div>
        </div>
        <p class="muted" style="font-size:13.5px;">Skipped questions go straight to <strong>Learn Mode</strong> so you won't forget to learn them before exam day.</p>
        <div class="flex-between mt-3"><button class="btn btn-ghost" onclick="App.closeModal()">Keep Solving</button><button class="btn btn-exam" onclick="App.closeModal(); App.finishSession();">Submit &amp; Analyze</button></div>`);
    }

    async function finishSession() {
      if (!run || finishingSession) return;
      finishingSession = true;
      try {
        stopTimer();
        await flushPendingNote();
        closeModal();
        const finishedRun = run;
        const pos = finishedRun.paper.positiveMarks ?? 1, neg = finishedRun.paper.negativeMarks ?? 0.25;
        let correct = 0, wrong = 0, skippedCnt = 0; const chapterMap = {};
        const qSnapshots = finishedRun.questions.map(q => {
          const chosen = finishedRun.answers[q.id] || null, t = finishedRun.timePerQ[q.id] || 0, ch = q.ch || 'General';
          const conf = (finishedRun.confidence && finishedRun.confidence[q.id]) || '';
          if (!chapterMap[ch]) chapterMap[ch] = { ch, total: 0, correct: 0, wrong: 0, skipped: 0, timeSec: 0 };
          chapterMap[ch].total++; chapterMap[ch].timeSec += t;
          let status = 'skipped';
          if (!chosen) { skippedCnt++; chapterMap[ch].skipped++; }
          else if (isAnswerCorrect(q, chosen)) { correct++; chapterMap[ch].correct++; status = 'correct'; }
          else { wrong++; chapterMap[ch].wrong++; status = 'wrong'; }
          return { id: q.id, origId: q._origId !== undefined ? q._origId : q.id, paperId: q._srcPaperId || finishedRun.paperId, ch, chosen, confidence: conf, correctAnswer: q.correctAnswer, status, timeSec: t };
        });
        const maxMarks = finishedRun.questions.length * pos, negLost = +(wrong * neg).toFixed(2);
        const score = +((correct * pos) - negLost).toFixed(2);
        const nowIso = new Date().toISOString();
        const attemptRecord = {
          id: 'att_' + Date.now(), paperId: finishedRun.paperId, paperTitle: finishedRun.paperTitle, mode: finishedRun.mode, exercise: finishedRun.exercise,
          date: nowIso, positiveMarks: pos, negativeMarks: neg, score, maxMarks, pct: maxMarks > 0 ? +((score / maxMarks) * 100).toFixed(1) : 0,
          accuracy: (correct + wrong) > 0 ? +((correct / (correct + wrong)) * 100).toFixed(1) : 0,
          correct, wrong, skipped: skippedCnt, negLost, totalTimeSec: finishedRun.elapsedSec,
          avgPaceSec: +(finishedRun.elapsedSec / Math.max(1, finishedRun.questions.length)).toFixed(1),
          chapterStats: Object.values(chapterMap), items: qSnapshots
        };
        await StorageDB.put('attempts', attemptRecord);
        for (const q of finishedRun.questions) {
          const chosen = finishedRun.answers[q.id], gKey = getQGlobalKey(q), pId = q._srcPaperId || finishedRun.paperId, pTitle = q._srcPaperTitle || finishedRun.paperTitle;
          const srcQId = q._origId !== undefined ? q._origId : q.id;
          if (!chosen) {
            const prevS = skipped[gKey];
            const entry = { key: gKey, paperId: pId, paperTitle: pTitle, qId: srcQId, ch: q.ch || 'General', timesSkipped: (prevS ? (prevS.timesSkipped || 0) : 0) + 1, stage: 'learn', ease: (prevS && prevS.ease) || 2.3, interval: 0, dueAt: nowIso, lastSkipped: nowIso, updatedAt: nowIso };
            skipped[gKey] = entry;
            await StorageDB.put('skipped', entry);
          } else if (finishedRun.mode === 'exam') await handleLeitnerUpdate(q, isAnswerCorrect(q, chosen), { silentFx: true });
        }
        await StorageDB.del('sessions', 'active'); savedSession = null; run = null;
        resetRunnerShell();
        await reloadState();
        maybeAutoSync();
        openAnalytics(attemptRecord, true);
      } finally {
        finishingSession = false;
      }
    }

    /* ---------- ANALYTICS, SKIPPED RESCUE BANNER & CHARTS ---------- */
    function openAnalytics(attempt, celebrate = false) {
      activeReport = attempt; reviewFilter = 'all';
      nav('analytics', {
        afterSwap: () => {
          document.getElementById('an-title').textContent = attempt.paperTitle;
          document.getElementById('an-subtitle').textContent = `${attempt.mode === 'exam' ? 'ICAI CBT Exam' : 'Practice / Drill'} · ${new Date(attempt.date).toLocaleString()}`;
          document.getElementById('an-score').textContent = `${attempt.score} / ${attempt.maxMarks}`;

          const skipBanner = document.getElementById('an-skipped-rescue');
          if (skipBanner) {
            if (attempt.skipped > 0) {
              document.getElementById('an-skip-rescue-title').textContent = `You skipped ${attempt.skipped} question${attempt.skipped === 1 ? '' : 's'} — learn them now before you forget!`;
              skipBanner.classList.remove('hidden');
            } else skipBanner.classList.add('hidden');
          }

          let grade = '<span class="pill pill-red">Needs Push (&lt;40%)</span>', gaugeCol = 'var(--red)';
          if (attempt.pct >= 70) { grade = '<span class="pill pill-green">🏆 Distinction (≥70%)</span>'; gaugeCol = 'var(--green)'; }
          else if (attempt.pct >= 60) { grade = '<span class="pill pill-blue">★ First Class (≥60%)</span>'; gaugeCol = 'var(--accent)'; }
          else if (attempt.pct >= 40) { grade = '<span class="pill pill-amber">✓ ICAI Pass (≥40%)</span>'; gaugeCol = 'var(--amber)'; }
          document.getElementById('an-grade-badge').innerHTML = grade;
          const fg = document.getElementById('an-gauge-fg'), clampedPct = Math.max(0, Math.min(100, attempt.pct));
          const targetGaugeOff = (GAUGE_CIRC * (1 - clampedPct / 100)).toFixed(2);
          if (fg) {
            fg.style.stroke = gaugeCol;
            if (FX.getMotionLevel() !== 'reduced' && typeof requestAnimationFrame === 'function') {
              fg.style.strokeDashoffset = GAUGE_CIRC.toFixed(2);
              fg.setAttribute?.('stroke-dashoffset', GAUGE_CIRC.toFixed(2));
              requestAnimationFrame(() => requestAnimationFrame(() => {
                if (activeReport !== attempt) return;
                fg.style.strokeDashoffset = targetGaugeOff;
                fg.setAttribute?.('stroke-dashoffset', targetGaugeOff);
              }));
            } else {
              fg.style.strokeDashoffset = targetGaugeOff;
              fg.setAttribute?.('stroke-dashoffset', targetGaugeOff);
            }
          }
          const gaugePctEl = document.getElementById('an-gauge-pct');
          const accEl = document.getElementById('an-acc');
          const paceEl = document.getElementById('an-pace');
          if (gaugePctEl?.dataset) gaugePctEl.dataset.countTarget = String(Number(attempt.pct || 0));
          if (accEl?.dataset) accEl.dataset.countTarget = String(Number(attempt.accuracy || 0));
          if (paceEl?.dataset) paceEl.dataset.countTarget = String(Number(attempt.avgPaceSec || 0));
          FX.animateNumber(gaugePctEl, Number(attempt.pct || 0), { suffix: '%', decimals: 1, duration: 850 });
          FX.animateNumber(accEl, attempt.accuracy, { suffix: '%', decimals: 1, duration: 650 });
          FX.animateNumber(paceEl, attempt.avgPaceSec, { suffix: 's', decimals: 1, duration: 580 });
          if (celebrate && attempt.pct >= 60) setTimeout(() => FX.confetti({ count: attempt.pct >= 70 ? 80 : 48, spread: 1.1 }), 200);
          document.getElementById('an-breakdown').textContent = `${attempt.correct}✓ · ${attempt.wrong}✗ · ${attempt.skipped} skip`;
          document.getElementById('an-total-time').textContent = `${Math.floor(attempt.totalTimeSec / 60)}m ${attempt.totalTimeSec % 60}s`;
          document.getElementById('an-neg-impact').textContent = `Negative marks deducted: −${attempt.negLost}`;
          document.getElementById('btn-drill-wrong').classList.toggle('hidden', (attempt.wrong + attempt.skipped) === 0);
          document.getElementById('btn-blitz-skipped').classList.toggle('hidden', attempt.skipped === 0);
          const chStats = attempt.chapterStats || [];
          const strengths = chStats.filter(c => c.total > 0 && (c.correct / c.total) >= 0.75);
          const weaknesses = chStats.filter(c => c.total > 0 && (c.correct / c.total) < 0.60);
          document.getElementById('an-strengths').innerHTML = strengths.length ? strengths.map(c => `<span class="pill pill-green">${escHtml(c.ch)} · ${Math.round((c.correct / c.total) * 100)}%</span>`).join('') : '<span class="muted" style="font-size:13px;">No chapter ≥75% yet.</span>';
          document.getElementById('an-weaknesses').innerHTML = weaknesses.length ? weaknesses.map(c => `<span class="pill pill-red">${escHtml(c.ch)} · ${Math.round((c.correct / c.total) * 100)}%</span>`).join('') : '<span class="pill pill-green">Zero weak chapters!</span>';
          renderConfidenceRoi(attempt);
          ['chapter', 'pacing', 'quadrant', 'trend'].forEach(k => { document.getElementById(`wrap-chart-${k}`).classList.remove('hidden'); document.getElementById(`table-chart-${k}`).classList.add('hidden'); });
          renderAllCharts(attempt);
          renderReviewList(attempt);
          syncAllSlidePills(true);
        }
      });
    }

    function renderConfidenceRoi(attempt) {
      const items = (attempt.items || []).filter(i => i.status !== 'skipped');
      const grid = document.getElementById('an-roi-grid');
      const srcP = papers.find(x => x.id === attempt.paperId);
      const pos = attempt.positiveMarks ?? srcP?.positiveMarks ?? 1;
      const neg = attempt.negativeMarks ?? (attempt.exercise === 'learn' ? 0 : (srcP?.negativeMarks ?? 0.25));
      if (!items.some(i => i.confidence)) { grid.innerHTML = `<div class="muted" style="grid-column:1/-1;font-size:13px;">Tap <strong>Sure / 50-50 / Guess</strong> while solving to see your +${pos} / −${neg} ROI here.</div>`; return; }
      grid.innerHTML = [{ key: 'sure', label: '✓ Sure Picks', color: 'var(--green)' }, { key: 'fifty', label: '⚖ 50-50 Calls', color: 'var(--amber)' }, { key: 'guess', label: '🎲 Pure Guesses', color: 'var(--purple)' }, { key: '', label: 'Untagged', color: 'var(--text-2)' }].map(b => {
        const sub = items.filter(i => (i.confidence || '') === b.key), c = sub.filter(i => i.status === 'correct').length, w = sub.filter(i => i.status === 'wrong').length, tot = sub.length;
        const acc = tot ? (c / tot) * 100 : 0, net = +((c * pos) - (w * neg)).toFixed(2);
        return `<div class="roi-card"><div style="font-size:12px;font-weight:700;color:${b.color};">${b.label}</div><div style="font-size:20px;font-weight:800;color:${net >= 0 ? 'var(--text-0)' : 'var(--red)'};">${net >= 0 ? '+' : ''}${net}</div><div class="muted" style="font-size:11.8px;">${tot ? `${acc.toFixed(0)}% (${c}✓/${w}✗)` : '0 picks'}</div></div>`;
      }).join('');
    }

    function buildChartConfig(type, attempt) {
      const isLight = uiTheme === 'daylight';
      const tickCol = isLight ? '#475569' : '#94a3b8';
      const lblCol = isLight ? '#1e293b' : '#cbd5e1';
      const gridCol = isLight ? 'rgba(15,23,42,0.09)' : 'rgba(148,163,184,0.12)';
      const chStats = attempt.chapterStats || [], items = attempt.items || [];
      if (type === 'chapter') {
        const pcts = chStats.map(c => c.total ? +((c.correct / c.total) * 100).toFixed(1) : 0);
        return { type: 'bar', data: { labels: chStats.map(c => c.ch), datasets: [{ label: 'Accuracy %', data: pcts, backgroundColor: pcts.map(v => v >= 75 ? '#10b981' : v >= 50 ? '#f59e0b' : '#f43f5e'), borderRadius: 6 }] }, options: { responsive: true, maintainAspectRatio: false, indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: { min: 0, max: 100, ticks: { color: tickCol }, grid: { color: gridCol } }, y: { ticks: { color: lblCol, font: { size: 11 } }, grid: { display: false } } } } };
      }
      if (type === 'pacing') return { type: 'bar', data: { labels: items.map(it => `Q${it.id}`), datasets: [{ label: 'Time (s)', data: items.map(it => it.timeSec), backgroundColor: items.map(it => it.status === 'correct' ? '#10b981' : it.status === 'wrong' ? '#f43f5e' : '#64748b'), borderRadius: 3 }, { label: '72s Target', type: 'line', data: items.map(() => 72), borderColor: '#f59e0b', borderDash: [5, 5], pointRadius: 0, borderWidth: 1.5 }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { color: lblCol, boxWidth: 12 } } }, scales: { x: { ticks: { color: tickCol, maxTicksLimit: 20 }, grid: { display: false } }, y: { beginAtZero: true, ticks: { color: tickCol }, grid: { color: gridCol } } } } };
      if (type === 'quadrant') return { type: 'scatter', data: { datasets: [{ label: 'Correct', data: items.filter(i => i.status === 'correct').map(i => ({ x: i.timeSec, y: 1, q: i.id })), backgroundColor: '#10b981', pointRadius: 5 }, { label: 'Wrong', data: items.filter(i => i.status === 'wrong').map(i => ({ x: i.timeSec, y: 0, q: i.id })), backgroundColor: '#f43f5e', pointRadius: 5 }, { label: 'Skipped', data: items.filter(i => i.status === 'skipped').map(i => ({ x: i.timeSec, y: 0.5, q: i.id })), backgroundColor: '#94a3b8', pointRadius: 4 }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { color: lblCol } } }, scales: { x: { beginAtZero: true, ticks: { color: tickCol }, grid: { color: gridCol } }, y: { min: -0.25, max: 1.25, ticks: { color: lblCol, callback: v => v === 1 ? 'Correct' : v === 0 ? 'Wrong' : v === 0.5 ? 'Skipped' : '' }, grid: { color: gridCol } } } } };
      const hist = [...attempts].reverse();
      return { type: 'line', data: { labels: hist.map((a, i) => `#${i + 1}`), datasets: [{ label: 'Score %', data: hist.map(a => a.pct), borderColor: '#0284c7', backgroundColor: 'rgba(2,132,199,0.14)', fill: true, tension: 0.32, pointRadius: 4 }, { label: 'Pass (40%)', data: hist.map(() => 40), borderColor: '#10b981', borderDash: [5, 5], pointRadius: 0, borderWidth: 1.5 }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { color: lblCol } } }, scales: { x: { ticks: { color: tickCol }, grid: { display: false } }, y: { min: 0, max: 100, ticks: { color: tickCol }, grid: { color: gridCol } } } } };
    }

    function makeSimpleTable(caption, headers, rows) {
      return `<table class="styled-table"><caption>${escHtml(caption)}</caption><thead><tr>${headers.map(h => `<th>${escHtml(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${escHtml(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    }
    function renderAllCharts(attempt) {
      Object.values(charts).forEach(c => { try { c.destroy(); } catch {} }); charts = {};
      if (typeof Chart !== 'undefined') ['chapter', 'pacing', 'quadrant', 'trend'].forEach(k => { const ctx = document.getElementById(`chart-${k}`); if (ctx) charts[k] = new Chart(ctx, buildChartConfig(k, attempt)); });
      document.getElementById('table-chart-chapter').innerHTML = makeSimpleTable('Chapter Breakdown', ['Chapter', '✓', '✗', 'Skip', 'Total', 'Acc%', 'Avg s'], (attempt.chapterStats || []).map(c => [c.ch, c.correct, c.wrong, c.skipped, c.total, `${c.total ? Math.round(c.correct / c.total * 100) : 0}%`, `${c.total ? Math.round(c.timeSec / c.total) : 0}s`]));
      document.getElementById('table-chart-pacing').innerHTML = makeSimpleTable('Per-Question Pacing', ['Q#', 'Chapter', 'Result', 'Time'], (attempt.items || []).map(i => [`Q${i.id}`, i.ch, String(i.status || '').toUpperCase(), `${i.timeSec}s`]));
      const it = attempt.items || [];
      document.getElementById('table-chart-quadrant').innerHTML = makeSimpleTable('Speed vs Accuracy', ['Quadrant', 'Count'], [['Fast & Correct (≤72s)', it.filter(i => i.status === 'correct' && i.timeSec <= 72).length], ['Slow & Correct (>72s)', it.filter(i => i.status === 'correct' && i.timeSec > 72).length], ['Rushed Mistakes (≤72s)', it.filter(i => i.status === 'wrong' && i.timeSec <= 72).length], ['Time Traps (>72s Wrong)', it.filter(i => i.status === 'wrong' && i.timeSec > 72).length]]);
      document.getElementById('table-chart-trend').innerHTML = makeSimpleTable('Score History', ['Run', 'Date', 'Paper', 'Score', '%'], [...attempts].reverse().map((a, idx) => [`#${idx + 1}`, new Date(a.date).toLocaleDateString(), a.paperTitle, `${a.score}/${a.maxMarks}`, `${a.pct}%`]));
    }
    function toggleChartTable(k) { const w = document.getElementById(`wrap-chart-${k}`), t = document.getElementById(`table-chart-${k}`); const show = t.classList.contains('hidden'); t.classList.toggle('hidden', !show); w.classList.toggle('hidden', show); }
    function expandChart(k) {
      if (!activeReport) return;
      openModal({ chapter:'Chapter Accuracy', pacing:'Per-Question Pacing', quadrant:'Speed vs Accuracy', trend:'Score Trend' }[k], `<div style="height:64vh;min-height:360px;position:relative;"><canvas id="modal-chart-canvas"></canvas></div>`, true);
      if (typeof Chart !== 'undefined') { if (modalChart) { try { modalChart.destroy(); } catch {} } modalChart = new Chart(document.getElementById('modal-chart-canvas'), buildChartConfig(k, activeReport)); }
    }
    function setReviewFilter(f) {
      const changed = f !== reviewFilter;
      reviewFilter = f;
      document.querySelectorAll('#review-filters button').forEach(b => { b.className = `btn btn-sm ${b.dataset.rf === f ? 'btn-primary' : 'btn-ghost'}`; });
      syncAllSlidePills(false);
      if (activeReport) {
        renderReviewList(activeReport);
        if (changed) FX.triggerClassAnim?.(document.getElementById('review-list'), 'filter-settle', 250);
      }
    }

    function renderReviewList(attempt) {
      const paperMap = new Map(papers.map(p => [p.id, p]));
      const filtered = (attempt.items || []).filter(i => i && (reviewFilter === 'all' || i.status === reviewFilter));
      const list = document.getElementById('review-list');
      if (!filtered.length) { list.innerHTML = '<div class="muted">No questions match this filter.</div>'; return; }
      list.innerHTML = filtered.map(it => {
        const srcPId = it.paperId || attempt.paperId, srcQId = it.origId !== undefined ? it.origId : it.id;
        const srcP = paperMap.get(srcPId), q = srcP && Array.isArray(srcP.questions) ? srcP.questions.find(x => String(x.id) === String(srcQId)) : null;
        const gKey = `${srcPId}::${srcQId}`, pillCls = it.status === 'correct' ? 'pill-green' : it.status === 'wrong' ? 'pill-red' : 'pill-amber';
        const correctStr = q
          ? normalizeAnswers(q.correctAnswer).join(' / ')
          : (it.correctAnswer !== undefined && it.correctAnswer !== null ? (normalizeAnswers(it.correctAnswer).join(' / ') || '—') : '—');
        let stemSvgBlock = '', expSvgBlock = '', keyBanner = '';
        if (q) {
          if (q.svg) { const sKey = `rev-stem-${srcPId}-${srcQId}`; svgRegistry[sKey] = { svg: sanitizeSVG(q.svg), caption: q.svgCaption || `Q${it.id} Diagram` }; stemSvgBlock = renderSvgHtml(q.svg, q.svgCaption, sKey); }
          if (q.explanationSvg) { const eKey = `rev-exp-${srcPId}-${srcQId}`; svgRegistry[eKey] = { svg: sanitizeSVG(q.explanationSvg), caption: q.explanationSvgCaption || `Visual Explanation` }; expSvgBlock = `<div class="exp-svg-wrap">${renderSvgHtml(q.explanationSvg, q.explanationSvgCaption || 'Visual Explanation', eKey)}</div>`; }
          const kc = extractKeyCheck(q);
          if (kc) {
            const kcState = getKeyCheckBannerState(q, kc);
            const kcAction = kc.aiSuggestedKey.length
              ? (kcState.dualIncludesAi
                ? `<span class="pill pill-green">✓ Both (${escHtml(kcState.activeArr.join('/'))})</span>`
                : `<button type="button" class="btn btn-sm btn-amber" data-paper-id="${escHtml(srcPId)}" data-q-id="${escHtml(srcQId)}" onclick="App.toggleKeyCheckSwitch(this.dataset.paperId, this.dataset.qId)">${kcState.isUsingAi ? '↩ Official' : '✓ Use AI Key'}</button>`)
              : '';
            const kcStatus = kcState.dualIncludesAi ? ` · Active (${escHtml(kcState.activeArr.join('/'))}) includes AI key` : '';
            keyBanner = `<div class="key-switch-banner"><div style="flex:1;"><strong>⚠ AI Key Flag:</strong> Official (${escHtml(kc.officialKey.join('/'))}) vs AI (${escHtml(kc.aiSuggestedKey.join('/'))})${kcStatus} — ${escHtml(kc.reason)}</div>${kcAction}</div>`;
          }
        }
        const curCause = (mistakes[gKey] && mistakes[gKey].cause) || '';
        const qOpts = (q && q.options && typeof q.options === 'object') ? q.options : {};
        const missingNote = !srcP
          ? '<div class="muted">(Source paper removed.)</div>'
          : `<div class="muted">(Question Q${escHtml(srcQId)} is no longer in the updated paper — it may have been removed or renumbered.)</div>`;
        return `<div class="surface-row" style="padding:14px;">
          <div class="flex-between mb-2">
            <div class="flex"><span class="pill ${pillCls}">Q${escHtml(it.id)} · ${escHtml(String(it.status || '').toUpperCase())}</span><span class="pill">${escHtml(it.ch || 'General')}</span><span class="muted" style="font-size:12px;">⏱ ${Number(it.timeSec) || 0}s</span></div>
            <div class="flex" style="font-size:13px;"><span>Yours: <strong>${escHtml(it.chosen || '—')}</strong> · Key: <strong style="color:var(--green);">${escHtml(correctStr)}</strong></span>${q ? `<button type="button" class="btn btn-sm btn-ghost" data-paper-id="${escHtml(srcPId)}" data-q-id="${escHtml(srcQId)}" onclick="App.openQuickEditor(this.dataset.paperId, this.dataset.qId)" aria-label="Edit question">✏️</button>` : ''}</div>
          </div>${keyBanner}${q ? `<div style="font-size:14.2px;margin-bottom:8px;white-space:pre-line;">${escHtml(q.text)}</div>${renderTablesHtml(q)}${stemSvgBlock}<div style="font-size:13px;color:var(--text-2);margin-top:6px;">${['A','B','C','D'].map(l => { const isR = normalizeAnswers(q.correctAnswer).includes(l), isM = it.chosen === l; return `<div style="${isR ? 'color:var(--green);font-weight:600;' : isM ? 'color:var(--red);font-weight:600;' : ''}">(${l}) ${escHtml(qOpts[l] ?? '')}</div>`; }).join('')}</div><div class="exp-box" style="margin-top:10px;padding:10px 12px;font-size:13.4px;"><strong>Explanation:</strong> ${formatExplanationHtml(q.explanation)}${renderBoosterExtrasHtml(q)}${expSvgBlock}</div>${it.status === 'wrong' ? `<div class="flex mt-2"><span class="muted" style="font-size:11.5px;">Tag cause:</span>${CAUSE_TAGS.map(t => `<button type="button" class="cause-chip ${curCause === t ? 'active' : ''}" data-key="${escHtml(gKey)}" data-cause="${escHtml(t)}" onclick="App.tagMistakeCause(this.dataset.key, this.dataset.cause, false)">${escHtml(t)}</button>`).join('')}</div>` : ''}` : missingNote}
        </div>`;
      }).join('');
      renderMathInEl(list);
    }

    function drillWrongFromReport(exType) {
      if (!activeReport) return;
      const paperMap = new Map(papers.map(p => [p.id, p])), qs = [];
      (activeReport.items || []).forEach(it => {
        if ((exType === 'blitz' || exType === 'learn') && it.status !== 'skipped') return;
        if (exType !== 'blitz' && exType !== 'learn' && it.status === 'correct') return;
        const pId = it.paperId || activeReport.paperId, qId = it.origId !== undefined ? it.origId : it.id;
        const p = paperMap.get(pId), q = p && p.questions.find(x => String(x.id) === String(qId));
        if (q) qs.push(safeAssign({}, q, { _srcPaperId: p.id, _srcPaperTitle: p.title, _origId: q.id, _key: `${p.id}::${q.id}`, id: qs.length + 1 }));
      });
      if (!qs.length) return toast('No matching questions to drill!');
      const tMap = { learn: `Learn Skipped (${qs.length} Qs)`, blitz: `45s Skipped Blitz`, leitner: 'Wrong & Skipped Drill' };
      startSession({ paper: { id: `drill-${exType}-${Date.now()}`, title: tMap[exType] || 'Drill', subject: inferSyntheticSubject(qs), positiveMarks: 1, negativeMarks: exType === 'learn' ? 0 : 0.25, glossary: {} }, questions: qs, mode: 'practice', exercise: exType, durationSec: qs.length * (exType === 'blitz' ? 45 : 90), isRevision: true });
    }

    function drillChapter(chName) {
      if (!chName) return;
      const qs = [];
      for (const p of papers) for (const q of (p.questions || [])) {
        if ((q.ch || 'General') === chName) qs.push(safeAssign({}, q, { _srcPaperId: p.id, _srcPaperTitle: p.title, _key: `${p.id}::${q.id}`, _origId: q.id }));
      }
      if (!qs.length) return toast(`No questions found for ${chName}.`);
      const shuffled = qs.sort(() => Math.random() - 0.5).slice(0, 40).map((q, i) => safeAssign({}, q, { id: i + 1 }));
      startSession({ paper: { id: `ch-${slugify(chName)}`, title: `Chapter Drill: ${chName} (${shuffled.length} Qs)`, subject: inferSyntheticSubject(shuffled), positiveMarks: 1, negativeMarks: 0.25, glossary: {} }, questions: shuffled, mode: 'practice', exercise: 'standard', durationSec: shuffled.length * 72, isRevision: true });
    }

    function drillWeakestChapter() {
      const rows = Object.values(computeChapterAgg('ALL')).filter(r => r.total > 0).sort((a, b) => (a.correct / a.total) - (b.correct / b.total));
      if (!rows.length) return toast('Complete an attempt first.');
      drillChapter(rows[0].ch);
    }

    function renderHistoryAndHeatmap(animateBars = false) {
      const heatEl = document.getElementById('master-heatmap'), weakBtn = document.getElementById('btn-drill-weakest-ch');
      const rows = Object.values(computeChapterAgg('ALL')).sort((a, b) => (a.correct / Math.max(1, a.total)) - (b.correct / Math.max(1, b.total)));
      if (weakBtn) { weakBtn.classList.toggle('hidden', !rows.length); if (rows.length) weakBtn.textContent = `🎯 Practice Weakest (${rows[0].ch.split(':')[0]})`; }
      const shouldAnimBars = !!animateBars && FX.getMotionLevel() !== 'reduced' && typeof requestAnimationFrame === 'function';
      if (!rows.length) heatEl.innerHTML = '<div class="muted" style="grid-column:1/-1;font-size:13.5px;">Complete your first attempt to populate the Master Chapter Heatmap.</div>';
      else {
        heatEl.innerHTML = rows.map((r, idx) => {
          const pct = r.total ? Math.round((r.correct / r.total) * 100) : 0;
          const col = pct >= 75 ? 'var(--green)' : pct >= 55 ? 'var(--amber)' : 'var(--red)';
          const bg = pct >= 75 ? 'var(--green-dim)' : pct >= 55 ? 'var(--amber-dim)' : 'var(--red-dim)';
          return `<button type="button" class="heat-tile cascade-item" data-ch="${escHtml(r.ch)}" onclick="App.drillChapter(this.dataset.ch)" style="--stagger-i:${Math.min(idx, 12)};background:${bg};border-color:${col};">
            <div style="font-weight:700;font-size:13.2px;">${escHtml(r.ch)}</div>
            <div class="flex-between" style="font-size:12px;width:100%;"><span style="color:${col};font-weight:800;">${pct}%</span><span class="muted">${r.correct}/${r.total} · ${Math.round(r.timeSec / Math.max(1, r.total))}s →</span></div>
            <div class="heat-bar" style="width:100%;"><div class="heat-bar-fill" data-target-width="${pct}%" style="width:${shouldAnimBars ? 0 : pct}%;background:${col};"></div></div>
          </button>`;
        }).join('');
        if (shouldAnimBars) animateHeatBars(heatEl);
      }
      const hEl = document.getElementById('history-list');
      if (!attempts.length) hEl.innerHTML = '<div class="muted">No attempts saved yet.</div>';
      else hEl.innerHTML = attempts.map((a, idx) => `<div class="surface-row cascade-item flex-between" style="--stagger-i:${Math.min(idx, 12)};">
        <div style="cursor:pointer;flex:1;" data-id="${escHtml(a.id)}" onclick="App.openHistoryAttempt(this.dataset.id)"><div style="font-weight:700;font-size:14px;">${escHtml(a.paperTitle)}</div><div class="muted" style="font-size:12px;">${new Date(a.date).toLocaleString()} · ${a.correct}✓ ${a.wrong}✗ ${a.skipped} skip</div></div>
        <div class="flex"><span class="pill ${a.pct >= 60 ? 'pill-green' : a.pct >= 40 ? 'pill-amber' : 'pill-red'}">${a.score}/${a.maxMarks} (${a.pct}%)</span><button class="btn btn-sm btn-ghost" data-id="${escHtml(a.id)}" onclick="App.openHistoryAttempt(this.dataset.id)">View</button><button class="btn btn-sm btn-danger-ghost" data-id="${escHtml(a.id)}" onclick="App.deleteAttempt(this.dataset.id)" aria-label="Delete attempt">🗑</button></div>
      </div>`).join('');
    }
    function openHistoryAttempt(id) { const a = attempts.find(x => x.id === id); if (a) openAnalytics(a, false); }
    async function deleteAttempt(id) {
      if (!confirm('Delete this attempt?')) return;
      await writeTombstone('attempts', id);
      await reloadState(); renderHistoryAndHeatmap(); maybeAutoSync(); toast('Attempt deleted.');
    }

    /* ---------- CLOUD SYNC (LEAN progress.json + TOMBSTONE-SAFE GLOSSARY FLAGS) ---------- */
    function withSyncLock(fn) {
      if (syncInFlight) {
        const queued = syncInFlight.then(() => fn(), () => fn());
        syncInFlight = queued.finally(() => { if (syncInFlight === queued) syncInFlight = null; });
        return queued;
      }
      const p = Promise.resolve().then(() => fn());
      syncInFlight = p.finally(() => { if (syncInFlight === p) syncInFlight = null; });
      return p;
    }

    async function fetchPaperText(cfg, item) {
      const r = await fetch(item.fetchUrl, { cache: 'no-store' });
      if (r.ok) return r.text();
      if (cfg && cfg.owner && cfg.repo && cfg.token && item.file) {
        const safePath = String(item.file).split('/').filter(Boolean).map(encodeURIComponent).join('/');
        const branch = encodeURIComponent(cfg.branch || 'main');
        const apiUrl = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${safePath}?ref=${branch}`;
        const ar = await fetch(apiUrl, {
          cache: 'no-store',
          headers: {
            'Accept': 'application/vnd.github.raw+json',
            'Authorization': `Bearer ${cfg.token}`,
            'X-GitHub-Api-Version': '2022-11-28'
          }
        });
        if (ar.ok) return ar.text();
        throw new Error(`HTTP ${ar.status}`);
      }
      throw new Error(`HTTP ${r.status}`);
    }

    async function pullPapersFromCloud(silent = false) {
      if (paperPullInFlight) return paperPullInFlight;
      paperPullInFlight = (async () => {
        const cfg = await CloudSync.loadConfig(); cloudConfig = cfg; updateCloudStatusPill('syncing');
        try {
          const catalog = await CloudSync.fetchRemoteCatalog(cfg);
          let added = 0, updated = 0, failed = 0;
          const existingMap = new Map(papers.map(p => [p.id, p]));
          for (const item of catalog) {
            if (!item || !item.fetchUrl) continue;
            const local = existingMap.get(item.id);
            const remoteStamp = item.updatedAt || item.sha || '';
            if (local && local.builtIn && item.id === builtinPaper.id) continue;
            if (local && local.cloudUpdatedAt && remoteStamp && local.cloudUpdatedAt === remoteStamp) continue;
            try {
              const text = await fetchPaperText(cfg, item);
              const parsed = parseAndValidatePaperJson(text, item.paperType || 'PYQ', { allowBuiltinId: true });
              if (!parsed.ok) { failed++; continue; }
              if (parsed.paper.id === builtinPaper.id) continue;
              const prevRaw = await StorageDB.get('papers', parsed.paper.id);
              if (prevRaw && prevRaw.createdAt) parsed.paper.createdAt = prevRaw.createdAt;
              parsed.paper.cloudFile = item.file;
              parsed.paper.cloudUpdatedAt = remoteStamp || new Date().toISOString();
              await StorageDB.put('papers', parsed.paper);
              if (local || prevRaw) updated++; else added++;
            } catch {
              failed++;
            }
          }
          await reloadState();
          refreshActiveViewAfterSync();
          updateCloudStatusPill(failed ? null : 'done');
          const failNote = failed ? ` (${failed} failed)` : '';
          if (!silent) {
            toast(added || updated
              ? `☁ Synced! ${added} new, ${updated} updated${failNote}.`
              : (failed ? `Sync warning: ${failed} of ${catalog.length} paper(s) failed to load.` : `All ${catalog.length} paper(s) up to date.`));
          } else if (added || failed) {
            toast(added ? `☁ Loaded ${added} new paper(s)${failNote}!` : `Cloud pull: ${failed} paper(s) failed.`);
          }
        } catch (err) {
          updateCloudStatusPill();
          if (!silent) toast(`Sync failed: ${err.message}`);
        } finally {
          paperPullInFlight = null;
        }
      })();
      return paperPullInFlight;
    }

    function setSyncModalNote(html, color = 'var(--text-2)') {
      const el = document.getElementById('gh-last-sync-note');
      if (el) el.innerHTML = `<span style="color:${color};">${html}</span>`;
    }

    function refreshActiveViewAfterSync() {
      const prevY = readScrollY();
      dirtyViews.law = true;
      dirtyViews.refLaw = true;
      dirtyViews.refEcon = true;
      renderHome(false);
      if (!document.getElementById('view-papers')?.classList.contains('hidden')) renderPapersView();
      if (!document.getElementById('view-law')?.classList.contains('hidden')) {
        if (!(LawStudio.isRunnerActive && LawStudio.isRunnerActive())) {
          LawStudio.renderView();
          mountedViews.law = true;
          dirtyViews.law = false;
        }
      }
      if (!document.getElementById('view-revision')?.classList.contains('hidden')) renderRevisionLab();
      if (!document.getElementById('view-ref')?.classList.contains('hidden')) {
        if (refPanel === 'picker') renderRefPicker();
        else {
          syncRefSwitchBadges();
          if (refPanel === 'law') { LawStudio.renderReferenceHost(); mountedViews.refLaw = true; dirtyViews.refLaw = false; }
          else if (refPanel === 'econ' && document.activeElement?.id !== 'gl-search-input' && !Glossary.isQuizActive?.() && !Glossary.isDrillActive?.()) {
            Glossary.renderHub(false); mountedViews.refEcon = true; dirtyViews.refEcon = false;
          }
        }
      }
      if (!document.getElementById('view-notes')?.classList.contains('hidden') && document.activeElement?.id !== 'notes-search-input') renderNotesHub();
      if (!document.getElementById('view-history')?.classList.contains('hidden')) renderHistoryAndHeatmap();
      if (!document.getElementById('view-analytics')?.classList.contains('hidden') && activeReport) {
        const refreshed = attempts.find(a => a.id === activeReport.id);
        if (refreshed) openAnalytics(refreshed, false);
        else renderReviewList(activeReport);
      }
      if (prevY > 0) restoreScrollFor(getActiveScrollKey(), false);
    }

    function mergeLawProgressPure(localLP, remoteLP) {
      const l = (localLP && typeof localLP === 'object') ? localLP : {};
      const r = (remoteLP && typeof remoteLP === 'object') ? remoteLP : {};
      const mergedTombstones = {};
      const ingestTomb = (src) => {
        if (!src || typeof src !== 'object') return;
        for (const [k, ts] of Object.entries(src)) {
          if (!isSafeKey(k) || !ts) continue;
          mergedTombstones[k] = maxIso(mergedTombstones[k], String(ts));
        }
      };
      ingestTomb(r.queueTombstones);
      ingestTomb(l.queueTombstones);

      const mergedQueue = {};
      const ingestQueue = (src) => {
        if (!src || typeof src !== 'object') return;
        for (const [k, v] of Object.entries(src)) {
          if (!isSafeKey(k) || !v || typeof v !== 'object') continue;
          const prev = mergedQueue[k];
          if (!prev || compareIso(maxIso(v.updatedAt, v.lastTriedAt), maxIso(prev.updatedAt, prev.lastTriedAt)) >= 0) {
            mergedQueue[k] = v;
          }
        }
      };
      ingestQueue(r.queue);
      ingestQueue(l.queue);

      for (const [k, tombTs] of Object.entries(mergedTombstones)) {
        const qItem = mergedQueue[k];
        if (!qItem) continue;
        const qTs = maxIso(qItem.updatedAt, qItem.lastTriedAt);
        if (compareIso(tombTs, qTs) >= 0) {
          delete mergedQueue[k];
        } else {
          delete mergedTombstones[k];
        }
      }

      const mergedStats = {};
      safeAssign(mergedStats, r.stats);
      for (const [k, v] of Object.entries(l.stats || {})) {
        if (!isSafeKey(k) || !v || typeof v !== 'object') continue;
        const rv = mergedStats[k];
        if (!rv || typeof rv !== 'object') { mergedStats[k] = v; continue; }
        const vWins = compareIso(v.lastAt, rv.lastAt) >= 0;
        mergedStats[k] = {
          attempts: Math.max(Number(rv.attempts) || 0, Number(v.attempts) || 0),
          bestPct: Math.max(Number(rv.bestPct) || 0, Number(v.bestPct) || 0),
          lastPct: vWins ? v.lastPct : rv.lastPct,
          lastMode: vWins ? v.lastMode : rv.lastMode,
          lastAt: vWins ? v.lastAt : rv.lastAt
        };
      }

      const attMap = new Map();
      const ingestAtt = (arr) => {
        if (!Array.isArray(arr)) return;
        arr.forEach(a => {
          if (!a || a.id === undefined) return;
          const ak = String(a.id);
          const prev = attMap.get(ak);
          if (!prev || compareIso(maxIso(a.updatedAt, a.date), maxIso(prev.updatedAt, prev.date)) >= 0) {
            attMap.set(ak, a);
          }
        });
      };
      ingestAtt(r.attempts);
      ingestAtt(l.attempts);
      const mergedAttempts = [...attMap.values()]
        .sort((a, b) => compareIso(b.date || '', a.date || ''))
        .slice(0, 30);

      return {
        mastered: mergeFlagMaps(l.mastered, r.mastered),
        starred: mergeFlagMaps(l.starred, r.starred),
        starredSections: mergeFlagMaps(l.starredSections, r.starredSections),
        sectionNotes: mergeTextMaps(l.sectionNotes, r.sectionNotes),
        actNotes: mergeTextMaps(l.actNotes, r.actNotes),
        queue: mergedQueue,
        queueTombstones: mergedTombstones,
        stats: mergedStats,
        attempts: mergedAttempts
      };
    }

    function mergeCustomGlossaryMaps(lMap, lTombs, rMap, rTombs, lMeta, rMeta) {
      const tombMap = {};
      const ingestTomb = (src) => {
        if (!src || typeof src !== 'object') return;
        Object.entries(src).forEach(([k, t]) => {
          if (!isSafeKey(k)) return;
          const lk = k.trim().toLowerCase();
          if (t) tombMap[lk] = maxIso(tombMap[lk], String(t));
        });
      };
      ingestTomb(rTombs);
      ingestTomb(lTombs);

      const metaMapL = normalizeCaseMap(lMeta);
      const metaMapR = normalizeCaseMap(rMeta);

      const entries = new Map(); // lower -> { key, val, ts }
      const ingest = (src, metaLookup, isLocal) => {
        if (!src || typeof src !== 'object') return;
        Object.entries(src).forEach(([k, v]) => {
          if (!isSafeKey(k)) return;
          const lk = k.trim().toLowerCase();
          if (v && typeof v === 'object' && v._deleted) {
            tombMap[lk] = maxIso(tombMap[lk], v.t || '');
            return;
          }
          const objTs = (v && typeof v === 'object' && (v.updatedAt || v.t)) ? String(v.updatedAt || v.t) : '';
          const metaTs = metaLookup.get(lk) ? String(metaLookup.get(lk)) : '';
          const ts = maxIso(objTs, metaTs);
          const cleanVal = (v && typeof v === 'object')
            ? ((v.ch || v.chapter) ? { def: String(v.def || v.definition || '').trim(), ch: String(v.ch || v.chapter || '').trim() } : String(v.def || v.definition || '').trim())
            : String(v ?? '');
          const prev = entries.get(lk);
          if (!prev) { entries.set(lk, { key: k, val: cleanVal, ts }); return; }
          const cmp = compareIso(ts, prev.ts);
          if (cmp > 0 || (cmp === 0 && isLocal)) {
            entries.set(lk, { key: k, val: cleanVal, ts: ts || prev.ts });
          }
        });
      };
      ingest(rMap, metaMapR, false);
      ingest(lMap, metaMapL, true);

      const out = {};
      const outMeta = {};
      const cutoff = Date.now() - TOMBSTONE_TTL_MS;
      const outTombs = {};
      const shadowedGlossary = new Set();
      entries.forEach((entry, lk) => {
        const tombTs = tombMap[lk];
        if (tombTs && compareIso(tombTs, entry.ts) > 0) {
          shadowedGlossary.add(lk);
          return;
        }
        out[entry.key] = entry.val;
        if (entry.ts) outMeta[lk] = entry.ts;
      });
      Object.entries(tombMap).forEach(([lk, ts]) => {
        const ent = entries.get(lk);
        if (ent && compareIso(ent.ts, ts) >= 0) return;
        const ms = parseTsMs(ts);
        if (shadowedGlossary.has(lk) || !ms || ms >= cutoff) outTombs[lk] = ts;
      });
      return { glossary: out, meta: outMeta, tombstones: outTombs };
    }

    function mergeProgressBundle(local, remote) {
      const l = (local && typeof local === 'object') ? local : {};
      const cutoff = Date.now() - TOMBSTONE_TTL_MS;
      const mergeByKey = (lArr, rArr, kField, tsField) => {
        const map = new Map();
        const shadowedLive = new Set();
        const ingest = (arr, isLocal) => {
          (arr || []).forEach(it => {
            if (!it || typeof it !== 'object' || it[kField] === undefined) return;
            const k = String(it[kField]);
            const prev = map.get(k);
            const curTs = getItemTs(it, tsField);
            const prevTs = prev ? getItemTs(prev, tsField) : '';
            if (!prev || compareIso(curTs, prevTs) > 0 || (compareIso(curTs, prevTs) === 0 && isLocal)) {
              if (it.deleted && prev && !prev.deleted) shadowedLive.add(k);
              else if (!it.deleted) shadowedLive.delete(k);
              map.set(k, it);
            } else if (!it.deleted && prev && prev.deleted) {
              shadowedLive.add(k);
            }
          });
        };
        ingest(rArr, false);
        ingest(lArr, true);
        return [...map.values()].filter(it => {
          if (!it.deleted) return true;
          const k = String(it[kField]);
          const ms = parseTsMs(getItemTs(it, tsField));
          return shadowedLive.has(k) || !ms || ms >= cutoff;
        });
      };
      const mergedAttempts = mergeByKey(l.attempts, remote?.attempts, 'id', 'date');
      const mergedMistakes = mergeByKey(l.mistakes, remote?.mistakes, 'key', 'lastMissed');
      const mergedSkipped = mergeByKey(l.skipped, remote?.skipped, 'key', 'lastSkipped');
      const mergedBookmarks = mergeByKey(l.bookmarks, remote?.bookmarks, 'key', 'savedAt');
      const mergedNotes = mergeByKey(l.notes, remote?.notes, 'key', 'updatedAt');
      const mergedOverrides = mergeByKey(l.overrides, remote?.overrides, 'key', 'updatedAt')
        .map(o => (o && o.qId !== undefined && o.qId !== null) ? safeAssign({}, o, { qId: normOverrideQId(o.qId) }) : o);

      const lCustomG = l.customGlossary !== undefined ? l.customGlossary : customGlossary;
      const lCustomGMeta = l.customGlossaryMeta !== undefined ? l.customGlossaryMeta : customGlossaryMeta;
      const lCustomGTomb = l.customGlossaryTombstones !== undefined ? l.customGlossaryTombstones : customGlossaryTombstones;
      const mergedGRes = mergeCustomGlossaryMaps(lCustomG, lCustomGTomb, remote?.customGlossary, remote?.customGlossaryTombstones, lCustomGMeta, remote?.customGlossaryMeta);

      const lGM = l.glossaryMeta !== undefined ? l.glossaryMeta : glossaryMeta;
      const rGM = remote?.glossaryMeta || { starred: {}, known: {}, notes: {} };
      const mergedGlossaryMeta = {
        starred: mergeFlagMaps(lGM?.starred, rGM.starred),
        known: mergeFlagMaps(lGM?.known, rGM.known),
        notes: mergeTextMaps(lGM?.notes, rGM.notes)
      };

      const lStreak = l.studyStreak !== undefined ? l.studyStreak : (l.streakData !== undefined ? l.streakData : streakData);
      const rStreak = remote?.studyStreak || { count: 0, lastDate: '' };
      const mergedStreak = (String(rStreak.lastDate || '') > String(lStreak?.lastDate || '')
        || (String(rStreak.lastDate || '') === String(lStreak?.lastDate || '') && (Number(rStreak.count) || 0) > (Number(lStreak?.count) || 0)))
        ? { count: Number(rStreak.count) || 0, lastDate: String(rStreak.lastDate || '') }
        : { count: Number(lStreak?.count) || 0, lastDate: String(lStreak?.lastDate || '') };

      const lDailyLog = l.dailyLog !== undefined ? l.dailyLog : dailyLog;
      const mergedDailyLog = {};
      if (remote?.dailyLog && typeof remote.dailyLog === 'object') {
        Object.entries(remote.dailyLog).forEach(([d, c]) => {
          if (!isSafeKey(d)) return;
          mergedDailyLog[d] = Math.max(0, Number(c) || 0);
        });
      }
      if (lDailyLog && typeof lDailyLog === 'object') {
        Object.entries(lDailyLog).forEach(([d, c]) => {
          if (!isSafeKey(d)) return;
          mergedDailyLog[d] = Math.max(mergedDailyLog[d] || 0, Number(c) || 0);
        });
      }

      const lExamDate = l.examDate !== undefined ? l.examDate : examDate;
      const lExamDateTs = l.examDateUpdatedAt !== undefined ? l.examDateUpdatedAt : examDateUpdatedAt;
      const rExamDate = remote?.examDate !== undefined ? remote.examDate : '';
      const rExamDateTs = remote?.examDateUpdatedAt || '';
      let mergedExamDate = lExamDate || rExamDate || '';
      let mergedExamDateTs = maxIso(lExamDateTs, rExamDateTs);
      if (lExamDateTs || rExamDateTs) {
        if (compareIso(rExamDateTs, lExamDateTs) > 0) { mergedExamDate = rExamDate || ''; mergedExamDateTs = rExamDateTs; }
        else { mergedExamDate = lExamDate || ''; mergedExamDateTs = lExamDateTs; }
      }

      const lHasGoal = l.dailyGoalExplicit !== undefined ? !!l.dailyGoalExplicit : (l.dailyGoal !== undefined ? !!Number(l.dailyGoal) : dailyGoalExplicit);
      const lDailyGoal = l.dailyGoal !== undefined ? (Number(l.dailyGoal) || 30) : (dailyGoal || 30);
      const lDailyGoalTs = l.dailyGoalUpdatedAt !== undefined ? l.dailyGoalUpdatedAt : dailyGoalUpdatedAt;
      const rDailyGoal = remote && Number(remote.dailyGoal) ? Number(remote.dailyGoal) : 0;
      const rDailyGoalTs = remote?.dailyGoalUpdatedAt || '';
      let mergedDailyGoal = lHasGoal ? lDailyGoal : (rDailyGoal || lDailyGoal || 30);
      let mergedDailyGoalTs = maxIso(lDailyGoalTs, rDailyGoalTs);
      if (lDailyGoalTs || rDailyGoalTs) {
        if (compareIso(rDailyGoalTs, lDailyGoalTs) > 0 && rDailyGoal) { mergedDailyGoal = rDailyGoal; mergedDailyGoalTs = rDailyGoalTs; }
        else { mergedDailyGoal = lDailyGoal; mergedDailyGoalTs = lDailyGoalTs; }
      }

      const lLawProg = l.lawProgress !== undefined ? l.lawProgress : LawStudio.getProgress();
      const mergedLawProgress = remote ? mergeLawProgressPure(lLawProg, remote.lawProgress) : mergeLawProgressPure(lLawProg, null);

      return {
        app: 'ICAI PrepStudio', version: 7, syncedAt: new Date().toISOString(),
        attempts: mergedAttempts, mistakes: mergedMistakes, skipped: mergedSkipped,
        bookmarks: mergedBookmarks, notes: mergedNotes, overrides: mergedOverrides,
        customGlossary: mergedGRes.glossary, customGlossaryMeta: mergedGRes.meta, customGlossaryTombstones: mergedGRes.tombstones,
        glossaryMeta: mergedGlossaryMeta,
        studyStreak: mergedStreak, dailyLog: mergedDailyLog,
        examDate: mergedExamDate, examDateUpdatedAt: mergedExamDateTs,
        dailyGoal: mergedDailyGoal, dailyGoalUpdatedAt: mergedDailyGoalTs,
        lawProgress: mergedLawProgress,
        uiTheme: l.uiTheme || uiTheme, uiMotion: l.uiMotion || uiMotion
      };
    }

    async function readLocalProgressStores() {
      const [attemptsArr, mistakesArr, skippedArr, bookmarksArr, notesArr, overridesArr] = await Promise.all([
        StorageDB.getAll('attempts'), StorageDB.getAll('mistakes'), StorageDB.getAll('skipped'),
        StorageDB.getAll('bookmarks'), StorageDB.getAll('notes'), StorageDB.getAll('overrides')
      ]);
      return {
        attempts: attemptsArr, mistakes: mistakesArr, skipped: skippedArr,
        bookmarks: bookmarksArr, notes: notesArr, overrides: overridesArr,
        customGlossary, customGlossaryMeta, customGlossaryTombstones, glossaryMeta,
        studyStreak: streakData, dailyLog,
        examDate, examDateUpdatedAt,
        dailyGoal, dailyGoalUpdatedAt, dailyGoalExplicit,
        lawProgress: LawStudio.getProgress(),
        uiTheme, uiMotion
      };
    }

    async function persistProgressBundle(bundle) {
      for (const a of bundle.attempts) await StorageDB.put('attempts', a);
      for (const m of bundle.mistakes) await StorageDB.put('mistakes', m);
      for (const s of bundle.skipped) await StorageDB.put('skipped', s);
      for (const b of bundle.bookmarks) await StorageDB.put('bookmarks', b);
      for (const n of bundle.notes) await StorageDB.put('notes', n);
      for (const o of bundle.overrides) await StorageDB.put('overrides', o);
      await StorageDB.put('meta', { key: 'customGlossary', value: bundle.customGlossary || {} });
      await StorageDB.put('meta', { key: 'customGlossaryMeta', value: bundle.customGlossaryMeta || {} });
      await StorageDB.put('meta', { key: 'customGlossaryTombstones', value: bundle.customGlossaryTombstones || {} });
      await StorageDB.put('meta', { key: 'glossaryMeta', value: bundle.glossaryMeta || { starred: {}, known: {}, notes: {} } });
      await StorageDB.put('meta', { key: 'studyStreak', value: bundle.studyStreak || { count: 0, lastDate: '' } });
      await StorageDB.put('meta', { key: 'dailyLog', value: bundle.dailyLog || {} });
      await StorageDB.put('meta', { key: 'examDate', value: bundle.examDate || '' });
      await StorageDB.put('meta', { key: 'examDateUpdatedAt', value: bundle.examDateUpdatedAt || '' });
      await StorageDB.put('meta', { key: 'dailyGoal', value: Number(bundle.dailyGoal) || 30 });
      await StorageDB.put('meta', { key: 'dailyGoalUpdatedAt', value: bundle.dailyGoalUpdatedAt || '' });
      await LawStudio.setMergedProgress(bundle.lawProgress);
    }

    function diffArrayByKey(lArr, rArr, kField, tsField) {
      const lMap = new Map(), rMap = new Map();
      (lArr || []).forEach(it => { if (it && typeof it === 'object' && it[kField] !== undefined) lMap.set(String(it[kField]), it); });
      (rArr || []).forEach(it => { if (it && typeof it === 'object' && it[kField] !== undefined) rMap.set(String(it[kField]), it); });
      let localNew = 0, remoteNew = 0;
      lMap.forEach((lv, k) => {
        const rv = rMap.get(k);
        if (!rv) { localNew++; return; }
        const cmp = compareIso(getItemTs(lv, tsField), getItemTs(rv, tsField));
        if (cmp > 0) localNew++;
        else if (cmp === 0 && !!lv.deleted !== !!rv.deleted && lv.deleted) localNew++;
      });
      rMap.forEach((rv, k) => {
        const lv = lMap.get(k);
        if (!lv) { remoteNew++; return; }
        const cmp = compareIso(getItemTs(rv, tsField), getItemTs(lv, tsField));
        if (cmp > 0) remoteNew++;
        else if (cmp === 0 && !!lv.deleted !== !!rv.deleted && rv.deleted) remoteNew++;
      });
      return { localNew, remoteNew };
    }

    function normalizeCaseMap(src) {
      const map = new Map();
      if (!src || typeof src !== 'object') return map;
      Object.entries(src).forEach(([k, v]) => {
        if (!isSafeKey(k)) return;
        const lk = k.trim().toLowerCase();
        map.set(lk, v);
      });
      return map;
    }

    function diffFlagMap(lMap, rMap) {
      const lm = normalizeCaseMap(lMap), rm = normalizeCaseMap(rMap);
      const keys = new Set([...lm.keys(), ...rm.keys()]);
      let localNew = 0, remoteNew = 0;
      keys.forEach(k => {
        const lv = lm.get(k), rv = rm.get(k);
        const lPresent = lv !== undefined && (isFlagOn(lv) || !!flagTime(lv));
        const rPresent = rv !== undefined && (isFlagOn(rv) || !!flagTime(rv));
        if (!lPresent && rPresent) { remoteNew++; return; }
        if (!rPresent && lPresent) { localNew++; return; }
        if (!lPresent && !rPresent) return;
        const cmp = compareIso(flagTime(lv), flagTime(rv));
        if (cmp !== 0) { if (cmp > 0) localNew++; else remoteNew++; }
        else if (isFlagOn(lv) !== isFlagOn(rv)) { localNew++; }
      });
      return { localNew, remoteNew };
    }

    function diffTextMap(lMap, rMap) {
      const lm = normalizeCaseMap(lMap), rm = normalizeCaseMap(rMap);
      const keys = new Set([...lm.keys(), ...rm.keys()]);
      let localNew = 0, remoteNew = 0;
      keys.forEach(k => {
        const lv = lm.get(k), rv = rm.get(k);
        const lPresent = lv !== undefined && (!!normTextVal(lv) || !!normTextTime(lv));
        const rPresent = rv !== undefined && (!!normTextVal(rv) || !!normTextTime(rv));
        if (!lPresent && rPresent) { remoteNew++; return; }
        if (!rPresent && lPresent) { localNew++; return; }
        if (!lPresent && !rPresent) return;
        const cmp = compareIso(normTextTime(lv), normTextTime(rv));
        if (cmp !== 0) { if (cmp > 0) localNew++; else remoteNew++; }
        else if (normTextVal(lv) !== normTextVal(rv)) { localNew++; }
      });
      return { localNew, remoteNew };
    }

    function diffCustomGlossary(lBundle, rBundle) {
      const lg = normalizeCaseMap(lBundle?.customGlossary);
      const rg = normalizeCaseMap(rBundle?.customGlossary);
      const lm = normalizeCaseMap(lBundle?.customGlossaryMeta);
      const rm = normalizeCaseMap(rBundle?.customGlossaryMeta);
      const lt = normalizeCaseMap(lBundle?.customGlossaryTombstones);
      const rt = normalizeCaseMap(rBundle?.customGlossaryTombstones);
      const keys = new Set([...lg.keys(), ...rg.keys(), ...lt.keys(), ...rt.keys()]);
      let localNew = 0, remoteNew = 0;
      const gStr = v => (v && typeof v === 'object') ? JSON.stringify({ def: v.def || v.definition || '', ch: v.ch || v.chapter || '' }) : String(v || '').trim();
      const gTs = (v, metaTs, tomb) => maxIso(tomb || '', metaTs || '', (v && typeof v === 'object') ? (v.updatedAt || v.t || '') : '');
      keys.forEach(k => {
        const lv = lg.get(k), rv = rg.get(k), lTomb = lt.get(k), rTomb = rt.get(k);
        const lMetaTs = lm.get(k), rMetaTs = rm.get(k);
        const lHas = lv !== undefined && !(lv && typeof lv === 'object' && lv._deleted);
        const rHas = rv !== undefined && !(rv && typeof rv === 'object' && rv._deleted);
        if (lHas && !rHas) {
          if (rTomb && compareIso(rTomb, gTs(lv, lMetaTs, '')) > 0) remoteNew++;
          else localNew++;
          return;
        }
        if (rHas && !lHas) {
          if (lTomb && compareIso(lTomb, gTs(rv, rMetaTs, '')) > 0) localNew++;
          else remoteNew++;
          return;
        }
        if (!lHas && !rHas) {
          if (lTomb && !rTomb) localNew++;
          else if (rTomb && !lTomb) remoteNew++;
          return;
        }
        const cmp = compareIso(gTs(lv, lMetaTs, ''), gTs(rv, rMetaTs, ''));
        if (cmp > 0) localNew++;
        else if (cmp < 0) remoteNew++;
        else if (gStr(lv) !== gStr(rv)) localNew++;
      });
      return { localNew, remoteNew };
    }

    function summarizeSnapshot(bundle) {
      const lp = bundle?.lawProgress || {};
      const liveArr = arr => (Array.isArray(arr) ? arr.filter(x => x && !x.deleted) : []);
      const gNotes = Object.values(bundle?.glossaryMeta?.notes || {}).filter(x => !!normTextVal(x)).length;
      const lSecNotes = Object.values(lp.sectionNotes || {}).filter(x => !!normTextVal(x)).length;
      const lActNotes = Object.values(lp.actNotes || {}).filter(x => !!normTextVal(x)).length;
      const mcqNotes = liveArr(bundle?.notes).filter(x => x && String(x.text || '').trim()).length;
      const customGCount = Object.values(bundle?.customGlossary || {}).filter(v => !(v && typeof v === 'object' && v._deleted)).length;
      return {
        attempts: liveArr(bundle?.attempts).length,
        mistakes: liveArr(bundle?.mistakes).length,
        skipped: liveArr(bundle?.skipped).length,
        bookmarks: liveArr(bundle?.bookmarks).length,
        customGlossary: customGCount,
        lawMastered: Object.values(lp.mastered || {}).filter(isFlagOn).length,
        lawStars: Object.values(lp.starredSections || {}).filter(isFlagOn).length,
        lawQueue: Object.values(lp.queue || {}).filter(x => x && !x.deleted).length,
        personalNotes: gNotes + lSecNotes + lActNotes + mcqNotes,
        syncedAt: bundle?.syncedAt || ''
      };
    }

    function computeProgressDiff(localBundle, remote) {
      const lSum = summarizeSnapshot(localBundle);
      if (!remote || typeof remote !== 'object') {
        const hasLocal = lSum.attempts + lSum.mistakes + lSum.skipped + lSum.bookmarks + lSum.customGlossary + lSum.lawMastered + lSum.lawStars + lSum.lawQueue + lSum.personalNotes;
        return {
          hasRemote: false, local: lSum, remote: null,
          localOnly: { attempts: lSum.attempts, mistakes: lSum.mistakes, skipped: lSum.skipped, lawStars: lSum.lawStars, notes: lSum.personalNotes, glossary: lSum.customGlossary, total: hasLocal },
          remoteOnly: { attempts: 0, mistakes: 0, skipped: 0, lawStars: 0, notes: 0, glossary: 0, total: 0 },
          recommended: hasLocal > 0 ? 'upload' : 'synced'
        };
      }
      const rSum = summarizeSnapshot(remote);
      const dAtt = diffArrayByKey(localBundle.attempts, remote.attempts, 'id', 'date');
      const dMis = diffArrayByKey(localBundle.mistakes, remote.mistakes, 'key', 'lastMissed');
      const dSkp = diffArrayByKey(localBundle.skipped, remote.skipped, 'key', 'lastSkipped');
      const dBm = diffArrayByKey(localBundle.bookmarks, remote.bookmarks, 'key', 'savedAt');
      const dNt = diffArrayByKey(localBundle.notes, remote.notes, 'key', 'updatedAt');
      const dOv = diffArrayByKey(localBundle.overrides, remote.overrides, 'key', 'updatedAt');
      const dGCustom = diffCustomGlossary(localBundle, remote);
      const dGStar = diffFlagMap(localBundle.glossaryMeta?.starred, remote.glossaryMeta?.starred);
      const dGKnow = diffFlagMap(localBundle.glossaryMeta?.known, remote.glossaryMeta?.known);
      const dGNote = diffTextMap(localBundle.glossaryMeta?.notes, remote.glossaryMeta?.notes);
      const lLP = localBundle.lawProgress || {}, rLP = remote.lawProgress || {};
      const dLMast = diffFlagMap(lLP.mastered, rLP.mastered);
      const dLStar = diffFlagMap(lLP.starred, rLP.starred);
      const dLSec = diffFlagMap(lLP.starredSections, rLP.starredSections);
      const dLSecNote = diffTextMap(lLP.sectionNotes, rLP.sectionNotes);
      const dLActNote = diffTextMap(lLP.actNotes, rLP.actNotes);
      const dLAtt = diffArrayByKey(lLP.attempts, rLP.attempts, 'id', 'date');

      let lStatsNew = 0, rStatsNew = 0;
      const stKeys = new Set([...Object.keys(lLP.stats || {}), ...Object.keys(rLP.stats || {})].filter(isSafeKey));
      stKeys.forEach(k => {
        const ls = (lLP.stats || {})[k], rs = (rLP.stats || {})[k];
        if (ls && !rs) lStatsNew++;
        else if (rs && !ls) rStatsNew++;
        else if (ls && rs) {
          const lSig = `${Number(ls.attempts) || 0}|${Number(ls.bestPct) || 0}|${ls.lastAt || ''}`;
          const rSig = `${Number(rs.attempts) || 0}|${Number(rs.bestPct) || 0}|${rs.lastAt || ''}`;
          if (lSig !== rSig) {
            const cmp = compareIso(ls.lastAt, rs.lastAt);
            if (cmp > 0) lStatsNew++;
            else if (cmp < 0) rStatsNew++;
            else if ((Number(ls.attempts) || 0) > (Number(rs.attempts) || 0) || (Number(ls.bestPct) || 0) > (Number(rs.bestPct) || 0)) lStatsNew++;
            else rStatsNew++;
          }
        }
      });

      let lQueueNew = 0, rQueueNew = 0;
      const lQ = lLP.queue || {}, rQ = rLP.queue || {};
      const lQT = lLP.queueTombstones || {}, rQT = rLP.queueTombstones || {};
      const qKeys = new Set([...Object.keys(lQ), ...Object.keys(rQ), ...Object.keys(lQT), ...Object.keys(rQT)].filter(isSafeKey));
      qKeys.forEach(k => {
        const lq = lQ[k], rq = rQ[k];
        const lt = lQT[k] ? String(lQT[k]) : '', rt = rQT[k] ? String(rQT[k]) : '';
        const lQTs = lq ? maxIso(lq.updatedAt, lq.lastTriedAt) : '';
        const rQTs = rq ? maxIso(rq.updatedAt, rq.lastTriedAt) : '';
        const lAlive = !!(lq && (!lt || compareIso(lQTs, lt) > 0));
        const rAlive = !!(rq && (!rt || compareIso(rQTs, rt) > 0));
        const lEffTs = lAlive ? lQTs : lt;
        const rEffTs = rAlive ? rQTs : rt;
        if (lAlive && !rAlive) {
          if (rt && compareIso(rt, lQTs) >= 0) rQueueNew++;
          else lQueueNew++;
        } else if (rAlive && !lAlive) {
          if (lt && compareIso(lt, rQTs) >= 0) lQueueNew++;
          else rQueueNew++;
        } else if (lAlive && rAlive) {
          const cmp = compareIso(lQTs, rQTs);
          if (cmp > 0) lQueueNew++;
          else if (cmp < 0) rQueueNew++;
        } else if (lt || rt) {
          const cmp = compareIso(lEffTs, rEffTs);
          if (cmp > 0) lQueueNew++;
          else if (cmp < 0) rQueueNew++;
        }
      });
      let lDayNew = 0, rDayNew = 0;
      const dKeys = new Set([...Object.keys(localBundle.dailyLog || {}), ...Object.keys(remote.dailyLog || {})].filter(isSafeKey));
      dKeys.forEach(k => {
        const lv = Number((localBundle.dailyLog || {})[k]) || 0, rv = Number((remote.dailyLog || {})[k]) || 0;
        if (lv > rv) lDayNew++; else if (rv > lv) rDayNew++;
      });

      // studyStreak, examDate, dailyGoal diffs
      let lMetaNew = 0, rMetaNew = 0;
      const lStr = localBundle.studyStreak || { count: 0, lastDate: '' }, rStr = remote.studyStreak || { count: 0, lastDate: '' };
      if (String(lStr.lastDate || '') > String(rStr.lastDate || '') || (String(lStr.lastDate || '') === String(rStr.lastDate || '') && (Number(lStr.count) || 0) > (Number(rStr.count) || 0))) lMetaNew++;
      else if (String(rStr.lastDate || '') > String(lStr.lastDate || '') || (String(rStr.lastDate || '') === String(lStr.lastDate || '') && (Number(rStr.count) || 0) > (Number(lStr.count) || 0))) rMetaNew++;

      const lEd = localBundle.examDate || '', rEd = remote.examDate || '';
      if (lEd !== rEd) {
        const cmp = compareIso(localBundle.examDateUpdatedAt, remote.examDateUpdatedAt);
        if (cmp > 0) lMetaNew++;
        else if (cmp < 0) rMetaNew++;
        else if (lEd && !rEd) lMetaNew++;
        else if (rEd && !lEd) rMetaNew++;
        else lMetaNew++;
      }

      const lDg = Number(localBundle.dailyGoal) || 30, rDg = Number(remote.dailyGoal) || 30;
      if (lDg !== rDg) {
        const cmp = compareIso(localBundle.dailyGoalUpdatedAt, remote.dailyGoalUpdatedAt);
        if (cmp > 0) lMetaNew++;
        else if (cmp < 0) rMetaNew++;
        else if (!localBundle.dailyGoalExplicit && !localBundle.dailyGoalUpdatedAt && remote.dailyGoal !== undefined) rMetaNew++;
        else if (remote.dailyGoal !== undefined) lMetaNew++;
      }

      const lNotesDelta = dNt.localNew + dGNote.localNew + dLSecNote.localNew + dLActNote.localNew;
      const rNotesDelta = dNt.remoteNew + dGNote.remoteNew + dLSecNote.remoteNew + dLActNote.remoteNew;
      const localTotal = dAtt.localNew + dMis.localNew + dSkp.localNew + dBm.localNew + dOv.localNew
        + dGCustom.localNew + dGStar.localNew + dGKnow.localNew
        + dLMast.localNew + dLStar.localNew + dLSec.localNew + dLAtt.localNew + lStatsNew
        + lNotesDelta + lQueueNew + lDayNew + lMetaNew;
      const remoteTotal = dAtt.remoteNew + dMis.remoteNew + dSkp.remoteNew + dBm.remoteNew + dOv.remoteNew
        + dGCustom.remoteNew + dGStar.remoteNew + dGKnow.remoteNew
        + dLMast.remoteNew + dLStar.remoteNew + dLSec.remoteNew + dLAtt.remoteNew + rStatsNew
        + rNotesDelta + rQueueNew + rDayNew + rMetaNew;
      let recommended = 'synced';
      if (localTotal > 0 && remoteTotal > 0) recommended = 'merge';
      else if (localTotal > 0) recommended = 'upload';
      else if (remoteTotal > 0) recommended = 'download';
      return {
        hasRemote: true, local: lSum, remote: rSum,
        localOnly: { attempts: dAtt.localNew + dLAtt.localNew, mistakes: dMis.localNew, skipped: dSkp.localNew, lawStars: dLSec.localNew + dLStar.localNew, lawMastered: dLMast.localNew, glossary: dGCustom.localNew + dGStar.localNew + dGKnow.localNew, notes: lNotesDelta, total: localTotal },
        remoteOnly: { attempts: dAtt.remoteNew + dLAtt.remoteNew, mistakes: dMis.remoteNew, skipped: dSkp.remoteNew, lawStars: dLSec.remoteNew + dLStar.remoteNew, lawMastered: dLMast.remoteNew, glossary: dGCustom.remoteNew + dGStar.remoteNew + dGKnow.remoteNew, notes: rNotesDelta, total: remoteTotal },
        recommended
      };
    }

    function formatDeltaSummary(side) {
      const parts = [];
      if (side.attempts) parts.push(`+${side.attempts} attempt${side.attempts > 1 ? 's' : ''}`);
      if (side.lawStars) parts.push(`+${side.lawStars} P2 ★`);
      if (side.lawMastered) parts.push(`+${side.lawMastered} P2 mastered`);
      if (side.notes) parts.push(`+${side.notes} note${side.notes > 1 ? 's' : ''}`);
      if (side.mistakes) parts.push(`+${side.mistakes} wrong`);
      if (side.skipped) parts.push(`+${side.skipped} skipped`);
      if (side.glossary) parts.push(`+${side.glossary} glossary`);
      if (!parts.length && side.total) parts.push(`${side.total} update${side.total > 1 ? 's' : ''}`);
      return parts.join(', ');
    }

    function applyDiffToSyncModal(diff) {
      const box = document.getElementById('gh-sync-preview');
      const upBtn = document.getElementById('btn-sync-upload');
      const dlBtn = document.getElementById('btn-sync-download');
      const upSub = document.getElementById('btn-sync-upload-sub');
      const dlSub = document.getElementById('btn-sync-download-sub');
      if (upBtn) upBtn.classList.toggle('is-rec', diff.recommended === 'upload');
      if (dlBtn) dlBtn.classList.toggle('is-rec', diff.recommended === 'download');
      if (upSub) upSub.textContent = !diff.hasRemote ? (diff.localOnly.total ? 'Create cloud file' : 'Empty') : (diff.localOnly.total ? `Send ${formatDeltaSummary(diff.localOnly)}` : 'Up to date');
      if (dlSub) dlSub.textContent = !diff.hasRemote ? 'No file yet' : (diff.remoteOnly.total ? `Get ${formatDeltaSummary(diff.remoteOnly)}` : 'Up to date');
      if (box) {
        const l = diff.local, r = diff.remote;
        box.innerHTML = `
          <div class="sync-compare-grid">
            <div class="sync-compare-box">
              <strong>📱 This Device</strong>
              ${l.attempts} attempts · ${l.mistakes} wrong<br>${l.lawMastered} P2 done · ${l.lawStars} P2 ★ · ${l.personalNotes || 0} notes
            </div>
            <div class="sync-compare-box">
              <strong>☁ GitHub Cloud</strong>
              ${r ? `${r.attempts} attempts · ${r.mistakes} wrong<br>${r.lawMastered} P2 done · ${r.lawStars} P2 ★ · ${r.personalNotes || 0} notes` : '<span class="muted">Not uploaded yet</span>'}
            </div>
          </div>`;
      }
      if (diff.recommended === 'synced') setSyncModalNote('✓ This device and GitHub are already in sync!', 'var(--green)');
      else if (diff.recommended === 'upload') setSyncModalNote(`Recommended: <strong>⬆ Upload</strong> (${escHtml(formatDeltaSummary(diff.localOnly))} newer here)`, 'var(--amber)');
      else if (diff.recommended === 'download') setSyncModalNote(`Recommended: <strong>⬇ Download</strong> (${escHtml(formatDeltaSummary(diff.remoteOnly))} newer on GitHub)`, 'var(--amber)');
      else setSyncModalNote(`Both devices changed (+${diff.localOnly.total} here / +${diff.remoteOnly.total} cloud) — tap <strong>⇄ Smart Sync</strong> (or Upload merges safely)!`, 'var(--amber)');
    }

    async function refreshCloudSyncPreview() {
      const box = document.getElementById('gh-sync-preview');
      if (!box) return;
      const cfg = await CloudSync.loadConfig(); cloudConfig = cfg;
      let target;
      try { target = CloudSync.getProgressTarget(cfg); }
      catch (err) { setSyncModalNote(`Config error: ${escHtml(err.message)}`, 'var(--amber)'); return; }
      if (!target.owner || !target.repo) {
        box.innerHTML = '<div class="muted" style="font-size:12px;">Enter your GitHub username &amp; repo below, then tap Save &amp; Test.</div>';
        return;
      }
      try {
        const [local, remoteRes] = await Promise.all([
          readLocalProgressStores(),
          CloudSync.readRemoteProgressWithMeta(cfg, { updateCache: false })
        ]);
        const remote = remoteRes ? remoteRes.data : null;
        const localBundle = safeAssign(mergeProgressBundle(local, null), { dailyGoalExplicit: !!local.dailyGoalExplicit });
        applyDiffToSyncModal(computeProgressDiff(localBundle, remote));
      } catch (err) {
        setSyncModalNote(`Could not check cloud status: ${escHtml(err.message)}`, 'var(--amber)');
      }
    }

    function uploadProgressToCloud(silent = false) {
      return withSyncLock(async () => {
        const cfg = await CloudSync.loadConfig(); cloudConfig = cfg;
        const target = CloudSync.getProgressTarget(cfg);
        if (!target.owner || !target.repo || !target.token) {
          if (!silent) { toast('Connect GitHub repo & write token in ☁ Sync first!'); openCloudSyncModal(); }
          return false;
        }
        updateCloudStatusPill('syncing');
        if (!silent) setSyncModalNote('⬆ Comparing with GitHub before uploading...', 'var(--accent)');
        let mergedFirst = false;
        try {
          const [local, remoteRes] = await Promise.all([
            readLocalProgressStores(),
            CloudSync.readRemoteProgressWithMeta(cfg, { updateCache: false })
          ]);
          const remote = remoteRes ? remoteRes.data : null;
          const expectedSha = remoteRes ? remoteRes.sha : undefined;
          const localBundle = mergeProgressBundle(local, null);
          const diff = computeProgressDiff(safeAssign({}, localBundle, { dailyGoalExplicit: !!local.dailyGoalExplicit }), remote);
          if (diff.hasRemote && diff.localOnly.total === 0 && diff.remoteOnly.total === 0) {
            syncDirtyRetry = false;
            updateCloudStatusPill('done');
            applyDiffToSyncModal(diff);
            if (!silent) toast('✓ Already up to date on GitHub!');
            return true;
          }
          let payload = localBundle;
          if (diff.hasRemote && diff.remoteOnly.total > 0) {
            const localIsEmpty = diff.local.attempts === 0 && diff.local.mistakes === 0 && diff.local.skipped === 0 && diff.local.bookmarks === 0 && diff.local.personalNotes === 0 && diff.local.lawQueue === 0 && diff.local.customGlossary === 0 && diff.local.lawMastered === 0 && diff.local.lawStars === 0;
            const remoteSummary = formatDeltaSummary(diff.remoteOnly);
            if (!silent) {
              const promptText = localIsEmpty
                ? `This device is empty, while GitHub has newer progress (${remoteSummary}).\n\nCancel and tap "⬇ Download" to pull it safely, or press OK to merge & upload.`
                : `GitHub has newer progress from another device (${remoteSummary}).\n\nMerge safely before uploading so nothing is lost? (Cancel = keep GitHub untouched)`;
              if (!confirm(promptText)) {
                updateCloudStatusPill();
                applyDiffToSyncModal(diff);
                setSyncModalNote('Upload cancelled — cloud progress kept safe.', 'var(--amber)');
                return false;
              }
            }
            payload = mergeProgressBundle(local, remote);
            await persistProgressBundle(payload);
            mergedFirst = true;
          }
          await CloudSync.writeRemoteProgress(cfg, payload, {
            expectedSha,
            mergeOnConflict: async (latestRemote) => {
              const latestLocal = await readLocalProgressStores();
              const remerged = mergeProgressBundle(latestLocal, latestRemote);
              await persistProgressBundle(remerged);
              payload = remerged;
              mergedFirst = true;
              return remerged;
            }
          });
          syncDirtyRetry = false;
          updateCloudStatusPill('done');
          const postDiff = computeProgressDiff(payload, payload);
          applyDiffToSyncModal(postDiff);
          const msg = mergedFirst
            ? `⬆ Merged & uploaded (${formatDeltaSummary(diff.remoteOnly)} saved + local pushed)`
            : (diff.hasRemote ? `⬆ Uploaded ${formatDeltaSummary(diff.localOnly)} to GitHub!` : `⬆ Uploaded progress to GitHub (${payload.attempts.filter(x => !x.deleted).length} attempts)!`);
          if (!silent) { setSyncModalNote(`✓ ${escHtml(msg)}`, 'var(--green)'); toast(msg); }
          return true;
        } catch (err) {
          updateCloudStatusPill();
          if (!silent) { setSyncModalNote(`✗ Upload failed: ${escHtml(err.message)}`, 'var(--red)'); toast(`Upload failed: ${err.message}`); }
          return false;
        } finally {
          if (mergedFirst) {
            await reloadState();
            refreshActiveViewAfterSync();
          }
        }
      });
    }

    function downloadProgressFromCloud(silent = false) {
      return withSyncLock(async () => {
        const cfg = await CloudSync.loadConfig(); cloudConfig = cfg;
        const target = CloudSync.getProgressTarget(cfg);
        if (!target.owner || !target.repo) {
          if (!silent) { toast('Connect GitHub repo in ☁ Sync first!'); openCloudSyncModal(); }
          return false;
        }
        updateCloudStatusPill('syncing');
        if (!silent) setSyncModalNote('⬇ Checking GitHub for newer progress...', 'var(--accent)');
        try {
          const [local, remoteRes] = await Promise.all([
            readLocalProgressStores(),
            CloudSync.readRemoteProgressWithMeta(cfg, { updateCache: false })
          ]);
          const remote = remoteRes ? remoteRes.data : null;
          if (!remote) {
            updateCloudStatusPill();
            const msg = `No ${target.file} found yet on GitHub — tap ⬆ Upload first.`;
            if (!silent) { setSyncModalNote(escHtml(msg), 'var(--amber)'); toast(msg); }
            return false;
          }
          const localBundle = safeAssign(mergeProgressBundle(local, null), { dailyGoalExplicit: !!local.dailyGoalExplicit });
          const diff = computeProgressDiff(localBundle, remote);
          if (diff.remoteOnly.total === 0) {
            updateCloudStatusPill('done');
            applyDiffToSyncModal(diff);
            if (!silent) toast('✓ Already up to date — nothing newer on GitHub.');
            return true;
          }
          const merged = mergeProgressBundle(local, remote);
          await persistProgressBundle(merged);
          await reloadState();
          refreshActiveViewAfterSync();
          updateCloudStatusPill('done');
          const afterDiff = computeProgressDiff(merged, remote);
          applyDiffToSyncModal(afterDiff);
          const msg = `⬇ Downloaded ${formatDeltaSummary(diff.remoteOnly)} from GitHub!`;
          if (!silent) { setSyncModalNote(`✓ ${escHtml(msg)}`, 'var(--green)'); toast(msg); }
          return true;
        } catch (err) {
          updateCloudStatusPill();
          if (!silent) { setSyncModalNote(`✗ Download failed: ${escHtml(err.message)}`, 'var(--red)'); toast(`Download failed: ${err.message}`); }
          return false;
        }
      });
    }

    function syncProgressAcrossDevices(silent = false) {
      return withSyncLock(async () => {
        const cfg = await CloudSync.loadConfig(); cloudConfig = cfg;
        const target = CloudSync.getProgressTarget(cfg);
        if (!target.owner || !target.repo || !target.token) {
          if (!silent) { toast('Connect GitHub repo & token in ☁ Sync first!'); openCloudSyncModal(); }
          return false;
        }
        updateCloudStatusPill('syncing');
        if (!silent) setSyncModalNote('⇄ Comparing this device & GitHub...', 'var(--accent)');
        try {
          const [local, remoteRes] = await Promise.all([
            readLocalProgressStores(),
            CloudSync.readRemoteProgressWithMeta(cfg, { updateCache: false })
          ]);
          const remote = remoteRes ? remoteRes.data : null;
          const expectedSha = remoteRes ? remoteRes.sha : undefined;
          const localBundle = mergeProgressBundle(local, null);
          const diff = computeProgressDiff(safeAssign({}, localBundle, { dailyGoalExplicit: !!local.dailyGoalExplicit }), remote);
          if (diff.hasRemote && diff.localOnly.total === 0 && diff.remoteOnly.total === 0) {
            syncDirtyRetry = false;
            updateCloudStatusPill('done');
            applyDiffToSyncModal(diff);
            if (!silent) toast('✓ Already in sync across devices!');
            return true;
          }
          const merged = mergeProgressBundle(local, remote);
          if (diff.remoteOnly.total > 0) {
            await persistProgressBundle(merged);
            await reloadState();
            refreshActiveViewAfterSync();
          }
          let finalPayload = merged;
          let wroteRemote = false;
          if (!diff.hasRemote || diff.localOnly.total > 0) {
            await CloudSync.writeRemoteProgress(cfg, merged, {
              expectedSha,
              mergeOnConflict: async (latestRemote) => {
                const latestLocal = await readLocalProgressStores();
                const remerged = mergeProgressBundle(latestLocal, latestRemote);
                await persistProgressBundle(remerged);
                await reloadState();
                refreshActiveViewAfterSync();
                finalPayload = remerged;
                return remerged;
              }
            });
            wroteRemote = true;
          }
          syncDirtyRetry = false;
          updateCloudStatusPill('done');
          const postDiff = computeProgressDiff(finalPayload, wroteRemote ? finalPayload : remote);
          applyDiffToSyncModal(postDiff);
          const parts = [];
          if (diff.remoteOnly.total > 0) parts.push(`pulled ${formatDeltaSummary(diff.remoteOnly)}`);
          if (wroteRemote) parts.push(`pushed ${diff.localOnly.total ? formatDeltaSummary(diff.localOnly) : 'snapshot'}`);
          const msg = `⇄ Smart Sync: ${parts.join(' · ')}`;
          if (!silent) { setSyncModalNote(`✓ ${escHtml(msg)}`, 'var(--green)'); toast(msg); }
          return true;
        } catch (err) {
          syncDirtyRetry = true;
          updateCloudStatusPill();
          if (!silent) { setSyncModalNote(`✗ Sync failed: ${escHtml(err.message)}`, 'var(--red)'); toast(`Progress sync failed: ${err.message}`); }
          return false;
        }
      });
    }

    function toggleProgressModeUI() {
      const m = document.getElementById('gh-prog-mode')?.value || 'same';
      document.getElementById('gh-prog-private-fields')?.classList.toggle('hidden', m !== 'private');
      document.getElementById('gh-prog-same-note')?.classList.toggle('hidden', m !== 'same');
    }

    async function openCloudSyncModal() {
      cloudConfig = await CloudSync.loadConfig();
      const pm = cloudConfig.progressMode || 'same';
      const target = CloudSync.getProgressTarget(cloudConfig);
      openModal('☁ Cloud Sync — Between Devices', `
        <div class="card mb-3" style="padding:12px 13px;background:linear-gradient(135deg, var(--accent-dim), var(--green-dim));border-color:var(--accent-glow);">
          <div class="flex-between mb-2">
            <strong style="font-size:13.8px;">Upload &amp; Download Progress</strong>
            <span class="muted" style="font-size:11.4px;"><code id="gh-target-label">${escHtml(target.owner || 'owner')}/${escHtml(target.repo || 'repo')}/${escHtml(target.file)}</code></span>
          </div>
          <div class="sync-pair-grid mb-2">
            <button type="button" id="btn-sync-upload" class="btn btn-primary sync-pair-btn" onclick="App.uploadProgressToCloud(false)">
              <span>⬆ Upload</span>
              <small id="btn-sync-upload-sub">Checking…</small>
            </button>
            <button type="button" id="btn-sync-download" class="btn btn-success sync-pair-btn" onclick="App.downloadProgressFromCloud(false)">
              <span>⬇ Download</span>
              <small id="btn-sync-download-sub">Checking…</small>
            </button>
          </div>
          <div id="gh-sync-preview" class="mb-2"></div>
          <div id="gh-last-sync-note" class="muted" style="font-size:11.8px;">Comparing this device with GitHub… (no API keys or tokens are ever synced).</div>
        </div>
        <div class="grid-2 mb-2">
          <div><label class="field-label">GitHub Username</label><input type="text" id="gh-owner" value="${escHtml(cloudConfig.owner)}" /></div>
          <div><label class="field-label">Papers Repository</label><input type="text" id="gh-repo" value="${escHtml(cloudConfig.repo)}" /></div>
        </div>
        <div class="grid-2 mb-2">
          <div><label class="field-label">Branch</label><input type="text" id="gh-branch" value="${escHtml(cloudConfig.branch || 'main')}" /></div>
          <div><label class="field-label">Papers Folder</label><input type="text" id="gh-folder" value="${escHtml(cloudConfig.folder || 'papers')}" /></div>
        </div>
        <div class="mb-2"><label class="field-label">Personal Access Token (device-local only — needed for Upload)</label><input type="password" id="gh-token" value="${escHtml(cloudConfig.token || '')}" placeholder="github_pat_..." /></div>
        <label style="display:flex;align-items:center;gap:8px;font-size:12.8px;margin-bottom:12px;cursor:pointer;">
          <input type="checkbox" id="gh-auto-push" ${cloudConfig.autoPushProgress !== false ? 'checked' : ''} style="width:auto;" />
          <span>Auto-sync progress in background after solving / editing / starring</span>
        </label>
        <div style="border-top:1px solid var(--border);padding-top:10px;margin-bottom:12px;">
          <div class="grid-2 mb-2">
            <div><label class="field-label">Progress Storage</label><select id="gh-prog-mode" onchange="App.toggleProgressModeUI()"><option value="same" ${pm === 'same' ? 'selected' : ''}>Same Repo</option><option value="private" ${pm === 'private' ? 'selected' : ''}>Private Progress Repo</option></select></div>
            <div><label class="field-label">Progress Filename</label><input type="text" id="gh-prog-file" value="${escHtml(cloudConfig.progressFile || 'progress.json')}" /></div>
          </div>
          <div id="gh-prog-same-note" class="muted ${pm !== 'same' ? 'hidden' : ''}" style="font-size:12px;">Saves to <code>${escHtml(cloudConfig.repo || 'repo')}/${escHtml(cloudConfig.progressFile || 'progress.json')}</code></div>
          <div id="gh-prog-private-fields" class="mt-2 ${pm !== 'private' ? 'hidden' : ''}">
            <div class="grid-2 mb-2">
              <div><label class="field-label">Private Repo Name</label><input type="text" id="gh-prog-repo" value="${escHtml(cloudConfig.progressRepo || '')}" /></div>
              <div><label class="field-label">Private Branch</label><input type="text" id="gh-prog-branch" value="${escHtml(cloudConfig.progressBranch || 'main')}" /></div>
            </div>
            <div><label class="field-label">Private Token (optional)</label><input type="password" id="gh-prog-token" value="${escHtml(cloudConfig.progressToken || '')}" /></div>
          </div>
        </div>
        <div id="gh-test-result" class="mb-2" style="font-size:13px;"></div>
        <div class="flex-between mb-3">
          <div class="flex"><button class="btn btn-primary" onclick="App.saveAndTestCloudSync()">Save &amp; Test</button><button class="btn btn-ghost" onclick="App.syncProgressAcrossDevices(false)">⇄ Smart Sync</button><button class="btn btn-ghost" onclick="App.pullPapersFromCloud(false)">↻ Pull Papers</button></div>
          <button class="btn btn-danger-ghost btn-sm" onclick="App.clearCloudToken()">Disconnect</button>
        </div>
        <div style="border-top:1px solid var(--border);padding-top:10px;" class="flex-between">
          <span class="muted" style="font-size:12px;">Auto-Manifest GitHub Action</span>
          <div class="flex"><button class="btn btn-sm btn-ghost" onclick="App.downloadWorkflowYml()">⬇ .yml</button><button class="btn btn-sm btn-purple" onclick="App.installWorkflowDirect()">⚡ Install</button></div>
        </div>`);
      refreshCloudSyncPreview();
    }

    async function saveAndTestCloudSync() {
      const prevBranch = (cloudConfig && cloudConfig.progressBranch) || 'main';
      const progBranchEl = document.getElementById('gh-prog-branch');
      const cfg = {
        owner: document.getElementById('gh-owner').value.trim(), repo: document.getElementById('gh-repo').value.trim(),
        branch: document.getElementById('gh-branch').value.trim() || 'main', folder: document.getElementById('gh-folder').value.trim() || 'papers',
        token: document.getElementById('gh-token').value.trim(), autoPull: true,
        autoPushProgress: !!document.getElementById('gh-auto-push')?.checked,
        progressMode: document.getElementById('gh-prog-mode').value, progressFile: document.getElementById('gh-prog-file').value.trim() || 'progress.json',
        progressRepo: (document.getElementById('gh-prog-repo')?.value || '').trim(),
        progressBranch: (progBranchEl ? progBranchEl.value : prevBranch).trim() || 'main',
        progressToken: (document.getElementById('gh-prog-token')?.value || '').trim()
      };
      const out = document.getElementById('gh-test-result'); out.innerHTML = '<span style="color:var(--accent);">Testing...</span>';
      try {
        const res = await CloudSync.testConnection(cfg);
        let progRes = null;
        if (cfg.progressMode === 'private') {
          const target = CloudSync.getProgressTarget(cfg);
          if (!target.repo) throw new Error('Enter Private Progress Repo name.');
          progRes = await CloudSync.testConnection(Object.assign({}, cfg, { owner: target.owner, repo: target.repo, branch: target.branch, token: target.token }));
        }
        cloudConfig = cfg; await CloudSync.saveConfig(cfg); updateCloudStatusPill();
        const t = CloudSync.getProgressTarget(cfg);
        const lbl = document.getElementById('gh-target-label');
        if (lbl) lbl.textContent = `${t.owner || 'owner'}/${t.repo || 'repo'}/${t.file}`;
        const okWrite = progRes ? progRes.mode === 'read-write' : res.mode === 'read-write';
        out.innerHTML = okWrite
          ? `<span style="color:var(--green);">✓ Connected (Read &amp; Write)!</span>`
          : `<span style="color:var(--amber);">✓ Repo reachable (Read-Only).</span>`;
        refreshCloudSyncPreview();
      } catch (err) { out.innerHTML = `<span style="color:var(--red);">✗ ${escHtml(err.message)}</span>`; }
    }
    async function clearCloudToken() { cloudConfig = await CloudSync.loadConfig(); cloudConfig.token = ''; cloudConfig.progressToken = ''; await CloudSync.saveConfig(cloudConfig); updateCloudStatusPill(); closeModal(); toast('Disconnected.'); }
    function downloadWorkflowYml() {
      const blobUrl = URL.createObjectURL(new Blob([GITHUB_ACTION_YAML], { type: 'text/yaml' }));
      const a = document.createElement('a'); a.href = blobUrl; a.download = 'sync-manifest.yml';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
      toast('Downloaded sync-manifest.yml');
    }
    async function installWorkflowDirect() { try { await CloudSync.installAutoManifestWorkflow(await CloudSync.loadConfig()); toast('⚡ Installed sync-manifest.yml!'); } catch (err) { toast(err.message); } }

    /* ---------- PAPER STUDIO (v6.0 PROMPT + OPTIONAL P3 SHORTCUT/TRAP FIELDS) ---------- */
    function switchStudioTab(tab) {
      document.getElementById('studio-tab-json').classList.toggle('hidden', tab !== 'json');
      document.getElementById('studio-tab-pdf').classList.toggle('hidden', tab !== 'pdf');
      document.getElementById('tab-btn-json').className = `btn ${tab === 'json' ? 'btn-primary' : 'btn-ghost'}`;
      document.getElementById('tab-btn-pdf').className = `btn ${tab === 'pdf' ? 'btn-primary' : 'btn-ghost'}`;
    }
    async function copyAIPrompt(btnEl) {
      const targetBtn = btnEl || document.querySelector?.('#studio-tab-json button[onclick*="copyAIPrompt"]');
      try {
        await navigator.clipboard.writeText(AI_ENRICHER_PROMPT);
        morphBtnLabel(targetBtn, '✓ Copied', 1300);
        toast('v6.0 AI Enricher Prompt copied!');
      }
      catch {
        const ta = document.createElement('textarea'); ta.value = AI_ENRICHER_PROMPT; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
        morphBtnLabel(targetBtn, '✓ Copied', 1300);
        toast('Prompt copied!');
      }
    }
    function parseAndValidatePaperJson(raw, fallbackType = 'PYQ', opts = {}) {
      if (!raw || !raw.trim()) return { ok: false, error: '' };
      let obj;
      try { obj = JSON.parse(raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()); }
      catch (err) { return { ok: false, error: `Invalid JSON: ${err.message}` }; }
      if (!obj || typeof obj !== 'object' || Array.isArray(obj) || !Array.isArray(obj.questions) || !obj.questions.length) {
        return { ok: false, error: 'Missing non-empty "questions" array.' };
      }
      const meta = (obj.meta && typeof obj.meta === 'object' && !Array.isArray(obj.meta)) ? obj.meta : {};
      const durRaw = meta.durationMinutes !== undefined ? Number(meta.durationMinutes) : 120;
      const posRaw = meta.positiveMarks !== undefined ? Number(meta.positiveMarks) : 1;
      const negRaw = meta.negativeMarks !== undefined ? Number(meta.negativeMarks) : 0.25;
      if (!Number.isFinite(durRaw) || durRaw <= 0) return { ok: false, error: 'meta.durationMinutes must be a positive number.' };
      if (!Number.isFinite(posRaw) || posRaw <= 0) return { ok: false, error: 'meta.positiveMarks must be a positive number.' };
      if (!Number.isFinite(negRaw) || negRaw < 0) return { ok: false, error: 'meta.negativeMarks must be a non-negative number.' };

      let tablesFound = 0, svgsFound = 0, expSvgsFound = 0, keyFlags = 0, tipsFound = 0;
      const seenIds = new Set();
      const normalizedQs = [];
      for (let idx = 0; idx < obj.questions.length; idx++) {
        const q = obj.questions[idx];
        if (!q || typeof q !== 'object' || Array.isArray(q)) return { ok: false, error: `Q#${idx + 1} must be an object.` };
        const qOpts = (q.options && typeof q.options === 'object' && !Array.isArray(q.options)) ? q.options : {};
        const optVals = { A: String(qOpts.A ?? ''), B: String(qOpts.B ?? ''), C: String(qOpts.C ?? ''), D: String(qOpts.D ?? '') };
        if (!optVals.A && !optVals.B && !optVals.C && !optVals.D) return { ok: false, error: `Q#${idx + 1} missing options A–D.` };
        const rawAnsList = Array.isArray(q.correctAnswer)
          ? q.correctAnswer.map(x => String(x ?? '').trim().toUpperCase())
          : String(q.correctAnswer ?? '').split(/[,/|]+/).map(x => x.trim().toUpperCase());
        const validAns = [...new Set(rawAnsList.filter(x => ['A', 'B', 'C', 'D'].includes(x)))];
        if (!validAns.length) return { ok: false, error: `Q#${idx + 1} has invalid or missing correctAnswer (expected A–D).` };
        const qId = q.id !== undefined && q.id !== null && String(q.id).trim() !== '' ? q.id : (idx + 1);
        const qIdKey = String(qId);
        if (seenIds.has(qIdKey)) return { ok: false, error: `Duplicate question id "${qIdKey}".` };
        seenIds.add(qIdKey);

        if (q.table || (Array.isArray(q.tables) && q.tables.length)) tablesFound++;
        const cleanSvg = q.svg ? sanitizeSVG(q.svg) : ''; if (cleanSvg) svgsFound++;
        const cleanExpSvg = q.explanationSvg ? sanitizeSVG(q.explanationSvg) : ''; if (cleanExpSvg) expSvgsFound++;
        if (q.shortcut || q.trap || q.formulaRef) tipsFound++;
        const outQ = {
          id: qId, ch: String(q.ch || 'General'), text: String(q.text ?? '').trim(),
          ...(q.table ? { table: q.table } : {}), ...(q.tables ? { tables: q.tables } : {}),
          ...(cleanSvg ? { svg: cleanSvg, svgCaption: String(q.svgCaption ?? '') } : {}),
          ...(cleanExpSvg ? { explanationSvg: cleanExpSvg, explanationSvgCaption: String(q.explanationSvgCaption ?? '') } : {}),
          options: optVals,
          correctAnswer: validAns.length > 1 ? validAns : validAns[0],
          ...(q.keyCheck && typeof q.keyCheck === 'object' && !Array.isArray(q.keyCheck) ? { keyCheck: safeAssign({}, q.keyCheck) } : {}),
          ...(q.formulaRef ? { formulaRef: String(q.formulaRef).trim() } : {}),
          ...(q.shortcut ? { shortcut: String(q.shortcut).trim() } : {}),
          ...(q.trap ? { trap: String(q.trap).trim() } : {}),
          hint: String(q.hint ?? ''), explanation: String(q.explanation ?? '')
        };
        if (extractKeyCheck(outQ)) keyFlags++;
        normalizedQs.push(outQ);
      }

      const glossObj = {};
      if (obj.glossary && typeof obj.glossary === 'object' && !Array.isArray(obj.glossary)) {
        safeAssign(glossObj, obj.glossary);
      }
      const sess = extractExamSession(meta, String(meta.title || ''));
      const rawId = meta.id ? slugify(String(meta.id)) : '';
      const titleSlug = meta.title ? slugify(String(meta.title)) : '';
      const paper = {
        id: rawId || titleSlug || ('custom-' + Date.now()),
        title: String(meta.title || 'Imported ICAI Paper'),
        subject: String(meta.subject || 'CA Foundation'),
        paperType: inferPaperType(meta, fallbackType),
        examMonth: sess.examMonth || '',
        examYear: sess.examYear || null,
        durationMinutes: durRaw,
        positiveMarks: posRaw,
        negativeMarks: negRaw,
        builtIn: false,
        createdAt: new Date().toISOString(),
        questions: normalizedQs,
        glossary: glossObj
      };
      if (!opts.allowBuiltinId && paper.id === builtinPaper.id) paper.id = 'custom-' + Date.now();
      return { ok: true, paper, tablesFound, svgsFound, expSvgsFound, keyFlags, tipsFound, glossCount: Object.keys(glossObj).length };
    }
    async function handleBatchJsonFiles(e) {
      const files = [...(e.target.files || [])]; if (!files.length) return;
      const defType = document.getElementById('import-default-type').value;
      const errors = [];
      const seenBatchIds = new Set(batchStagedPapers.map(x => x.paper.id));
      for (const f of files) {
        try {
          const res = parseAndValidatePaperJson(await f.text(), defType);
          if (res.ok) {
            if (seenBatchIds.has(res.paper.id)) {
              const base = res.paper.id;
              let n = 2;
              while (seenBatchIds.has(`${base}-${n}`)) n++;
              res.paper.id = `${base}-${n}`;
            }
            seenBatchIds.add(res.paper.id);
            batchStagedPapers.push(res);
          } else errors.push(`${f.name}: ${res.error}`);
        } catch (err) { errors.push(`${f.name}: ${err.message}`); }
      }
      e.target.value = ''; renderBatchQueue(errors);
    }
    function renderBatchQueue(errors = []) {
      const box = document.getElementById('batch-queue-box'), list = document.getElementById('batch-queue-list'), sum = document.getElementById('batch-queue-summary'), btn = document.getElementById('btn-import-json');
      if (!batchStagedPapers.length) { box.classList.add('hidden'); validateJsonLive(); if (errors.length) document.getElementById('json-validation-box').innerHTML = `<span style="color:var(--red);">✗ ${escHtml(errors.join(' | '))}</span>`; return; }
      box.classList.remove('hidden');
      sum.textContent = `✓ ${batchStagedPapers.length} File(s) Staged (${batchStagedPapers.reduce((s, x) => s + x.paper.questions.length, 0)} Qs)`;
      list.innerHTML = batchStagedPapers.map(x => `<div class="flex-between" style="padding:4px 6px;border-bottom:1px solid var(--border);"><span><strong>${escHtml(x.paper.title)}</strong></span><span class="muted">${x.paper.questions.length} Qs · ${x.tablesFound} tbl · ${x.svgsFound + x.expSvgsFound} svg${x.tipsFound ? ` · ⚡${x.tipsFound}` : ''}</span></div>`).join('') + (errors.length ? `<div style="color:var(--red);padding:4px;">${escHtml(errors.join(' | '))}</div>` : '');
      btn.disabled = false;
    }
    function clearBatchQueue() { batchStagedPapers = []; renderBatchQueue(); }
    function validateJsonLive() {
      if (batchStagedPapers.length) { document.getElementById('btn-import-json').disabled = false; return null; }
      const raw = document.getElementById('json-import-input').value, box = document.getElementById('json-validation-box'), btn = document.getElementById('btn-import-json');
      try {
        const res = parseAndValidatePaperJson(raw, document.getElementById('import-default-type').value);
        if (!res.ok) { btn.disabled = true; box.innerHTML = res.error ? `<span style="color:var(--red);">✗ ${escHtml(res.error)}</span>` : ''; return null; }
        btn.disabled = false;
        box.innerHTML = `<span style="color:var(--green);">✓ Valid:</span> <strong>${escHtml(res.paper.title)}</strong> — ${res.paper.questions.length} Qs · ${res.tablesFound} tbl · ${res.svgsFound + res.expSvgsFound} svg${res.tipsFound ? ` · ⚡${res.tipsFound} tips` : ''}${res.keyFlags ? ` · ⚠${res.keyFlags}` : ''}`;
        return res.paper;
      } catch (err) { btn.disabled = true; box.innerHTML = `<span style="color:var(--red);">✗ ${escHtml(err.message)}</span>`; return null; }
    }
    async function importPapersCommit() {
      const singlePaper = batchStagedPapers.length ? null : validateJsonLive();
      const toImport = batchStagedPapers.length ? batchStagedPapers.map(x => x.paper) : (singlePaper ? [singlePaper] : []);
      if (!toImport.length) return;
      const prog = document.getElementById('cloud-upload-progress'), btn = document.getElementById('btn-import-json');
      btn.disabled = true;
      for (const p of toImport) await StorageDB.put('papers', p);
      const wantCloud = !!document.getElementById('chk-auto-cloud-upload')?.checked;
      cloudConfig = await CloudSync.loadConfig();
      if (wantCloud && cloudConfig.owner && cloudConfig.repo && cloudConfig.token) {
        prog.classList.remove('hidden'); prog.innerHTML = '☁ Syncing to GitHub...'; updateCloudStatusPill('syncing');
        let pushOk = false;
        try {
          await CloudSync.pushPapersAndUpdateManifest(cloudConfig, toImport, msg => { prog.textContent = `☁ ${msg}`; });
          prog.innerHTML = `<span style="color:var(--green);">✓ Uploaded ${toImport.length} paper(s)!</span>`;
          pushOk = true;
        } catch (err) {
          prog.innerHTML = `<span style="color:var(--amber);">✓ Saved locally (${escHtml(err.message)})</span>`;
        } finally {
          const stamp = new Date().toISOString();
          for (const p of toImport) {
            if (p.cloudFile) {
              p.cloudUpdatedAt = stamp;
              await StorageDB.put('papers', p);
            }
          }
          updateCloudStatusPill(pushOk ? 'done' : null);
        }
      } else toast(`Imported ${toImport.length} paper(s) locally!`);
      batchStagedPapers = []; document.getElementById('batch-queue-box').classList.add('hidden');
      document.getElementById('json-import-input').value = ''; document.getElementById('json-validation-box').innerHTML = '';
      await reloadState();
      setTimeout(() => { prog.classList.add('hidden'); if (currentView === 'studio') nav('papers'); }, wantCloud && cloudConfig.token ? 1200 : 200);
    }
    function loadSampleTableSvgJson() {
      clearBatchQueue();
      const sample = {
        meta: { id: 'v6-demo-quants-booster', title: 'ICAI Demo — Paper 3 v6.0 (Shortcuts + Traps + KaTeX)', subject: 'CA Foundation • Paper 3', paperType: 'MTP', examMonth: 'September', examYear: 2026, durationMinutes: 10, positiveMarks: 1, negativeMarks: 0.25 },
        glossary: {},
        questions: [{
          id: 1, ch: 'Ch 4: Mathematics of Finance',
          text: 'Present Value of ₹1,000 Annuity Regular for 3 years at $10\\%$ p.a.:',
          options: { A: '₹2,486.85', B: '₹2,735.54', C: '₹3,310.00', D: '₹2,100.00' },
          correctAnswer: 'A',
          formulaRef: 'PVAF = [1 - (1+i)^-n] / i',
          shortcut: 'Type 1 ÷ 1.1, press = 3 times, then GT, then × 1000.',
          trap: 'Don’t multiply by (1+i) unless the question says "beginning of each year" (Annuity Due)!',
          hint: 'Use PVAF(3, 10%) = 2.48685.',
          explanation: '$PV = 1000 \\times \\frac{1 - (1.1)^{-3}}{0.1} = 1000 \\times 2.48685 = \\text{₹}2,486.85$.'
        }]
      };
      document.getElementById('json-import-input').value = JSON.stringify(sample, null, 2);
      validateJsonLive();
    }
    async function parsePdfUpload(e) {
      const inputEl = e.target;
      const file = inputEl && inputEl.files && inputEl.files[0]; if (!file) return;
      const status = document.getElementById('pdf-status'), preview = document.getElementById('pdf-preview-box'), saveBtn = document.getElementById('btn-save-pdf-paper');
      parsedPdfDraft = null;
      preview.textContent = '';
      saveBtn.classList.add('hidden');
      if (typeof pdfjsLib === 'undefined') { status.innerHTML = '<span style="color:var(--red);">PDF.js unavailable offline.</span>'; return; }
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
      status.textContent = 'Reading PDF...';
      try {
        const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
        let fullText = '';
        for (let p = 1; p <= pdf.numPages; p++) {
          const c = await (await pdf.getPage(p)).getTextContent();
          fullText += '\n' + c.items.map(it => it.str).join(' ');
        }
        const keyMap = {};
        let keyIdx = -1;
        for (const km of fullText.matchAll(/(?:^|\n|\s{2,})Answer\s*Key\b/gi)) keyIdx = km.index;
        const qBody = keyIdx >= 0 ? fullText.slice(0, keyIdx) : fullText;
        if (keyIdx >= 0) {
          for (const m of fullText.slice(keyIdx).matchAll(/(?:^|\s)(\d{1,3})\s*[.\-:\)]\s*\(?([A-D])\)?(?=\s|$|[,;])/gi)) {
            keyMap[parseInt(m[1], 10)] = m[2].toUpperCase();
          }
        }
        const runExtract = (src, re) => {
          const out = [], usedIds = new Set();
          for (const match of src.matchAll(re)) {
            const id = parseInt(match[1], 10);
            if (!id || usedIds.has(id)) continue;
            const block = match[2].trim();
            const ma = /\(\s*A\s*\)\s+/i.exec(block);
            if (!ma) continue;
            const restB = block.slice(ma.index + ma[0].length);
            const mb = /(?:^|\s)\(\s*B\s*\)\s+/i.exec(restB);
            if (!mb) continue;
            const bPos = ma.index + ma[0].length + mb.index;
            const restC = block.slice(bPos + mb[0].length);
            const mc = /(?:^|\s)\(\s*C\s*\)\s+/i.exec(restC);
            if (!mc) continue;
            const cPos = bPos + mb[0].length + mc.index;
            const restD = block.slice(cPos + mc[0].length);
            const md = /(?:^|\s)\(\s*D\s*\)\s+/i.exec(restD);
            if (!md) continue;
            const dPos = cPos + mc[0].length + md.index;
            const opts = {
              A: block.slice(ma.index + ma[0].length, bPos).trim(),
              B: block.slice(bPos + mb[0].length, cPos).trim(),
              C: block.slice(cPos + mc[0].length, dPos).trim(),
              D: block.slice(dPos + md[0].length).trim()
            };
            const hasKey = !!keyMap[id];
            usedIds.add(id);
            out.push({
              id, ch: 'Imported PDF', text: block.slice(0, ma.index).trim(), options: opts,
              correctAnswer: hasKey ? keyMap[id] : 'A', hint: '',
              explanation: hasKey ? `Official key: (${keyMap[id]})` : '[KEY CHECK: Answer key not found in PDF — please verify before scoring.]'
            });
          }
          return out;
        };
        let extracted = runExtract(qBody, /(?:^|\n)\s*(\d{1,3})\.\s+([\s\S]*?)(?=(?:\n\s*\d{1,3}\.\s+)|$)/g);
        if (!extracted.length) {
          extracted = runExtract(qBody, /(?:^|\s)(\d{1,3})\.\s+([\s\S]*?)(?=(?:\s\d{1,3}\.\s+)|$)/g);
        }
        if (!extracted.length) { status.innerHTML = '<span style="color:var(--red);">No MCQs detected. Use JSON Import.</span>'; return; }
        const missingKeys = extracted.filter(q => String(q.explanation || '').startsWith('[KEY CHECK:')).length;
        const tIn = document.getElementById('pdf-paper-title'); if (!tIn.value.trim()) tIn.value = file.name.replace(/\.pdf$/i, '');
        const cleanTitle = tIn.value.trim();
        parsedPdfDraft = {
          id: (slugify(cleanTitle) || 'pdf-paper') + '-' + Date.now().toString().slice(-4),
          title: cleanTitle, subject: 'CA Foundation • PDF Import',
          paperType: document.getElementById('pdf-paper-type').value,
          durationMinutes: Math.max(5, parseInt(document.getElementById('pdf-paper-duration').value, 10) || 120),
          positiveMarks: 1, negativeMarks: 0.25, builtIn: false, createdAt: new Date().toISOString(),
          questions: extracted, glossary: {}
        };
        status.innerHTML = missingKeys
          ? `<span style="color:var(--amber);">✓ Extracted ${extracted.length} Qs (⚠ ${missingKeys} missing answer key — flagged for review)</span>`
          : `<span style="color:var(--green);">✓ Extracted ${extracted.length} Qs</span>`;
        preview.textContent = JSON.stringify(extracted.slice(0, 3), null, 2);
        saveBtn.classList.remove('hidden');
      } catch (err) {
        parsedPdfDraft = null;
        status.innerHTML = `<span style="color:var(--red);">Failed: ${escHtml(err.message)}</span>`;
      }
    }
    async function saveParsedPdfPaper() {
      if (!parsedPdfDraft) return;
      parsedPdfDraft.title = document.getElementById('pdf-paper-title').value.trim() || parsedPdfDraft.title;
      parsedPdfDraft.paperType = document.getElementById('pdf-paper-type')?.value || parsedPdfDraft.paperType;
      parsedPdfDraft.durationMinutes = Math.max(5, parseInt(document.getElementById('pdf-paper-duration')?.value, 10) || parsedPdfDraft.durationMinutes || 120);
      await StorageDB.put('papers', parsedPdfDraft);
      parsedPdfDraft = null;
      const preview = document.getElementById('pdf-preview-box'), status = document.getElementById('pdf-status'), saveBtn = document.getElementById('btn-save-pdf-paper'), inp = document.getElementById('pdf-file-input');
      if (preview) preview.textContent = '';
      if (status) status.textContent = '';
      if (saveBtn) saveBtn.classList.add('hidden');
      if (inp) inp.value = '';
      await reloadState(); toast('PDF paper saved!'); nav('papers');
    }

    /* ---------- MODALS, POMODORO, ZOOM & BACKUP ---------- */
    function openPomodoroModal() {
      openModal('🍅 Pomodoro Study Timer', `<div style="text-align:center;padding:14px 0;"><div id="pomo-modal-clock" style="font-size:32px;font-weight:800;color:var(--accent);font-variant-numeric:tabular-nums;"></div><div class="flex mt-3" style="justify-content:center;"><button class="btn btn-primary" onclick="Pomodoro.toggle()">▶ Start / Pause</button><button class="btn btn-ghost" onclick="Pomodoro.preset(25,5)">25 / 5</button><button class="btn btn-ghost" onclick="Pomodoro.preset(50,10)">50 / 10</button></div></div>`);
      Pomodoro.updateUI();
    }
    function openSvgZoom(key) {
      const item = svgRegistry[key]; if (!item) return;
      openModal(item.caption, `<div style="background:var(--svg-bg);border:1px solid var(--border-strong);border-radius:13px;padding:16px;display:flex;justify-content:center;"><div style="width:100%;max-width:860px;">${item.svg}</div></div><p class="muted mt-2" style="font-size:13px;">${escHtml(item.caption)}</p>`, true);
    }
    const SYNCED_META_KEYS = new Set(['customGlossary', 'customGlossaryMeta', 'customGlossaryTombstones', 'glossaryMeta', 'studyStreak', 'dailyLog', 'examDate', 'examDateUpdatedAt', 'dailyGoal', 'dailyGoalUpdatedAt', 'lawProgress']);
    const BACKUP_LS_ALLOWLIST = new Set(['icai_ps_theme', 'icai_ps_motion', 'icai_ps_sidebar', 'icai_ps_last_dark', 'icai_ps_gemini_key', 'icai_ps_gemini_model', 'icai_ps_pomo']);

    function collectAppLocalStorage(includeSecrets) {
      const out = {};
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (!k || !BACKUP_LS_ALLOWLIST.has(k)) continue;
          if (!includeSecrets && k === 'icai_ps_gemini_key') continue;
          out[k] = localStorage.getItem(k);
        }
      } catch {}
      return out;
    }

    function sanitizeSyncConfigForBackup(cfg, includeSecrets) {
      if (!cfg || typeof cfg !== 'object') return cfg;
      const copy = safeAssign({}, cfg);
      if (!includeSecrets) {
        copy.token = '';
        copy.progressToken = '';
      }
      return copy;
    }

    function mergeRestoredSyncConfig(existingCfg, incomingCfg) {
      const prev = (existingCfg && typeof existingCfg === 'object') ? safeAssign({}, existingCfg) : {};
      const inc = (incomingCfg && typeof incomingCfg === 'object') ? safeAssign({}, incomingCfg) : {};
      const next = safeAssign({}, prev, inc);
      const norm = v => String(v || '').trim().toLowerCase();
      const samePapersTarget = !!norm(prev.owner) && !!norm(prev.repo)
        && norm(prev.owner) === norm(next.owner)
        && norm(prev.repo) === norm(next.repo)
        && (norm(prev.branch || 'main') === norm(next.branch || 'main'));
      const prevProgRepo = (prev.progressMode === 'private' ? prev.progressRepo : prev.repo);
      const nextProgRepo = (next.progressMode === 'private' ? next.progressRepo : next.repo);
      const prevProgBranch = (prev.progressMode === 'private' ? (prev.progressBranch || 'main') : (prev.branch || 'main'));
      const nextProgBranch = (next.progressMode === 'private' ? (next.progressBranch || 'main') : (next.branch || 'main'));
      const sameProgTarget = !!norm(prev.owner) && !!norm(prevProgRepo)
        && norm(prev.owner) === norm(next.owner)
        && norm(prevProgRepo) === norm(nextProgRepo)
        && norm(prevProgBranch) === norm(nextProgBranch);

      // Never carry over a live token onto a different owner/repo/branch
      if (!inc.token) {
        next.token = (samePapersTarget && prev.token) ? prev.token : '';
      }
      if (!inc.progressToken) {
        next.progressToken = (sameProgTarget && prev.progressToken) ? prev.progressToken : '';
      }
      return next;
    }

    function onBackupScopeChange(scope) {
      const note = document.getElementById('backup-scope-note');
      if (!note) return;
      note.innerHTML = scope === 'local-only'
        ? 'Saves <strong>only unsynced local data</strong>: offline P3/P4 &amp; P2 papers, paused session, preferences, GitHub config/token &amp; Gemini key. Run <strong>⇄ Smart Sync</strong> first so attempts &amp; notes are on GitHub.'
        : 'Saves <strong>everything on this device</strong>: all papers, attempts, paused session, mistakes, skipped queue, notes, overrides, P2 progress/notes/stars, glossary notes, goals, prefs &amp; keys.';
    }

    async function buildBackupPayload(scope = 'full', includeSecrets = true) {
      const isLocalOnly = scope === 'local-only';
      const [storedPapers, storedAttempts, storedSessions, storedMistakes, storedSkipped, storedBookmarks, storedNotes, storedOverrides, rawMetaAll] = await Promise.all([
        StorageDB.getAll('papers'), StorageDB.getAll('attempts'), StorageDB.getAll('sessions'),
        StorageDB.getAll('mistakes'), StorageDB.getAll('skipped'), StorageDB.getAll('bookmarks'),
        StorageDB.getAll('notes'), StorageDB.getAll('overrides'), StorageDB.getAll('meta')
      ]);
      const sanitizedMeta = rawMetaAll.map(entry => {
        if (entry && entry.key === 'githubSyncConfig') {
          return { key: entry.key, value: sanitizeSyncConfigForBackup(entry.value, includeSecrets) };
        }
        return entry;
      });
      const metaAll = isLocalOnly
        ? sanitizedMeta.filter(entry => entry && entry.key && !SYNCED_META_KEYS.has(entry.key))
        : sanitizedMeta;
      const findMeta = (k) => { const e = metaAll.find(x => x && x.key === k); return e ? e.value : undefined; };
      const lsDump = collectAppLocalStorage(includeSecrets);
      const exportPapers = isLocalOnly
        ? storedPapers.filter(p => p && (!builtinPaper || p.id !== builtinPaper.id))
        : storedPapers;

      const base = {
        app: 'ICAI PrepStudio',
        version: 7,
        snapshotScope: isLocalOnly ? 'local-only' : 'full',
        fullSnapshot: !isLocalOnly,
        includesSecrets: includeSecrets,
        exportedAt: new Date().toISOString(),
        papers: exportPapers,
        sessions: storedSessions,
        metaAll,
        lawPapers: findMeta('lawPapers') || [],
        githubSyncConfig: findMeta('githubSyncConfig') || null,
        uiTheme,
        uiMotion,
        localStorage: lsDump
      };
      if (isLocalOnly) return base;
      return safeAssign(base, {
        attempts: storedAttempts,
        mistakes: storedMistakes,
        skipped: storedSkipped,
        bookmarks: storedBookmarks,
        notes: storedNotes,
        overrides: storedOverrides,
        // Top-level compatibility fields for older backup readers
        customGlossary, customGlossaryMeta, customGlossaryTombstones, glossaryMeta, studyStreak: streakData, dailyLog,
        examDate, examDateUpdatedAt, dailyGoal, dailyGoalUpdatedAt,
        lawProgress: LawStudio.getProgress()
      });
    }

    function validateBackupShape(d) {
      if (!d || typeof d !== 'object' || Array.isArray(d) || d.app !== 'ICAI PrepStudio') {
        throw new Error('Invalid backup file.');
      }
      const hasBackupMarker = d.snapshotScope !== undefined || d.metaAll !== undefined || d.papers !== undefined || d.sessions !== undefined;
      if (!hasBackupMarker) {
        throw new Error('This looks like a Cloud Sync progress.json file (missing backup markers: snapshotScope, metaAll, papers, or sessions). Use Cloud Sync instead of Backup Restore.');
      }
      const keyFieldMap = {
        papers: 'id', attempts: 'id', sessions: 'id',
        mistakes: 'key', skipped: 'key', bookmarks: 'key', notes: 'key', overrides: 'key'
      };
      for (const [store, kf] of Object.entries(keyFieldMap)) {
        if (d[store] === undefined) continue;
        if (!Array.isArray(d[store])) throw new Error(`Backup "${store}" must be an array.`);
        for (let i = 0; i < d[store].length; i++) {
          const item = d[store][i];
          if (!item || typeof item !== 'object' || Array.isArray(item) || item[kf] === undefined || item[kf] === null || String(item[kf]).trim() === '') {
            throw new Error(`Backup "${store}[${i}]" is missing valid "${kf}".`);
          }
        }
      }
      if (d.metaAll !== undefined) {
        if (!Array.isArray(d.metaAll)) throw new Error('Backup "metaAll" must be an array.');
        for (let i = 0; i < d.metaAll.length; i++) {
          const entry = d.metaAll[i];
          if (!entry || typeof entry !== 'object' || typeof entry.key !== 'string' || !entry.key || !isSafeKey(entry.key)) {
            throw new Error(`Backup "metaAll[${i}]" has an invalid key.`);
          }
        }
      }
    }

    async function applyBackupData(d, opts = {}) {
      validateBackupShape(d);
      const replaceMode = !!(opts.replace || opts.mode === 'replace');
      const findIncomingMeta = (k) => {
        if (!Array.isArray(d.metaAll)) return undefined;
        const e = d.metaAll.find(x => x && x.key === k);
        return e ? e.value : undefined;
      };
      const incomingGhRaw = findIncomingMeta('githubSyncConfig') !== undefined ? findIncomingMeta('githubSyncConfig') : d.githubSyncConfig;
      const hadIncomingGhToken = !!(incomingGhRaw && typeof incomingGhRaw === 'object' && (String(incomingGhRaw.token || '').trim() || String(incomingGhRaw.progressToken || '').trim()));

      // Read existing device-only metadata before Replace All clears meta
      const existingGhMeta = await StorageDB.get('meta', 'githubSyncConfig');
      const existingGhVal = (existingGhMeta && existingGhMeta.value && typeof existingGhMeta.value === 'object') ? safeAssign({}, existingGhMeta.value) : {};
      const existingLawPapersMeta = await StorageDB.get('meta', 'lawPapers');
      const existingLawPapers = (existingLawPapersMeta && Array.isArray(existingLawPapersMeta.value)) ? existingLawPapersMeta.value : [];
      const incomingLawPapers = Array.isArray(findIncomingMeta('lawPapers')) ? findIncomingMeta('lawPapers') : (Array.isArray(d.lawPapers) ? d.lawPapers : null);

      // Always write papers & sessions non-destructively (clearing only in Replace mode)
      if (replaceMode && d.snapshotScope !== 'local-only') {
        for (const s of ['papers', 'attempts', 'sessions', 'mistakes', 'skipped', 'bookmarks', 'notes', 'overrides', 'meta']) {
          await StorageDB.clear(s);
        }
      }
      for (const item of (Array.isArray(d.papers) ? d.papers : [])) await StorageDB.put('papers', item);
      for (const item of (Array.isArray(d.sessions) ? d.sessions : [])) await StorageDB.put('sessions', item);

      const hasSyncedFields = ['attempts', 'mistakes', 'skipped', 'bookmarks', 'notes', 'overrides'].some(s => Array.isArray(d[s]))
        || [...SYNCED_META_KEYS].some(k => findIncomingMeta(k) !== undefined || d[k] !== undefined);

      if (replaceMode) {
        for (const store of ['attempts', 'mistakes', 'skipped', 'bookmarks', 'notes', 'overrides']) {
          for (const item of (Array.isArray(d[store]) ? d[store] : [])) await StorageDB.put(store, item);
        }
      } else if (hasSyncedFields) {
        const local = await readLocalProgressStores();
        const incomingProgress = {
          attempts: Array.isArray(d.attempts) ? d.attempts : [],
          mistakes: Array.isArray(d.mistakes) ? d.mistakes : [],
          skipped: Array.isArray(d.skipped) ? d.skipped : [],
          bookmarks: Array.isArray(d.bookmarks) ? d.bookmarks : [],
          notes: Array.isArray(d.notes) ? d.notes : [],
          overrides: Array.isArray(d.overrides) ? d.overrides : [],
          customGlossary: findIncomingMeta('customGlossary') ?? d.customGlossary,
          customGlossaryMeta: findIncomingMeta('customGlossaryMeta') ?? d.customGlossaryMeta,
          customGlossaryTombstones: findIncomingMeta('customGlossaryTombstones') ?? d.customGlossaryTombstones,
          glossaryMeta: findIncomingMeta('glossaryMeta') ?? d.glossaryMeta,
          studyStreak: findIncomingMeta('studyStreak') ?? d.studyStreak,
          dailyLog: findIncomingMeta('dailyLog') ?? d.dailyLog,
          examDate: findIncomingMeta('examDate') !== undefined ? findIncomingMeta('examDate') : d.examDate,
          examDateUpdatedAt: findIncomingMeta('examDateUpdatedAt') ?? d.examDateUpdatedAt,
          dailyGoal: findIncomingMeta('dailyGoal') !== undefined ? findIncomingMeta('dailyGoal') : d.dailyGoal,
          dailyGoalUpdatedAt: findIncomingMeta('dailyGoalUpdatedAt') ?? d.dailyGoalUpdatedAt,
          lawProgress: findIncomingMeta('lawProgress') ?? d.lawProgress
        };
        const merged = mergeProgressBundle(local, incomingProgress);
        await persistProgressBundle(merged);
      }

      const restoredMetaKeys = new Set();
      if (Array.isArray(d.metaAll)) {
        for (const entry of d.metaAll) {
          if (!entry || !entry.key || !isSafeKey(entry.key)) continue;
          if (!replaceMode && SYNCED_META_KEYS.has(entry.key)) { restoredMetaKeys.add(entry.key); continue; }
          if (entry.key === 'githubSyncConfig') {
            await StorageDB.put('meta', { key: 'githubSyncConfig', value: mergeRestoredSyncConfig(existingGhVal, entry.value) });
          } else if (entry.key === 'lawPapers') {
            if (replaceMode || !Array.isArray(entry.value)) {
              await StorageDB.put('meta', entry);
            } else {
              const lpMap = new Map();
              existingLawPapers.forEach(lp => { if (lp && lp.id !== undefined) lpMap.set(String(lp.id), lp); });
              entry.value.forEach(lp => { if (lp && lp.id !== undefined) lpMap.set(String(lp.id), lp); });
              await StorageDB.put('meta', { key: 'lawPapers', value: [...lpMap.values()] });
            }
          } else {
            await StorageDB.put('meta', entry);
          }
          restoredMetaKeys.add(entry.key);
        }
      }
      if (replaceMode) {
        if (!restoredMetaKeys.has('customGlossary') && d.customGlossary !== undefined) await StorageDB.put('meta', { key: 'customGlossary', value: d.customGlossary });
        if (!restoredMetaKeys.has('customGlossaryMeta') && d.customGlossaryMeta !== undefined) await StorageDB.put('meta', { key: 'customGlossaryMeta', value: d.customGlossaryMeta });
        if (!restoredMetaKeys.has('customGlossaryTombstones') && d.customGlossaryTombstones !== undefined) await StorageDB.put('meta', { key: 'customGlossaryTombstones', value: d.customGlossaryTombstones });
        if (!restoredMetaKeys.has('glossaryMeta') && d.glossaryMeta !== undefined) await StorageDB.put('meta', { key: 'glossaryMeta', value: d.glossaryMeta });
        if (!restoredMetaKeys.has('studyStreak') && d.studyStreak !== undefined) await StorageDB.put('meta', { key: 'studyStreak', value: d.studyStreak });
        if (!restoredMetaKeys.has('dailyLog') && d.dailyLog !== undefined) await StorageDB.put('meta', { key: 'dailyLog', value: d.dailyLog });
        if (!restoredMetaKeys.has('examDate') && d.examDate !== undefined) await StorageDB.put('meta', { key: 'examDate', value: d.examDate });
        if (!restoredMetaKeys.has('examDateUpdatedAt') && d.examDateUpdatedAt !== undefined) await StorageDB.put('meta', { key: 'examDateUpdatedAt', value: d.examDateUpdatedAt });
        if (!restoredMetaKeys.has('dailyGoal') && d.dailyGoal !== undefined && d.dailyGoal !== null) await StorageDB.put('meta', { key: 'dailyGoal', value: d.dailyGoal });
        if (!restoredMetaKeys.has('dailyGoalUpdatedAt') && d.dailyGoalUpdatedAt !== undefined) await StorageDB.put('meta', { key: 'dailyGoalUpdatedAt', value: d.dailyGoalUpdatedAt });
        if (!restoredMetaKeys.has('lawProgress') && d.lawProgress) await LawStudio.setMergedProgress(d.lawProgress);
      }
      if (!restoredMetaKeys.has('lawPapers') && incomingLawPapers) {
        if (replaceMode) await StorageDB.put('meta', { key: 'lawPapers', value: incomingLawPapers });
        else {
          const lpMap = new Map();
          existingLawPapers.forEach(lp => { if (lp && lp.id !== undefined) lpMap.set(String(lp.id), lp); });
          incomingLawPapers.forEach(lp => { if (lp && lp.id !== undefined) lpMap.set(String(lp.id), lp); });
          await StorageDB.put('meta', { key: 'lawPapers', value: [...lpMap.values()] });
        }
      }
      if (!restoredMetaKeys.has('githubSyncConfig') && d.githubSyncConfig) {
        await StorageDB.put('meta', { key: 'githubSyncConfig', value: mergeRestoredSyncConfig(existingGhVal, d.githubSyncConfig) });
      } else if (replaceMode && d.snapshotScope !== 'local-only' && !restoredMetaKeys.has('githubSyncConfig') && !d.githubSyncConfig && Object.keys(existingGhVal).length) {
        await StorageDB.put('meta', { key: 'githubSyncConfig', value: existingGhVal });
      }

      let restoredGeminiKey = false;
      if (d.localStorage && typeof d.localStorage === 'object' && !Array.isArray(d.localStorage)) {
        for (const [k, v] of Object.entries(d.localStorage)) {
          if (!BACKUP_LS_ALLOWLIST.has(k) || v === null || v === undefined) continue;
          const sv = String(v);
          if (k === 'icai_ps_gemini_key') {
            if (!sv.trim()) continue;
            let curKey = '';
            try { curKey = localStorage.getItem(k) || ''; } catch {}
            if (curKey && curKey !== sv && !opts.silent && typeof confirm === 'function') {
              if (!confirm('Overwrite your existing Gemini API key with the one from this backup?')) continue;
            }
          }
          try {
            localStorage.setItem(k, sv);
            if (k === 'icai_ps_gemini_key') restoredGeminiKey = true;
          } catch {}
        }
      }
      const finalTheme = (d.localStorage && d.localStorage.icai_ps_theme) || d.uiTheme || uiTheme;
      const finalMotion = (d.localStorage && d.localStorage.icai_ps_motion) || d.uiMotion || uiMotion;
      if (d.uiTheme || d.uiMotion || (d.localStorage && (d.localStorage.icai_ps_theme || d.localStorage.icai_ps_motion))) {
        applyAppearance(finalTheme, finalMotion);
        await StorageDB.put('meta', { key: 'uiTheme', value: uiTheme });
        await StorageDB.put('meta', { key: 'uiMotion', value: uiMotion });
      }
      closeSidebarDrawer();
      closeToolsMenu();

      await reloadState();
      await LawStudio.load();
      cloudConfig = await CloudSync.loadConfig();
      updateCloudStatusPill();
      return {
        scope: d.snapshotScope || 'full',
        mode: replaceMode ? 'replace' : 'merge',
        papers: Array.isArray(d.papers) ? d.papers.length : 0,
        attempts: Array.isArray(d.attempts) ? d.attempts.filter(x => x && !x.deleted).length : 0,
        sessions: Array.isArray(d.sessions) ? d.sessions.length : 0,
        lawPapers: Array.isArray(d.lawPapers) ? d.lawPapers.length : 0,
        restoredGeminiKey,
        restoredGhToken: hadIncomingGhToken
      };
    }

    async function openBackupModal() {
      const [storedPapers, storedAttempts, storedSessions, storedMistakes, storedSkipped, storedBookmarks, storedNotes, storedOverrides, ghMeta, lpMeta] = await Promise.all([
        StorageDB.getAll('papers'), StorageDB.getAll('attempts'), StorageDB.getAll('sessions'),
        StorageDB.getAll('mistakes'), StorageDB.getAll('skipped'), StorageDB.getAll('bookmarks'),
        StorageDB.getAll('notes'), StorageDB.getAll('overrides'), StorageDB.get('meta', 'githubSyncConfig'), StorageDB.get('meta', 'lawPapers')
      ]);
      const liveCount = arr => arr.filter(x => x && !x.deleted).length;
      const offlinePaperCount = storedPapers.filter(p => p && (!builtinPaper || p.id !== builtinPaper.id)).length;
      const ghVal = (ghMeta && ghMeta.value) ? ghMeta.value : {};
      const hasGhToken = !!(ghVal.token || ghVal.progressToken);
      let hasGeminiKey = false;
      try { hasGeminiKey = !!localStorage.getItem('icai_ps_gemini_key'); } catch {}
      const customLawCount = (lpMeta && Array.isArray(lpMeta.value)) ? lpMeta.value.length : 0;
      const lawProg = LawStudio.getProgress() || {};
      const lawAttemptsCount = Array.isArray(lawProg.attempts) ? lawProg.attempts.filter(x => x && !x.deleted).length : 0;
      const hasText = v => !!normTextVal(v);
      const lawNotesCount = Object.values(lawProg.sectionNotes || {}).filter(hasText).length + Object.values(lawProg.actNotes || {}).filter(hasText).length;
      const glossNotesCount = Object.values((glossaryMeta && glossaryMeta.notes) || {}).filter(hasText).length;
      const customGlossCount = Object.values(customGlossary || {}).filter(v => !(v && typeof v === 'object' && v._deleted)).length;

      const summaryItems = [
        `<strong>${offlinePaperCount}</strong> offline P3/P4 paper(s)`,
        `<strong>${liveCount(storedAttempts)}</strong> attempt(s)`,
        storedSessions.length ? `<strong>${storedSessions.length}</strong> paused session(s)` : null,
        `<strong>${liveCount(storedMistakes)}</strong> mistake(s) · <strong>${liveCount(storedSkipped)}</strong> skipped · <strong>${liveCount(storedBookmarks)}</strong> starred`,
        `<strong>${liveCount(storedNotes)}</strong> MCQ note(s) · <strong>${liveCount(storedOverrides)}</strong> override(s)`,
        `<strong>${customLawCount}</strong> custom P2 paper(s) · <strong>${lawAttemptsCount}</strong> P2 attempt(s) · <strong>${lawNotesCount}</strong> P2 note(s)`,
        `<strong>${glossNotesCount}</strong> glossary note(s) · <strong>${customGlossCount}</strong> custom term(s)`,
        `GitHub config${hasGhToken ? ' + <strong>token(s)</strong>' : ''}`,
        `Prefs${hasGeminiKey ? ' + <strong>Gemini key</strong>' : ''}`
      ].filter(Boolean);

      openModal('💾 Backup & Restore', `
        <p class="muted mt-0" style="font-size:13px;">Choose a <strong>Full</strong> device snapshot or a lean <strong>Local-Only</strong> snapshot (only what GitHub Cloud Sync doesn&rsquo;t store). <em>Cloud Sync itself never uploads keys or tokens.</em></p>
        <div class="card" style="padding:10px 12px;margin:10px 0;font-size:12.3px;line-height:1.55;">
          <div style="font-weight:700;margin-bottom:4px;">Current device data:</div>
          <div>${summaryItems.join(' · ')}</div>
        </div>
        <div class="grid-2" style="gap:8px;margin-bottom:8px;">
          <label class="card" style="padding:9px 11px;display:flex;align-items:flex-start;gap:8px;cursor:pointer;margin:0;font-size:12.6px;">
            <input type="radio" name="backup-scope" value="full" checked onchange="App.onBackupScopeChange(this.value)" style="margin-top:2px;" />
            <span><strong>📦 Full Snapshot</strong><br /><span class="muted" style="font-size:11.6px;">Everything (safest for reinstall)</span></span>
          </label>
          <label class="card" style="padding:9px 11px;display:flex;align-items:flex-start;gap:8px;cursor:pointer;margin:0;font-size:12.6px;">
            <input type="radio" name="backup-scope" value="local-only" onchange="App.onBackupScopeChange(this.value)" style="margin-top:2px;" />
            <span><strong>🔑 Local-Only</strong><br /><span class="muted" style="font-size:11.6px;">Unsynced papers, prefs &amp; keys</span></span>
          </label>
        </div>
        <p id="backup-scope-note" class="muted mt-0" style="font-size:12px;margin-bottom:10px;">Saves <strong>everything on this device</strong>: all papers, attempts, paused session, mistakes, skipped queue, notes, overrides, P2 progress/notes/stars, glossary notes, goals, prefs &amp; keys.</p>
        <label style="display:flex;align-items:flex-start;gap:9px;padding:9px 11px;border-radius:11px;border:1px solid rgba(245,158,11,0.45);background:rgba(245,158,11,0.08);font-size:12.4px;line-height:1.4;cursor:pointer;margin-bottom:12px;">
          <input type="checkbox" id="backup-include-secrets" checked style="margin-top:2px;width:16px;height:16px;flex-shrink:0;" />
          <span><strong>Include GitHub fine-grained token(s) &amp; Gemini API key</strong><br /><span class="muted" style="font-size:11.7px;">Local <code>.json</code> file only — never sent to Cloud Sync. Keep private &amp; delete after restoring.</span></span>
        </label>
        <div class="grid-2 mt-2">
          <div class="card"><h4 style="margin:0 0 8px 0;">Export Snapshot</h4><button class="btn btn-primary" style="width:100%;" onclick="App.exportBackup(this)">⬇ Download .json</button></div>
          <div class="card">
            <h4 style="margin:0 0 6px 0;">Restore Snapshot</h4>
            <label style="display:flex;align-items:flex-start;gap:7px;font-size:11.5px;margin-bottom:8px;cursor:pointer;">
              <input type="checkbox" id="backup-replace-all" style="margin-top:2px;width:14px;height:14px;flex-shrink:0;" />
              <span><strong>Replace All</strong> <span class="muted">(off = safe Merge; on = overwrites device state)</span></span>
            </label>
            <label class="btn btn-success" style="width:100%;cursor:pointer;">⬆ Select File<input type="file" accept=".json,application/json" class="sr-only" onchange="App.restoreBackup(event)" /></label>
          </div>
        </div>
      `);
    }

    async function exportBackup(btnEl) {
      const scopeEl = document.querySelector('input[name="backup-scope"]:checked');
      const scope = (scopeEl && scopeEl.value === 'local-only') ? 'local-only' : 'full';
      const secretBox = document.getElementById('backup-include-secrets');
      const includeSecrets = !!(secretBox && secretBox.checked);
      const payload = await buildBackupPayload(scope, includeSecrets);
      const hasSecretToken = !!(payload.githubSyncConfig && (payload.githubSyncConfig.token || payload.githubSyncConfig.progressToken));
      const hasSecretGemini = !!(payload.localStorage && payload.localStorage.icai_ps_gemini_key);

      const blobUrl = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = blobUrl;
      const suffix = includeSecrets ? '' : '-no-keys';
      a.download = `icai-prepstudio-${scope}${suffix}-backup-${getLocalDateStr()}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
      morphBtnLabel(btnEl || document.querySelector?.('#modal-body button[onclick*="exportBackup"]'), '✓ Saved', 1300);
      const label = scope === 'local-only' ? 'Local-only backup' : 'Full backup';
      if (includeSecrets && (hasSecretToken || hasSecretGemini)) {
        toast(`${label} downloaded (includes keys/tokens — keep private!).`);
      } else if (includeSecrets) {
        toast(`${label} downloaded (no keys/tokens saved on this device).`);
      } else {
        toast(`${label} downloaded (tokens & API key excluded).`);
      }
    }

    function restoreBackup(e) {
      const inputEl = e.target;
      const file = inputEl && inputEl.files && inputEl.files[0]; if (!file) return;
      const replaceAll = !!document.getElementById('backup-replace-all')?.checked;
      if (replaceAll && typeof confirm === 'function') {
        if (!confirm('Replace All will overwrite existing data on this device with the backup file.\n\nContinue? (Cancel to keep your current data safe)')) {
          inputEl.value = '';
          return;
        }
      }
      const r = new FileReader();
      r.onerror = () => {
        toast('Failed to read backup file.');
        if (inputEl) inputEl.value = '';
      };
      r.onload = async () => {
        try {
          const d = JSON.parse(r.result);
          const stats = await applyBackupData(d, { replace: replaceAll });
          closeModal();
          refreshActiveViewAfterSync();
          const parts = [
            stats.papers ? `${stats.papers} paper(s)` : null,
            stats.attempts ? `${stats.attempts} attempt(s)` : null,
            stats.lawPapers ? `${stats.lawPapers} P2 paper(s)` : null,
            stats.sessions ? `${stats.sessions} session(s)` : null,
            stats.restoredGeminiKey ? 'Gemini key' : null,
            stats.restoredGhToken ? 'GitHub token' : null
          ].filter(Boolean);
          const modeLabel = stats.mode === 'replace' ? 'replaced' : 'merged';
          const prefix = stats.scope === 'local-only' ? `Local-only backup ${modeLabel}!` : `Full backup ${modeLabel}!`;
          toast(parts.length ? `${prefix} ${parts.join(', ')}.` : prefix);
        } catch (err) {
          toast('Restore failed: ' + err.message);
        } finally {
          if (inputEl) inputEl.value = '';
        }
      };
      r.readAsText(file);
    }

    let lastModalFocus = null;
    function openModal(title, bodyHtml, fullscreen = false) {
      if (modalChart) { try { modalChart.destroy(); } catch {} modalChart = null; }
      const ov = document.getElementById('modal-overlay');
      const wasOpen = !!ov?.classList.contains('open');
      const wasClosing = !!ov?.classList.contains('is-closing');
      if (ov) FX.cancelClose?.(ov, 'is-closing');
      if (!wasOpen) lastModalFocus = document.activeElement;
      pushBackSentinel();
      document.getElementById('modal-title').textContent = title;
      document.getElementById('modal-body').innerHTML = bodyHtml;
      const box = document.getElementById('modal-box');
      box.classList.toggle('fullscreen', !!fullscreen);
      ov?.classList.add('open');
      closeSidebarDrawer();
      closeToolsMenu();
      if (!wasOpen || wasClosing) {
        try { box.setAttribute('tabindex', '-1'); box.focus({ preventScroll: true }); } catch {}
      }
    }
    function closeModal() {
      const ov = document.getElementById('modal-overlay');
      if (modalChart) { try { modalChart.destroy(); } catch {} modalChart = null; }
      if (!ov || !ov.classList.contains('open') || ov.classList.contains('is-closing')) return;
      const finish = () => {
        ov.classList.remove('open');
        if (lastModalFocus && typeof lastModalFocus.focus === 'function') {
          try { lastModalFocus.focus(); } catch {}
        }
        lastModalFocus = null;
        maybeReleaseBackSentinel();
      };
      if (typeof FX.animateClose === 'function') FX.animateClose(ov, 'is-closing', 160, finish);
      else finish();
    }

    return {
      init, nav, openLawTab, markViewDirty, openRefPanel, renderRefPicker, openMoreSheet, openActFlashcards, openEconOptionQuiz, promptInstallApp, isStandaloneApp, toast,
      openSidebarDrawer, closeSidebarDrawer, toggleSidebar, openToolsMenu, closeToolsMenu, toggleToolsMenu, quickToggleDaylight,
      openGoalsModal, saveGoals, setReadinessSubject, openRoadmapModal, openGlossaryChapter, openEconFlashcards, openQuantsBoosterModal,
      openFormulaQuizModal, answerFormulaQuiz, nextFormulaQuiz, retryMissedFormulas,
      toggleCommandPalette, openCommandPalette, closeCommandPalette, renderCommandPalette, cmdkSelect,
      renderHome, openPapersFiltered, renderPapersView, renderNotesHub, setNotesFilter, copyAllNotesMarkdown,
      renderRevisionLab, setRevTriage, launchRevisionExercise, launchLearnSkipped, launchSingleLearn, launchDueToday,
      graduateMistakeManual, clearSkippedQueue, backfillQueuesFromHistory,
      openAppearanceModal, setTheme, setMotion,
      toggleFormulaDrawer, switchFormulaTab, renderFormulaBody,
      openWeightedMockModal, confirmWeightedMock,
      toggleKeyCheckSwitch, openQuickEditorCurrent, openQuickEditor, saveQuickEdit, resetQuestionOverride,
      openLaunchModal, syncLaunchModeUI, confirmLaunch, deleteCustomPaper,
      selectOption, setConfidence, flipFlashcard, gradeFlashcard, revealLearnSolution, gradeLearnCard, skipAndLearnLater,
      toggleStrike, tagMistakeCause, toggleBookmarkCurrent, toggleNoteEditor, saveCurrentNote, clearResponse, toggleMarkReview, toggleHint,
      prevQ, nextQ, jumpToQ, jumpNextUnanswered, togglePalette, setPaletteFilter, toggleCalculator, toggleScratchpad, cycleFontSize, toggleZenMode,
      pauseSession, resumeFromPause, submitFromPause, openShortcutsModal,
      saveAndExitRunner, resumeSavedSession, discardSavedSession, promptSubmit, finishSession,
      toggleChartTable, expandChart, setReviewFilter, drillWrongFromReport, drillChapter, drillWeakestChapter, openHistoryAttempt, deleteAttempt,
      pullPapersFromCloud, uploadProgressToCloud, downloadProgressFromCloud, syncProgressAcrossDevices, toggleProgressModeUI, openCloudSyncModal, saveAndTestCloudSync, clearCloudToken, downloadWorkflowYml, installWorkflowDirect,
      switchStudioTab, copyAIPrompt, copyLawAIPrompt: () => LawStudio.copyLawBuilderPrompt(), handleBatchJsonFiles, clearBatchQueue, validateJsonLive, importPapersCommit,
      loadSampleTableSvgJson, parsePdfUpload, saveParsedPdfPaper,
      renderGlossaryHub: (a) => Glossary.renderHub(a),
      scheduleGlossarySearch: () => Glossary.scheduleSearch(),
      clearGlossarySearch: () => Glossary.clearSearch(),
      toggleGlossaryQuants: () => Glossary.toggleShowQuants(),
      onGlossaryFilterChange: () => Glossary.onFilterChange(),
      resetGlossaryFilters: () => Glossary.resetFilters(),
      showMoreGlossary: () => Glossary.showMore(),
      showAllGlossary: () => Glossary.showAll(),
      drillGlossaryTerm: (t) => Glossary.drillSingleTerm(t),
      setGlossaryFilter: (f) => Glossary.setFilter(f),
      setGlossaryLetter: (l) => Glossary.setLetter(l),
      toggleGlossaryStar: (t, fp) => Glossary.toggleStar(t, fp),
      toggleGlossaryKnown: (t, fp) => Glossary.toggleKnown(t, fp),
      openGlossaryNoteModal: (t) => Glossary.openNoteModal(t),
      saveGlossaryNote: () => Glossary.saveNoteFromModal(),
      clearGlossaryNote: () => Glossary.clearNoteFromModal(),
      toggleGlossaryQuiz: (f) => Glossary.toggleQuiz(f),
      setGlossaryQuizConfig: (k, v) => Glossary.setQuizConfig(k, v),
      startGlossaryQuiz: () => Glossary.startQuiz(),
      answerGlossaryQuiz: (i) => Glossary.answerQuiz(i),
      nextGlossaryQuiz: () => Glossary.nextQuiz(),
      retryMissedGlossaryQuiz: () => Glossary.retryMissedQuiz(),
      previewTermQuestions: (t) => Glossary.previewTermQuestions(t),
      drillTermQuestions: (t) => Glossary.drillTermQuestions(t),
      toggleGlossaryDrill: (f) => Glossary.toggleDrill(f),
      flipGlossaryCard: () => Glossary.flipCard(),
      gradeGlossaryCard: (ok) => Glossary.gradeCard(ok),
      openAddTermModal: () => Glossary.openAddTermModal(),
      saveCustomTerm: () => Glossary.saveCustomTerm(),
      deleteCustomTerm: (t) => Glossary.deleteCustomTerm(t),
      showGlossaryPopover: (ev, t) => { pushBackSentinel(); return Glossary.showPopover(ev, t); },
      hideGlossaryPopover: () => Glossary.hidePopover(),
      openGlossaryModal: () => openRefPanel('econ'),
      syncRefSwitchBadges,
      openPomodoroModal, openSvgZoom, openBackupModal, onBackupScopeChange, exportBackup, restoreBackup, closeModal,
      _test: { computeProgressDiff, mergeProgressBundle, mergeCustomGlossaryMaps, diffCustomGlossary, mergeLawProgressPure, validateBackupShape, formatInlineMd, normOverrideQId, getKeyCheckBannerState, diffTextMap, buildCommandPaletteItems, buildBackupPayload, applyBackupData, mergeRestoredSyncConfig, parseAndValidatePaperJson, handleAndroidBack, syncTopbarCenter, syncAllSlidePills, renderReadinessHero, updateCloudStatusPill, openAnalytics, getLastGoalPct: () => lastGoalPct, getLastHeroHeadline: () => lastHeroHeadline, getRefPanel: () => refPanel, getLastRefPanel: () => lastRefPanel, getScrollMemory: () => Object.assign({}, viewScrollY), getCurrentView: () => currentView, getLastShownView: () => lastShownView, computeNavDir, VIEW_NAV_ORDER, REF_PANEL_ORDER, morphBtnLabel, bindFlashcardSwipe, clearFlashcardSwipe, hasFlashcardSwipe: () => !!flashSwipeBinding, renderCurrentQuestion, renderPalette, getGlossary: () => Glossary, getLawStudio: () => LawStudio }
    };
  })();

  window.App = App;
  document.addEventListener('DOMContentLoaded', () => App.init());
})();
