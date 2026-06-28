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

// speed: multiplier — 1 = normal, 0.3 = slow and clearly visible, 2 = fast
async function moveTo(page, targetX, targetY, profile, state, speed = 1) {
  const x0 = state.x, y0 = state.y;
  const dist = Math.sqrt((targetX - x0) ** 2 + (targetY - y0) ** 2);
  if (dist < 3) return;

  const curviness = Math.max(0, sampleNormal(
    profile.mouse.bezier_curviness.mean,
    profile.mouse.bezier_curviness.std
  ));

  // Divide by speed so lower speed = slower movement (longer delays)
  const baseSpeed = Math.max(0.1, Math.min(8, sampleNormal(
    profile.mouse.base_speed_px_per_ms.mean,
    profile.mouse.base_speed_px_per_ms.std
  ))) * speed;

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
  console.log(`[humanise-pw] moving to (${x}, ${y}) for "${selector}"`);
  await moveTo(page, x, y, profile, state, speed);
  console.log(`[humanise-pw] at target — dwell + click`);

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

module.exports = { moveTo, click, getElementCenter };
