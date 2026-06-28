#!/usr/bin/env node
'use strict';

// HumanisePW — Phase 2 Analyser
// Usage: node cli/analyse.js <capture.json> [--output <profile.json>]

const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);

if (args.length === 0 || args.includes('--help')) {
  console.log('Usage: node cli/analyse.js <capture.json> [--output <profile.json>]');
  process.exit(0);
}

const inputFile = args[0];
const outputIdx = args.indexOf('--output');
const outputFile = outputIdx !== -1 ? args[outputIdx + 1] : 'profile.json';

if (!fs.existsSync(inputFile)) {
  console.error(`Error: file not found — ${inputFile}`);
  process.exit(1);
}

console.log(`Reading ${inputFile}...`);
const events = JSON.parse(fs.readFileSync(inputFile, 'utf8'));
console.log(`Loaded ${events.length.toLocaleString()} events\n`);

// ─── Stats helpers ────────────────────────────────────────────────────────────

function mean(arr) {
  if (!arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function stdDev(arr, mu) {
  if (arr.length < 2) return 0;
  const m = mu ?? mean(arr);
  return Math.sqrt(arr.reduce((a, b) => a + (b - m) ** 2, 0) / arr.length);
}

function pct(arr, p) {
  if (!arr.length) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  return sorted[Math.floor(p / 100 * (sorted.length - 1))];
}

function r(n, d = 0) {
  return +n.toFixed(d);
}

// ─── Mouse path analysis ──────────────────────────────────────────────────────

function analyseMouse(events) {
  const moves = events.filter(e => e.type === 'mousemove');

  // Split into discrete paths — gap > 200ms between moves means a new gesture
  const PATH_GAP_MS = 200;
  const MIN_POINTS = 5;
  const MIN_DIST_PX = 50;

  const paths = [];
  let current = [];
  for (let i = 0; i < moves.length; i++) {
    if (i > 0 && moves[i].t - moves[i - 1].t > PATH_GAP_MS) {
      if (current.length >= MIN_POINTS) paths.push(current);
      current = [];
    }
    current.push(moves[i]);
  }
  if (current.length >= MIN_POINTS) paths.push(current);

  const curviness = [];
  const easeIn = [];
  const easeOut = [];
  const allSpeeds = [];

  for (const p of paths) {
    const sx = p[0].x, sy = p[0].y;
    const ex = p[p.length - 1].x, ey = p[p.length - 1].y;
    const totalDist = Math.sqrt((ex - sx) ** 2 + (ey - sy) ** 2);
    if (totalDist < MIN_DIST_PX) continue;

    // Curviness = max perpendicular deviation from the straight S→E line / totalDist
    let maxDev = 0;
    for (const pt of p) {
      const num = Math.abs((ey - sy) * pt.x - (ex - sx) * pt.y + ex * sy - ey * sx);
      const dev = num / totalDist;
      if (dev > maxDev) maxDev = dev;
    }
    curviness.push(maxDev / totalDist);

    // Speed profile per path
    const pathSpeeds = p.map(pt => Math.sqrt(pt.vx ** 2 + pt.vy ** 2));
    const maxSpeed = Math.max(...pathSpeeds);
    if (maxSpeed < 0.01) continue;

    allSpeeds.push(...pathSpeeds.filter(s => s > 0 && s < 20));

    const quarter = Math.max(1, Math.floor(p.length * 0.25));
    easeIn.push(mean(pathSpeeds.slice(0, quarter)) / maxSpeed);
    easeOut.push(mean(pathSpeeds.slice(-quarter)) / maxSpeed);
  }

  const speedMean = mean(allSpeeds);

  return {
    base_speed_px_per_ms: { mean: r(speedMean, 3), std: r(stdDev(allSpeeds, speedMean), 3) },
    speed_p50_px_per_ms: r(pct(allSpeeds, 50), 3),
    speed_p90_px_per_ms: r(pct(allSpeeds, 90), 3),
    bezier_curviness: { mean: r(mean(curviness), 3), std: r(stdDev(curviness), 3) },
    speed_ease_in: { mean: r(mean(easeIn), 3), std: r(stdDev(easeIn), 3) },
    speed_ease_out: { mean: r(mean(easeOut), 3), std: r(stdDev(easeOut), 3) },
    paths_analysed: paths.length,
  };
}

// ─── Click analysis ───────────────────────────────────────────────────────────

function analyseClicks(events) {
  const clicks = events.filter(e => e.type === 'click' && e.dwell_ms > 0 && e.dwell_ms < 5000);
  const dwells = clicks.map(e => e.dwell_ms);

  const postClickPauses = [];
  for (let i = 0; i < events.length - 1; i++) {
    if (events[i].type === 'click') {
      const gap = events[i + 1].t - events[i].t;
      if (gap > 0 && gap < 10000) postClickPauses.push(gap);
    }
  }

  const dwellMean = mean(dwells);
  const postMean = mean(postClickPauses);

  return {
    dwell_ms: {
      mean: r(dwellMean),
      std: r(stdDev(dwells, dwellMean)),
      p10: pct(dwells, 10),
      p50: pct(dwells, 50),
      p90: pct(dwells, 90),
      min: Math.min(...dwells),
      max: Math.max(...dwells),
    },
    post_click_pause_ms: {
      mean: r(postMean),
      std: r(stdDev(postClickPauses, postMean)),
    },
    sample_count: clicks.length,
  };
}

// ─── Scroll analysis ──────────────────────────────────────────────────────────

function analyseScroll(events) {
  const scrolls = events.filter(e => e.type === 'scroll');
  const deltas = scrolls.map(e => Math.abs(e.delta_y));
  const durations = scrolls.filter(e => e.duration_ms > 0).map(e => e.duration_ms);

  let overshoots = 0;
  for (let i = 1; i < scrolls.length; i++) {
    const prev = scrolls[i - 1], curr = scrolls[i];
    if ((prev.delta_y > 50 && curr.delta_y < -10) ||
        (prev.delta_y < -50 && curr.delta_y > 10)) {
      overshoots++;
    }
  }

  const downs = scrolls.filter(e => e.delta_y > 0).length;
  const deltaMean = mean(deltas);
  const durMean = mean(durations);

  return {
    delta_per_gesture_px: {
      mean: r(deltaMean),
      std: r(stdDev(deltas, deltaMean)),
      p10: pct(deltas, 10),
      p50: pct(deltas, 50),
      p90: pct(deltas, 90),
    },
    duration_ms: {
      mean: r(durMean),
      std: r(stdDev(durations, durMean)),
      p10: pct(durations, 10),
      p50: pct(durations, 50),
      p90: pct(durations, 90),
    },
    overshoot_rate: r(overshoots / scrolls.length, 3),
    overshoot_px: { mean: 40, std: 20 },
    direction_ratio: {
      down: r(downs / scrolls.length, 2),
      up: r((scrolls.length - downs) / scrolls.length, 2),
    },
    sample_count: scrolls.length,
  };
}

// ─── Typing analysis ──────────────────────────────────────────────────────────

function analyseTyping(events) {
  const allKeys = events.filter(e => e.type === 'keypress');
  const typingKeys = allKeys.filter(e => e.delay_ms > 0 && e.delay_ms < 3000);
  const delays = typingKeys.map(e => e.delay_ms);
  const backspaces = allKeys.filter(e => e.key === 'Backspace').length;

  const delayMean = mean(delays);

  const perKeyOffsets = {};
  if (typingKeys.length >= 20) {
    const byKey = {};
    for (const k of typingKeys) {
      if (!byKey[k.key]) byKey[k.key] = [];
      byKey[k.key].push(k.delay_ms);
    }
    for (const [key, vals] of Object.entries(byKey)) {
      if (vals.length >= 3) {
        perKeyOffsets[key] = Math.round(mean(vals) - delayMean);
      }
    }
  }

  const result = {
    base_delay_ms: {
      mean: typingKeys.length >= 10 ? r(delayMean) : 95,
      std: typingKeys.length >= 10 ? r(stdDev(delays, delayMean)) : 30,
    },
    per_key_offsets: perKeyOffsets,
    backspace_rate: allKeys.length > 0 ? r(backspaces / allKeys.length, 3) : 0,
    sample_count: allKeys.length,
  };

  if (typingKeys.length < 20) {
    result._note = `sparse data (${allKeys.length} keypresses) — capture a typing session for accurate values`;
  }

  return result;
}

// ─── Pause analysis ───────────────────────────────────────────────────────────

function analysePauses(events) {
  const pageloads = events
    .filter(e => e.type === 'pause' && e.trigger === 'pageload')
    .map(e => e.duration_ms);
  const idles = events
    .filter(e => e.type === 'pause' && e.trigger === 'idle' && e.duration_ms < 60000)
    .map(e => e.duration_ms);

  const plMean = mean(pageloads);
  const idleP50 = pct(idles, 50);
  const idleStd = stdDev(idles);

  return {
    page_load_ms: {
      mean: r(plMean),
      std: r(stdDev(pageloads, plMean)),
      p50: pct(pageloads, 50),
      p90: pct(pageloads, 90),
      sample_count: pageloads.length,
    },
    section_read_ms: {
      mean: r(idleP50),
      std: r(Math.min(idleStd, idleP50 * 1.5)),
      p50: idleP50,
      p90: pct(idles, 90),
      sample_count: idles.length,
    },
  };
}

// ─── Build and write profile ──────────────────────────────────────────────────

console.log('Analysing mouse paths...');
const mouseData = analyseMouse(events);
console.log(`  ${mouseData.paths_analysed} paths found`);

console.log('Analysing clicks...');
const clickData = analyseClicks(events);
console.log(`  ${clickData.sample_count} click samples`);

console.log('Analysing scrolls...');
const scrollData = analyseScroll(events);
console.log(`  ${scrollData.sample_count} scroll gestures`);

console.log('Analysing keystrokes...');
const typingData = analyseTyping(events);
console.log(`  ${typingData.sample_count} keypress samples`);

console.log('Analysing pauses...');
const pauseData = analysePauses(events);
console.log(`  ${pauseData.page_load_ms.sample_count} page-load, ${pauseData.section_read_ms.sample_count} idle pauses`);

const profile = {
  version: '1.0',
  generated: new Date().toISOString().slice(0, 10),
  source: path.basename(inputFile),
  sample_size: {
    total_events: events.length,
    mousemove: events.filter(e => e.type === 'mousemove').length,
    click: events.filter(e => e.type === 'click').length,
    scroll: events.filter(e => e.type === 'scroll').length,
    keypress: events.filter(e => e.type === 'keypress').length,
    pause: events.filter(e => e.type === 'pause').length,
  },
  mouse: mouseData,
  click: clickData,
  scroll: scrollData,
  typing: typingData,
  pauses: pauseData,
};

// Strip undefined fields (from optional _note when not needed)
const clean = JSON.parse(JSON.stringify(profile));

fs.writeFileSync(outputFile, JSON.stringify(clean, null, 2));

console.log(`\nProfile written → ${outputFile}`);
console.log('\n── Summary ──────────────────────────────────');
console.log(`  Mouse paths:      ${mouseData.paths_analysed}`);
console.log(`  Bezier curviness: ${mouseData.bezier_curviness.mean} ± ${mouseData.bezier_curviness.std}`);
console.log(`  Ease-in ratio:    ${mouseData.speed_ease_in.mean}`);
console.log(`  Ease-out ratio:   ${mouseData.speed_ease_out.mean}`);
console.log(`  Click dwell p50:  ${clickData.dwell_ms.p50}ms`);
console.log(`  Scroll gesture:   ${scrollData.delta_per_gesture_px.p50}px in ${scrollData.duration_ms.p50}ms`);
console.log(`  Overshoot rate:   ${(scrollData.overshoot_rate * 100).toFixed(0)}%`);
console.log(`  Page load pause:  ${pauseData.page_load_ms.mean}ms`);
console.log(`  Reading pause:    ${pauseData.section_read_ms.mean}ms`);
console.log('─────────────────────────────────────────────');
