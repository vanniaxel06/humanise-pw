'use strict';

// HumanisePW — content script
// Captures mouse, scroll, keypress, and click events and batches them to the background.
// Coordinates only — no page content, no URLs, no text is ever captured.

(function () {
  let capturing = false;
  let batch = [];
  let batchTimer = null;

  const MOVE_INTERVAL_MS = 16; // ~60fps throttle
  const IDLE_THRESHOLD_MS = 2000;
  const SCROLL_SETTLE_MS = 150;

  let lastMoveTime = 0;
  let lastMoveX = 0;
  let lastMoveY = 0;

  let dwellTarget = null;
  let dwellStart = 0;

  let lastKeypressTime = 0;

  let scrollStartY = 0;
  let scrollStartTime = 0;
  let scrollTimer = null;

  let lastActivityTime = performance.now();
  let pageLoadTime = performance.now();
  let firstActionAfterLoad = true;

  // --- Init ---

  chrome.storage.local.get(['capturing'], (result) => {
    capturing = !!result.capturing;
  });

  chrome.storage.onChanged.addListener((changes) => {
    if (changes.capturing !== undefined) {
      capturing = changes.capturing.newValue;
      if (!capturing) flush();
    }
  });

  // --- Core helpers ---

  function maybeEmitIdle(t) {
    const gap = t - lastActivityTime;
    if (gap > IDLE_THRESHOLD_MS && lastActivityTime > 0) {
      batch.push({
        type: 'pause',
        duration_ms: Math.round(gap),
        t: lastActivityTime,
        trigger: 'idle'
      });
    }
    lastActivityTime = t;
  }

  function push(event) {
    if (!capturing) return;
    maybeEmitIdle(event.t);
    batch.push(event);
    if (!batchTimer) {
      batchTimer = setTimeout(flush, 500);
    }
  }

  function flush() {
    clearTimeout(batchTimer);
    batchTimer = null;
    if (batch.length === 0) return;
    const toSend = batch.slice();
    batch = [];
    try {
      chrome.runtime.sendMessage({ type: 'EVENTS', events: toSend });
    } catch (_) {
      // Extension context may be invalidated on reload — silently drop
    }
  }

  function onFirstAction(t) {
    if (!firstActionAfterLoad || !capturing) return;
    const pauseDuration = Math.round(t - pageLoadTime);
    if (pauseDuration > 200) {
      batch.push({
        type: 'pause',
        duration_ms: pauseDuration,
        t: pageLoadTime,
        trigger: 'pageload'
      });
    }
    firstActionAfterLoad = false;
  }

  // --- Event listeners ---

  document.addEventListener('mousemove', (e) => {
    const t = performance.now();
    if (t - lastMoveTime < MOVE_INTERVAL_MS) return;

    const dt = t - lastMoveTime;
    const vx = lastMoveTime > 0 ? (e.clientX - lastMoveX) / dt : 0;
    const vy = lastMoveTime > 0 ? (e.clientY - lastMoveY) / dt : 0;

    onFirstAction(t);
    push({ type: 'mousemove', x: e.clientX, y: e.clientY, t, vx, vy });

    lastMoveTime = t;
    lastMoveX = e.clientX;
    lastMoveY = e.clientY;
  }, { passive: true });

  document.addEventListener('mouseover', (e) => {
    if (e.target !== dwellTarget) {
      dwellTarget = e.target;
      dwellStart = performance.now();
    }
  }, { passive: true });

  document.addEventListener('click', (e) => {
    const t = performance.now();
    const dwell_ms = dwellTarget ? Math.max(0, Math.round(t - dwellStart)) : 0;
    onFirstAction(t);
    push({ type: 'click', x: e.clientX, y: e.clientY, t, dwell_ms, button: 'left' });
    dwellTarget = null;
    dwellStart = 0;
  }, { passive: true });

  document.addEventListener('contextmenu', (e) => {
    const t = performance.now();
    const dwell_ms = dwellTarget ? Math.max(0, Math.round(t - dwellStart)) : 0;
    onFirstAction(t);
    push({ type: 'click', x: e.clientX, y: e.clientY, t, dwell_ms, button: 'right' });
    dwellTarget = null;
    dwellStart = 0;
  }, { passive: true });

  document.addEventListener('scroll', () => {
    const t = performance.now();
    if (!scrollStartTime) {
      scrollStartTime = t;
      scrollStartY = window.scrollY;
    }
    if (scrollTimer) clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => {
      const delta_y = Math.round(window.scrollY - scrollStartY);
      const duration_ms = Math.round(performance.now() - scrollStartTime);
      onFirstAction(scrollStartTime);
      push({ type: 'scroll', delta_y, duration_ms, t: scrollStartTime });
      scrollStartTime = 0;
      scrollStartY = window.scrollY;
      scrollTimer = null;
    }, SCROLL_SETTLE_MS);
  }, { passive: true });

  document.addEventListener('keydown', (e) => {
    const t = performance.now();
    const delay_ms = lastKeypressTime > 0 ? Math.max(0, Math.round(t - lastKeypressTime)) : 0;
    onFirstAction(t);
    push({ type: 'keypress', key: e.key, delay_ms, t });
    lastKeypressTime = t;
  }, { passive: true });

  window.addEventListener('load', () => {
    pageLoadTime = performance.now();
    firstActionAfterLoad = true;
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      flush();
    } else {
      pageLoadTime = performance.now();
      firstActionAfterLoad = true;
      lastActivityTime = performance.now();
    }
  });

  window.addEventListener('beforeunload', flush);
})();
