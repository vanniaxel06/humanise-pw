'use strict';

// HumanisePW — Agentic OS walkthrough test
// Usage: node examples/agentic-os.js

const { chromium } = require('playwright');
const { humanise } = require('../src/index');

const BASE = 'https://187-127-101-13.sslip.io';

(async () => {
  const browser = await chromium.launch({ headless: false });
  const page = await browser.newPage();
  await page.setViewportSize({ width: 1440, height: 900 });

  // speed: 0.5 — half speed, smooth and clearly visible
  const h = humanise(page, { profile: './profile.json', speed: 0.5 });

  // ── Overview ────────────────────────────────────────────────────────────────
  console.log('→ Overview');
  await h.navigate(`${BASE}/`);
  await h.read(2000);

  // Scroll down to see the activity feed
  await h.scroll({ direction: 'down', distance: 350 });
  await h.read(1800);

  // Scroll back up
  await h.scroll({ direction: 'up', distance: 350 });
  await h.read(1000);

  // ── Agents ──────────────────────────────────────────────────────────────────
  console.log('→ Agents');
  await h.click('a[href="/hermes"]');
  await h.read(2000);
  await h.scroll({ direction: 'down', distance: 400 });
  await h.read(1500);
  await h.scroll({ direction: 'up', distance: 400 });
  await h.read(800);

  // ── Trades ──────────────────────────────────────────────────────────────────
  console.log('→ Trades');
  await h.click('a[href="/trades"]');
  await h.read(2000);
  await h.scroll({ direction: 'down', distance: 500 });
  await h.read(2000);

  // ── Logs ────────────────────────────────────────────────────────────────────
  console.log('→ Logs');
  await h.click('a[href="/logs"]');
  await h.read(1800);
  await h.scroll({ direction: 'down', distance: 400 });
  await h.read(1500);

  // ── Back to Overview ────────────────────────────────────────────────────────
  console.log('→ Back to Overview');
  await h.click('a[href="/"]');
  await h.read(2000);

  console.log('Done. Closing in 3s...');
  await new Promise(r => setTimeout(r, 3000));
  await browser.close();
})();
