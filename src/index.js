'use strict';

const { loadProfile } = require('./profile');
const { moveTo, click: mouseClick, getElementCenter } = require('./mouse');
const { scroll: mouseScroll } = require('./scroll');
const { type: keyboardType } = require('./keyboard');
const { read: pauseRead, pageLoadPause } = require('./pauses');

// Inject a visible cursor dot that follows page.mouse.move() synthetic events.
// Uses a single page.evaluate() so there's no timing gap between style + element.
async function injectCursor(page) {
  try {
    await page.evaluate(() => {
      document.getElementById('__hpw_cursor')?.remove();
      document.getElementById('__hpw_style')?.remove();

      const style = document.createElement('style');
      style.id = '__hpw_style';
      style.textContent = [
        '@keyframes __hpw_ripple{',
        '0%{transform:translate(-50%,-50%) scale(1);opacity:0.65}',
        '100%{transform:translate(-50%,-50%) scale(3.2);opacity:0}',
        '}',
        '#__hpw_cursor{',
        'position:fixed;width:20px;height:20px;border-radius:50%;',
        'background:rgba(255,255,255,0.9);',
        'border:1.5px solid rgba(0,0,0,0.15);',
        'box-shadow:0 1px 8px rgba(0,0,0,0.32),0 0 0 0.5px rgba(0,0,0,0.07);',
        'pointer-events:none;z-index:2147483647;',
        'transform:translate(-50%,-50%);left:50%;top:50%;',
        '}',
        '.__hpw_ripple{',
        'position:fixed;width:20px;height:20px;border-radius:50%;',
        'border:1.5px solid rgba(255,255,255,0.75);',
        'pointer-events:none;z-index:2147483646;',
        'animation:__hpw_ripple 0.45s ease-out forwards;',
        '}',
      ].join('');
      document.head.appendChild(style);

      const el = document.createElement('div');
      el.id = '__hpw_cursor';
      document.body.appendChild(el);

      document.addEventListener('mousemove', (e) => {
        el.style.left = e.clientX + 'px';
        el.style.top = e.clientY + 'px';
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
      await pauseRead(profile, baseMs);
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
