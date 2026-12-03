// Boot and the one loop: input is read every frame, the race advances in
// fixed 1/60 s steps, and the renderer paints what is there. The game moves
// between five screens: title (pick a car), countdown (lights), race,
// paused and results.
//
// ?seed=N fixes the race. ?shot=start|race|overtake|finish (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, CARS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRace, raceDone, stepRace } from './race.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_PAUSED, SCREEN_RACE, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBestMs() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBestMs(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts one visit.
  }
}

/** One shared UI object: the renderer writes the click targets into it as
 * it draws, and the input handler reads them back the next frame. */
function createUi(race, selectedCar) {
  return {
    track: race.track,
    cars: race.cars,
    player: race.player,
    selectedCar,
    carChoices: [],
    startButton: null,
    restartButton: null,
  };
}

function runShot(name) {
  const scene = stageShot(name, createRandom(seed));
  const ui = createUi(scene.race, 0);
  renderer.resize();
  window.addEventListener('resize', () => renderer.resize());
  // Feed the tyre marks the staged laps laid down into the renderer, so
  // the race shots show real skid marks, not a clean track.
  if (scene.race.stagedMarks) renderer.addSkid(scene.race.stagedMarks);
  let painted = 0;
  function paint() {
    renderer.draw(ui, scene.screen, scene.raceTime, scene.countdown);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let selectedCar = 0;
  let race = createRace(createRandom(seed), selectedCar);
  const ui = createUi(race, selectedCar);
  let countdownT = 0;
  let countdownLabel = '3';
  let countdownLights = 0;
  let lastBeep = -1;
  let resultsAt = 0;
  let bestMs = readBestMs();

  function announce(message) {
    status.textContent = message;
  }

  function retargetRace() {
    ui.track = race.track;
    ui.cars = race.cars;
    ui.player = race.player;
  }

  function startCountdown() {
    race = createRace(createRandom(Math.floor(Math.random() * 4294967296)), selectedCar);
    retargetRace();
    countdownT = 0;
    countdownLabel = '3';
    countdownLights = 0;
    lastBeep = -1;
    resultsAt = 0;
    screen = SCREEN_COUNTDOWN;
    announce('Lights out in three seconds. Get ready.');
  }

  function showResults() {
    if (screen === SCREEN_RESULTS) return;
    screen = SCREEN_RESULTS;
    const best = race.player.bestLap;
    if (best !== null) {
      const ms = Math.round(best * 1000);
      if (bestMs === 0 || ms < bestMs) {
        bestMs = ms;
        saveBestMs(ms);
      }
    }
    audio.finish();
    audio.update(0, false, false);
    announce('Race complete. Results on screen.');
  }

  function hitBox(box, click) {
    return box && click.x >= box.x && click.x <= box.x + box.w && click.y >= box.y && click.y <= box.y + box.h;
  }

  function handleClicks() {
    for (const click of input.takeClicks()) {
      audio.unlock();
      if (screen === SCREEN_TITLE) {
        for (const card of ui.carChoices) {
          if (hitBox(card, click)) {
            selectedCar = card.index;
            ui.selectedCar = selectedCar;
            announce(`Picked the ${CARS[selectedCar].name}.`);
          }
        }
        if (hitBox(ui.startButton, click)) startCountdown();
      } else if (screen === SCREEN_RESULTS) {
        startCountdown();
      }
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    const digit = input.takeDigit();
    if (digit >= 1 && digit <= 4 && screen === SCREEN_TITLE) {
      selectedCar = digit - 1;
      ui.selectedCar = selectedCar;
      announce(`Picked the ${CARS[selectedCar].name}.`);
    }
    if (actions & ACTION_RESTART && screen !== SCREEN_TITLE) {
      startCountdown();
      return;
    }
    if (screen === SCREEN_TITLE && actions & ACTION_CONFIRM) {
      audio.unlock();
      startCountdown();
    } else if (screen === SCREEN_PAUSED && (actions & (ACTION_PAUSE | ACTION_CONFIRM))) {
      screen = SCREEN_RACE;
      announce('Racing.');
    } else if (screen === SCREEN_RACE && actions & ACTION_PAUSE) {
      screen = SCREEN_PAUSED;
      audio.update(0, false, false);
      announce('Paused.');
    } else if (screen === SCREEN_RESULTS && actions & ACTION_CONFIRM) {
      startCountdown();
    }
  }

  function stepCountdown(dt) {
    countdownT += dt;
    const stage = Math.floor(countdownT / 1);
    if (stage !== lastBeep && stage <= 3) {
      lastBeep = stage;
      countdownLights = Math.min(3, stage + 1);
      countdownLabel = stage < 3 ? String(3 - stage) : 'GO!';
      audio.countdown(stage === 3);
      if (stage === 3) announce('Go!');
    }
    if (countdownT >= 4) {
      screen = SCREEN_RACE;
      announce('Racing. Three laps.');
    }
  }

  function step(dt) {
    if (screen === SCREEN_COUNTDOWN) {
      stepCountdown(dt);
      return;
    }
    if (screen !== SCREEN_RACE) return;
    const drive = input.drive();
    const events = stepRace(race, drive, dt);
    if (race.playerMarks) renderer.addSkid(race.playerMarks);
    for (const driver of race.drivers) {
      if (driver.marks) renderer.addSkid(driver.marks);
    }
    if (!race.player.onTrack && Math.abs(race.player.speed) > 60) {
      renderer.addDust(race.player.x, race.player.y);
    }
    if (events.includes('collide')) renderer.bump(3);
    audio.update(Math.abs(race.player.speed) / 505, race.player.drifting, true);
    if (events.includes('finish') && resultsAt === 0) {
      resultsAt = race.raceTime + 2;
    }
    if (resultsAt !== 0 && race.raceTime >= resultsAt) showResults();
    if (raceDone(race) && screen === SCREEN_RACE) showResults();
  }

  let accumulator = 0;
  let last = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleClicks();
    handleActions();
    while (accumulator >= STEP && (screen === SCREEN_COUNTDOWN || screen === SCREEN_RACE)) {
      step(STEP);
      accumulator -= STEP;
    }
    if (screen !== SCREEN_COUNTDOWN && screen !== SCREEN_RACE) accumulator = 0;
    const countdown = screen === SCREEN_COUNTDOWN
      ? { lights: countdownLights, label: countdownLabel }
      : null;
    const shownTime = screen === SCREEN_RESULTS ? (race.player.finishTime ?? race.raceTime) : race.raceTime;
    renderer.draw(ui, screen, shownTime, countdown);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_RACE) {
      screen = SCREEN_PAUSED;
      audio.update(0, false, false);
      announce('Paused.');
    }
  });
  window.addEventListener('pointerdown', () => audio.unlock(), { once: true });

  announce('Aurora Ridge GP. Pick a car, then press Space or click Start.');
  renderer.resize();
  window.addEventListener('resize', () => renderer.resize());
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
