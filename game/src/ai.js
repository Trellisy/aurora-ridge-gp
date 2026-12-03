// The AI drivers: each follows the racing line (the centreline, shifted by
// its own lateral offset so the cars spread out) and brakes for corners.
// A rubber band keeps the field close for a whole race: a car far behind
// gets a little extra top speed, a car far ahead a little less, so the
// player is never alone at the front or hopelessly last.
import { angleDiff } from './physics.js';

export function createAiDriver(car, track, random) {
  return {
    car,
    offset: (random() - 0.5) * 44,
    skill: 0.92 + random() * 0.12,
    wobble: random() * Math.PI * 2,
  };
}

/** One AI decision per step: { throttle, brake, steer }. */
export function aiDrive(driver, track, raceTime, leaderProgress) {
  const car = driver.car;
  const speed = Math.abs(car.speed);
  const lookahead = 60 + speed * 0.55;
  // Target point ahead along the centreline, shifted sideways by this
  // driver's offset so the field spreads across the track.
  const ahead = Math.round(lookahead / (track.length / track.count));
  const targetIndex = (car.nearest + ahead) % track.count;
  const [tx, ty] = track.tangents[targetIndex];
  const nx = -ty;
  const ny = tx;
  const wobble = Math.sin(raceTime * 0.7 + driver.wobble) * 6;
  const px = track.centre[targetIndex][0] + nx * (driver.offset + wobble);
  const py = track.centre[targetIndex][1] + ny * (driver.offset + wobble);
  const wantAngle = Math.atan2(py - car.y, px - car.x);
  const steer = Math.max(-1, Math.min(1, angleDiff(wantAngle, car.angle) * 2.2));

  // Brake when the corner ahead is sharp: compare the tangent now with the
  // tangent a little further on.
  const farIndex = (car.nearest + Math.round((lookahead + 140) / (track.length / track.count))) % track.count;
  const [fx, fy] = track.tangents[farIndex];
  const bend = Math.abs(angleDiff(Math.atan2(fy, fx), Math.atan2(ty, tx)));
  const cornerSpeed = bend > 0.55 ? 200 : bend > 0.3 ? 300 : 9999;

  // Rubber band: up to +/-9% top speed by gap to the leader.
  const gap = leaderProgress - car.totalProgress;
  const band = Math.max(-0.09, Math.min(0.09, gap / 4000));
  const targetSpeed = Math.min(cornerSpeed, car.spec.topSpeed * driver.skill * (1 + band));

  return {
    throttle: speed < targetSpeed ? 1 : 0,
    brake: speed > targetSpeed + 25 ? 1 : 0,
    steer,
  };
}

/** The same steering as the AI, for the screenshot autopilot's player car. */
export function autopilotDrive(car, track, raceTime, leaderProgress, skill = 1.0) {
  return aiDrive({ car, offset: 0, skill, wobble: 0 }, track, raceTime, leaderProgress);
}
