// The race itself: grid, countdown, timing, positions and the finish.
// One job: own the mutable race state and advance it a fixed step at a
// time, so the main loop, the AI and the screenshot scenes all drive the
// same rules.
import { CARS, STEP, TOTAL_LAPS } from './config.js';
import { createTrack, gridSlot } from './track.js';
import { aiDrive, createAiDriver } from './ai.js';
import { collideCars, createCar, raceOrder, stepCar } from './physics.js';

export function createRace(seedRandom, playerCarIndex) {
  const track = createTrack();
  const specs = [...CARS];
  const playerSpec = specs[playerCarIndex];
  const others = specs.filter((_, i) => i !== playerCarIndex);
  const cars = [];
  const drivers = [];
  const allSpecs = [playerSpec, ...others];
  allSpecs.forEach((spec, i) => {
    const car = createCar(spec, i, gridSlot(track, i));
    cars.push(car);
    if (i > 0) drivers.push(createAiDriver(car, track, seedRandom));
  });
  return {
    track,
    cars,
    drivers,
    player: cars[0],
    raceTime: 0,
    started: false,
    allFinished: false,
  };
}

/**
 * Advance the race one fixed step. `playerDrive` is the player's input (or
 * the autopilot's, in a screenshot scene). Returns events: 'collide' when
 * two cars touched, 'finish' when the player finished.
 */
export function stepRace(race, playerDrive, dt) {
  const events = [];
  race.raceTime += dt;
  const leader = raceOrder(race.cars)[0];
  const leaderProgress = leader.totalProgress;
  const marks = stepCar(race.player, playerDrive, dt, race.track, race.raceTime);
  for (const driver of race.drivers) {
    const drive = aiDrive(driver, race.track, race.raceTime, leaderProgress);
    const m = stepCar(driver.car, drive, dt, race.track, race.raceTime);
    if (m) driver.marks = m;
  }
  race.playerMarks = marks;
  for (let i = 0; i < race.cars.length; i += 1) {
    for (let j = i + 1; j < race.cars.length; j += 1) {
      if (collideCars(race.cars[i], race.cars[j])) events.push('collide');
    }
  }
  if (race.player.finished && !race.allFinished) {
    race.allFinished = race.cars.every((c) => c.finished);
    events.push('finish');
  }
  return events;
}

/** True once every car has finished, or the player finished a while ago. */
export function raceDone(race) {
  return race.cars.every((c) => c.finished);
}
