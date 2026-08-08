'use strict';

const { sleep } = require('./sampler');

// Executes a step array against a humanise `h` handle and a Playwright `page`.
// Supported actions:
//   navigate   url
//   read       ms (optional)
//   click      selector
//   scroll     direction, distance
//   scrollTo   selector  — scrolls the element into view, then waits for it to settle
//   type       selector, text
//   hover      selector
//   wait       ms
//   caption    text, duration_ms

async function showCaption(page, text) {
  await page.evaluate((t) => {
    let el = document.getElementById('__hpw_caption');
    if (!el) {
      el = document.createElement('div');
      el.id = '__hpw_caption';
      el.style.cssText = [
        'position:fixed',
        'bottom:52px',
        'left:50%',
        'transform:translateX(-50%)',
        'background:rgba(0,0,0,0.84)',
        'color:#fff',
        'font-size:19px',
        'font-weight:500',
        'padding:13px 26px',
        'border-radius:10px',
        'z-index:2147483646',
        'font-family:-apple-system,BlinkMacSystemFont,sans-serif',
        'max-width:72%',
        'text-align:center',
        'line-height:1.45',
        'letter-spacing:0.01em',
        'box-shadow:0 4px 20px rgba(0,0,0,0.5)',
        'pointer-events:none',
      ].join(';');
      document.body.appendChild(el);
    }
    el.textContent = t;
    el.style.display = 'block';
  }, text);
}

async function hideCaption(page) {
  await page.evaluate(() => {
    const el = document.getElementById('__hpw_caption');
    if (el) el.style.display = 'none';
  }).catch(() => {});
}

async function runSteps(steps, h, page) {
  for (const step of steps) {
    console.log(`  [${step.action}]`, step.selector ?? step.url ?? step.text ?? step.ms ?? step.direction ?? '');

    switch (step.action) {
      case 'navigate':
        await h.navigate(step.url);
        break;

      case 'waitForLoad':
        await page.waitForLoadState(step.state ?? 'domcontentloaded', { timeout: step.timeout ?? 30000 }).catch(() => {});
        break;

      case 'waitForSelector':
        await page.waitForSelector(step.selector, { state: 'visible', timeout: step.timeout ?? 30000 }).catch(() => {});
        break;

      case 'read':
        await h.read(step.ms);
        break;

      case 'click':
        await h.click(step.selector);
        break;

      case 'scroll':
        await h.scroll({ direction: step.direction ?? 'down', distance: step.distance });
        break;

      case 'scrollTo': {
        // Two modes:
        //   selector      — standard CSS selector, optional index (0-based)
        //   text_contains — finds first id match then heading by text
        await page.evaluate(({ sel, textMatch, idx }) => {
          let el;
          if (textMatch) {
            const lower = textMatch.toLowerCase();
            el = Array.from(document.querySelectorAll('[id]'))
              .find(e => e.id.toLowerCase().includes(lower));
            if (!el) {
              el = Array.from(document.querySelectorAll('h1,h2,h3,h4,h5'))
                .find(e => e.textContent.trim().toLowerCase().includes(lower));
            }
          } else {
            el = document.querySelectorAll(sel)[idx ?? 0];
          }
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, { sel: step.selector, textMatch: step.text_contains, idx: step.index ?? 0 });
        await sleep(step.settle_ms ?? 900);
        // Move cursor to the element after settling — humans look at what they scrolled to
        const center = await page.evaluate(({ sel, textMatch, idx }) => {
          let el;
          if (textMatch) {
            const lower = textMatch.toLowerCase();
            el = Array.from(document.querySelectorAll('[id]'))
              .find(e => e.id.toLowerCase().includes(lower));
            if (!el) {
              el = Array.from(document.querySelectorAll('h1,h2,h3,h4,h5'))
                .find(e => e.textContent.trim().toLowerCase().includes(lower));
            }
          } else {
            el = document.querySelectorAll(sel)[idx ?? 0];
          }
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { x: Math.round(r.left + r.width * 0.35), y: Math.round(r.top + r.height / 2) };
        }, { sel: step.selector, textMatch: step.text_contains, idx: step.index ?? 0 });
        if (center && center.x > 0 && center.y > 0 && center.y < 880) {
          await h.moveTo(center.x, center.y);
        }
        break;
      }

      case 'type':
        await h.type(step.selector, step.text);
        break;

      case 'fill':
        await page.fill(step.selector, step.text ?? '');
        break;

      case 'waitForUser':
        await new Promise(resolve => {
          process.stdout.write(`\n  >> ${step.message ?? 'Complete the step in the browser'} — press Enter here when done... `);
          process.stdin.once('data', resolve);
        });
        break;

      case 'hover':
        await h.hover(step.selector);
        break;

      case 'wait':
        await sleep(step.ms ?? 1000);
        break;

      case 'caption':
        await showCaption(page, step.text);
        await sleep(step.duration_ms ?? 3000);
        await hideCaption(page);
        break;

      default:
        console.warn(`  [runner] unknown action: ${step.action}`);
    }
  }
}

module.exports = { runSteps };
