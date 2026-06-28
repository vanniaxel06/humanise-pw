'use strict';

// Box-Muller transform — sample from a normal distribution
function sampleNormal(mean, std) {
  const u1 = Math.random();
  const u2 = Math.random();
  const z = Math.sqrt(-2 * Math.log(Math.max(u1, 1e-10))) * Math.cos(2 * Math.PI * u2);
  return mean + z * std;
}

// Sample from a distribution object, clamped to p10/p90 or explicit min/max
function sampleClamped(dist) {
  const raw = sampleNormal(dist.mean, dist.std);
  const lo = dist.min ?? dist.p10 ?? 0;
  const hi = dist.max ?? dist.p90 ?? Infinity;
  return Math.max(lo, Math.min(hi, raw));
}

// Convenience sleep
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, Math.max(0, Math.round(ms))));
}

module.exports = { sampleNormal, sampleClamped, sleep };
