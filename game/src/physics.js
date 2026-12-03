// Car physics and race progress: one arcade car model shared by the player
// and the AI. A car has a position, a heading and a forward speed plus a
// sideways slide (the drift). Steering is weaker at low speed and stronger
// mid-corner; hard steering at speed breaks grip, slides the car and lays
// down skid marks. Off the asphalt the car drags and its top speed drops.
//
// Lap counting is cheat-proof: progress only counts forward along the
// centreline, and a lap is banked only after the car has passed the quarter,
// half and three-quarter marks since the last line crossing.
import { CAR_LENGTH, CAR_WIDTH, PHYSICS, TOTAL_LAPS, TRACK_HALF_WIDTH } from './config.js';
import { nearestOnTrack } from './track.js';

export function createCar(spec, slot, pose) {
  return {
    spec,
    slot,
    x: pose.x,
    y: pose.y,
    angle: pose.angle,
    speed: 0,
    slide: 0,
    steer: 0,
    onTrack: true,
    nearest: pose.index,
    along: 0,
    totalProgress: 0,
    lastAlong: 0,
    checkpoints: 0,
    lap: 1,
    lapStart: 0,
    lapTimes: [],
    bestLap: null,
    finished: false,
    finishTime: null,
    drifting: false,
    offTrackTime: 0,
  };
}

/** Normalise an angle difference into (-PI, PI]. */
export function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d <= -Math.PI) d += 2 * Math.PI;
  return d;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Advance one car a fixed step. `drive` is { throttle 0..1, brake 0..1,
 * steer -1..1 } from the player or the AI. Returns skid events the renderer
 * turns into tyre marks: { x, y, angle, strength } at each rear wheel, or
 * null when the car is gripping.
 */
export function stepCar(car, drive, dt, track, raceTime) {
  const p = PHYSICS;
  const topSpeed = car.spec.topSpeed;
  const accel = car.spec.accel;
  const grip = car.spec.grip;

  // --- longitudinal ---
  if (drive.throttle > 0) car.speed += accel * drive.throttle * dt;
  if (drive.brake > 0) {
    if (car.speed > 5) car.speed -= p.brake * drive.brake * dt;
    else car.speed -= p.reverseAccel * drive.brake * dt;
  }
  car.speed -= car.speed * p.drag * dt * 0.35;
  if (!car.onTrack) {
    car.speed -= car.speed * p.offTrackDrag * dt;
    if (car.speed > p.offTrackMax) car.speed = Math.max(p.offTrackMax, car.speed - 500 * dt);
  }
  car.speed = clamp(car.speed, -p.maxReverse, topSpeed);

  // --- steering: needs speed, bites harder when drifting ---
  const speedFactor = clamp(Math.abs(car.speed) / 160, 0, 1);
  const steerInput = clamp(drive.steer, -1, 1);
  const wantDrift = Math.abs(steerInput) > 0.75 && Math.abs(car.speed) > 240;
  car.drifting = wantDrift;
  const turnRate = p.steerRate * speedFactor * (wantDrift ? p.driftSteerBoost : 1);
  car.angle += steerInput * turnRate * dt * Math.sign(car.speed || 1);
  car.steer = steerInput;

  // --- slide: velocity splits into forward + sideways; grip pulls the
  // sideways part back. Drifting keeps more slide, which is the visible
  // tail-out slide and the skid marks.
  const forwardX = Math.cos(car.angle);
  const forwardY = Math.sin(car.angle);
  const sideX = -forwardY;
  const sideY = forwardX;
  let vx = forwardX * car.speed + sideX * car.slide;
  let vy = forwardY * car.speed + sideY * car.slide;
  const pull = wantDrift ? p.driftGrip : grip;
  car.slide *= Math.max(0, 1 - pull * dt);
  car.slide += steerInput * Math.abs(car.speed) * 0.22 * dt * (wantDrift ? 1.6 : 0.5);
  car.slide = clamp(car.slide, -140, 140);
  vx = forwardX * car.speed + sideX * car.slide;
  vy = forwardY * car.speed + sideY * car.slide;
  car.x += vx * dt;
  car.y += vy * dt;

  // --- track position and lap progress ---
  const near = nearestOnTrack(track, car.x, car.y, car.nearest);
  car.nearest = near.index;
  car.onTrack = near.distance <= TRACK_HALF_WIDTH - 4;
  car.offTrackTime = car.onTrack ? 0 : car.offTrackTime + dt;
  let delta = near.along - car.lastAlong;
  if (delta > track.length / 2) delta -= track.length;
  if (delta < -track.length / 2) delta += track.length;
  if (delta > -50) {
    // Forward progress only; reversing across the line banks nothing.
    car.totalProgress += Math.max(0, delta);
    car.along = near.along;
  }
  car.lastAlong = near.along;
  const quarter = Math.floor((car.totalProgress % track.length) / (track.length / 4));
  if (quarter > car.checkpoints) car.checkpoints = quarter;
  // Crossed the line with all three checkpoints seen: lap banked.
  if (car.totalProgress >= track.length * car.lap && car.checkpoints === 3) {
    const lapTime = raceTime - car.lapStart;
    car.lapTimes.push(lapTime);
    if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
    car.lap += 1;
    car.lapStart = raceTime;
    car.checkpoints = 0;
    if (car.lap > TOTAL_LAPS && !car.finished) {
      car.finished = true;
      car.finishTime = raceTime;
    }
  }

  // --- skid marks at the rear wheels while drifting or braking hard ---
  if ((car.drifting && Math.abs(car.speed) > 180) || (drive.brake > 0.6 && Math.abs(car.speed) > 260)) {
    const bx = car.x - forwardX * (CAR_LENGTH / 2);
    const by = car.y - forwardY * (CAR_LENGTH / 2);
    return [
      { x: bx + sideX * (CAR_WIDTH / 2), y: by + sideY * (CAR_WIDTH / 2), angle: car.angle, strength: 0.85 },
      { x: bx - sideX * (CAR_WIDTH / 2), y: by - sideY * (CAR_WIDTH / 2), angle: car.angle, strength: 0.85 },
    ];
  }
  return null;
}

/** Push two overlapping cars apart and trade a little speed. */
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = CAR_LENGTH * 0.85;
  if (d >= min || d === 0) return false;
  const nx = dx / d;
  const ny = dy / d;
  const push = (min - d) / 2;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const avg = (a.speed + b.speed) / 2;
  a.speed = avg + (a.speed - avg) * PHYSICS.collisionBounce;
  b.speed = avg + (b.speed - avg) * PHYSICS.collisionBounce;
  return true;
}

/** Race position: finished cars first (by finish time), then by progress. */
export function raceOrder(cars) {
  return [...cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
}
