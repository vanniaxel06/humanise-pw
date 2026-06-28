'use strict';

const { execSync, spawnSync } = require('child_process');
const path = require('path');

function getDuration(filePath) {
  const result = spawnSync('ffprobe', [
    '-v', 'error',
    '-show_entries', 'format=duration',
    '-of', 'csv=p=0',
    filePath,
  ], { encoding: 'utf8' });
  return parseFloat(result.stdout.trim()) || 0;
}

function toMp4(webmPath, outputPath) {
  const duration = getDuration(webmPath);
  const fadeOut = Math.max(0, duration - 0.5);

  const vf = [
    'fade=type=in:start_time=0:duration=0.4',
    `fade=type=out:start_time=${fadeOut.toFixed(3)}:duration=0.4`,
  ].join(',');

  const args = [
    '-y',
    '-i', webmPath,
    '-vf', vf,
    '-c:v', 'libx264',
    '-preset', 'fast',
    '-crf', '18',
    '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart',
    outputPath,
  ];

  console.log(`\nConverting to MP4...`);
  const result = spawnSync('ffmpeg', args, { encoding: 'utf8', stdio: 'inherit' });

  if (result.status !== 0) {
    throw new Error(`ffmpeg exited with code ${result.status}`);
  }

  console.log(`Output: ${outputPath}`);
}

module.exports = { toMp4 };
