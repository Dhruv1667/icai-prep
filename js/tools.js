/* ICAI PrepStudio v6.0 — CA Calculator (v5.3 verbatim), Scratchpad, Pomodoro, Draggable & PWA */
(() => {
  'use strict';
  const { fmtSec } = window.ICAI_CORE;

  // Exact v5.3 CA Calculator — preserved verbatim per user preference (no calculator tweaks)
  const Calc = (() => {
    let display = '0', acc = null, pendingOp = null, resetNext = false, mem = 0, gt = 0, mrcTaps = 0, lastExpr = '';
    let lastOp = null, lastOperand = null;
    const OP_SYM = { '+':'+', '-':'−', '*':'×', '/':'÷', '^':'^' };
    function fmtNum(n) { if (!isFinite(n)) return 'Error'; const s = String(Math.round(n * 1e10) / 1e10); return s.length > 13 ? Number(n).toPrecision(10) : s; }
    function render() {
      document.getElementById('calc-val').textContent = display;
      document.getElementById('calc-expr').textContent = lastExpr;
      document.getElementById('calc-m-flag').textContent = mem !== 0 ? `M=${fmtNum(mem)}` : '';
      document.getElementById('calc-gt-flag').textContent = gt !== 0 ? `GT=${fmtNum(gt)}` : '';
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
    function digit(d) {
      mrcTaps = 0;
      if (resetNext || display === 'Error') { display = d === '.' ? '0.' : (d === '00' ? '0' : d); resetNext = false; }
      else if (d === '.' && display.includes('.')) return;
      else if (display === '0' && d !== '.') display = d === '00' ? '0' : d;
      else if (display.length < 13) display += d;
      render();
    }
    function op(nextOp) {
      mrcTaps = 0; const cur = parseFloat(display) || 0;
      if (acc !== null && pendingOp && !resetNext) { acc = compute(acc, cur, pendingOp); display = fmtNum(acc); } else acc = cur;
      pendingOp = nextOp; lastOp = null; lastOperand = null;
      lastExpr = `${fmtNum(acc)} ${OP_SYM[nextOp] || nextOp}`; resetNext = true; render();
    }
    function eq() {
      mrcTaps = 0; const cur = parseFloat(display) || 0;
      if (acc !== null && pendingOp) {
        const rhs = resetNext ? acc : cur;
        lastOp = pendingOp; lastOperand = rhs;
        lastExpr = `${fmtNum(acc)} ${OP_SYM[pendingOp] || pendingOp} ${fmtNum(rhs)} =`;
        const res = compute(acc, rhs, pendingOp); display = fmtNum(res);
        if (isFinite(res)) gt += res; acc = null; pendingOp = null; resetNext = true;
      } else if (lastOp !== null && lastOperand !== null) {
        // Authentic CA calculator constant repeat (e.g., 1.1 × = = = for compound interest)
        lastExpr = `${fmtNum(cur)} ${OP_SYM[lastOp] || lastOp} ${fmtNum(lastOperand)} =`;
        const res = compute(cur, lastOperand, lastOp); display = fmtNum(res);
        if (isFinite(res)) gt += res; resetNext = true;
      }
      render();
    }
    function fn(name) {
      const cur = parseFloat(display) || 0;
      if (name === 'AC') { display = '0'; acc = null; pendingOp = null; lastOp = null; lastOperand = null; resetNext = false; gt = 0; lastExpr = ''; mrcTaps = 0; }
      else if (name === 'BACK') display = display.length > 1 ? display.slice(0, -1) : '0';
      else if (name === 'SIGN') display = fmtNum(-cur);
      else if (name === 'SQRT') { lastExpr = `√(${fmtNum(cur)})`; display = cur < 0 ? 'Error' : fmtNum(Math.sqrt(cur)); resetNext = true; }
      else if (name === 'SQ') { lastExpr = `(${fmtNum(cur)})²`; display = fmtNum(cur * cur); resetNext = true; }
      else if (name === 'INV') { lastExpr = `1 / (${fmtNum(cur)})`; display = cur === 0 ? 'Error' : fmtNum(1 / cur); resetNext = true; }
      else if (name === 'EXP') { lastExpr = `e^(${fmtNum(cur)})`; display = fmtNum(Math.exp(cur)); resetNext = true; }
      else if (name === 'PCT') {
        if (acc !== null && pendingOp) {
          const res = compute(acc, (pendingOp === '+' || pendingOp === '-') ? (acc * cur / 100) : (cur / 100), pendingOp);
          lastExpr = `${fmtNum(acc)} ${OP_SYM[pendingOp] || pendingOp} ${cur}% =`; display = fmtNum(res);
          if (isFinite(res)) gt += res; acc = null; pendingOp = null; resetNext = true;
        } else { display = fmtNum(cur / 100); resetNext = true; }
      }
      else if (name === 'MU') {
        if (acc !== null && (pendingOp === '/' || pendingOp === '-')) {
          display = fmtNum(pendingOp === '/' ? (acc / (1 - cur / 100)) : ((acc - cur) / cur * 100));
          lastExpr = `MU(${fmtNum(acc)}, ${cur}%) =`; acc = null; pendingOp = null; resetNext = true;
        } else if (acc !== null) {
          display = fmtNum(acc * (1 + cur / 100)); lastExpr = `MU(${fmtNum(acc)} + ${cur}%) =`; acc = null; pendingOp = null; resetNext = true;
        }
      }
      else if (name === 'M+') { mem += cur; resetNext = true; }
      else if (name === 'M-') { mem -= cur; resetNext = true; }
      else if (name === 'MRC') { mrcTaps++; if (mrcTaps === 1) { display = fmtNum(mem); resetNext = true; } else { mem = 0; mrcTaps = 0; } }
      else if (name === 'GT') { display = fmtNum(gt); lastExpr = 'Grand Total'; resetNext = true; }
      else if (name === 'COPY') navigator.clipboard?.writeText(display).then(() => App.toast(`Copied ${display}`));
      render();
    }
    // Physical Keyboard handler when Calculator drawer is open
    function handleKey(e) {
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
    let canvas, ctx, drawing = false, color = '#38bdf8', erasing = false, penWidthIdx = 0, strokes = [], currentStroke = null, perQStrokes = {}, activeKey = 'global';
    const PEN_WIDTHS = [2, 4, 6];
    function syncBadge() {
      const b = document.getElementById('btn-run-pad');
      if (b) b.textContent = (perQStrokes[activeKey] && perQStrokes[activeKey].length) ? '✏️ Pad ●' : '✏️ Pad';
    }
    function ensureInit() {
      if (canvas) return;
      canvas = document.getElementById('scratch-canvas'); ctx = canvas.getContext('2d');
      resize(); window.addEventListener('resize', resize);
      canvas.addEventListener('pointerdown', (e) => {
        e.preventDefault(); canvas.setPointerCapture(e.pointerId); drawing = true;
        currentStroke = { color: erasing ? '#070d19' : color, width: erasing ? 20 : PEN_WIDTHS[penWidthIdx], pts: [getPt(e)] };
        strokes.push(currentStroke); redraw();
      });
      canvas.addEventListener('pointermove', (e) => { if (!drawing || !currentStroke) return; e.preventDefault(); currentStroke.pts.push(getPt(e)); redraw(); });
      const end = () => { if (!drawing) return; drawing = false; currentStroke = null; perQStrokes[activeKey] = strokes; syncBadge(); };
      canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
    }
    function resize() {
      if (!canvas) return;
      const rect = canvas.parentElement.getBoundingClientRect(); if (!rect.width || !rect.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(rect.width * dpr); canvas.height = Math.round(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); redraw();
    }
    function getPt(e) { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    function redraw() {
      if (!ctx || !canvas) return;
      const r = canvas.getBoundingClientRect();
      ctx.fillStyle = '#070d19'; ctx.fillRect(0, 0, r.width, r.height);
      ctx.fillStyle = 'rgba(148,163,184,0.14)';
      for (let x = 20; x < r.width; x += 24) for (let y = 20; y < r.height; y += 24) ctx.fillRect(x, y, 1.5, 1.5);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (const s of strokes) {
        if (!s.pts.length) continue;
        ctx.strokeStyle = s.color; ctx.lineWidth = s.width; ctx.beginPath(); ctx.moveTo(s.pts[0].x, s.pts[0].y);
        for (let i = 1; i < s.pts.length; i++) ctx.lineTo(s.pts[i].x, s.pts[i].y); ctx.stroke();
      }
    }
    function setQuestionKey(key) { activeKey = key || 'global'; strokes = perQStrokes[activeKey] || []; if (ctx) redraw(); syncBadge(); }
    function setColor(c) { color = c; erasing = false; const el = document.getElementById('pad-eraser'); if (el) el.classList.remove('pill-amber'); }
    function cycleWidth() { penWidthIdx = (penWidthIdx + 1) % PEN_WIDTHS.length; const el = document.getElementById('pad-size'); if (el) el.textContent = `${PEN_WIDTHS[penWidthIdx]}px`; }
    function toggleEraser() { erasing = !erasing; const el = document.getElementById('pad-eraser'); if (el) el.classList.toggle('pill-amber', erasing); }
    function undo() { strokes.pop(); perQStrokes[activeKey] = strokes; redraw(); syncBadge(); }
    function clear() { strokes = []; perQStrokes[activeKey] = []; redraw(); syncBadge(); }
    return { ensureInit, resize, setQuestionKey, setColor, cycleWidth, toggleEraser, undo, clear };
  })();

  const Pomodoro = (() => {
    let workMin = 25, breakMin = 5, remSec = 25 * 60, isBreak = false, running = false, handle = null;
    function beep() {
      try {
        const ac = new (window.AudioContext || window.webkitAudioContext)();
        const osc = ac.createOscillator(), gain = ac.createGain();
        osc.connect(gain); gain.connect(ac.destination); osc.frequency.value = isBreak ? 520 : 780;
        gain.gain.setValueAtTime(0.14, ac.currentTime); gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.45);
        osc.start(); osc.stop(ac.currentTime + 0.45);
      } catch {}
    }
    function updateUI() {
      const txt = `${isBreak ? '☕' : '🍅'} ${fmtSec(remSec)}`;
      document.querySelectorAll('.pomo-clock-btn').forEach(btn => {
        btn.textContent = txt;
        btn.classList.toggle('synced', running && !isBreak);
        btn.classList.toggle('syncing', running && isBreak);
      });
      const mVal = document.getElementById('pomo-modal-clock');
      if (mVal) mVal.textContent = `${isBreak ? 'Break' : 'Focus'} · ${fmtSec(remSec)}`;
    }
    function toggle() {
      if (running) { clearInterval(handle); handle = null; running = false; }
      else {
        running = true;
        handle = setInterval(() => {
          remSec--;
          if (remSec <= 0) { beep(); isBreak = !isBreak; remSec = (isBreak ? breakMin : workMin) * 60; App.toast(isBreak ? 'Focus block done! Take a short break.' : 'Break finished! Back to CA prep.'); }
          updateUI();
        }, 1000);
      }
      updateUI();
    }
    function preset(w, b) { clearInterval(handle); handle = null; running = false; workMin = w; breakMin = b; isBreak = false; remSec = w * 60; updateUI(); }
    return { toggle, preset, updateUI, isRunning: () => running };
  })();

  const Draggable = (() => {
    let topZ = 76;
    const positioned = new Set();
    function bringToFront(el) { if (!el) return; topZ += 1; el.style.zIndex = String(topZ); }
    function clampEl(el) {
      if (!el || !positioned.has(el.id)) return;
      const rect = el.getBoundingClientRect(); const pad = 8;
      const maxL = Math.max(pad, window.innerWidth - rect.width - pad);
      const maxT = Math.max(pad, window.innerHeight - Math.min(rect.height, 80) - pad);
      const curL = parseFloat(el.style.left) || rect.left;
      const curT = parseFloat(el.style.top) || rect.top;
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
          if (e.target.closest('button, input, select, a')) return;
          e.preventDefault(); bringToFront(el);
          const rect = el.getBoundingClientRect();
          el.style.left = `${rect.left}px`; el.style.top = `${rect.top}px`; el.style.right = 'auto'; el.style.bottom = 'auto';
          positioned.add(targetId); activePid = e.pointerId; startX = e.clientX; startY = e.clientY; origLeft = rect.left; origTop = rect.top;
          el.classList.add('dragging');
          try { handle.setPointerCapture(e.pointerId); } catch {}
        });
        handle.addEventListener('pointermove', (e) => {
          if (activePid !== e.pointerId) return;
          e.preventDefault();
          const rect = el.getBoundingClientRect(); const pad = 8;
          const maxL = Math.max(pad, window.innerWidth - rect.width - pad);
          const maxT = Math.max(pad, window.innerHeight - Math.min(rect.height, 80) - pad);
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
      });
      window.addEventListener('resize', () => { positioned.forEach(id => clampEl(document.getElementById(id))); });
    }
    return { initAll, bringToFront, reset, clampEl };
  })();

  const OfflinePWA = (() => {
    async function register() {
      if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
      try {
        const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
        const updateNetLabel = () => {
          document.querySelectorAll('.pwa-net-status').forEach(el => {
            el.textContent = navigator.onLine ? 'Offline PWA Ready' : 'Offline Mode Active';
          });
        };
        updateNetLabel();
        window.addEventListener('online', updateNetLabel);
        window.addEventListener('offline', updateNetLabel);
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) {
              nw.postMessage({ type: 'SKIP_WAITING' });
            }
          });
        });
      } catch (err) {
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
