// Prism Pop — pure hex-board logic, shared by the browser game and Node tests.
// Offset coordinates: odd rows are shifted half a bubble to the right.
export const COLS = 17;
export const ROWS = 12;
export const COLORS = 5;
// Special balls: 90 = prism (wild, matches any colour), 91 = bomb.
export const PRISM = 90;
export const BOMB = 91;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function emptyBoard() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(-1));
}

// A seeded starting cluster: colour patches (so matches exist to aim at),
// a few prism/bomb specials buried inside, and a ragged lower edge.
export function seededBoard(seed, level = 1) {
  const rand = mulberry32(seed);
  const board = emptyBoard();
  const filledRows = Math.min(5 + level, 8);
  for (let r = 0; r < filledRows; r++) {
    for (let c = 0; c < COLS; c++) {
      if (r > 2 && rand() < 0.10 + r * 0.035) continue; // ragged edge
      // Patchy colours: mostly copy a neighbour, sometimes start a new patch.
      const left = c > 0 ? board[r][c - 1] : -1;
      const above = r > 0 ? board[r - 1][c] : -1;
      const roll = rand();
      if (roll < 0.42 && left >= 0 && left < COLORS) board[r][c] = left;
      else if (roll < 0.72 && above >= 0 && above < COLORS) board[r][c] = above;
      else board[r][c] = Math.floor(rand() * COLORS);
    }
  }
  // Bury specials where a good shot can reach them.
  const spots = [[2, 4], [3, 12], [1, 8], [4, 7]];
  spots.forEach(([r, c], i) => { if (board[r][c] >= 0) board[r][c] = i % 2 ? BOMB : PRISM; });
  return board;
}

export function neighbors(r, c) {
  const odd = r % 2 === 1;
  const deltas = odd
    ? [[0, -1], [0, 1], [-1, 0], [-1, 1], [1, 0], [1, 1]]
    : [[0, -1], [0, 1], [-1, -1], [-1, 0], [1, -1], [1, 0]];
  return deltas
    .map(([dr, dc]) => [r + dr, c + dc])
    .filter(([nr, nc]) => nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS);
}

// Same-colour connected group containing (r,c). A prism in the group counts
// as the shot colour; a prism shot adopts the colour of its largest neighbour group.
export function matchGroup(board, r, c) {
  const start = board[r][c];
  if (start < 0 || start === BOMB) return [];
  let color = start;
  if (start === PRISM) {
    const counts = new Map();
    for (const [nr, nc] of neighbors(r, c)) {
      const v = board[nr][nc];
      if (v >= 0 && v < COLORS) counts.set(v, (counts.get(v) || 0) + 1);
    }
    if (!counts.size) return [[r, c]];
    color = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
  }
  const seen = new Set([r + ',' + c]);
  const stack = [[r, c]];
  const group = [];
  while (stack.length) {
    const [cr, cc] = stack.pop();
    group.push([cr, cc]);
    for (const [nr, nc] of neighbors(cr, cc)) {
      const key = nr + ',' + nc;
      if (seen.has(key)) continue;
      const v = board[nr][nc];
      if (v === color || v === PRISM) { seen.add(key); stack.push([nr, nc]); }
    }
  }
  return group;
}

// Cells no longer anchored to the ceiling (row 0) — these drop for bonus points.
export function floatingCells(board) {
  const anchored = new Set();
  const stack = [];
  for (let c = 0; c < COLS; c++) if (board[0][c] >= 0) { anchored.add('0,' + c); stack.push([0, c]); }
  while (stack.length) {
    const [r, c] = stack.pop();
    for (const [nr, nc] of neighbors(r, c)) {
      const key = nr + ',' + nc;
      if (!anchored.has(key) && board[nr][nc] >= 0) { anchored.add(key); stack.push([nr, nc]); }
    }
  }
  const floating = [];
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      if (board[r][c] >= 0 && !anchored.has(r + ',' + c)) floating.push([r, c]);
  return floating;
}

// Every cell within hex distance `radius` of (r,c), for bomb blasts.
export function blastCells(board, r, c, radius = 2) {
  const dist = new Map([[r + ',' + c, 0]]);
  const queue = [[r, c]];
  const out = [];
  while (queue.length) {
    const [cr, cc] = queue.shift();
    const d = dist.get(cr + ',' + cc);
    if (board[cr][cc] >= 0) out.push([cr, cc]);
    if (d === radius) continue;
    for (const [nr, nc] of neighbors(cr, cc)) {
      const key = nr + ',' + nc;
      if (!dist.has(key)) { dist.set(key, d + 1); queue.push([nr, nc]); }
    }
  }
  return out;
}

// Push a fresh row in at the ceiling; returns false if the stack overflows.
export function pushRow(board, rand) {
  const overflow = board[ROWS - 1].some((v) => v >= 0);
  for (let r = ROWS - 1; r > 0; r--) board[r] = board[r - 1];
  board[0] = Array.from({ length: COLS }, (_, c) => {
    const left = c > 0 ? board[0][c - 1] : -1;
    return left >= 0 && left < COLORS && rand() < 0.45 ? left : Math.floor(rand() * COLORS);
  });
  return !overflow;
}

export function boardCleared(board) {
  return board.every((row) => row.every((v) => v < 0));
}

export function lowestRow(board) {
  for (let r = ROWS - 1; r >= 0; r--) if (board[r].some((v) => v >= 0)) return r;
  return -1;
}
