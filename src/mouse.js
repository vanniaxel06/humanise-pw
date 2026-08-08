'use strict';

const { sampleNormal, sampleClamped, sleep } = require('./sampler');
const { generateBezierPoints } = require('./bezier');

async function getElementCenter(page, selector) {
  const box = await page.locator(selector).first().boundingBox();
  if (!box) throw new Error(`humanise-pw: element not found or not visible — "${selector}"`);
  return {
    x: Math.round(box.x + box.width / 2),
    y: Math.round(box.y + box.height / 2),
  };
}

// Cursor behaviour during reading pauses.
// 60% chance: slow horizontal sweep as if scanning text across the section.
// 40% chance: lazy random micro-drift.
async function idleDrift(page, state, durationMs) {
  const end = Date.now() + durationMs;
  const vp = page.viewportSize() ?? { width: 1440, height: 900 };

  if (durationMs > 350 && Math.random() < 0.6) {
    // Reading sweep — drift right as if scanning a line of text, with ease-in-out
    const sweepDist = 70 + Math.random() * 110;
    const targetX = Math.min(vp.width - 80, state.x + sweepDist);
    const sweepMs = durationMs * 0.72;
    const steps = Math.max(5, Math.floor(sweepMs / 60));

    for (let i = 0; i < steps && Date.now() < end; i++) {
      const t = i / steps;
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const nx = Math.round(state.x + (targetX - state.x) * eased);
      const ny = Math.round(state.y + (Math.random() - 0.5) * 2.5);
      await page.mouse.move(nx, ny);
      state.x = nx;
      state.y = ny;
      await sleep(sweepMs / steps);
    }
  }

  // Remaining time: lazy micro-drift
  while (Date.now() < end) {
    const wait = 420 + Math.random() * 900;
    await sleep(Math.min(wait, end - Date.now()));
    if (Date.now() >= end) break;

    const dx = (Math.random() - 0.5) * 10;
    const dy = (Math.random() - 0.5) * 7;
    const nx = Math.round(Math.max(30, Math.min(vp.width  - 30, state.x + dx)));
    const ny = Math.round(Math.max(30, Math.min(vp.height - 30, state.y + dy)));

    const mx = Math.round((state.x + nx) / 2);
    const my = Math.round((state.y + ny) / 2);
    await page.mouse.move(mx, my);
    await sleep(22 + Math.random() * 32);
    await page.mouse.move(nx, ny);
    state.x = nx;
    state.y = ny;
  }
}

async function moveTo(page, targetX, targetY, profile, state, speed = 1) {
  const x0 = state.x, y0 = state.y;
  const dist = Math.sqrt((targetX - x0) ** 2 + (targetY - y0) ** 2);
  if (dist < 3) return;

  const curviness = Math.max(0, sampleNormal(
    profile.mouse.bezier_curviness.mean,
    profile.mouse.bezier_curviness.std
  ));

  // Per-movement energy — makes some moves feel quick/decisive, others casual
  const energy = 0.6 + Math.random() * 0.8;

  const baseSpeed = Math.max(0.1, Math.min(8, sampleNormal(
    profile.mouse.base_speed_px_per_ms.mean,
    profile.mouse.base_speed_px_per_ms.std
  ))) * speed * energy;

  const easeIn = Math.max(0.1, Math.min(0.9, sampleNormal(
    profile.mouse.speed_ease_in.mean,
    profile.mouse.speed_ease_in.std
  )));
  const easeOut = Math.max(0.1, Math.min(0.9, sampleNormal(
    profile.mouse.speed_ease_out.mean,
    profile.mouse.speed_ease_out.std
  )));

  const n = Math.max(30, Math.floor(dist / 4));
  const points = generateBezierPoints(x0, y0, targetX, targetY, curviness, n);

  for (let i = 0; i < points.length; i++) {
    const pt = points[i];

    let speedFactor;
    if (pt.t < 0.2) {
      speedFactor = easeIn + (1 - easeIn) * (pt.t / 0.2);
    } else if (pt.t > 0.8) {
      speedFactor = 1 - (1 - easeOut) * ((pt.t - 0.8) / 0.2);
    } else {
      speedFactor = 1;
    }

    let mx = pt.x, my = pt.y;
    if (pt.t > 0.88) {
      mx += (Math.random() - 0.5) * 1.5;
      my += (Math.random() - 0.5) * 1.5;
    }

    await page.mouse.move(Math.round(mx), Math.round(my));
    state.x = Math.round(mx);
    state.y = Math.round(my);

    if (i < points.length - 1) {
      const next = points[i + 1];
      const segDist = Math.sqrt((next.x - pt.x) ** 2 + (next.y - pt.y) ** 2);
      const delay = Math.max(8, segDist / (baseSpeed * Math.max(0.05, speedFactor)));
      await sleep(delay);
    }
  }

  state.x = targetX;
  state.y = targetY;
}

async function click(page, selector, profile, state, speed = 1) {
  const { x, y } = await getElementCenter(page, selector);

  // Capture approach direction before moving (used for overshoot)
  const fromX = state.x, fromY = state.y;

  await moveTo(page, x, y, profile, state, speed);

  // Overshoot — arrive slightly past the target then correct back.
  // Real hands have momentum; they don't stop on a pixel.
  const overshootRate = profile.mouse?.overshoot_rate ?? 0.23;
  if (Math.random() < overshootRate) {
    const dx = x - fromX, dy = y - fromY;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const dist = 5 + Math.random() * 14;
    const ox = Math.round(x + (dx / len) * dist);
    const oy = Math.round(y + (dy / len) * dist);
    await page.mouse.move(ox, oy);
    state.x = ox; state.y = oy;
    await sleep(30 + Math.random() * 80);
    await page.mouse.move(x, y);
    state.x = x; state.y = y;
  }

  const dwellMs = sampleClamped(profile.click.dwell_ms);
  await sleep(dwellMs);

  await page.mouse.down();
  await sleep(sampleNormal(40, 12));
  await page.mouse.up();

  // Click ripple — only fires if cursor was injected
  await page.evaluate(({ cx, cy }) => {
    if (!document.getElementById('__hpw_cursor')) return;
    const r = document.createElement('div');
    r.className = '__hpw_ripple';
    r.style.left = cx + 'px';
    r.style.top = cy + 'px';
    document.body.appendChild(r);
    setTimeout(() => r.remove(), 500);
  }, { cx: x, cy: y }).catch(() => {});

  const postPause = sampleClamped(profile.click.post_click_pause_ms);
  await sleep(postPause);
}

module.exports = { moveTo, click, getElementCenter, idleDrift };
