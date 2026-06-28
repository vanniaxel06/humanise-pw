'use strict';

// Generate N evenly-spaced points along a cubic bezier curve.
// Control points are placed perpendicular to the S→E axis, scaled by curviness.
function generateBezierPoints(x0, y0, x1, y1, curviness, n = 100) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.sqrt(dx * dx + dy * dy);

  // Unit perpendicular vector
  const px = -dy / dist;
  const py = dx / dist;

  // Random perpendicular offsets for the two control points
  const c1dev = (Math.random() - 0.5) * 2 * curviness * dist;
  const c2dev = (Math.random() - 0.5) * 2 * curviness * dist;

  const cx1 = x0 + dx * 0.25 + px * c1dev;
  const cy1 = y0 + dy * 0.25 + py * c1dev;
  const cx2 = x0 + dx * 0.75 + px * c2dev;
  const cy2 = y0 + dy * 0.75 + py * c2dev;

  const points = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const mt = 1 - t;
    points.push({
      x: mt ** 3 * x0 + 3 * mt ** 2 * t * cx1 + 3 * mt * t ** 2 * cx2 + t ** 3 * x1,
      y: mt ** 3 * y0 + 3 * mt ** 2 * t * cy1 + 3 * mt * t ** 2 * cy2 + t ** 3 * y1,
      t,
    });
  }
  return points;
}

module.exports = { generateBezierPoints };
