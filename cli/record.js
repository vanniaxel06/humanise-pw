#!/usr/bin/env node
'use strict';

// HumanisePW — Phase 4 Recording CLI
// Usage: node cli/record.js <script.json> [--show] [--speed 0.5]

const fs = require('fs');
const path = require('path');
const os = require('os');
const { chromium } = require('playwright');
const { humanise } = require('../src/index');
const { runSteps } = require('../src/runner');
const { toMp4 } = require('../src/ffmpeg');

const args = process.argv.slice(2);

if (args.length === 0 || args.includes('--help')) {
  console.log('Usage: node cli/record.js <script.json> [--show] [--speed 0.5]');
  process.exit(0);
}

const scriptFile = args[0];
if (!fs.existsSync(scriptFile)) {
  console.error(`Error: script file not found — ${scriptFile}`);
  process.exit(1);
}

const script = JSON.parse(fs.readFileSync(scriptFile, 'utf8'));

const showBrowser = args.includes('--show');
const speedIdx = args.indexOf('--speed');
const speed = speedIdx !== -1 ? parseFloat(args[speedIdx + 1]) : (script.speed ?? 1);
const [width, height] = script.resolution ?? [1440, 900];
const outputFile = path.resolve(script.output ?? 'recording.mp4');

const sessionFile = script.sessionFile ? path.resolve(path.dirname(scriptFile), script.sessionFile) : null;
if (sessionFile && !fs.existsSync(sessionFile)) {
  console.error(`Error: sessionFile not found — ${sessionFile}`);
  console.error(`Run: node cli/save-session.js <login-url> ${sessionFile}`);
  process.exit(1);
}

console.log(`\nHumanisePW Record`);
console.log(`  Script:     ${scriptFile}`);
console.log(`  Resolution: ${width}×${height}`);
console.log(`  Speed:      ${speed}x`);
console.log(`  Output:     ${outputFile}`);
console.log(`  Session:    ${sessionFile ?? 'none (no pre-auth)'}`);
console.log(`  Headless:   ${!showBrowser}\n`);

(async () => {
  // Temp dir for Playwright's WebM output
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'humanise-pw-'));

  const browser = await chromium.launch({ headless: !showBrowser });
  const context = await browser.newContext({
    viewport: { width, height },
    recordVideo: {
      dir: tmpDir,
      size: { width, height },
    },
    ...(sessionFile ? { storageState: sessionFile } : {}),
  });

  const page = await context.newPage();
  const h = humanise(page, {
    profile: script.profile ?? './profile.json',
    speed,
  });

  console.log('Running steps...');
  try {
    await runSteps(script.steps, h, page);
  } catch (err) {
    console.error('\nStep failed:', err.message);
  }

  // Short hold so the last frame isn't cut off
  await new Promise(r => setTimeout(r, 600));

  // Finalise video — must get path before closing context
  const webmPath = await page.video().path();
  await context.close();
  await browser.close();

  console.log(`\nRecording saved: ${webmPath}`);

  // Convert WebM → MP4 with fade in/out
  toMp4(webmPath, outputFile);

  // Clean up temp WebM
  try { fs.unlinkSync(webmPath); } catch (_) {}
  try { fs.rmdirSync(tmpDir); } catch (_) {}

  console.log('\nDone.');
})();
