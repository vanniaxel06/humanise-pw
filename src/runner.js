'use strict';

const { sleep } = require('./sampler');

// Executes a step array against a humanise `h` handle and a Playwright `page`.
// Supported actions:
//   navigate  url
//   read      ms (optional)
//   click     selector
//   scroll    direction, distance
//   type      selector, text
//   hover     selector
//   wait      ms
//   caption   text, duration_ms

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

      case 'read':
        await h.read(step.ms);
        break;

      case 'click':
        await h.click(step.selector);
        break;

      case 'scroll':
        await h.scroll({ direction: step.direction ?? 'down', distance: step.distance });
        break;

      case 'type':
        await h.type(step.selector, step.text);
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
