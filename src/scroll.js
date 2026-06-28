'use strict';

const { sampleNormal, sampleClamped, sleep } = require('./sampler');

async function scroll(page, options, profile) {
  const direction = options.direction ?? 'down';
  const totalDistance = options.distance ?? sampleClamped(profile.scroll.delta_per_gesture_px);
  const sign = direction === 'down' ? 1 : -1;

  // How many gestures to break the total into
  const gestureSize = sampleClamped(profile.scroll.delta_per_gesture_px);
  const gestures = Math.max(1, Math.round(totalDistance / gestureSize));
  const distPerGesture = totalDistance / gestures;

  for (let g = 0; g < gestures; g++) {
    await scrollGesture(page, sign * distPerGesture, profile);

    // Pause between gestures (not after the last one)
    if (g < gestures - 1) {
      await sleep(sampleNormal(180, 60));
    }
  }

  // Overshoot: scroll past target then correct
  const shouldOvershoot = Math.random() < profile.scroll.overshoot_rate;
  if (shouldOvershoot) {
    const overshoot = sampleNormal(
      profile.scroll.overshoot_px.mean,
      profile.scroll.overshoot_px.std
    );
    await sleep(sampleNormal(120, 40));
    await scrollGesture(page, sign * Math.max(10, overshoot), profile);
    await sleep(sampleNormal(200, 60));
    await scrollGesture(page, -sign * Math.max(10, overshoot), profile);
  }
}

async function scrollGesture(page, deltaY, profile) {
  const duration = sampleClamped(profile.scroll.duration_ms);
  // Break gesture into 4-8 wheel ticks spread over duration
  const ticks = Math.floor(sampleNormal(5, 1.2));
  const tickCount = Math.max(2, Math.min(10, ticks));
  const tickDelta = deltaY / tickCount;

  for (let i = 0; i < tickCount; i++) {
    // Ease-in/out on the tick timing
    const progress = i / (tickCount - 1);
    let speedFactor;
    if (progress < 0.3) {
      speedFactor = 0.4 + 0.6 * (progress / 0.3);
    } else if (progress > 0.7) {
      speedFactor = 1 - 0.6 * ((progress - 0.7) / 0.3);
    } else {
      speedFactor = 1;
    }

    await page.mouse.wheel(0, tickDelta);

    if (i < tickCount - 1) {
      const delay = (duration / tickCount) / speedFactor;
      await sleep(Math.max(16, delay));
    }
  }
}

module.exports = { scroll };
