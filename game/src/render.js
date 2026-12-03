// Everything the player sees: the dusk coastal circuit, the cars, the tyre
// marks and dust they leave, and the HUD (lap, position, speed, timer,
// minimap). The camera follows the player's car; the track is drawn from
// the centreline outward, so the shape on screen is the shape in track.js.
//
// Screens: TITLE (car pick), COUNTDOWN (lights), RACE, PAUSED, RESULTS.
import { CARS, CAR_LENGTH, CAR_WIDTH, TOTAL_LAPS, TRACK_HALF_WIDTH, VIEW_HEIGHT, VIEW_WIDTH } from './config.js';
import { raceOrder } from './physics.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

const TREE_SPOTS = [];
for (let i = 0; i < 140; i += 1) {
  // Fixed pseudo-random scatter, so the scenery never jumps between frames.
  const s = Math.sin(i * 127.1) * 43758.5453;
  TREE_SPOTS.push([(s - Math.floor(s)) * 3100 + 40, (Math.sin(i * 311.7) * 43758.5453 % 1 + 1) % 1 * 2100 + 40]);
}

function formatTime(ms) {
  if (ms === null || ms === undefined) return '--:--.---';
  const total = Math.max(0, ms);
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const frac = Math.floor(total % 1000);
  return `${m}:${String(s).padStart(2, '0')}.${String(frac).padStart(3, '0')}`;
}

function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const skidMarks = [];
  const dust = [];
  let shake = 0;

  function resize() {
    const scale = Math.min(window.innerWidth / VIEW_WIDTH, window.innerHeight / VIEW_HEIGHT);
    canvas.width = Math.round(VIEW_WIDTH * scale * (window.devicePixelRatio || 1));
    canvas.height = Math.round(VIEW_HEIGHT * scale * (window.devicePixelRatio || 1));
    canvas.style.width = `${Math.round(VIEW_WIDTH * scale)}px`;
    canvas.style.height = `${Math.round(VIEW_HEIGHT * scale)}px`;
  }

  function drawCar(car) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 4;
    // Body: a nose, a cabin and a rear wing, so each car reads as a car
    // from above and the four colours tell them apart.
    ctx.fillStyle = car.spec.dark;
    ctx.fillRect(-CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 - 1, 6, CAR_WIDTH + 2);
    ctx.fillStyle = car.spec.color;
    ctx.beginPath();
    ctx.moveTo(CAR_LENGTH / 2, 0);
    ctx.lineTo(CAR_LENGTH / 2 - 9, -CAR_WIDTH / 2);
    ctx.lineTo(-CAR_LENGTH / 2 + 3, -CAR_WIDTH / 2);
    ctx.lineTo(-CAR_LENGTH / 2 + 3, CAR_WIDTH / 2);
    ctx.lineTo(CAR_LENGTH / 2 - 9, CAR_WIDTH / 2);
    ctx.closePath();
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = 'rgba(20,30,45,0.9)';
    ctx.beginPath();
    ctx.roundRect(-4, -CAR_WIDTH / 2 + 3, 12, CAR_WIDTH - 6, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(CAR_LENGTH / 2 - 14, -2, 5, 4);
    ctx.fillStyle = '#111';
    ctx.fillRect(-CAR_LENGTH / 2 + 2, -CAR_WIDTH / 2 - 3, 7, 3);
    ctx.fillRect(-CAR_LENGTH / 2 + 2, CAR_WIDTH / 2, 7, 3);
    ctx.fillRect(CAR_LENGTH / 2 - 8, -CAR_WIDTH / 2 - 3, 7, 3);
    ctx.fillRect(CAR_LENGTH / 2 - 8, CAR_WIDTH / 2, 7, 3);
    ctx.restore();
  }

  function drawTrack(track, view) {
    const { centre, tangents, count } = track;
    // Grass base.
    ctx.fillStyle = '#3f7a37';
    ctx.fillRect(view.x - 40, view.y - 40, view.w + 80, view.h + 80);
    // Mown stripes across the grass, for speed read.
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    for (let i = 0; i < 12; i += 1) {
      ctx.fillRect(view.x - 40, view.y - 40 + i * 140, view.w + 80, 70);
    }
    // Trees outside the track (skip any that land on asphalt).
    ctx.fillStyle = '#2c5c26';
    for (const [tx, ty] of TREE_SPOTS) {
      if (tx < view.x - 20 || tx > view.x + view.w + 20 || ty < view.y - 20 || ty > view.y + view.h + 20) continue;
      ctx.beginPath();
      ctx.arc(tx, ty, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#37712e';
      ctx.beginPath();
      ctx.arc(tx - 4, ty - 4, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2c5c26';
    }
    // Asphalt: a thick centreline stroke, then edge lines, then kerbs.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    centre.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath();
    ctx.strokeStyle = '#3a3f47';
    ctx.lineWidth = TRACK_HALF_WIDTH * 2;
    ctx.stroke();
    ctx.strokeStyle = '#4a505c';
    ctx.lineWidth = TRACK_HALF_WIDTH * 2 - 14;
    ctx.stroke();
    // Centre dashes.
    ctx.setLineDash([26, 34]);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.setLineDash([]);
    // Red/white kerbs on the outside of each sampled corner.
    for (let i = 0; i < count; i += 6) {
      const [x, y] = centre[i];
      const [tx, ty] = tangents[i];
      const nx = -ty;
      const ny = tx;
      ctx.fillStyle = (i / 6) % 2 === 0 ? '#d8442e' : '#f2f2f2';
      ctx.beginPath();
      ctx.arc(x + nx * (TRACK_HALF_WIDTH - 2), y + ny * (TRACK_HALF_WIDTH - 2), 5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Start/finish: a checkered band across the straight at sample 0.
    const [sx, sy] = centre[0];
    const [stx, sty] = tangents[0];
    const snx = -sty;
    const sny = stx;
    for (let r = -2; r < 2; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#fff';
        const cx = sx + snx * (-TRACK_HALF_WIDTH + c * (TRACK_HALF_WIDTH * 2 / 8)) + stx * r * 7;
        const cy = sy + sny * (-TRACK_HALF_WIDTH + c * (TRACK_HALF_WIDTH * 2 / 8)) + sty * r * 7;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(Math.atan2(sty, stx));
        ctx.fillRect(-3.5, -6, 7, 12);
        ctx.restore();
      }
    }
    // Gantry over the line + FINISH painted on the asphalt.
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(Math.atan2(sty, stx));
    ctx.fillStyle = '#20242c';
    ctx.fillRect(-4, -TRACK_HALF_WIDTH - 14, 8, 2 * (TRACK_HALF_WIDTH + 14));
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FINISH', 0, -TRACK_HALF_WIDTH - 26);
    ctx.restore();
  }

  function drawSkids(view) {
    ctx.strokeStyle = 'rgba(15,15,15,0.5)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (const m of skidMarks) {
      if (m.x < view.x - 40 || m.x > view.x + view.w + 40 || m.y < view.y - 40 || m.y > view.y + view.h + 40) continue;
      ctx.globalAlpha = m.life;
      ctx.beginPath();
      ctx.moveTo(m.x, m.y);
      ctx.lineTo(m.x - Math.cos(m.angle) * 14, m.y - Math.sin(m.angle) * 14);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawHud(state, screen, raceTime, countdown) {
    const player = state.player;
    const order = raceOrder(state.cars);
    const pos = order.indexOf(player) + 1;
    const kmh = Math.round(Math.abs(player.speed) * 0.72);
    ctx.save();
    ctx.textAlign = 'left';
    // Top-left: lap + position.
    ctx.fillStyle = 'rgba(10,14,20,0.72)';
    ctx.beginPath();
    ctx.roundRect(18, 16, 250, 92, 12);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText(`LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 34, 56);
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillStyle = player.lap > TOTAL_LAPS ? '#7dff9e' : '#ffd23e';
    ctx.fillText(`POS ${ordinal(pos)} / ${state.cars.length}`, 34, 92);
    // Top-centre: race time + best lap.
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10,14,20,0.72)';
    ctx.beginPath();
    ctx.roundRect(VIEW_WIDTH / 2 - 150, 16, 300, 64, 12);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.fillText(formatTime(raceTime * 1000), VIEW_WIDTH / 2, 44);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = '#bcd0ff';
    ctx.fillText(`BEST LAP ${formatTime(player.bestLap === null ? null : player.bestLap * 1000)}`, VIEW_WIDTH / 2, 68);
    // Top-right: speed, big enough to read at a glance.
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(10,14,20,0.72)';
    ctx.beginPath();
    ctx.roundRect(VIEW_WIDTH - 208, 16, 190, 92, 12);
    ctx.fill();
    ctx.fillStyle = kmh > 200 ? '#ff5d3e' : '#fff';
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.fillText(String(kmh), VIEW_WIDTH - 96, 72);
    ctx.fillStyle = '#bcd0ff';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText('km/h', VIEW_WIDTH - 30, 72);
    // Speed bar under it.
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fillRect(VIEW_WIDTH - 192, 92, 158, 6);
    ctx.fillStyle = '#2ee6a8';
    ctx.fillRect(VIEW_WIDTH - 192, 92, 158 * Math.min(1, Math.abs(player.speed) / 505), 6);
    // Minimap, bottom-right: the whole track shape at a glance.
    const mw = 210;
    const mh = 150;
    const mx = VIEW_WIDTH - mw - 18;
    const my = VIEW_HEIGHT - mh - 18;
    ctx.fillStyle = 'rgba(10,14,20,0.72)';
    ctx.beginPath();
    ctx.roundRect(mx - 8, my - 8, mw + 16, mh + 16, 12);
    ctx.fill();
    const b = state.track.bounds;
    const sc = Math.min(mw / (b.maxX - b.minX), mh / (b.maxY - b.minY));
    const ox = mx + (mw - (b.maxX - b.minX) * sc) / 2 - b.minX * sc;
    const oy = my + (mh - (b.maxY - b.minY) * sc) / 2 - b.minY * sc;
    ctx.beginPath();
    state.track.centre.forEach(([x, y], i) => {
      const px = ox + x * sc;
      const py = oy + y * sc;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.strokeStyle = '#8a93a5';
    ctx.lineWidth = 5;
    ctx.stroke();
    for (const car of state.cars) {
      ctx.fillStyle = car === player ? '#fff' : car.spec.color;
      ctx.beginPath();
      ctx.arc(ox + car.x * sc, oy + car.y * sc, car === player ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      if (car === player) {
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    // Bottom-left: controls hint.
    ctx.textAlign = 'left';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('WASD / Arrows drive   ·   S / ↓ brake & reverse   ·   P pause   ·   R restart', 20, VIEW_HEIGHT - 22);
    // Countdown lights.
    if (screen === SCREEN_COUNTDOWN && countdown !== null) {
      const lights = countdown.lights;
      ctx.textAlign = 'center';
      for (let i = 0; i < 3; i += 1) {
        ctx.fillStyle = i < lights ? '#ff3b30' : 'rgba(255,255,255,0.25)';
        ctx.beginPath();
        ctx.arc(VIEW_WIDTH / 2 - 70 + i * 70, 170, 30, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 4;
        ctx.stroke();
      }
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 64px system-ui, sans-serif';
      ctx.fillText(countdown.label, VIEW_WIDTH / 2, 280);
    }
    ctx.restore();
  }

  function drawTitle(state) {
    ctx.save();
    ctx.fillStyle = 'rgba(8,12,20,0.55)';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 72px system-ui, sans-serif';
    ctx.fillText('AURORA RIDGE GP', VIEW_WIDTH / 2, 150);
    ctx.fillStyle = '#fff';
    ctx.font = '24px system-ui, sans-serif';
    ctx.fillText('A dusk grand prix on the coastal circuit  ·  3 laps  ·  4 cars  ·  first across the line wins', VIEW_WIDTH / 2, 195);
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('PICK YOUR CAR  (click or press 1–4)', VIEW_WIDTH / 2, 260);
    const cardW = 230;
    const cardH = 250;
    const gap = 24;
    const totalW = cardW * 4 + gap * 3;
    const x0 = (VIEW_WIDTH - totalW) / 2;
    state.carChoices = [];
    CARS.forEach((car, i) => {
      const x = x0 + i * (cardW + gap);
      const y = 290;
      const selected = state.selectedCar === i;
      ctx.fillStyle = selected ? 'rgba(255,210,62,0.95)' : 'rgba(16,22,32,0.9)';
      ctx.beginPath();
      ctx.roundRect(x, y, cardW, cardH, 14);
      ctx.fill();
      ctx.strokeStyle = selected ? '#fff' : 'rgba(255,255,255,0.25)';
      ctx.lineWidth = selected ? 4 : 2;
      ctx.stroke();
      // Car seen from above, parked on its card (drawn 2.2x life size).
      ctx.save();
      ctx.translate(x + cardW / 2, y + 78);
      ctx.scale(2.2, 2.2);
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = car.dark;
      ctx.fillRect(-CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 - 1, 6, CAR_WIDTH + 2);
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.moveTo(CAR_LENGTH / 2, 0);
      ctx.lineTo(CAR_LENGTH / 2 - 9, -CAR_WIDTH / 2);
      ctx.lineTo(-CAR_LENGTH / 2 + 3, -CAR_WIDTH / 2);
      ctx.lineTo(-CAR_LENGTH / 2 + 3, CAR_WIDTH / 2);
      ctx.lineTo(CAR_LENGTH / 2 - 9, CAR_WIDTH / 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(20,30,45,0.9)';
      ctx.beginPath();
      ctx.roundRect(-4, -CAR_WIDTH / 2 + 3, 12, CAR_WIDTH - 6, 3);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = selected ? '#111' : '#fff';
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.fillText(car.name, x + cardW / 2, y + 160);
      ctx.font = '16px system-ui, sans-serif';
      ctx.fillStyle = selected ? '#333' : '#bcd0ff';
      ctx.fillText(car.blurb, x + cardW / 2, y + 190);
      ctx.fillText(`Top speed ${Math.round(car.topSpeed * 0.72)} km/h`, x + cardW / 2, y + 216);
      state.carChoices.push({ x, y, w: cardW, h: cardH, index: i });
    });
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('Press SPACE or click START to race', VIEW_WIDTH / 2, 610);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillStyle = '#d7e2ff';
    ctx.fillText('W / ↑ accelerate   ·   S / ↓ brake & reverse   ·   A D / ← → steer   ·   drift by steering hard at speed', VIEW_WIDTH / 2, 648);
    ctx.fillText('Brake early for the hairpin — the grass is slow. Best lap is saved on this machine.', VIEW_WIDTH / 2, 676);
    // START button (clickable).
    ctx.fillStyle = '#2ee6a8';
    ctx.beginPath();
    ctx.roundRect(VIEW_WIDTH / 2 - 110, 700, 220, 56, 12);
    ctx.fill();
    ctx.fillStyle = '#06281c';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('▶  START RACE', VIEW_WIDTH / 2, 737);
    state.startButton = { x: VIEW_WIDTH / 2 - 110, y: 700, w: 220, h: 56 };
    ctx.restore();
  }

  function drawResults(state, raceTime) {
    const order = raceOrder(state.cars);
    ctx.save();
    ctx.fillStyle = 'rgba(8,12,20,0.72)';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    ctx.textAlign = 'center';
    const playerPos = order.indexOf(state.player) + 1;
    ctx.fillStyle = playerPos === 1 ? '#ffd23e' : '#fff';
    ctx.font = 'bold 60px system-ui, sans-serif';
    ctx.fillText(playerPos === 1 ? '🏁 YOU WIN!' : `🏁 ${ordinal(playerPos)} PLACE`, VIEW_WIDTH / 2, 130);
    ctx.fillStyle = '#d7e2ff';
    ctx.font = '22px system-ui, sans-serif';
    ctx.fillText(`Aurora Ridge GP  ·  ${TOTAL_LAPS} laps  ·  total ${formatTime(raceTime * 1000)}`, VIEW_WIDTH / 2, 172);
    const panelW = 640;
    const panelH = 300;
    const px = (VIEW_WIDTH - panelW) / 2;
    const py = 210;
    ctx.fillStyle = 'rgba(16,22,32,0.95)';
    ctx.beginPath();
    ctx.roundRect(px, py, panelW, panelH, 14);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('POS', px + 30, py + 46);
    ctx.fillText('DRIVER', px + 120, py + 46);
    ctx.fillText('BEST LAP', px + 380, py + 46);
    ctx.fillText('TOTAL', px + 520, py + 46);
    order.forEach((car, i) => {
      const y = py + 46 + 52 * (i + 1);
      ctx.fillStyle = car === state.player ? '#ffd23e' : '#fff';
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.fillText(ordinal(i + 1), px + 30, y);
      ctx.fillStyle = car.spec.color;
      ctx.fillRect(px + 116, y - 16, 18, 18);
      ctx.fillStyle = car === state.player ? '#ffd23e' : '#fff';
      ctx.fillText(`${car.spec.name}${car === state.player ? '  (YOU)' : ''}`, px + 144, y);
      ctx.font = '22px system-ui, sans-serif';
      ctx.fillText(formatTime(car.bestLap === null ? null : car.bestLap * 1000), px + 380, y);
      ctx.fillText(formatTime(car.finishTime === null ? null : car.finishTime * 1000), px + 520, y);
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('Press R or click to race again', VIEW_WIDTH / 2, 580);
    state.restartButton = { x: px, y: py, w: panelW, h: panelH };
    ctx.restore();
  }

  function drawPaused() {
    ctx.save();
    ctx.fillStyle = 'rgba(8,12,20,0.6)';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 56px system-ui, sans-serif';
    ctx.fillText('PAUSED', VIEW_WIDTH / 2, VIEW_HEIGHT / 2 - 10);
    ctx.font = '22px system-ui, sans-serif';
    ctx.fillStyle = '#d7e2ff';
    ctx.fillText('Press P or Space to keep racing  ·  R to restart', VIEW_WIDTH / 2, VIEW_HEIGHT / 2 + 36);
    ctx.restore();
  }

  return {
    resize,
    addSkid(marks) {
      if (!marks) return;
      for (const m of marks) {
        skidMarks.push({ ...m, life: 0.9 });
        if (skidMarks.length > 900) skidMarks.splice(0, skidMarks.length - 900);
      }
    },
    addDust(x, y) {
      dust.push({ x, y, life: 0.7, r: 3 + Math.random() * 5 });
      if (dust.length > 120) dust.splice(0, dust.length - 120);
    },
    bump(amount) {
      shake = Math.min(10, shake + amount);
    },
    /** Paint one frame. `state` carries track, cars, player and UI state. */
    draw(state, screen, raceTime, countdown) {
      const scale = canvas.width / VIEW_WIDTH;
      // The camera zooms in 1.25x on the player, so the cars read at a
      // glance; the HUD is drawn in view coordinates, unaffected.
      const zoom = 1.25;
      const vw = VIEW_WIDTH / zoom;
      const vh = VIEW_HEIGHT / zoom;
      ctx.setTransform(scale * zoom, 0, 0, scale * zoom, 0, 0);
      const player = state.player;
      const camX = player.x - vw / 2 + Math.cos(player.angle) * 50;
      const camY = player.y - vh / 2 + Math.sin(player.angle) * 50;
      const view = { x: camX, y: camY, w: vw, h: vh };
      ctx.save();
      if (shake > 0.3) {
        ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
        shake *= 0.85;
      }
      ctx.translate(-camX, -camY);
      drawTrack(state.track, view);
      drawSkids(view);
      // Dust puffs where cars run on grass.
      for (const d of dust) {
        ctx.globalAlpha = d.life * 0.5;
        ctx.fillStyle = '#cbb98f';
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      for (const car of state.cars) drawCar(car);
      ctx.restore();
      // Fade old marks and dust.
      for (let i = skidMarks.length - 1; i >= 0; i -= 1) {
        skidMarks[i].life -= 0.004;
        if (skidMarks[i].life <= 0) skidMarks.splice(i, 1);
      }
      for (let i = dust.length - 1; i >= 0; i -= 1) {
        dust[i].life -= 0.02;
        dust[i].r += 0.4;
        if (dust[i].life <= 0) dust.splice(i, 1);
      }
      // Back to plain view coordinates for the HUD and the screens.
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      drawHud(state, screen, raceTime, countdown);
      if (screen === SCREEN_TITLE) drawTitle(state);
      if (screen === SCREEN_PAUSED) drawPaused();
      if (screen === SCREEN_RESULTS) drawResults(state, raceTime);
      // Off-track warning.
      if (screen === SCREEN_RACE && !player.onTrack) {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffb03e';
        ctx.font = 'bold 26px system-ui, sans-serif';
        ctx.fillText('OFF TRACK — get back on the asphalt!', VIEW_WIDTH / 2, VIEW_HEIGHT - 60);
        ctx.restore();
      }
    },
  };
}
