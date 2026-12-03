// Keyboard + mouse input. Arrows/WASD drive, Space/Enter confirms, P or
// Esc pauses, R restarts, 1-4 pick a car on the title screen. Mouse clicks
// hit the on-screen buttons (start, car cards, restart); the canvas reports
// click positions in view coordinates so main.js can test them.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let clicks = [];

  function keyName(event) {
    // Lower-case every key: 'ArrowUp' must match 'arrowup', 'Escape' must
    // match 'escape'. The space bar is reported as ' ' and becomes 'space'.
    const k = event.key.toLowerCase();
    return k === ' ' ? 'space' : k;
  }

  window.addEventListener('keydown', (event) => {
    const k = keyName(event);
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'space'].includes(k)) event.preventDefault();
    if (event.repeat) return;
    keys.add(k);
    if (k === 'space' || k === 'enter') actions |= ACTION_CONFIRM;
    if (k === 'p' || k === 'escape') actions |= ACTION_PAUSE;
    if (k === 'r') actions |= ACTION_RESTART;
  });
  window.addEventListener('keyup', (event) => keys.delete(keyName(event)));
  window.addEventListener('blur', () => keys.clear());
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    clicks.push({
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    });
  });

  return {
    /** Driving state this frame: throttle, brake, steer (-1..1). */
    drive() {
      const up = keys.has('arrowup') || keys.has('w');
      const down = keys.has('arrowdown') || keys.has('s');
      const left = keys.has('arrowleft') || keys.has('a');
      const right = keys.has('arrowright') || keys.has('d');
      return {
        throttle: up ? 1 : 0,
        brake: down ? 1 : 0,
        steer: (left ? -1 : 0) + (right ? 1 : 0),
      };
    },
    /** Number keys 1-4 pressed since last read (car pick on the title). */
    takeDigit() {
      for (const d of ['1', '2', '3', '4']) {
        if (keys.has(d)) {
          keys.delete(d);
          return Number(d);
        }
      }
      return 0;
    },
    takeActions() {
      const a = actions;
      actions = 0;
      return a;
    },
    takeClicks() {
      const c = clicks;
      clicks = [];
      return c;
    },
  };
}
