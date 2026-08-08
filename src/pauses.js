'use strict';

const { sampleNormal, sleep } = require('./sampler');

function sampleReadMs(profile, baseMs) {
  const mean = baseMs ?? profile.pauses.section_read_ms.mean;
  const std = profile.pauses.section_read_ms.std;
  return Math.max(200, Math.round(sampleNormal(mean, std * 0.4)));
}

async function read(profile, baseMs) {
  await sleep(sampleReadMs(profile, baseMs));
}

async function pageLoadPause(profile) {
  const duration = Math.max(300, sampleNormal(
    profile.pauses.page_load_ms.mean,
    profile.pauses.page_load_ms.std * 0.4
  ));
  await sleep(duration);
}

module.exports = { read, pageLoadPause, sampleReadMs };
