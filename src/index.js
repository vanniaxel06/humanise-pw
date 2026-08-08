'use strict';

const { loadProfile } = require('./profile');
const { moveTo, click: mouseClick, getElementCenter, idleDrift } = require('./mouse');
const { scroll: mouseScroll } = require('./scroll');
const { type: keyboardType } = require('./keyboard');
const { pageLoadPause, sampleReadMs } = require('./pauses');

// Inject a traditional OS-style arrow cursor that follows page.mouse.move() synthetic events.
async function injectCursor(page) {
  try {
    await page.evaluate(() => {
      document.getElementById('__hpw_cursor')?.remove();
      document.getElementById('__hpw_style')?.remove();

      const style = document.createElement('style');
      style.id = '__hpw_style';
      style.textContent = [
        '@keyframes __hpw_ripple{',
        '0%{transform:translate(-50%,-50%) scale(1);opacity:0.55}',
        '100%{transform:translate(-50%,-50%) scale(3.5);opacity:0}',
        '}',
        '#__hpw_cursor{',
        'position:fixed;pointer-events:none;z-index:2147483647;',
        'left:0;top:0;width:18px;height:22px;',
        'filter:drop-shadow(0 1px 3px rgba(0,0,0,0.55));',
        '}',
        '.__hpw_ripple{',
        'position:fixed;width:18px;height:18px;border-radius:50%;',
        'border:1.5px solid rgba(0,0,0,0.4);',
        'pointer-events:none;z-index:2147483646;',
        'animation:__hpw_ripple 0.42s ease-out forwards;',
        '}',
      ].join('');
      document.head.appendChild(style);

      const el = document.createElement('div');
      el.id = '__hpw_cursor';
      // Standard OS-style arrow — hotspot is the tip at (1.5, 1.5) in SVG space
      el.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="22" viewBox="0 0 18 22">'
        + '<path d="M1.5 1.5 L1.5 16.5 L5 12.5 L7.5 19 L10 18 L7.5 11.5 L12.5 11.5 Z" '
        + 'fill="white" stroke="black" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round"/>'
        + '</svg>';
      document.body.appendChild(el);

      document.addEventListener('mousemove', (e) => {
        // Position so the arrow tip lands exactly at the cursor coordinate
        el.style.left = (e.clientX - 1.5) + 'px';
        el.style.top  = (e.clientY - 1.5) + 'px';
      }, { passive: true, capture: true });
    });
  } catch (e) {
    console.warn('[humanise-pw] cursor injection failed:', e.message);
  }
}

function humanise(page, options = {}) {
  const profile = loadProfile(options.profile ?? './profile.json');
  // speed: 1 = normal, 0.5 = half speed (slower, more visible), 2 = double speed
  const speed = options.speed ?? 1;
  const state = { x: 0, y: 0 };

  page.on('load', () => injectCursor(page));

  const h = {
    async moveTo(x, y) {
      await moveTo(page, x, y, profile, state, speed);
    },

    async click(selector) {
      await mouseClick(page, selector, profile, state, speed);
    },

    async type(selector, text) {
      await keyboardType(page, selector, text, profile, h.click.bind(h));
    },

    async scroll(scrollOptions = {}) {
      if (state.x === 0 && state.y === 0) {
        const vp = page.viewportSize();
        const cx = Math.floor((vp?.width ?? 1280) / 2);
        const cy = Math.floor((vp?.height ?? 800) / 2);
        await page.mouse.move(cx, cy);
        state.x = cx;
        state.y = cy;
      }
      await mouseScroll(page, scrollOptions, profile);
    },

    async navigate(url) {
      await page.goto(url);
      await injectCursor(page);
      await pageLoadPause(profile);
    },

    async read(baseMs) {
      const ms = sampleReadMs(profile, baseMs);
      await Promise.all([
        idleDrift(page, state, ms),
        new Promise(r => setTimeout(r, ms)),
      ]);
    },

    async hover(selector) {
      const { x, y } = await getElementCenter(page, selector);
      await moveTo(page, x, y, profile, state, speed);
    },

    profile,
  };

  return h;
}

module.exports = { humanise };
