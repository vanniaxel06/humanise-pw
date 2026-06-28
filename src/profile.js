'use strict';

const fs = require('fs');

function loadProfile(input) {
  if (typeof input === 'object' && input !== null) return input;
  const raw = fs.readFileSync(input, 'utf8');
  const profile = JSON.parse(raw);
  if (!profile.mouse || !profile.click || !profile.scroll) {
    throw new Error(`humanise-pw: invalid profile — missing required sections`);
  }
  return profile;
}

module.exports = { loadProfile };
