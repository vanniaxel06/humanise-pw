'use strict';

const { sampleNormal, sleep } = require('./sampler');

async function read(profile, baseMs) {
  const mean = baseMs ?? profile.pauses.section_read_ms.mean;
  const std = profile.pauses.section_read_ms.std;
  const duration = Math.max(200, sampleNormal(mean, std * 0.4));
  await sleep(duration);
}

async function pageLoadPause(profile) {
  const duration = Math.max(300, sampleNormal(
    profile.pauses.page_load_ms.mean,
    profile.pauses.page_load_ms.std * 0.4
  ));
  await sleep(duration);
}

module.exports = { read, pageLoadPause };
