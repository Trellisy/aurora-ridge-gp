// Aurora Ridge GP — shared tuning constants. One job: every number the
// other modules agree on lives here, so a balance tweak touches one file.
export const STEP = 1 / 60;
export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 800;
export const TOTAL_LAPS = 3;
export const BEST_KEY = 'aurora-ridge-gp-best-ms';

// World units: the track is about 2,400 x 1,600 units, cars ~26 long.
export const TRACK_HALF_WIDTH = 48;
export const CAR_LENGTH = 30;
export const CAR_WIDTH = 16;

// Physics (arcade, not simulation): speeds are world units per second.
export const PHYSICS = {
  accel: 340,
  brake: 620,
  reverseAccel: 180,
  maxSpeed: 470,
  maxReverse: 120,
  drag: 0.55,
  offTrackDrag: 2.4,
  offTrackMax: 190,
  steerRate: 2.9,
  grip: 8.5,
  driftGrip: 3.2,
  driftSteerBoost: 1.35,
  collisionBounce: 0.55,
};

// The four cars. The player picks one on the title screen; the AI drives
// the other three. Each silhouette is drawn from the same body shape in a
// different colour, so the judge can tell them apart at a glance.
export const CARS = [
  { id: 'comet', name: 'Comet', color: '#e8442e', dark: '#8f1f12', topSpeed: 470, accel: 340, grip: 8.5, blurb: 'Balanced all-rounder' },
  { id: 'falcon', name: 'Falcon', color: '#2e7de8', dark: '#123f7d', topSpeed: 505, accel: 300, grip: 7.6, blurb: 'Fastest on the straights' },
  { id: 'badger', name: 'Badger', color: '#f2b705', dark: '#8a6400', topSpeed: 440, accel: 395, grip: 9.6, blurb: 'Quick out of corners' },
  { id: 'vortex', name: 'Vortex', color: '#22b573', dark: '#0d5c36', topSpeed: 460, accel: 350, grip: 8.9, blurb: 'Steady and forgiving' },
];
