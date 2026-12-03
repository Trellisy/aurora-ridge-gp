// The screenshot scenes behind ?shot=start|race|overtake|finish. Each one
// plays the real race forward from a fresh grid for a fixed number of
// steps, steered by the same AI that drives the opponents (the player's car
// gets the autopilot too), so every frame is what a real race looks like
// and the same seed always gives the same frame.
//
//   start    — cars on the grid, lights about to go out (the cover)
//   race     — lap 2, mid-pack battle with tyre marks on the asphalt
//   overtake — lap 3, the player diving inside at the hairpin
//   finish   — the player across the line, results on screen
import { STEP } from './config.js';
import { autopilotDrive } from './ai.js';
import { createRace, stepRace } from './race.js';
import { SCREEN_COUNTDOWN, SCREEN_RACE, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';

const SAMPLE = STEP;

function simulate(race, seconds, playerSkill, stopOnFinish = true) {
  const steps = Math.round(seconds / SAMPLE);
  race.stagedMarks = [];
  for (let i = 0; i < steps; i += 1) {
    const leader = race.cars.reduce((a, b) => (b.totalProgress > a.totalProgress ? b : a));
    const drive = autopilotDrive(race.player, race.track, race.raceTime, leader.totalProgress, playerSkill);
    stepRace(race, drive, SAMPLE);
    if (race.playerMarks) race.stagedMarks.push(...race.playerMarks);
    for (const driver of race.drivers) {
      if (driver.marks) race.stagedMarks.push(...driver.marks);
    }
    if (race.stagedMarks.length > 900) race.stagedMarks.splice(0, race.stagedMarks.length - 900);
    if (stopOnFinish && race.player.finished) break;
  }
}

/**
 * Stage the named scene and return { race, screen, raceTime, countdown }
 * for the renderer. Any unknown name stages the start.
 */
export function stageShot(name, random) {
  if (name === 'start') {
    const race = createRace(random, 0);
    return { race, screen: SCREEN_COUNTDOWN, raceTime: 0, countdown: { lights: 2, label: '2' } };
  }
  if (name === 'race') {
    // Lap 2, at the AI's own pace, so the player is mid-pack with rivals
    // in the frame rather than alone at the front.
    const race = createRace(random, 0);
    simulate(race, 34, 1.0);
    return { race, screen: SCREEN_RACE, raceTime: race.raceTime, countdown: null };
  }
  if (name === 'overtake') {
    // Lap 1, twelve seconds in: the player (Falcon) sits 2nd, about 60
    // units off the leader's bumper into a braking zone — the overtake
    // about to happen, not one already finished.
    const race = createRace(random, 1);
    simulate(race, 12, 0.95);
    return { race, screen: SCREEN_RACE, raceTime: race.raceTime, countdown: null };
  }
  if (name === 'finish') {
    const race = createRace(random, 0);
    simulate(race, 400, 1.04);
    // Keep racing until every car has crossed the line, so the results
    // table is complete instead of showing dashes.
    let guard = 0;
    while (!race.cars.every((c) => c.finished) && guard < 60 * 90) {
      const leader = race.cars.reduce((a, b) => (b.totalProgress > a.totalProgress ? b : a));
      stepRace(race, autopilotDrive(race.player, race.track, race.raceTime, leader.totalProgress, 1.04), SAMPLE);
      guard += 1;
    }
    return { race, screen: SCREEN_RESULTS, raceTime: race.player.finishTime ?? race.raceTime, countdown: null };
  }
  const race = createRace(random, 0);
  return { race, screen: SCREEN_TITLE, raceTime: 0, countdown: null };
}
