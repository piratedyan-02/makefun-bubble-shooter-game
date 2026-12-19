// Prism Pop — an original bubble-shooter arcade game.
// Aim with the mouse (the dotted line previews one wall bounce), click or
// press Space to fire, C swaps the loaded ball with the next one. Match 3+
// of a colour to pop them; clusters cut off from the ceiling drop for bonus
// points. Every 6 shots the ceiling pushes a new row down — clear the board
// to advance, but if the stack crosses the danger line the run ends.
// Specials: prism balls are wild, bomb balls blast everything within 2 hexes.
import {
  COLS, ROWS, COLORS, PRISM, BOMB, mulberry32, seededBoard,
  neighbors, matchGroup, floatingCells, blastCells, pushRow,
  boardCleared, lowestRow,
} from './board.js';
import { SoundBank } from './audio.js';

const W = 1280, H = 480;
const R = 19;                       // bubble radius
const DX = R * 2, DY = Math.round(R * 1.74);
const BOARD_X = 268, BOARD_Y = 34;  // centre of cell (0,0)
const LEFT_WALL = BOARD_X - R, RIGHT_WALL = BOARD_X + (COLS - 1) * DX + R + R;
const CEILING = BOARD_Y - R;
const DANGER_Y = BOARD_Y + 10 * DY + R;
const SHOOTER = { x: (LEFT_WALL + RIGHT_WALL) / 2, y: H - 38 };
const SHOTS_PER_DROP = 6;

const PALETTE = [
  { name: 'ruby',    core: '#ff5d73', edge: '#a4133c', glyph: '◆' },
  { name: 'amber',   core: '#ffb703', edge: '#9a6206', glyph: '▲' },
  { name: 'jade',    core: '#2ec4b6', edge: '#0b6e63', glyph: '●' },
  { name: 'azure',   core: '#4cc9f0', edge: '#1668a0', glyph: '■' },
  { name: 'violet',  core: '#b388ff', edge: '#5e35b1', glyph: '★' },
];

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const sound = new SoundBank();
const params = new URLSearchParams(location.search);
const shotMode = params.get('shot'); // deterministic screenshot staging

const state = {
  mode: 'title', // title | play | won | lost | paused
  board: seededBoard(20261220, 1),
  level: 1, score: 0, best: 0, combo: 0, shots: 0, popped: 0, dropped: 0,
  angle: -Math.PI / 2.6,
  current: 0, next: 2,
  projectile: null,
  particles: [], fallers: [], floaters: [],
  message: '', messageUntil: 0,
  rand: mulberry32(987654321),
  shake: 0,
};

function cellXY(r, c) {
  return { x: BOARD_X + c * DX + (r % 2 ? R : 0), y: BOARD_Y + r * DY };
}

function randomBall() {
  // Mostly colours present on the board (fair), occasionally a special.
  const roll = state.rand();
  if (roll < 0.045) return BOMB;
  if (roll < 0.10) return PRISM;
  const present = [...new Set(state.board.flat().filter((v) => v >= 0 && v < COLORS))];
  if (present.length && state.rand() < 0.85) return present[Math.floor(state.rand() * present.length)];
  return Math.floor(state.rand() * COLORS);
}

function newGame(level = 1, keepScore = false) {
  state.level = level;
  state.board = seededBoard(20261220 + level * 7919, level);
  if (!keepScore) { state.score = 0; state.popped = 0; state.dropped = 0; }
  state.combo = 0; state.shots = 0; state.projectile = null;
  state.particles = []; state.fallers = []; state.floaters = [];
  state.current = randomBall(); state.next = randomBall();
  state.mode = 'play';
  say(level > 1 ? `Level ${level} — the ceiling is hungrier` : 'Match 3 to pop. Cut clusters loose to drop them!');
}

function say(text, ms = 2600) {
  state.message = text;
  state.messageUntil = performance.now() + ms;
}

function fire() {
  if (state.mode === 'title' || state.mode === 'won' || state.mode === 'lost') { newGame(state.mode === 'won' ? state.level + 1 : 1, state.mode === 'won'); return; }
  if (state.mode !== 'play' || state.projectile) return;
  const speed = 13.5;
  state.projectile = {
    x: SHOOTER.x, y: SHOOTER.y - 26,
    vx: Math.cos(state.angle) * speed, vy: Math.sin(state.angle) * speed,
    value: state.current,
  };
  state.current = state.next;
  state.next = randomBall();
  sound.shoot();
}

function swap() {
  if (state.mode !== 'play' || state.projectile) return;
  [state.current, state.next] = [state.next, state.current];
  sound.swap();
}

function burst(x, y, value, n = 10) {
  const color = value === BOMB ? '#ffd166' : value === PRISM ? '#ffffff' : PALETTE[value].core;
  for (let i = 0; i < n; i++) {
    const a = state.rand() * Math.PI * 2, sp = 1 + state.rand() * 3.4;
    state.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1, life: 34 + state.rand() * 22, color, r: 2 + state.rand() * 3 });
  }
}

function floater(x, y, text, color = '#ffe9a8') {
  state.floaters.push({ x, y, text, color, life: 70 });
}

// Resolve a landed ball: pop matches / blast, drop floaters, score, descend.
function resolveLanding(r, c) {
  const value = state.board[r][c];
  let cleared = [];
  if (value === BOMB) {
    cleared = blastCells(state.board, r, c, 2);
    sound.bomb(); state.shake = 9;
  } else {
    const group = matchGroup(state.board, r, c);
    if (group.length >= 3) cleared = group;
  }
  if (cleared.length) {
    state.combo += 1;
    const mult = 1 + (state.combo - 1) * 0.5;
    for (const [cr, cc] of cleared) {
      const { x, y } = cellXY(cr, cc);
      burst(x, y, state.board[cr][cc]);
      state.board[cr][cc] = -1;
    }
    state.popped += cleared.length;
    const gained = Math.round(cleared.length * 50 * mult);
    state.score += gained;
    const { x, y } = cellXY(r, c);
    floater(x, y - 24, `+${gained}${state.combo > 1 ? `  combo ×${mult}` : ''}`);
    if (value !== BOMB) sound.pop(state.combo);
    // Anything cut off from the ceiling drops — the big-points play.
    const floating = floatingCells(state.board);
    if (floating.length) {
      for (const [fr, fc] of floating) {
        const p = cellXY(fr, fc);
        state.fallers.push({ x: p.x, y: p.y, vy: 1.5, value: state.board[fr][fc] });
        state.board[fr][fc] = -1;
      }
      state.dropped += floating.length;
      const dropGain = floating.length * 100;
      state.score += dropGain;
      floater(SHOOTER.x, 150, `cluster dropped +${dropGain}`, '#9bf6ff');
      sound.drop();
    }
  } else {
    state.combo = 0;
    sound.stick();
  }
  state.shots += 1;
  if (boardCleared(state.board)) {
    const bonus = 500 * state.level + Math.max(0, (SHOTS_PER_DROP - (state.shots % SHOTS_PER_DROP))) * 25;
    state.score += bonus;
    state.best = Math.max(state.best, state.score);
    state.mode = 'won';
    sound.win();
    say(`Board cleared! Bonus +${bonus}. Click for level ${state.level + 1}.`, 6000);
    return;
  }
  if (state.shots % SHOTS_PER_DROP === 0) {
    pushRow(state.board, state.rand);
    sound.descend();
    say('The ceiling pushes down…');
  }
  if (lowestRow(state.board) >= 10) {
    state.best = Math.max(state.best, state.score);
    state.mode = 'lost';
    sound.lose();
    say('The stack crossed the danger line. Click to try again.', 6000);
  }
}

function stepProjectile() {
  const p = state.projectile;
  if (!p) return;
  for (let sub = 0; sub < 3; sub++) {
    p.x += p.vx / 3; p.y += p.vy / 3;
    if (p.x < LEFT_WALL + R) { p.x = LEFT_WALL + R; p.vx = Math.abs(p.vx); sound.bounce(); }
    if (p.x > RIGHT_WALL - R) { p.x = RIGHT_WALL - R; p.vx = -Math.abs(p.vx); sound.bounce(); }
    let hit = p.y <= CEILING + R;
    if (!hit) {
      outer: for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if (state.board[r][c] < 0) continue;
          const { x, y } = cellXY(r, c);
          if ((p.x - x) ** 2 + (p.y - y) ** 2 < (R * 1.82) ** 2) { hit = true; break outer; }
        }
      }
    }
    if (hit) {
      // Snap to the nearest empty cell (preferring one touching the cluster).
      let bestCell = null, bestDist = Infinity;
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if (state.board[r][c] >= 0) continue;
          const { x, y } = cellXY(r, c);
          if (x < LEFT_WALL + R - 1 || x > RIGHT_WALL - R + 1) continue;
          const touches = r === 0 || neighbors(r, c).some(([nr, nc]) => state.board[nr][nc] >= 0);
          if (!touches) continue;
          const d = (p.x - x) ** 2 + (p.y - y) ** 2;
          if (d < bestDist) { bestDist = d; bestCell = [r, c]; }
        }
      }
      state.projectile = null;
      if (bestCell) {
        state.board[bestCell[0]][bestCell[1]] = p.value;
        resolveLanding(bestCell[0], bestCell[1]);
      }
      return;
    }
  }
}

// Dotted aim preview with exactly one wall bounce — the bank-shot read.
function aimPath() {
  const points = [];
  let x = SHOOTER.x, y = SHOOTER.y - 26;
  let vx = Math.cos(state.angle), vy = Math.sin(state.angle);
  let bounces = 0;
  for (let i = 0; i < 460; i++) {
    x += vx * 3; y += vy * 3;
    if (x < LEFT_WALL + R || x > RIGHT_WALL - R) {
      if (bounces >= 1) break;
      bounces++; vx = -vx; x = Math.max(LEFT_WALL + R, Math.min(RIGHT_WALL - R, x));
    }
    if (y <= CEILING + R) break;
    let blocked = false;
    for (let r = 0; r < ROWS && !blocked; r++)
      for (let c = 0; c < COLS; c++) {
        if (state.board[r][c] < 0) continue;
        const cell = cellXY(r, c);
        if ((x - cell.x) ** 2 + (y - cell.y) ** 2 < (R * 1.8) ** 2) { blocked = true; break; }
      }
    if (blocked) break;
    if (i % 4 === 0) points.push({ x, y });
  }
  return points;
}

function drawBubble(x, y, value, radius = R, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const grad = ctx.createRadialGradient(x - radius * 0.35, y - radius * 0.4, radius * 0.15, x, y, radius);
  if (value === PRISM) {
    grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.45, '#ffd6ff');
    grad.addColorStop(0.75, '#9bf6ff'); grad.addColorStop(1, '#7b2ff7');
  } else if (value === BOMB) {
    grad.addColorStop(0, '#6c757d'); grad.addColorStop(0.6, '#343a40'); grad.addColorStop(1, '#101216');
  } else {
    grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.28, PALETTE[value].core);
    grad.addColorStop(1, PALETTE[value].edge);
  }
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  ctx.beginPath(); ctx.arc(x - radius * 0.36, y - radius * 0.42, radius * 0.22, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = value === BOMB ? '#ffd166' : 'rgba(20,16,48,.72)';
  ctx.font = `bold ${Math.round(radius * 0.78)}px Georgia, serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(value === PRISM ? '✦' : value === BOMB ? '✹' : PALETTE[value].glyph, x, y + 1);
  ctx.restore();
}

function panel(x, y, w, h, title) {
  ctx.fillStyle = 'rgba(16,20,48,.82)';
  ctx.strokeStyle = 'rgba(155,246,255,.35)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#9bf6ff';
  ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(title, x + 16, y + 28);
}

function drawScene(now) {
  // Layered backdrop: dusk gradient, aurora ribbons, distant spires, stars.
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#141b4d'); sky.addColorStop(0.55, '#2b2a6e'); sky.addColorStop(1, '#4a1e63');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  const starRand = mulberry32(42);
  ctx.fillStyle = 'rgba(255,255,255,.8)';
  for (let i = 0; i < 130; i++) {
    const sx = starRand() * W, sy = starRand() * H * 0.8;
    ctx.globalAlpha = 0.25 + starRand() * 0.7;
    ctx.fillRect(sx, sy, 1.8, 1.8);
  }
  ctx.globalAlpha = 1;
  for (const [hue, phase] of [['rgba(46,196,182,.16)', 0], ['rgba(179,136,255,.15)', 2.1]]) {
    ctx.fillStyle = hue;
    ctx.beginPath(); ctx.moveTo(0, 92);
    for (let x = 0; x <= W; x += 40) ctx.lineTo(x, 70 + Math.sin(x / 190 + phase + now / 6000) * 26);
    ctx.lineTo(W, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = 'rgba(10,12,36,.55)';
  ctx.beginPath(); ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 80) ctx.lineTo(x, H - 44 - Math.abs(Math.sin(x / 130)) * 66);
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();

  // Board frame + danger line.
  ctx.fillStyle = 'rgba(10,13,38,.62)';
  ctx.strokeStyle = 'rgba(255,233,168,.5)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(LEFT_WALL - 8, CEILING - 8, RIGHT_WALL - LEFT_WALL + 16, H - CEILING - 4, 16);
  ctx.fill(); ctx.stroke();
  ctx.save();
  ctx.strokeStyle = 'rgba(255,93,115,.85)'; ctx.setLineDash([9, 7]); ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(LEFT_WALL, DANGER_Y); ctx.lineTo(RIGHT_WALL, DANGER_Y); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = 'rgba(255,150,165,.9)'; ctx.font = 'italic 12px Georgia, serif'; ctx.textAlign = 'right';
  ctx.fillText('danger line', RIGHT_WALL - 6, DANGER_Y - 6);

  const shakeX = state.shake ? (state.rand() - 0.5) * state.shake : 0;
  const shakeY = state.shake ? (state.rand() - 0.5) * state.shake : 0;
  ctx.save(); ctx.translate(shakeX, shakeY);
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      const v = state.board[r][c];
      if (v >= 0) { const { x, y } = cellXY(r, c); drawBubble(x, y, v); }
    }
  for (const f of state.fallers) drawBubble(f.x, f.y, f.value, R, Math.max(0, 1 - (f.y - 200) / 320));

  // Aim preview + shooter.
  if (state.mode === 'play' && !state.projectile) {
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    for (const p of aimPath()) { ctx.beginPath(); ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.save();
  ctx.translate(SHOOTER.x, SHOOTER.y);
  ctx.rotate(state.angle + Math.PI / 2);
  ctx.fillStyle = '#c9a227';
  ctx.beginPath(); ctx.moveTo(-11, 8); ctx.lineTo(0, -34); ctx.lineTo(11, 8); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#23265e'; ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(SHOOTER.x, SHOOTER.y, 24, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  if (!state.projectile && state.mode === 'play') drawBubble(SHOOTER.x, SHOOTER.y - 26, state.current, R);
  if (state.projectile) drawBubble(state.projectile.x, state.projectile.y, state.projectile.value, R);

  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life / 50);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.font = 'bold 19px Georgia, serif'; ctx.textAlign = 'center';
  for (const f of state.floaters) {
    ctx.globalAlpha = Math.min(1, f.life / 40);
    ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // Left HUD panel.
  panel(18, 18, 218, 444, '✦ PRISM POP');
  ctx.fillStyle = '#f4f1ff'; ctx.textAlign = 'left';
  ctx.font = '15px Georgia, serif';
  const rows = [
    ['Score', state.score.toLocaleString()],
    ['Best', Math.max(state.best, state.score).toLocaleString()],
    ['Level', String(state.level)],
    ['Popped', String(state.popped)],
    ['Dropped', String(state.dropped)],
    ['Combo', state.combo > 1 ? `×${1 + (state.combo - 1) * 0.5}` : '—'],
  ];
  rows.forEach(([k, v], i) => {
    ctx.fillStyle = '#b8bce8'; ctx.fillText(k, 36, 84 + i * 30);
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'right'; ctx.fillText(v, 218, 84 + i * 30); ctx.textAlign = 'left';
  });
  const untilDrop = SHOTS_PER_DROP - (state.shots % SHOTS_PER_DROP);
  ctx.fillStyle = '#b8bce8'; ctx.fillText('Ceiling drops in', 36, 292);
  for (let i = 0; i < SHOTS_PER_DROP; i++) {
    ctx.fillStyle = i < untilDrop ? '#ffb703' : 'rgba(255,255,255,.18)';
    ctx.beginPath(); ctx.arc(48 + i * 30, 316, 9, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#b8bce8'; ctx.fillText('Next ball  (C = swap)', 36, 362);
  drawBubble(66, 398, state.next, R + 3);
  ctx.fillStyle = '#8f94c9'; ctx.font = '13px Georgia, serif';
  ctx.fillText('Mouse aim · click fire', 36, 440);
  ctx.fillText('←/→ aim · Space · P · M', 36, 458);

  // Right legend panel.
  panel(1044, 18, 218, 444, 'HOW IT POPS');
  ctx.font = '14px Georgia, serif'; ctx.fillStyle = '#e8e6ff';
  const lines = [
    'Match 3+ of a colour', 'to pop them. Cut a', 'cluster off from the',
    'ceiling and it drops', 'for 100 pts a ball —', 'the bank-shot play.', '',
    'Risk: every 6 shots', 'the ceiling pushes a', 'new row down. Greedy', 'setups die young.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, 1062, 76 + i * 21));
  drawBubble(1082, 344, PRISM, R);
  ctx.fillText('Prism = wild ball', 1112, 349);
  drawBubble(1082, 392, BOMB, R);
  ctx.fillText('Bomb = blast r2', 1112, 397);
  ctx.fillStyle = '#8f94c9'; ctx.font = '13px Georgia, serif';
  ctx.fillText('Glyphs mark colours', 1062, 436);
  ctx.fillText('for colour-blind play.', 1062, 454);

  if (state.message && now < state.messageUntil && state.mode === 'play') {
    ctx.font = 'italic 17px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10,13,38,.72)';
    const w = ctx.measureText(state.message).width + 36;
    ctx.beginPath(); ctx.roundRect(SHOOTER.x - w / 2, H - 86, w, 30, 15); ctx.fill();
    ctx.fillStyle = '#ffe9a8'; ctx.fillText(state.message, SHOOTER.x, H - 65);
  }

  if (state.mode !== 'play') {
    ctx.fillStyle = 'rgba(8,10,32,.66)'; ctx.fillRect(LEFT_WALL - 8, CEILING - 8, RIGHT_WALL - LEFT_WALL + 16, H - CEILING - 4);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 54px Georgia, serif';
    ctx.fillText(state.mode === 'title' ? 'PRISM POP' : state.mode === 'won' ? 'BOARD CLEARED!' : state.mode === 'lost' ? 'BURIED!' : 'PAUSED', SHOOTER.x, 196);
    ctx.fillStyle = '#f4f1ff'; ctx.font = '19px Georgia, serif';
    const sub = state.mode === 'title'
      ? 'Bank shots, wild prisms and falling clusters.'
      : state.mode === 'won' ? `Score ${state.score.toLocaleString()} — level ${state.level + 1} awaits.`
      : state.mode === 'lost' ? `Score ${state.score.toLocaleString()} · popped ${state.popped} · dropped ${state.dropped}`
      : 'Press P to resume.';
    ctx.fillText(sub, SHOOTER.x, 234);
    if (state.mode !== 'paused') {
      ctx.fillStyle = '#9bf6ff'; ctx.font = 'bold 20px Georgia, serif';
      ctx.fillText(state.mode === 'title' ? '▶  Click to play' : '▶  Click to continue', SHOOTER.x, 282);
    }
  }
}

function tick(now) {
  if (state.mode === 'play') {
    stepProjectile();
    state.particles = state.particles.filter((p) => (p.life -= 1) > 0);
    for (const p of state.particles) { p.x += p.vx; p.y += p.vy; p.vy += 0.12; }
    state.fallers = state.fallers.filter((f) => f.y < H + 30);
    for (const f of state.fallers) { f.y += f.vy; f.vy += 0.45; }
    state.floaters = state.floaters.filter((f) => (f.life -= 1) > 0);
    for (const f of state.floaters) f.y -= 0.7;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - 0.7);
  }
  drawScene(now);
  if (!shotMode) requestAnimationFrame(tick);
}

// --- Input ---------------------------------------------------------------
function aimAt(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const x = (clientX - rect.left) * (W / rect.width);
  const y = (clientY - rect.top) * (H / rect.height);
  let angle = Math.atan2(y - SHOOTER.y, x - SHOOTER.x);
  angle = Math.max(-Math.PI + 0.28, Math.min(-0.28, angle));
  state.angle = angle;
}
canvas.addEventListener('mousemove', (e) => aimAt(e.clientX, e.clientY));
canvas.addEventListener('click', (e) => { sound.ensure(); aimAt(e.clientX, e.clientY); fire(); });
window.addEventListener('keydown', (e) => {
  if (e.code === 'ArrowLeft') state.angle = Math.max(-Math.PI + 0.28, state.angle - 0.045);
  else if (e.code === 'ArrowRight') state.angle = Math.min(-0.28, state.angle + 0.045);
  else if (e.code === 'Space') { e.preventDefault(); sound.ensure(); fire(); }
  else if (e.code === 'KeyC') swap();
  else if (e.code === 'KeyM') { sound.muted = !sound.muted; say(sound.muted ? 'Sound off' : 'Sound on', 1200); }
  else if (e.code === 'KeyP') {
    if (state.mode === 'play') state.mode = 'paused';
    else if (state.mode === 'paused') state.mode = 'play';
  } else if (e.code === 'KeyR') newGame(1);
});

// --- Deterministic screenshot staging (?shot=title|aim|pop|power) -------
function stageShot(name) {
  state.rand = mulberry32(13579);
  if (name === 'title') {
    state.mode = 'title'; state.board = seededBoard(20261220, 1);
    state.current = 0; state.next = 3;
  } else if (name === 'aim') {
    newGame(1); state.score = 1250; state.popped = 21; state.dropped = 6;
    state.current = 2; state.next = PRISM; state.angle = -2.62; // bank off the left wall
    state.message = 'Bank it off the wall — cut the jade cluster loose!';
    state.messageUntil = performance.now() + 999999;
  } else if (name === 'pop') {
    newGame(2); state.score = 3480; state.popped = 47; state.dropped = 14; state.combo = 3;
    state.current = 4; state.next = BOMB; state.angle = -1.15;
    // Mid-pop: bursts + falling cluster + score floater, frozen for the shot.
    for (const [r, c] of [[4, 7], [4, 8], [5, 7], [5, 8], [3, 8]]) {
      if (state.board[r][c] >= 0) { const p = cellXY(r, c); burst(p.x, p.y, state.board[r][c], 14); state.board[r][c] = -1; }
    }
    for (const [r, c] of [[6, 8], [6, 9], [7, 8]]) {
      if (state.board[r][c] >= 0) { const p = cellXY(r, c); state.fallers.push({ x: p.x, y: p.y + 26, vy: 2, value: state.board[r][c] }); state.board[r][c] = -1; }
    }
    floater(SHOOTER.x, 170, '+450  combo ×2');
    floater(SHOOTER.x, 205, 'cluster dropped +300', '#9bf6ff');
    state.message = ''; state.messageUntil = 0;
  } else if (name === 'power') {
    newGame(3); state.score = 6910; state.popped = 83; state.dropped = 29; state.combo = 2;
    state.current = BOMB; state.next = PRISM; state.angle = -1.85;
    state.projectile = { x: SHOOTER.x - 150, y: 300, vx: -6, vy: -11, value: BOMB };
    state.message = 'Bomb loaded — blast radius 2 hexes. Prism next.';
    state.messageUntil = performance.now() + 999999;
  }
  drawScene(performance.now());
}

if (shotMode) stageShot(shotMode);
else requestAnimationFrame(tick);
