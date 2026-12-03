// The Aurora Ridge circuit: one closed loop built from control points with
// a Catmull-Rom spline, sampled into a dense centreline. Everything about
// the track — drawing it, staying on it, lap counting, the minimap and the
// AI racing line — reads off this one sampled centreline.
//
// The shape is deliberately memorable, not an oval: a long start straight,
// a fast right kink, a tight hairpin, an S-curve through the pines and a
// sweeping final corner back onto the straight.
import { TRACK_HALF_WIDTH } from './config.js';

// Control points of the circuit, in world units, scaled up 1.3x from the
// sketch so a lap takes about 25 seconds at race speed. The start/finish
// line sits on the long straight between the last and first points.
const SCALE = 1.3;
const CONTROL = [
  [300, 1150], [700, 1250], [1150, 1230], [1550, 1120], [1850, 950],
  [2050, 720], [1980, 480], [1750, 330], [1450, 300], [1250, 430],
  [1180, 620], [1350, 760], [1500, 900], [1250, 980], [950, 900],
  [700, 700], [620, 450], [800, 260], [600, 150], [350, 250],
  [220, 500], [180, 800], [210, 1000],
].map(([x, y]) => [x * SCALE, y * SCALE]);

const SAMPLES_PER_SEGMENT = 28;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function sampleCentreline() {
  const points = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i += 1) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s += 1) {
      points.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  return points;
}

/** Build the track: sampled centreline, per-sample tangent, and length. */
export function createTrack() {
  const centre = sampleCentreline();
  const count = centre.length;
  const tangents = [];
  let length = 0;
  for (let i = 0; i < count; i += 1) {
    const a = centre[i];
    const b = centre[(i + 1) % count];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const d = Math.hypot(dx, dy);
    length += d;
    tangents.push([dx / d, dy / d]);
  }
  // Cumulative distance along the centreline, for lap progress.
  const dist = [0];
  for (let i = 1; i < count; i += 1) {
    dist.push(dist[i - 1] + Math.hypot(centre[i][0] - centre[i - 1][0], centre[i][1] - centre[i - 1][1]));
  }
  const bounds = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  for (const [x, y] of centre) {
    bounds.minX = Math.min(bounds.minX, x - TRACK_HALF_WIDTH - 60);
    bounds.minY = Math.min(bounds.minY, y - TRACK_HALF_WIDTH - 60);
    bounds.maxX = Math.max(bounds.maxX, x + TRACK_HALF_WIDTH + 60);
    bounds.maxY = Math.max(bounds.maxY, y + TRACK_HALF_WIDTH + 60);
  }
  return { centre, tangents, dist, count, length, bounds };
}

/**
 * Nearest centreline sample to (x, y), searching outward from a hint index
 * (cars move a little per step, so the last index is almost always near).
 * Returns { index, distance, along } where along is distance along the
 * track in world units.
 */
export function nearestOnTrack(track, x, y, hint) {
  const { centre, dist, count } = track;
  let best = hint;
  let bestD2 = Infinity;
  for (let k = -40; k <= 40; k += 1) {
    const i = (((hint + k) % count) + count) % count;
    const dx = centre[i][0] - x;
    const dy = centre[i][1] - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  // If the hint window found nothing close, fall back to a full scan.
  if (bestD2 > TRACK_HALF_WIDTH * TRACK_HALF_WIDTH * 9) {
    for (let i = 0; i < count; i += 1) {
      const dx = centre[i][0] - x;
      const dy = centre[i][1] - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
  }
  return { index: best, distance: Math.sqrt(bestD2), along: dist[best] };
}

/** True when (x, y) is on the asphalt (inside the track's half width). */
export function isOnTrack(track, x, y, hint) {
  return nearestOnTrack(track, x, y, hint).distance <= TRACK_HALF_WIDTH - 4;
}

/** Start/finish pose: sample 0, heading along the track, for grid slots. */
export function gridSlot(track, slot) {
  const i = (track.count - 8 - slot * 6 + track.count) % track.count;
  const [x, y] = track.centre[i];
  const [tx, ty] = track.tangents[i];
  // Two columns: even slots left of centre, odd slots right.
  const nx = -ty;
  const ny = tx;
  const side = slot % 2 === 0 ? -26 : 26;
  return { x: x + nx * side, y: y + ny * side, angle: Math.atan2(ty, tx), index: i };
}
