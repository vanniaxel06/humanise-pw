'use strict';

const { sampleNormal, sleep } = require('./sampler');

// Keys that humans typically hit faster (negative offset) or slower (positive)
const KEY_SPEED_BIAS = {
  ' ': -10, 'Enter': 50, 'Backspace': 30, 'Tab': 20,
  'a': -8, 'e': -8, 's': -5, 'i': -5,
  'z': 15, 'x': 12, 'q': 10,
};

function delayForKey(key, profile) {
  const base = sampleNormal(
    profile.typing.base_delay_ms.mean,
    profile.typing.base_delay_ms.std
  );
  const profileOffset = profile.typing.per_key_offsets?.[key] ?? 0;
  const builtinBias = KEY_SPEED_BIAS[key] ?? 0;
  return Math.max(20, base + profileOffset + builtinBias);
}

async function type(page, selector, text, profile, click) {
  // Click the field first via humanised click
  await click(selector);

  const backspaceRate = profile.typing.backspace_rate ?? 0;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    await sleep(delayForKey(char, profile));

    // Occasional typo: type a nearby key, then backspace and correct
    if (backspaceRate > 0 && Math.random() < backspaceRate && char.match(/[a-z]/i)) {
      const typo = String.fromCharCode(char.charCodeAt(0) + (Math.random() < 0.5 ? 1 : -1));
      await page.keyboard.type(typo);
      await sleep(delayForKey('Backspace', profile));
      await page.keyboard.press('Backspace');
      await sleep(delayForKey(char, profile));
    }

    await page.keyboard.type(char);
  }
}

module.exports = { type };
