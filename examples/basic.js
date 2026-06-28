'use strict';

const { chromium } = require('playwright');
const { humanise } = require('../src/index');

(async () => {
  const browser = await chromium.launch({ headless: false });
  const page = await browser.newPage();
  await page.setViewportSize({ width: 1280, height: 800 });

  const h = humanise(page, { profile: './profile.json', speed: 0.3 });

  console.log('Navigating...');
  await h.navigate('https://example.com');

  // Verify cursor injected and tracking
  const cursorExists = await page.evaluate(() => !!document.getElementById('__hpw_cursor'));
  console.log('Cursor injected:', cursorExists);

  // Move mouse to a known position and check the cursor element followed
  await page.mouse.move(640, 400);
  await new Promise(r => setTimeout(r, 200));
  const cursorPos = await page.evaluate(() => {
    const el = document.getElementById('__hpw_cursor');
    return el ? { left: el.style.left, top: el.style.top } : null;
  });
  console.log('Cursor position after test move to (640,400):', cursorPos);

  // Pause so you can look at the browser and see the red dot
  console.log('\n>>> Switch to the browser now — red dot should be visible at center <<<\n');
  await new Promise(r => setTimeout(r, 4000));

  console.log('Reading...');
  await h.read(1000);

  console.log('Moving to link (watch the red dot)...');
  await h.click('a');

  console.log('Reading on new page...');
  await h.read(1500);

  console.log('Scrolling down...');
  await h.scroll({ direction: 'down', distance: 400 });

  await h.read(1000);
  console.log('Done. Closing in 5s...');
  await new Promise(r => setTimeout(r, 5000));
  await browser.close();
})();
