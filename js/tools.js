/* ICAI PrepStudio v7.0 — CA Calculator (v5.3 layout preserved), Scratchpad, Pomodoro, Draggable & PWA */
(() => {
  'use strict';
  const { fmtSec } = window.ICAI_CORE;

  function getFX() {
    return (typeof window !== 'undefined' && window.FX) || (typeof FX !== 'undefined' ? FX : null);
  }

  // Exact v5.3 CA Calculator layout preserved verbatim — functional/math/state edge-case fixes + v7.12 motion polish
  const Calc = (() => {
    let display = '0', acc = null, pendingOp = null, resetNext = false, mem = 0, gt = 0, mrcTaps = 0, lastExpr = '';
    let lastOp = null, lastOperand = null;
    const OP_SYM = { '+':'+', '-':'−', '*':'×', '/':'÷', '^':'^' };
    const ZERO_EPS = 1e-12;
    function fmtNum(n) {
      if (!Number.isFinite(n)) return 'Error';
      if (Object.is(n, -0) || n === 0) return '0';
      const abs = Math.abs(n);
      if (abs >= 1e13 || abs < 1e-10) {
        return n.toExponential(8).replace(/\.?0+e/, 'e');
      }
      const s = String(Number(n.toPrecision(13)));
      const digitLen = s.startsWith('-') ? s.length - 1 : s.length;
      if (digitLen > 13) return n.toExponential(8).replace(/\.?0+e/, 'e');
      return s;
    }
    function isErrDisplay(str) {
      return str === 'Error' || str === 'Infinity' || str === '-Infinity' || str === 'NaN';
    }
    function parseCur() {
      const n = parseFloat(display);
      return Number.isFinite(n) ? n : NaN;
    }
    function pulseDisplay(kind) {
      const dEl = document.querySelector('#calc-drawer .calc-display') || document.getElementById('calc-val');
      if (!dEl) return;
      if (kind === 'err') {
        getFX()?.triggerClassAnim?.(dEl, 'calc-display-err', 360, { fullOnly: true, respectExam: true });
      } else if (kind === 'pop') {
        getFX()?.triggerClassAnim?.(dEl, 'calc-display-pop', 200, { fullOnly: true, respectExam: true });
      }
    }
    function render() {
      const vEl = document.getElementById('calc-val');
      const eEl = document.getElementById('calc-expr');
      const mEl = document.getElementById('calc-m-flag');
      const gEl = document.getElementById('calc-gt-flag');
      if (vEl) vEl.textContent = display;
      if (eEl) eEl.textContent = lastExpr;
      if (mEl) mEl.textContent = Math.abs(mem) > ZERO_EPS ? `M=${fmtNum(mem)}` : '';
      if (gEl) gEl.textContent = Math.abs(gt) > ZERO_EPS ? `GT=${fmtNum(gt)}` : '';
    }
    function flashKey(kbVal) {
      const btn = document.querySelector(`#calc-drawer .c-btn[data-kb="${CSS.escape(kbVal)}"]`);
      if (!btn) return;
      btn.classList.add('kb-hit');
      setTimeout(() => btn.classList.remove('kb-hit'), 130);
    }
    function compute(a, b, o) {
      return o === '+' ? a + b : o === '-' ? a - b : o === '*' ? a * b : o === '/' ? (b === 0 ? NaN : a / b) : o === '^' ? Math.pow(a, b) : b;
    }
    function addToGt(val) {
      if (Number.isFinite(val) && Number.isFinite(gt + val)) gt += val;
    }
    function digit(d) {
      mrcTaps = 0;
      const err = isErrDisplay(display);
      if (resetNext || err) {
        if (err) { acc = null; pendingOp = null; lastOp = null; lastOperand = null; lastExpr = ''; }
        display = d === '.' ? '0.' : (d === '00' ? '0' : d);
        resetNext = false;
      }
      else if (d === '.' && display.includes('.')) return;
      else if (display === '0' && d !== '.') display = d === '00' ? '0' : d;
      else {
        const digitLen = display.startsWith('-') ? display.length - 1 : display.length;
        if (digitLen + d.length <= 13) display += d;
      }
      render();
    }
    function op(nextOp) {
      mrcTaps = 0;
      const rawCur = parseCur();
      if (!Number.isFinite(rawCur)) {
        acc = null; pendingOp = null; lastOp = null; lastOperand = null;
        display = 'Error'; lastExpr = ''; resetNext = true; render(); pulseDisplay('err'); return;
      }
      let chained = false;
      if (acc !== null && pendingOp && !resetNext) {
        acc = compute(acc, rawCur, pendingOp);
        if (!Number.isFinite(acc)) {
          acc = null; pendingOp = null; lastOp = null; lastOperand = null;
          display = 'Error'; lastExpr = ''; resetNext = true; render(); pulseDisplay('err'); return;
        }
        display = fmtNum(acc);
        chained = true;
      } else {
        acc = rawCur;
      }
      pendingOp = nextOp; lastOp = null; lastOperand = null;
      lastExpr = `${fmtNum(acc)} ${OP_SYM[nextOp] || nextOp}`; resetNext = true; render();
      if (chained) pulseDisplay('pop');
    }
    function eq() {
      mrcTaps = 0;
      const cur = parseCur();
      if (!Number.isFinite(cur)) {
        acc = null; pendingOp = null; lastOp = null; lastOperand = null;
        display = 'Error'; resetNext = true; render(); pulseDisplay('err'); return;
      }
      let updated = false;
      if (acc !== null && pendingOp) {
        const rhs = resetNext ? acc : cur;
        lastOp = pendingOp; lastOperand = rhs;
        lastExpr = `${fmtNum(acc)} ${OP_SYM[pendingOp] || pendingOp} ${fmtNum(rhs)} =`;
        const res = compute(acc, rhs, pendingOp); display = fmtNum(res);
        if (Number.isFinite(res)) addToGt(res);
        else { lastOp = null; lastOperand = null; }
        acc = null; pendingOp = null; resetNext = true;
        updated = true;
      } else if (lastOp !== null && lastOperand !== null) {
        // Authentic CA calculator constant repeat (e.g., 1.1 × = = = for compound interest)
        lastExpr = `${fmtNum(cur)} ${OP_SYM[lastOp] || lastOp} ${fmtNum(lastOperand)} =`;
        const res = compute(cur, lastOperand, lastOp); display = fmtNum(res);
        if (Number.isFinite(res)) addToGt(res);
        else { lastOp = null; lastOperand = null; }
        resetNext = true;
        updated = true;
      }
      render();
      if (updated) pulseDisplay(isErrDisplay(display) ? 'err' : 'pop');
    }
    function fn(name) {
      if (name !== 'MRC') mrcTaps = 0;
      const cur = parseCur();
      const validCur = Number.isFinite(cur);
      let pulse = '';
      if (name === 'AC') { display = '0'; acc = null; pendingOp = null; lastOp = null; lastOperand = null; resetNext = false; gt = 0; lastExpr = ''; mrcTaps = 0; pulse = 'pop'; }
      else if (name === 'BACK') {
        if (!resetNext && !isErrDisplay(display) && !/[eE]/.test(display)) {
          const sliced = display.slice(0, -1);
          display = (!sliced || sliced === '-') ? '0' : sliced;
        }
      }
      else if (name === 'SIGN') {
        if (validCur) {
          display = fmtNum(-cur);
          lastOp = null;
          lastOperand = null;
          if (acc !== null && pendingOp) resetNext = false;
        }
      }
      else if (name === 'SQRT') {
        lastExpr = validCur ? `√(${fmtNum(cur)})` : '';
        display = (!validCur || cur < 0) ? 'Error' : fmtNum(Math.sqrt(cur));
        lastOp = null; lastOperand = null; resetNext = true;
        pulse = isErrDisplay(display) ? 'err' : 'pop';
      }
      else if (name === 'SQ') {
        lastExpr = validCur ? `(${fmtNum(cur)})²` : '';
        display = validCur ? fmtNum(cur * cur) : 'Error';
        lastOp = null; lastOperand = null; resetNext = true;
        pulse = isErrDisplay(display) ? 'err' : 'pop';
      }
      else if (name === 'INV') {
        lastExpr = validCur ? `1 / (${fmtNum(cur)})` : '';
        display = (!validCur || cur === 0) ? 'Error' : fmtNum(1 / cur);
        lastOp = null; lastOperand = null; resetNext = true;
        pulse = isErrDisplay(display) ? 'err' : 'pop';
      }
      else if (name === 'EXP') {
        lastExpr = validCur ? `e^(${fmtNum(cur)})` : '';
        display = validCur ? fmtNum(Math.exp(cur)) : 'Error';
        lastOp = null; lastOperand = null; resetNext = true;
        pulse = isErrDisplay(display) ? 'err' : 'pop';
      }
      else if (name === 'PCT') {
        if (acc !== null && pendingOp && validCur) {
          const res = compute(acc, (pendingOp === '+' || pendingOp === '-') ? (acc * cur / 100) : (cur / 100), pendingOp);
          lastExpr = `${fmtNum(acc)} ${OP_SYM[pendingOp] || pendingOp} ${cur}% =`; display = fmtNum(res);
          if (Number.isFinite(res)) addToGt(res);
          acc = null; pendingOp = null; lastOp = null; lastOperand = null; resetNext = true;
        } else {
          display = validCur ? fmtNum(cur / 100) : 'Error';
          lastOp = null; lastOperand = null; resetNext = true;
        }
        pulse = isErrDisplay(display) ? 'err' : 'pop';
      }
      else if (name === 'MU') {
        if (acc !== null && validCur && (pendingOp === '/' || pendingOp === '-')) {
          display = fmtNum(pendingOp === '/' ? (acc / (1 - cur / 100)) : (cur === 0 ? NaN : (acc - cur) / cur * 100));
          lastExpr = `MU(${fmtNum(acc)}, ${cur}%) =`; acc = null; pendingOp = null; lastOp = null; lastOperand = null; resetNext = true;
          pulse = isErrDisplay(display) ? 'err' : 'pop';
        } else if (acc !== null && validCur && (pendingOp === '+' || pendingOp === '*')) {
          display = fmtNum(acc * (1 + cur / 100));
          lastExpr = `MU(${fmtNum(acc)} + ${cur}%) =`; acc = null; pendingOp = null; lastOp = null; lastOperand = null; resetNext = true;
          pulse = isErrDisplay(display) ? 'err' : 'pop';
        }
      }
      else if (name === 'M+') {
        if (validCur && Number.isFinite(mem + cur)) mem += cur;
        else if (validCur) App.toast('Memory overflow');
        resetNext = true;
      }
      else if (name === 'M-') {
        if (validCur && Number.isFinite(mem - cur)) mem -= cur;
        else if (validCur) App.toast('Memory overflow');
        resetNext = true;
      }
      else if (name === 'MRC') {
        mrcTaps++;
        if (mrcTaps === 1) { display = fmtNum(mem); lastOp = null; lastOperand = null; resetNext = true; pulse = isErrDisplay(display) ? 'err' : 'pop'; }
        else { mem = 0; mrcTaps = 0; lastOp = null; lastOperand = null; }
      }
      else if (name === 'GT') {
        if (!Number.isFinite(gt)) gt = 0;
        display = fmtNum(gt); lastExpr = 'Grand Total'; lastOp = null; lastOperand = null; resetNext = true;
        pulse = isErrDisplay(display) ? 'err' : 'pop';
      }
      else if (name === 'COPY') {
        navigator.clipboard?.writeText(display)
          .then(() => App.toast(`Copied ${display}`))
          .catch(() => App.toast('Copy failed'));
      }
      render();
      if (pulse) pulseDisplay(pulse);
    }
    // Physical Keyboard handler when Calculator drawer is open
    function handleKey(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return false;
      if (document.getElementById('modal-overlay')?.classList.contains('open')) return false;
      const k = e.key;
      if (/^[0-9]$/.test(k) || k === '.') { e.preventDefault(); digit(k); flashKey(k); return true; }
      if (['+', '-', '*', '/', '^'].includes(k)) { e.preventDefault(); op(k); flashKey(k); return true; }
      if (k === 'Enter' || k === '=') { e.preventDefault(); eq(); flashKey('Enter'); return true; }
      if (k === 'Backspace') { e.preventDefault(); fn('BACK'); flashKey('Backspace'); return true; }
      if (k === 'Delete') { e.preventDefault(); fn('AC'); flashKey('Delete'); return true; }
      if (k === '%') { e.preventDefault(); fn('PCT'); flashKey('%'); return true; }
      return false;
    }
    return { digit, op, eq, fn, render, handleKey };
  })();

  const Pad = (() => {
    let canvas, ctx, drawing = false, activePointerId = null, color = '#38bdf8', erasing = false, mode = 'pen', penWidthIdx = 0;
    let strokes = [], currentStroke = null, perQStrokes = {}, activeKey = 'global', ro = null, modePillPlaced = false;
    const PEN_WIDTHS = [2, 4, 6];
    function syncBadge() {
      const b = document.getElementById('btn-run-pad');
      if (b) b.textContent = (perQStrokes[activeKey] && perQStrokes[activeKey].length) ? '✏️ Pad ●' : '✏️ Pad';
    }
    function syncModePill(instant = false) {
      const fx = getFX();
      const modeBar = document.getElementById('pad-mode-bar') || document.querySelector('#pad-drawer .pad-mode-bar');
      const eraserBtn = document.getElementById('pad-eraser');
      if (eraserBtn) {
        eraserBtn.classList.toggle('pill-amber', erasing);
        eraserBtn.classList.toggle('active', erasing);
      }
      if (modeBar) {
        const btns = modeBar.querySelectorAll?.('[data-pad-mode]') || [];
        let activeBtn = null;
        for (const btn of btns) {
          const isAct = btn.dataset?.padMode === mode;
          btn.classList?.toggle('active', isAct);
          if (isAct) activeBtn = btn;
        }
        if (activeBtn && typeof fx?.moveActivePill === 'function') {
          fx.moveActivePill(modeBar, activeBtn, { instant: !!instant || !modePillPlaced });
          modePillPlaced = true;
        }
        return;
      }
      const toolBarEl = eraserBtn?.parentElement;
      if (!toolBarEl) return;
      const colorBtns = toolBarEl.querySelectorAll ? [...toolBarEl.querySelectorAll('button')].filter(b => {
        const oc = b.getAttribute?.('onclick') || '';
        return b.dataset?.padColor || oc.includes('Pad.setColor');
      }) : [];
      let activeColorBtn = null;
      for (const b of colorBtns) {
        const oc = b.getAttribute?.('onclick') || '';
        const match = !erasing && (b.dataset?.padColor === color || oc.includes(`'${color}'`) || oc.includes(`"${color}"`));
        b.classList?.toggle('active', match);
        if (match && !activeColorBtn) activeColorBtn = b;
      }
      const activeToolBtn = erasing ? eraserBtn : (activeColorBtn || colorBtns[0] || null);
      if (activeToolBtn && typeof fx?.moveActivePill === 'function') {
        fx.moveActivePill(toolBarEl, activeToolBtn, { instant: !!instant || !modePillPlaced });
        modePillPlaced = true;
      }
    }
    function abortActiveStroke() {
      drawing = false;
      currentStroke = null;
      activePointerId = null;
    }
    function getLogicalSize() {
      const parent = canvas && canvas.parentElement;
      const w = (parent && parent.clientWidth) || (canvas && canvas.clientWidth) || 0;
      const h = (parent && parent.clientHeight) || (canvas && canvas.clientHeight) || 0;
      return { w, h };
    }
    function ensureInit() {
      if (canvas) return;
      canvas = document.getElementById('scratch-canvas');
      if (!canvas) return;
      ctx = canvas.getContext('2d');
      const parent = canvas.parentElement;
      if (parent) {
        // CSS dot grid survives destination-out eraser strokes
        parent.style.backgroundColor = '#070d19';
        parent.style.backgroundImage = 'radial-gradient(rgba(148,163,184,0.18) 1px, transparent 1px)';
        parent.style.backgroundSize = '24px 24px';
        parent.style.backgroundPosition = '20px 20px';
      }
      resize();
      syncModePill(true);
      window.addEventListener('resize', () => { resize(); syncModePill(true); });
      if (typeof ResizeObserver === 'function' && parent) {
        ro = new ResizeObserver(() => resize());
        ro.observe(parent);
      }
      const drawer = document.getElementById('pad-drawer');
      if (drawer) {
        drawer.addEventListener('transitionend', (e) => {
          if (e.propertyName === 'transform' || e.propertyName === 'width' || e.propertyName === 'height') { resize(); syncModePill(true); }
        });
      }
      canvas.addEventListener('pointerdown', (e) => {
        if (activePointerId !== null) return;
        e.preventDefault();
        if (erasing && !strokes.length) return;
        const { w, h } = getLogicalSize();
        const pt = getPt(e);
        if (!pt) return;
        activePointerId = e.pointerId;
        drawing = true;
        try { canvas.setPointerCapture(e.pointerId); } catch {}
        const isHi = mode === 'highlighter';
        currentStroke = {
          color,
          erase: erasing,
          alpha: isHi ? 0.32 : 1,
          width: erasing ? 20 : (isHi ? Math.max(12, PEN_WIDTHS[penWidthIdx] * 3.2) : PEN_WIDTHS[penWidthIdx]),
          refW: w,
          refH: h,
          pts: [pt]
        };
        strokes.push(currentStroke);
        perQStrokes[activeKey] = strokes;
        redraw();
      });
      canvas.addEventListener('pointermove', (e) => {
        if (!drawing || !currentStroke || e.pointerId !== activePointerId) return;
        e.preventDefault();
        const pt = getPt(e);
        if (!pt) return;
        currentStroke.pts.push(pt);
        redraw();
      });
      const end = (e) => {
        if (!drawing || e.pointerId !== activePointerId) return;
        drawing = false;
        currentStroke = null;
        activePointerId = null;
        try { canvas.releasePointerCapture(e.pointerId); } catch {}
        perQStrokes[activeKey] = strokes;
        syncBadge();
      };
      canvas.addEventListener('pointerup', end);
      canvas.addEventListener('pointercancel', end);
      canvas.addEventListener('lostpointercapture', end);
    }
    function resize() {
      if (!canvas || !ctx) return;
      const { w, h } = getLogicalSize();
      if (!w || !h) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const nextW = Math.round(w * dpr), nextH = Math.round(h * dpr);
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      redraw();
    }
    function getPt(e) {
      const r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, norm: true };
    }
    function redraw() {
      if (!ctx || !canvas) return;
      const { w, h } = getLogicalSize();
      if (!w || !h) return;
      ctx.clearRect(0, 0, w, h);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const s of strokes) {
        if (!s.pts.length) continue;
        const scale = (s.refW && s.refH) ? Math.min(2, Math.max(0.5, Math.min(w / s.refW, h / s.refH))) : 1;
        const lw = Math.max(1, s.width * scale);
        const px = (pt) => pt.norm ? pt.x * w : (s.refW ? (pt.x / s.refW) * w : pt.x);
        const py = (pt) => pt.norm ? pt.y * h : (s.refH ? (pt.y / s.refH) * h : pt.y);
        ctx.globalCompositeOperation = s.erase ? 'destination-out' : 'source-over';
        ctx.globalAlpha = s.erase ? 1 : (typeof s.alpha === 'number' ? s.alpha : 1);
        if (s.pts.length === 1) {
          ctx.fillStyle = s.erase ? '#000' : s.color;
          ctx.beginPath();
          ctx.arc(px(s.pts[0]), py(s.pts[0]), lw * 0.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.strokeStyle = s.erase ? '#000' : s.color;
          ctx.lineWidth = lw;
          ctx.beginPath();
          ctx.moveTo(px(s.pts[0]), py(s.pts[0]));
          for (let i = 1; i < s.pts.length; i++) ctx.lineTo(px(s.pts[i]), py(s.pts[i]));
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    function setQuestionKey(key) {
      abortActiveStroke();
      activeKey = key || 'global';
      strokes = perQStrokes[activeKey] || [];
      if (ctx) redraw();
      syncBadge();
    }
    function setMode(nextMode) {
      const m = nextMode === 'highlighter' || nextMode === 'eraser' ? nextMode : 'pen';
      mode = m;
      erasing = m === 'eraser';
      syncModePill(false);
    }
    function setColor(c) {
      color = c;
      if (mode === 'eraser') mode = 'pen';
      erasing = false;
      syncModePill(false);
    }
    function cycleWidth() { penWidthIdx = (penWidthIdx + 1) % PEN_WIDTHS.length; const el = document.getElementById('pad-size'); if (el) el.textContent = `${PEN_WIDTHS[penWidthIdx]}px`; }
    function toggleEraser() {
      erasing = !erasing;
      mode = erasing ? 'eraser' : 'pen';
      syncModePill(false);
    }
    function undo() { abortActiveStroke(); strokes.pop(); perQStrokes[activeKey] = strokes; redraw(); syncBadge(); }
    function clear() {
      abortActiveStroke();
      strokes = [];
      perQStrokes[activeKey] = [];
      redraw();
      syncBadge();
      const targetCanvas = canvas || document.getElementById('scratch-canvas');
      if (targetCanvas) {
        getFX()?.triggerClassAnim?.(targetCanvas, 'pad-clear-flash', 260, { fullOnly: true, respectExam: true });
      }
    }
    return { ensureInit, resize, setQuestionKey, setMode, setColor, cycleWidth, toggleEraser, undo, clear, syncModePill };
  })();

  const Pomodoro = (() => {
    const RING_CIRC = 251.33;
    let workMin = 25, breakMin = 5, remSec = 25 * 60, isBreak = false, running = false, handle = null, endAt = null;
    let audioCtx = null, visBound = false;
    function getAudioCtx() {
      try {
        if (!audioCtx) {
          const Ctx = window.AudioContext || window.webkitAudioContext;
          if (!Ctx) return null;
          audioCtx = new Ctx();
        }
        if (audioCtx.state === 'suspended') {
          audioCtx.resume?.().catch?.(() => {});
        }
        return audioCtx;
      } catch {
        return null;
      }
    }
    function beep() {
      try {
        const ac = getAudioCtx();
        if (!ac) return;
        const osc = ac.createOscillator(), gain = ac.createGain();
        osc.connect(gain); gain.connect(ac.destination); osc.frequency.value = isBreak ? 520 : 780;
        gain.gain.setValueAtTime(0.14, ac.currentTime); gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.45);
        osc.start(); osc.stop(ac.currentTime + 0.45);
        osc.onended = () => { try { osc.disconnect(); gain.disconnect(); } catch {} };
      } catch {}
    }
    function ensureRingWrap(mVal) {
      if (!mVal) return null;
      let wrap = (typeof mVal.closest === 'function' ? mVal.closest('.pomo-ring-wrap') : null)
        || (mVal.parentElement?.classList?.contains('pomo-ring-wrap') ? mVal.parentElement : null);
      if (!wrap && mVal.parentElement && typeof document.createElement === 'function') {
        const parent = mVal.parentElement;
        wrap = document.createElement('div');
        wrap.className = 'pomo-ring-wrap';
        wrap.innerHTML = `<svg class="pomo-ring-svg" viewBox="0 0 96 96" aria-hidden="true"><circle class="pomo-ring-bg" cx="48" cy="48" r="40"></circle><circle class="pomo-ring-fg" id="pomo-ring-fg" cx="48" cy="48" r="40" stroke-dasharray="${RING_CIRC}" stroke-dashoffset="0"></circle></svg>`;
        if (typeof parent.insertBefore === 'function') parent.insertBefore(wrap, mVal);
        else if (typeof parent.appendChild === 'function') parent.appendChild(wrap);
        if (typeof wrap.appendChild === 'function') wrap.appendChild(mVal);
      }
      return wrap;
    }
    function updateRingUI(mVal) {
      const wrap = ensureRingWrap(mVal);
      if (!wrap) return null;
      const totalSec = Math.max(60, (isBreak ? breakMin : workMin) * 60);
      const ratio = Math.max(0, Math.min(1, remSec / totalSec));
      const dashOffset = Number((RING_CIRC * (1 - ratio)).toFixed(2));
      const fg = document.getElementById('pomo-ring-fg') || wrap.querySelector?.('.pomo-ring-fg');
      if (fg) {
        if (typeof fg.setAttribute === 'function') fg.setAttribute('stroke-dashoffset', String(dashOffset));
        if (fg.style) fg.style.strokeDashoffset = String(dashOffset);
      }
      wrap.classList?.toggle('is-running', running);
      wrap.classList?.toggle('is-break', isBreak);
      return wrap;
    }
    function syncFromClock() {
      if (!running || !endAt) return;
      const now = Date.now();
      let advanced = false;
      let guard = 0;
      const MAX_LOOPS = 1000;
      while (endAt <= now && guard < MAX_LOOPS) {
        isBreak = !isBreak;
        const phaseSec = Math.max(60, (isBreak ? breakMin : workMin) * 60);
        endAt += phaseSec * 1000;
        advanced = true;
        guard++;
      }
      if (guard >= MAX_LOOPS && endAt <= now) {
        const workMs = Math.max(60, workMin * 60) * 1000;
        const breakMs = Math.max(60, breakMin * 60) * 1000;
        const cycleMs = workMs + breakMs;
        const remInCycle = (now - endAt) % cycleMs;
        if (!isBreak) {
          if (remInCycle < breakMs) { isBreak = true; endAt = now + (breakMs - remInCycle); }
          else { isBreak = false; endAt = now + (cycleMs - remInCycle); }
        } else {
          if (remInCycle < workMs) { isBreak = false; endAt = now + (workMs - remInCycle); }
          else { isBreak = true; endAt = now + (cycleMs - remInCycle); }
        }
      }
      remSec = Math.max(1, Math.ceil((endAt - now) / 1000));
      updateUI();
      if (advanced) {
        beep();
        const ringWrap = document.querySelector('.pomo-ring-wrap');
        const fx = getFX();
        if (ringWrap) fx?.triggerClassAnim?.(ringWrap, 'is-done', 900, { fullOnly: true, respectExam: true });
        fx?.confetti?.({ originEl: ringWrap || null, count: 28, spread: 0.7 });
        window.App?.toast?.(isBreak ? 'Focus block done! Take a short break.' : 'Break finished! Back to CA prep.');
      }
    }
    function bindVisibility() {
      if (visBound || typeof document === 'undefined') return;
      visBound = true;
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') syncFromClock();
      });
    }
    function updateUI() {
      const txt = `${isBreak ? '☕' : '🍅'} ${fmtSec(remSec)}`;
      document.querySelectorAll('.pomo-clock-btn').forEach(btn => {
        btn.textContent = txt;
        btn.classList.toggle('synced', running && !isBreak);
        btn.classList.toggle('syncing', running && isBreak);
      });
      const mVal = document.getElementById('pomo-modal-clock');
      if (mVal) {
        const phase = isBreak ? 'Break' : 'Focus';
        const timeStr = fmtSec(remSec);
        mVal.innerHTML = `<span class="pomo-phase-lbl">${phase}</span><span class="pomo-time-val">${timeStr}</span>`;
        if (typeof mVal.setAttribute === 'function') mVal.setAttribute('aria-label', `${phase} ${timeStr}`);
        updateRingUI(mVal);
      }
      const toolsDot = document.querySelector('#btn-tools-menu .tools-active-dot');
      if (toolsDot) {
        toolsDot.classList.toggle('hidden', !running);
        toolsDot.classList.toggle('is-break', running && isBreak);
      }
    }
    function toggle() {
      bindVisibility();
      if (running) {
        syncFromClock();
        clearInterval(handle); handle = null; running = false; endAt = null;
      } else {
        getAudioCtx(); // unlock/resume on user gesture for iPadOS Safari
        running = true;
        endAt = Date.now() + remSec * 1000;
        handle = setInterval(syncFromClock, 500);
      }
      updateUI();
    }
    function preset(w, b) {
      clearInterval(handle); handle = null; running = false; endAt = null;
      workMin = w; breakMin = b; isBreak = false; remSec = w * 60;
      updateUI();
    }
    return {
      toggle, preset, updateUI, isRunning: () => running,
      _test: {
        syncFromClock,
        getState: () => ({ workMin, breakMin, remSec, isBreak, running, endAt }),
        setEndAt: (ms) => { endAt = ms; }
      }
    };
  })();

  const Draggable = (() => {
    const BASE_Z = 75, MAX_Z = 84;
    let topZ = 76;
    const positioned = new Set();
    function resolveDrawer(elOrId) {
      return typeof elOrId === 'string' ? document.getElementById(elOrId) : elOrId;
    }
    function openDrawer(elOrId) {
      const el = resolveDrawer(elOrId);
      if (!el) return null;
      el._drawerSeq = (el._drawerSeq || 0) + 1;
      getFX()?.cancelClose?.(el, 'is-closing');
      el.classList.add('open');
      bringToFront(el);
      return el;
    }
    function closeDrawer(elOrId, onDone = null) {
      const el = resolveDrawer(elOrId);
      if (!el) { if (typeof onDone === 'function') onDone(); return; }
      if (!el.classList.contains('open')) {
        getFX()?.cancelClose?.(el, 'is-closing');
        if (typeof onDone === 'function') onDone();
        return;
      }
      const seq = (el._drawerSeq || 0);
      const finish = () => {
        if ((el._drawerSeq || 0) !== seq) return;
        el.classList.remove('open');
        if (typeof onDone === 'function') onDone();
      };
      const fx = getFX();
      if (typeof fx?.animateClose === 'function') {
        fx.animateClose(el, 'is-closing', 165, finish);
      } else {
        finish();
      }
    }
    function toggleDrawer(elOrId, force, onDone = null) {
      const el = resolveDrawer(elOrId);
      if (!el) return false;
      const isOpen = el.classList.contains('open') && !el.classList.contains('is-closing');
      const shouldOpen = typeof force === 'boolean' ? force : !isOpen;
      if (shouldOpen) {
        openDrawer(el);
        return true;
      }
      closeDrawer(el, onDone);
      return false;
    }
    function getViewportSize() {
      const vv = window.visualViewport;
      return {
        w: vv ? vv.width : window.innerWidth,
        h: vv ? vv.height : window.innerHeight
      };
    }
    function bringToFront(el) {
      if (!el) return;
      const drawers = [...document.querySelectorAll('.tool-drawer')];
      const curZ = parseInt(el.style.zIndex, 10) || BASE_Z;
      const maxCur = drawers.reduce((m, d) => Math.max(m, parseInt(d.style.zIndex, 10) || BASE_Z), BASE_Z);
      if (curZ === maxCur && curZ > BASE_Z && curZ <= MAX_Z) return;
      if (topZ >= MAX_Z) {
        drawers.sort((a, b) => (parseInt(a.style.zIndex, 10) || BASE_Z) - (parseInt(b.style.zIndex, 10) || BASE_Z));
        let z = BASE_Z;
        for (const d of drawers) {
          if (d === el) continue;
          d.style.zIndex = String(Math.min(MAX_Z - 1, z++));
        }
        topZ = Math.min(MAX_Z, z);
        el.style.zIndex = String(topZ);
        return;
      }
      topZ += 1;
      el.style.zIndex = String(topZ);
    }
    function clampEl(el) {
      if (!el || !positioned.has(el.id)) return;
      const rect = el.getBoundingClientRect();
      const elW = el.offsetWidth || rect.width;
      const elH = el.offsetHeight || rect.height;
      const vp = getViewportSize();
      const pad = 8;
      const maxL = Math.max(pad, vp.w - elW - pad);
      const maxT = Math.max(pad, vp.h - Math.min(elH, 80) - pad);
      const parsedL = parseFloat(el.style.left);
      const parsedT = parseFloat(el.style.top);
      const curL = Number.isFinite(parsedL) ? parsedL : rect.left;
      const curT = Number.isFinite(parsedT) ? parsedT : rect.top;
      el.style.left = `${Math.min(maxL, Math.max(pad, curL))}px`;
      el.style.top = `${Math.min(maxT, Math.max(pad, curT))}px`;
    }
    function reset(id) {
      const el = document.getElementById(id); if (!el) return;
      positioned.delete(id); el.style.left = ''; el.style.top = ''; el.style.right = ''; el.style.bottom = '';
    }
    function initAll() {
      document.querySelectorAll('.tool-drawer').forEach(drawer => {
        drawer.addEventListener('pointerdown', () => bringToFront(drawer));
      });
      document.querySelectorAll('.drag-handle').forEach(handle => {
        const targetId = handle.dataset.dragTarget;
        const el = document.getElementById(targetId);
        if (!el) return;
        let activePid = null, startX = 0, startY = 0, origLeft = 0, origTop = 0;
        handle.addEventListener('dblclick', (e) => {
          if (e.target.closest('button, input, select')) return;
          e.preventDefault(); reset(targetId); App.toast('Tool position reset');
        });
        handle.addEventListener('pointerdown', (e) => {
          if (activePid !== null) return;
          if (e.target.closest('button, input, select, a')) return;
          bringToFront(el);
          const rect = el.getBoundingClientRect();
          el.style.left = `${rect.left}px`; el.style.top = `${rect.top}px`; el.style.right = 'auto'; el.style.bottom = 'auto';
          positioned.add(targetId); activePid = e.pointerId; startX = e.clientX; startY = e.clientY; origLeft = rect.left; origTop = rect.top;
          el.classList.add('dragging');
          try { handle.setPointerCapture(e.pointerId); } catch {}
        });
        handle.addEventListener('pointermove', (e) => {
          if (activePid !== e.pointerId) return;
          e.preventDefault();
          const rect = el.getBoundingClientRect();
          const elW = el.offsetWidth || rect.width;
          const elH = el.offsetHeight || rect.height;
          const vp = getViewportSize();
          const pad = 8;
          const maxL = Math.max(pad, vp.w - elW - pad);
          const maxT = Math.max(pad, vp.h - Math.min(elH, 80) - pad);
          el.style.left = `${Math.min(maxL, Math.max(pad, origLeft + (e.clientX - startX)))}px`;
          el.style.top = `${Math.min(maxT, Math.max(pad, origTop + (e.clientY - startY)))}px`;
        });
        const endDrag = (e) => {
          if (activePid !== e.pointerId) return;
          activePid = null; el.classList.remove('dragging');
          try { handle.releasePointerCapture(e.pointerId); } catch {}
        };
        handle.addEventListener('pointerup', endDrag);
        handle.addEventListener('pointercancel', endDrag);
        handle.addEventListener('lostpointercapture', endDrag);
      });
      const clampAll = () => { positioned.forEach(id => clampEl(document.getElementById(id))); };
      window.addEventListener('resize', clampAll);
      window.visualViewport?.addEventListener('resize', clampAll);
    }
    return { initAll, bringToFront, reset, clampEl, openDrawer, closeDrawer, toggleDrawer };
  })();

  const OfflinePWA = (() => {
    let swReady = false, swFailed = false, updateToasted = false;
    function updateNetLabel() {
      let label = 'Offline PWA Ready';
      if (!navigator.onLine) label = 'Offline Mode Active';
      else if (swFailed) label = 'SW Unavailable';
      else if (!swReady) label = 'Preparing Offline…';
      document.querySelectorAll('.pwa-net-status').forEach(el => {
        el.textContent = label;
      });
    }
    function notifyUpdateReady() {
      if (updateToasted) return;
      updateToasted = true;
      window.App?.toast?.('App updated — reload when ready');
    }
    async function register() {
      if (typeof navigator === 'undefined' || !('serviceWorker' in navigator) || location.protocol === 'file:') {
        swFailed = true;
        updateNetLabel();
        return;
      }
      window.addEventListener('online', updateNetLabel);
      window.addEventListener('offline', updateNetLabel);
      updateNetLabel();

      const hadController = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (hadController) notifyUpdateReady();
      });

      try {
        const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
        if (reg.waiting && hadController) notifyUpdateReady();

        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) {
              notifyUpdateReady();
            }
          });
        });

        const checkUpdate = () => {
          if (navigator.onLine !== false) reg.update().catch(() => {});
        };
        window.addEventListener('online', checkUpdate);
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') checkUpdate();
        });

        navigator.serviceWorker.ready.then(() => {
          swReady = true;
          swFailed = false;
          updateNetLabel();
        }).catch(() => {
          swFailed = true;
          updateNetLabel();
        });
      } catch (err) {
        swFailed = true;
        updateNetLabel();
        console.warn('Service Worker not registered:', err);
      }
    }
    return { register };
  })();

  window.Calc = Calc;
  window.Pad = Pad;
  window.Pomodoro = Pomodoro;
  window.Draggable = Draggable;
  window.OfflinePWA = OfflinePWA;
})();
