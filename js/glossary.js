/* ICAI PrepStudio v6.0 — Economics-First Glossary Studio (Trigram Indexed) */
(() => {
  'use strict';
  const {
    escHtml, renderMathInEl, inferSubjectBucket, normalizeDefObj,
    normFlagVal, normFlagTime
  } = window.ICAI_CORE;

  const HAS_MATH_RE = /\$|\\\(|\\\[/;
  const PAGE_SIZE = 48;

  function createGlossaryStudio(hooks) {
    // hooks: { getPapers, getActiveRun, getCustomGlossary, setCustomGlossary, getGlossaryMeta, saveGlossaryMeta, openModal, closeModal, startCustomDrill, toast, scheduleAutoSync }
    let masterEcon = {}; // { term: { def, ch } } from data/econ-glossary.json
    let filter = 'all', letter = 'ALL', showQuants = false, visibleCount = PAGE_SIZE;
    let searchTimer = null, drill = null;
    let indexCache = null, indexRev = 0, renderedRev = -1, paperRev = 0, customRev = 0;
    let highlightCache = null, plainPaperCache = null;

    function setMasterEcon(data) {
      masterEcon = (data && typeof data === 'object') ? data : {};
      invalidateCache(true);
    }

    function invalidateCache(papersChanged = false) {
      if (papersChanged) paperRev++; else customRev++;
      indexCache = null;
      highlightCache = null;
      plainPaperCache = null;
      renderedRev = -1;
    }

    function getLowerFlagSet(map) {
      const s = new Set();
      Object.entries(map || {}).forEach(([k, v]) => { if (normFlagVal(v)) s.add(k.trim().toLowerCase()); });
      return s;
    }

    function toggleFlagTombstone(map, term) {
      const lk = String(term || '').trim().toLowerCase();
      let matchedKey = null;
      let cur = false;
      Object.keys(map).forEach(k => {
        if (k.trim().toLowerCase() === lk) {
          if (normFlagVal(map[k])) cur = true;
          matchedKey = k;
        }
      });
      const next = !cur;
      const keyToUse = matchedKey || String(term).trim();
      // Remove duplicate case variants
      Object.keys(map).forEach(k => { if (k.trim().toLowerCase() === lk && k !== keyToUse) delete map[k]; });
      map[keyToUse] = { v: next, t: new Date().toISOString() };
      return next;
    }

    // Returns rich merged map for Glossary Studio & highlighting:
    // Lowercase key -> { term, def, ch, subject: 'econ'|'quants', isCustom }
    function getMergedEntries(activePaper = null, includeQuants = false) {
      const papers = hooks.getPapers();
      const customGlossary = hooks.getCustomGlossary();
      const map = new Map();
      const customSet = new Set(Object.keys(customGlossary || {}).map(k => k.trim().toLowerCase()));

      const put = (term, rawVal, chHint = '', subject = 'econ', overwrite = true) => {
        const t = String(term || '').trim();
        const obj = normalizeDefObj(rawVal);
        if (!t || !obj.def) return;
        const lk = t.toLowerCase();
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
          isCustom: customSet.has(lk)
        });
      };

      // 1. Master Economics dictionary (660+ terms covering all 10 Paper 4 chapters)
      Object.entries(masterEcon).forEach(([k, v]) => put(k, v, '', 'econ', true));

      // 2. Active & library Paper 4 (Economics) paper glossaries
      const ordered = activePaper ? [activePaper, ...papers.filter(p => p.id !== activePaper.id)] : papers;
      ordered.forEach(p => {
        if (!p || !p.glossary) return;
        const bucket = inferSubjectBucket(p);
        const subj = bucket === 'Quants' ? 'quants' : 'econ';
        if (subj === 'quants' && !includeQuants && (!activePaper || p.id !== activePaper.id)) return;
        Object.entries(p.glossary).forEach(([k, v]) => put(k, v, '', subj, subj === 'econ'));
      });

      // 3. User-added customGlossary (legacy progress.json might contain old P3 paper terms — check if only in P3 papers)
      const p3OnlyKeys = new Set();
      if (!includeQuants) {
        papers.forEach(p => {
          if (p && p.glossary && inferSubjectBucket(p) === 'Quants') {
            Object.keys(p.glossary).forEach(k => p3OnlyKeys.add(k.trim().toLowerCase()));
          }
        });
      }
      Object.entries(customGlossary || {}).forEach(([k, v]) => {
        const lk = k.trim().toLowerCase();
        const isLegacyP3 = p3OnlyKeys.has(lk) && !map.has(lk);
        put(k, v, '', isLegacyP3 ? 'quants' : 'econ', true);
      });

      return map;
    }

    // Plain term -> def map for inline runner highlighter (scoped to active paper & cached!)
    function getPlainGlossaryForPaper(activePaper) {
      const pKey = `${paperRev}|${customRev}|${activePaper ? activePaper.id : ''}`;
      if (plainPaperCache && plainPaperCache.key === pKey) return plainPaperCache.map;
      const isQuantsPaper = activePaper && inferSubjectBucket(activePaper) === 'Quants';
      const out = {};
      if (isQuantsPaper) {
        const custom = hooks.getCustomGlossary();
        if (activePaper.glossary) Object.entries(activePaper.glossary).forEach(([k, v]) => { out[k] = normalizeDefObj(v).def; });
        Object.entries(custom || {}).forEach(([k, v]) => { if (!masterEcon[k]) out[k] = normalizeDefObj(v).def; });
      } else {
        const merged = getMergedEntries(activePaper, false);
        merged.forEach(e => { if (e.subject !== 'quants') out[e.term] = e.def; });
      }
      plainPaperCache = { key: pKey, map: out };
      return out;
    }

    function getCompiledHighlighter(glossMap) {
      if (highlightCache && highlightCache.src === glossMap) return highlightCache;
      const keys = Object.keys(glossMap).filter(k => k && k.length >= 3).sort((a, b) => b.length - a.length);
      if (!keys.length) { highlightCache = { src: glossMap, regex: null, lowerMap: new Map() }; return highlightCache; }
      const lowerMap = new Map(keys.map(k => [k.toLowerCase(), k]));
      const pattern = keys.map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
      highlightCache = { src: glossMap, regex: new RegExp(`(?<![A-Za-z0-9])(${pattern})(?![A-Za-z0-9])`, 'gi'), lowerMap };
      return highlightCache;
    }

    function highlightTerms(text, glossMap) {
      if (!text) return { html: '', found: new Set() };
      const { regex, lowerMap } = getCompiledHighlighter(glossMap);
      if (!regex) return { html: escHtml(text), found: new Set() };
      const found = new Set();
      const parts = String(text).split(/(\$\$[\s\S]*?\$\$|\$[^$\n]+\$)/g);
      const html = parts.map(part => {
        if (part.startsWith('$')) return escHtml(part);
        regex.lastIndex = 0;
        let out = '', lastIdx = 0, m;
        while ((m = regex.exec(part)) !== null) {
          const origKey = lowerMap.get(m[0].toLowerCase());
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
          const hay = `${q.text || ''} ${opts.A || ''} ${opts.B || ''} ${opts.C || ''} ${opts.D || ''}`.toLowerCase();
          const idx = qEntries.length;
          qEntries.push({ paperId: p.id, paperTitle: p.title, subject: pBucket, id: q.id, ch: q.ch || '', text: q.text || '', hay });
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
      const customSet = new Set(Object.keys(hooks.getCustomGlossary() || {}).map(k => k.trim().toLowerCase()));
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        it.starred = starredSet.has(it.lower);
        it.known = knownSet.has(it.lower);
        it.isCustom = customSet.has(it.lower);
      }
    }

    function buildIndex() {
      const run = hooks.getActiveRun();
      const activePaperId = run && run.paper ? run.paper.id : '';
      const cacheKey = `${paperRev}|${customRev}|${activePaperId}`;
      if (indexCache && indexCache.cacheKey === cacheKey) {
        syncMeta(indexCache.items);
        return indexCache.items;
      }

      const merged = getMergedEntries(run ? run.paper : null, true); // Index ALL terms once; hide Quants at filter time!
      const { qEntries, triMap } = buildQuestionSearchIndex();
      const gm = hooks.getGlossaryMeta();
      const starredSet = getLowerFlagSet(gm.starred);
      const knownSet = getLowerFlagSet(gm.known);
      const items = [];
      let econCount = 0, quantsCount = 0;

      for (const [lower, e] of merged.entries()) {
        if (e.subject === 'quants') quantsCount++; else econCount++;
        const chaptersSet = new Set();
        const matchedQs = [];
        let matchCount = 0;

        if (lower.length >= 3) {
          let bestPosting = null;
          for (let i = 0; i <= lower.length - 3; i++) {
            const post = triMap.get(lower.slice(i, i + 3));
            if (!post) { bestPosting = []; break; }
            if (!bestPosting || post.length < bestPosting.length) bestPosting = post;
          }
          if (bestPosting) {
            for (let i = 0; i < bestPosting.length; i++) {
              const qe = qEntries[bestPosting[i]];
              if (e.subject === 'econ' && qe.subject === 'Quants') continue; // Keep Econ chapter matches pure!
              if (qe.hay.includes(lower)) {
                matchCount++;
                if (qe.ch) chaptersSet.add(qe.ch);
                if (matchedQs.length < 20) matchedQs.push({ paperId: qe.paperId, paperTitle: qe.paperTitle, id: qe.id, ch: qe.ch, text: qe.text });
              }
            }
          }
        } else if (lower.length > 0) {
          for (let i = 0; i < qEntries.length; i++) {
            const qe = qEntries[i];
            if (e.subject === 'econ' && qe.subject === 'Quants') continue;
            if (qe.hay.includes(lower)) {
              matchCount++;
              if (qe.ch) chaptersSet.add(qe.ch);
              if (matchedQs.length < 20) matchedQs.push({ paperId: qe.paperId, paperTitle: qe.paperTitle, id: qe.id, ch: qe.ch, text: qe.text });
            }
          }
        }

        if (e.ch && !chaptersSet.has(e.ch)) chaptersSet.add(e.ch);
        const chapters = [...chaptersSet];
        const firstCh = (e.term[0] || '#').toUpperCase();
        items.push({
          term: e.term, lower, def: e.def, subject: e.subject,
          letter: /[A-Z]/.test(firstCh) ? firstCh : '#',
          chapters,
          primaryCh: e.ch || chapters[0] || (e.subject === 'quants' ? 'Quants Reference' : 'Core Economics'),
          matchedQs, matchCount,
          searchText: `${lower} ${e.def.toLowerCase()} ${chapters.join(' ').toLowerCase()}`,
          hasMath: HAS_MATH_RE.test(e.def),
          isCustom: e.isCustom,
          starred: starredSet.has(lower),
          known: knownSet.has(lower)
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

    function getScopeItems() {
      const all = buildIndex();
      return showQuants ? all : all.filter(x => x.subject !== 'quants');
    }

    function updateKpis(scopeItems, animateKpis = false) {
      const total = scopeItems.length;
      let knownCnt = 0, starCnt = 0, customCnt = 0;
      for (let i = 0; i < total; i++) {
        if (scopeItems[i].known) knownCnt++;
        if (scopeItems[i].starred) starCnt++;
        if (scopeItems[i].isCustom) customCnt++;
      }
      const knownPct = total ? Math.round((knownCnt / total) * 100) : 0;
      const setNum = (id, val, opts) => {
        const el = document.getElementById(id); if (!el) return;
        if (animateKpis) FX.animateNumber(el, val, opts);
        else { if (el._animRaf) { cancelAnimationFrame(el._animRaf); el._animRaf = null; } el.textContent = opts && opts.suffix ? `${val}${opts.suffix}` : val; }
      };
      setNum('gl-kpi-total', total);
      setNum('gl-kpi-known', knownPct, { suffix: '%' });
      setNum('gl-kpi-star', starCnt);
      setNum('gl-kpi-custom', customCnt);
      const subEl = document.getElementById('gl-kpi-known-sub');
      if (subEl) subEl.textContent = `${knownCnt} / ${total} terms known`;
      const spEl = document.getElementById('spark-gl-known');
      if (spEl) spEl.style.width = `${knownPct}%`;
      const qBtn = document.getElementById('btn-gl-toggle-quants');
      if (qBtn && indexCache) {
        qBtn.textContent = showQuants ? `Hide Quants (${indexCache.quantsCount})` : `+ Quants (${indexCache.quantsCount})`;
        qBtn.className = `btn btn-sm ${showQuants ? 'pill-blue' : 'btn-ghost'}`;
        qBtn.classList.toggle('hidden', indexCache.quantsCount === 0);
      }
    }

    function syncCardInPlace(term) {
      if (!indexCache) return false;
      const it = indexCache.byLower.get(String(term || '').trim().toLowerCase());
      if (!it) return false;
      syncMeta(indexCache.items);
      updateKpis(getScopeItems(), false);
      const card = document.querySelector(`#gloss-hub-grid .gloss-card[data-gloss-key="${CSS.escape(it.lower)}"]`);
      if (!card) return true;
      card.classList.toggle('is-known', it.known);
      card.classList.toggle('is-starred', it.starred);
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
      return true;
    }

    async function toggleStar(term, fromPopover = false) {
      const gm = hooks.getGlossaryMeta();
      if (!gm.starred) gm.starred = {};
      const next = toggleFlagTombstone(gm.starred, term);
      await hooks.saveGlossaryMeta();
      if (hooks.scheduleAutoSync) hooks.scheduleAutoSync();
      if (fromPopover) renderPopoverActions(term);
      if (document.getElementById('view-glossary') && !document.getElementById('view-glossary').classList.contains('hidden')) {
        if (filter === 'starred' || !syncCardInPlace(term)) renderHub(false);
      }
      hooks.toast(next ? `★ Starred "${term}"` : `Unstarred "${term}"`);
    }

    async function toggleKnown(term, fromPopover = false) {
      const gm = hooks.getGlossaryMeta();
      if (!gm.known) gm.known = {};
      const next = toggleFlagTombstone(gm.known, term);
      await hooks.saveGlossaryMeta();
      if (hooks.scheduleAutoSync) hooks.scheduleAutoSync();
      if (fromPopover) renderPopoverActions(term);
      if (document.getElementById('view-glossary') && !document.getElementById('view-glossary').classList.contains('hidden')) {
        if (filter === 'known' || filter === 'unmastered' || !syncCardInPlace(term)) renderHub(false);
      }
      hooks.toast(next ? `✓ Marked "${term}" as mastered!` : `Moved "${term}" back to To Learn`);
    }

    function scheduleSearch() {
      const q = (document.getElementById('gl-search-input')?.value || '');
      document.getElementById('gl-search-clear')?.classList.toggle('hidden', !q);
      if (searchTimer) clearTimeout(searchTimer);
      searchTimer = setTimeout(() => { visibleCount = PAGE_SIZE; renderHub(false); }, 95);
    }

    function clearSearch() {
      const inp = document.getElementById('gl-search-input');
      if (inp) inp.value = '';
      document.getElementById('gl-search-clear')?.classList.add('hidden');
      visibleCount = PAGE_SIZE;
      renderHub(false);
      inp?.focus();
    }

    function toggleShowQuants() {
      showQuants = !showQuants;
      visibleCount = PAGE_SIZE;
      renderedRev = -1;
      renderHub(false);
    }

    function onFilterChange() { visibleCount = PAGE_SIZE; renderHub(false); }
    function setFilter(f) {
      filter = f; visibleCount = PAGE_SIZE;
      document.querySelectorAll('#gl-filter-pills button[data-gf]').forEach(b => {
        b.className = `btn btn-sm ${b.dataset.gf === f ? 'btn-primary' : 'btn-ghost'}`;
      });
      renderHub(false);
    }
    function setLetter(l) {
      letter = l; visibleCount = PAGE_SIZE;
      document.querySelectorAll('#gl-az-rail .az-btn').forEach(b => b.classList.toggle('active', b.dataset.letter === l));
      renderHub(false);
    }
    function resetFilters() {
      filter = 'all'; letter = 'ALL'; visibleCount = PAGE_SIZE;
      const inp = document.getElementById('gl-search-input'); if (inp) inp.value = '';
      document.getElementById('gl-search-clear')?.classList.add('hidden');
      const chSel = document.getElementById('gl-chapter-filter'); if (chSel) chSel.value = 'ALL';
      document.querySelectorAll('#gl-filter-pills button[data-gf]').forEach(b => { b.className = `btn btn-sm ${b.dataset.gf === 'all' ? 'btn-primary' : 'btn-ghost'}`; });
      renderHub(false);
    }

    function setChapter(ch) {
      filter = 'all'; letter = 'ALL'; visibleCount = PAGE_SIZE;
      const inp = document.getElementById('gl-search-input'); if (inp) inp.value = '';
      document.getElementById('gl-search-clear')?.classList.add('hidden');
      document.querySelectorAll('#gl-filter-pills button[data-gf]').forEach(b => { b.className = `btn btn-sm ${b.dataset.gf === 'all' ? 'btn-primary' : 'btn-ghost'}`; });
      buildIndex();
      ensureControlsSynced();
      const chSel = document.getElementById('gl-chapter-filter');
      if (chSel) chSel.value = ch || 'ALL';
      renderHub(false);
    }

    function showMore() { visibleCount += PAGE_SIZE; renderHub(false); }
    function showAll() { visibleCount = Number.MAX_SAFE_INTEGER; renderHub(false); }

    function getFilteredItems() {
      const scope = getScopeItems();
      const q = (document.getElementById('gl-search-input')?.value || '').trim().toLowerCase();
      const ch = document.getElementById('gl-chapter-filter')?.value || 'ALL';
      return scope.filter(it => {
        if (filter === 'starred' && !it.starred) return false;
        if (filter === 'known' && !it.known) return false;
        if (filter === 'unmastered' && it.known) return false;
        if (filter === 'custom' && !it.isCustom) return false;
        if (letter !== 'ALL' && it.letter !== letter) return false;
        if (ch !== 'ALL' && !it.chapters.includes(ch)) return false;
        if (q && !it.searchText.includes(q)) return false;
        return true;
      });
    }

    function ensureControlsSynced() {
      if (!indexCache) return;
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
        } else {
          rail.querySelectorAll('.az-btn').forEach(b => b.classList.toggle('active', b.dataset.letter === letter));
        }
      }
    }

    function renderHub(animateKpis = false) {
      buildIndex();
      const scope = getScopeItems();
      const grid = document.getElementById('gloss-hub-grid');
      if (!grid) return;
      if (renderedRev === indexCache.rev && !animateKpis && document.getElementById('gl-search-input')?.value === undefined) return;
      renderedRev = indexCache.rev;
      updateKpis(scope, animateKpis);
      ensureControlsSynced();

      const filtered = getFilteredItems();
      const countEl = document.getElementById('gl-result-count');
      if (countEl) countEl.textContent = filtered.length === scope.length ? `${scope.length} terms` : `${filtered.length} / ${scope.length}`;

      if (!filtered.length) {
        document.getElementById('gloss-pagination')?.classList.add('hidden');
        grid.innerHTML = `<div class="card" style="grid-column:1/-1;text-align:center;padding:28px;"><div style="font-size:28px;margin-bottom:6px;">🔎</div><div style="font-weight:700;margin-bottom:4px;">No Economics terms match your filters</div><div class="muted mb-3" style="font-size:13px;">Clear your search/letter filter or add this concept to your custom dictionary.</div><div class="flex" style="justify-content:center;"><button type="button" class="btn btn-sm" onclick="App.resetGlossaryFilters()">Reset Filters</button><button type="button" class="btn btn-sm btn-primary" onclick="App.openAddTermModal()">+ Add Custom Term</button></div></div>`;
        return;
      }

      const shown = filtered.slice(0, visibleCount);
      grid.innerHTML = shown.map(it => {
        const chTag = `<span class="pill" style="font-size:10.4px;padding:2px 7px;">${escHtml(it.primaryCh)}</span>`;
        const qTag = it.subject === 'quants' ? `<span class="pill pill-purple" style="font-size:10.2px;padding:2px 6px;">Quants</span>` : '';
        const refTag = it.matchCount > 0
          ? `<button type="button" class="pill pill-blue" style="font-size:10.5px;padding:2px 8px;cursor:pointer;" data-term="${escHtml(it.term)}" onclick="App.previewTermQuestions(this.dataset.term)">${it.matchCount} Q${it.matchCount === 1 ? '' : 's'}</button>`
          : `<span class="pill" style="font-size:10.2px;padding:2px 7px;opacity:0.75;">Reference</span>`;
        return `<article class="gloss-card ${it.known ? 'is-known' : ''} ${it.starred ? 'is-starred' : ''}" data-gloss-key="${escHtml(it.lower)}">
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
              <button type="button" class="btn btn-sm gl-star-btn ${it.starred ? 'pill-amber' : 'btn-ghost'}" style="min-height:29px;padding:2px 8px;" data-term="${escHtml(it.term)}" onclick="App.toggleGlossaryStar(this.dataset.term)" title="Star priority term">${it.starred ? '★' : '☆'}</button>
              <button type="button" class="btn btn-sm gl-known-btn ${it.known ? 'pill-green' : 'btn-ghost'}" style="min-height:29px;padding:2px 8px;" data-term="${escHtml(it.term)}" onclick="App.toggleGlossaryKnown(this.dataset.term)" title="Mark mastered">${it.known ? '✓ Known' : '○'}</button>
            </div>
          </div>
          <div class="gloss-def-text">${escHtml(it.def)}</div>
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
    }

    function drillSingleTerm(term) {
      const it = buildIndex().find(x => x.lower === String(term || '').trim().toLowerCase());
      if (!it) return;
      drill = { deck: [it], idx: 0, flipped: false };
      document.getElementById('gloss-drill-stage')?.classList.remove('hidden');
      renderDrillCard();
      document.getElementById('gloss-drill-stage')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    function previewTermQuestions(term) {
      const it = buildIndex().find(x => x.lower === String(term || '').trim().toLowerCase());
      if (!it || !it.matchedQs.length) return hooks.toast('No matching MCQs found yet.');
      const listHtml = it.matchedQs.slice(0, 12).map(q => `<div class="surface-row">
        <div class="flex-between mb-1"><span class="pill pill-blue">${escHtml(q.paperTitle)} · Q${q.id}</span><span class="pill">${escHtml(q.ch || 'General')}</span></div>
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
        const q = p && p.questions.find(x => String(x.id) === String(m.id));
        if (p && q) list.push({ ...q, _srcPaperId: p.id, _srcPaperTitle: p.title, _origId: q.id, id: list.length + 1 });
      }
      if (!list.length) return hooks.toast('No linked questions found in library.');
      hooks.startCustomDrill(`Term Drill: ${it.term}`, list, 'practice', 'normal');
    }

    function toggleDrill(force) {
      const stage = document.getElementById('gloss-drill-stage'); if (!stage) return;
      const shouldOpen = typeof force === 'boolean' ? force : stage.classList.contains('hidden');
      if (!shouldOpen) { stage.classList.add('hidden'); drill = null; return; }
      const filtered = getFilteredItems();
      const isFiltered = filter !== 'all' || letter !== 'ALL' || (document.getElementById('gl-chapter-filter')?.value || 'ALL') !== 'ALL' || !!(document.getElementById('gl-search-input')?.value || '').trim();
      const scope = getScopeItems();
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
      if (it.hasMath) renderMathInEl(defEl);
    }

    function flipCard() {
      if (!drill) return;
      drill.flipped = !drill.flipped;
      document.getElementById('gl-flash-inner')?.classList.toggle('flipped', drill.flipped);
    }

    async function gradeCard(gotIt) {
      if (!drill) return;
      const it = drill.deck[drill.idx];
      const gm = hooks.getGlossaryMeta();
      if (!gm.known) gm.known = {};
      if (!gm.starred) gm.starred = {};
      const nowIso = new Date().toISOString();
      if (gotIt) {
        gm.known[it.term] = { v: true, t: nowIso };
      } else {
        gm.starred[it.term] = { v: true, t: nowIso };
        gm.known[it.term] = { v: false, t: nowIso };
      }
      await hooks.saveGlossaryMeta();
      if (hooks.scheduleAutoSync) hooks.scheduleAutoSync();
      if (drill.idx + 1 >= drill.deck.length) {
        FX.confetti({ count: 48, spread: 1.0 });
        hooks.toast(`Finished ${drill.deck.length}-term Economics recall deck!`);
        toggleDrill(false);
        renderHub(true);
        return;
      }
      drill.idx++;
      renderDrillCard();
      syncCardInPlace(it.term);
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
      const cg = Object.assign({}, hooks.getCustomGlossary());
      cg[term] = def;
      await hooks.setCustomGlossary(cg);
      invalidateCache(false);
      hooks.closeModal();
      renderHub(false);
      if (hooks.scheduleAutoSync) hooks.scheduleAutoSync();
      hooks.toast(`Added "${term}" to your Economics Glossary!`);
    }

    async function deleteCustomTerm(term) {
      if (!confirm(`Remove custom term "${term}"?`)) return;
      const cg = Object.assign({}, hooks.getCustomGlossary());
      Object.keys(cg).forEach(k => { if (k.trim().toLowerCase() === String(term).trim().toLowerCase()) delete cg[k]; });
      await hooks.setCustomGlossary(cg);
      invalidateCache(false);
      renderHub(false);
      if (hooks.scheduleAutoSync) hooks.scheduleAutoSync();
      hooks.toast(`Removed "${term}"`);
    }

    function renderPopoverActions(term) {
      const actEl = document.getElementById('gloss-pop-actions'); if (!actEl) return;
      const gm = hooks.getGlossaryMeta();
      const isStar = getLowerFlagSet(gm.starred).has(term.trim().toLowerCase());
      const isKnown = getLowerFlagSet(gm.known).has(term.trim().toLowerCase());
      actEl.innerHTML = `
        <button type="button" class="btn btn-sm ${isStar ? 'pill-amber' : 'btn-ghost'}" style="min-height:28px;padding:2px 9px;" data-term="${escHtml(term)}" onclick="App.toggleGlossaryStar(this.dataset.term, true)">${isStar ? '★ Starred' : '☆ Star'}</button>
        <button type="button" class="btn btn-sm ${isKnown ? 'pill-green' : 'btn-ghost'}" style="min-height:28px;padding:2px 9px;" data-term="${escHtml(term)}" onclick="App.toggleGlossaryKnown(this.dataset.term, true)">${isKnown ? '✓ Known' : '○ Mark Known'}</button>`;
    }

    function showPopover(ev, term) {
      const run = hooks.getActiveRun();
      const merged = getMergedEntries(run ? run.paper : null, true);
      const entry = merged.get(String(term || '').trim().toLowerCase());
      if (!entry) return;
      const pop = document.getElementById('gloss-popover');
      document.getElementById('gloss-pop-title').textContent = entry.term + (entry.ch ? ` · ${entry.ch}` : '');
      const bodyEl = document.getElementById('gloss-pop-body');
      bodyEl.textContent = entry.def;
      renderMathInEl(bodyEl);
      renderPopoverActions(entry.term);
      pop.classList.add('show');
      const rect = ev.target && ev.target.getBoundingClientRect ? ev.target.getBoundingClientRect() : { left: 100, bottom: 100, top: 100 };
      const pW = Math.min(350, window.innerWidth - 32);
      const left = Math.min(window.innerWidth - pW - 14, Math.max(14, rect.left));
      const top = (rect.bottom + 170 > window.innerHeight) ? Math.max(14, rect.top - 165) : rect.bottom + 8;
      pop.style.left = `${left}px`; pop.style.top = `${top}px`;
    }

    function hidePopover() { document.getElementById('gloss-popover')?.classList.remove('show'); }

    function searchQuick(query, limit = 8) {
      const q = String(query || '').trim().toLowerCase();
      if (!q) return [];
      const scope = getScopeItems();
      const exact = [], prefix = [], termHit = [], body = [];
      for (const it of scope) {
        if (it.lower === q) exact.push(it);
        else if (it.lower.startsWith(q)) prefix.push(it);
        else if (it.lower.includes(q)) termHit.push(it);
        else if (it.searchText.includes(q)) body.push(it);
      }
      return [...exact, ...prefix, ...termHit, ...body].slice(0, limit);
    }

    function getCounts() {
      const idx = buildIndex();
      return { total: idx.length, econ: indexCache.econCount, quants: indexCache.quantsCount };
    }

    return {
      setMasterEcon, invalidateCache,
      getPlainGlossaryForPaper, highlightTerms,
      getMergedEntries, buildIndex, getFilteredItems, getCounts, searchQuick,
      renderHub, scheduleSearch, clearSearch, toggleShowQuants,
      onFilterChange, setFilter, setLetter, setChapter, resetFilters, showMore, showAll,
      toggleStar, toggleKnown, drillSingleTerm, previewTermQuestions, drillTermQuestions,
      toggleDrill, flipCard, gradeCard, isDrillActive: () => !!drill,
      openAddTermModal, saveCustomTerm, deleteCustomTerm,
      showPopover, hidePopover
    };
  }

  window.createGlossaryStudio = createGlossaryStudio;
})();
