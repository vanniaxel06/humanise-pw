#!/usr/bin/env node
'use strict';

// HumanisePW — Save browser session for reuse in recordings
// Usage: node cli/save-session.js <url> [output.json]
//   e.g. node cli/save-session.js https://contentpilot-ellipse-studio.netlify.app/login ./sessions/contentpilot.json

const fs   = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const args       = process.argv.slice(2);
const url        = args[0];
const outputFile = path.resolve(args[1] ?? './session.json');

if (!url) {
  console.error('Usage: node cli/save-session.js <url> [output.json]');
  process.exit(1);
}

// Ensure output directory exists
fs.mkdirSync(path.dirname(outputFile), { recursive: true });

console.log(`\nHumanisePW — Save Session`);
console.log(`  URL:    ${url}`);
console.log(`  Output: ${outputFile}`);
console.log(`\nA browser window will open. Log in manually, then come back here and press Enter.\n`);

(async () => {
  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page    = await context.newPage();

  await page.goto(url);

  // Wait for user to log in manually
  await new Promise(resolve => {
    process.stdout.write('Waiting — press Enter once you are logged in... ');
    process.stdin.once('data', resolve);
  });

  await context.storageState({ path: outputFile });
  console.log(`\nSession saved → ${outputFile}`);

  await browser.close();
  process.exit(0);
})();
