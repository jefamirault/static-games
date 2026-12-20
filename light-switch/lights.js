// Light Switch rules and solver: no DOM, so the tests in test/ can load them
// with require(). In the browser they're on window.LightSwitch.
//
// A board is an array of n*n cells, 1 (lit) or 0 (dark), row by row.
// Pressing a cell flips it and its up/down/left/right neighbours.
//
// Solving: pressing a cell twice undoes it and order doesn't matter, so a
// solution is just a set of cells. Each cell's final state is its start
// state plus (mod 2) the presses on it and its neighbours, which makes
// "all dark" a system of n*n linear equations over GF(2). Gaussian
// elimination gives one solution; on 5×5 the system has rank 23, so 2 free
// variables give 4 solutions, and we return the one with fewest presses.
(function (root) {
  // Presses that make a puzzle, and the fewest presses that must solve it.
  // Random presses often partly cancel (5×5 has 4 solutions per board), so
  // 15 presses alone gave Hard about the same fewest-press count as Medium
  // (average 10.2 vs 9.6). Each level redraws until its minimum is met:
  // that keeps Medium as it was (97% already pass) and makes every Hard
  // puzzle need 13 to 15 presses (about 1 draw in 7 passes).
  const LEVELS = { easy: 5, medium: 10, hard: 15 };
  const MIN_PAR = { easy: 5, medium: 8, hard: 13 };

  function neighbours(i, n) {
    const r = Math.floor(i / n);
    const c = i % n;
    const out = [i];
    if (r > 0) out.push(i - n);
    if (r < n - 1) out.push(i + n);
    if (c > 0) out.push(i - 1);
    if (c < n - 1) out.push(i + 1);
    return out;
  }

  // A new board with cell i pressed.
  function press(board, i, n) {
    const next = board.slice();
    neighbours(i, n).forEach(function (k) { next[k] ^= 1; });
    return next;
  }

  function isDark(board) {
    return board.every(function (v) { return !v; });
  }

  function pressAll(board, cells, n) {
    return cells.reduce(function (b, i) { return press(b, i, n); }, board);
  }

  // A puzzle made by pressing `count` different cells of a dark board, so it
  // is always solvable (pressing the same cells again undoes it). Some sets
  // of presses cancel out to a dark board; those are drawn again.
  function generate(n, count, random) {
    random = random || Math.random;
    if (!(count >= 1)) throw new RangeError('generate needs at least one press');
    count = Math.min(count, n * n);
    for (;;) {
      const cells = [];
      for (let i = 0; i < n * n; i++) cells.push(i);
      for (let i = 0; i < count; i++) {
        const j = i + Math.floor(random() * (cells.length - i));
        const t = cells[i]; cells[i] = cells[j]; cells[j] = t;
      }
      const presses = cells.slice(0, count);
      const board = pressAll(Array(n * n).fill(0), presses, n);
      if (!isDark(board)) return { board: board, presses: presses };
    }
  }

  // A puzzle for a level: generate() with the level's presses, drawn again
  // until its fewest-press solution is at least the level's minimum.
  // { board, presses, par }.
  function puzzle(n, level, random) {
    random = random || Math.random;
    for (;;) {
      const p = generate(n, LEVELS[level], random);
      const par = solve(p.board, n).length;
      if (par >= MIN_PAR[level]) return { board: p.board, presses: p.presses, par: par };
    }
  }

  // The fewest cells to press to make `board` dark, in cell order, or null
  // if it can't be done.
  function solve(board, n) {
    const size = n * n;
    // Row i of the augmented matrix: which presses flip cell i, then the
    // cell's state. Pressing j flips i exactly when i is j's neighbour (or j).
    const rows = [];
    for (let i = 0; i < size; i++) {
      const row = Array(size + 1).fill(0);
      neighbours(i, n).forEach(function (j) { row[j] = 1; });
      row[size] = board[i] ? 1 : 0;
      rows.push(row);
    }
    const pivotCol = [];
    let r = 0;
    for (let c = 0; c < size && r < size; c++) {
      let p = r;
      while (p < size && !rows[p][c]) p++;
      if (p === size) continue;
      const t = rows[r]; rows[r] = rows[p]; rows[p] = t;
      for (let k = 0; k < size; k++) {
        if (k !== r && rows[k][c]) {
          for (let x = c; x <= size; x++) rows[k][x] ^= rows[r][x];
        }
      }
      pivotCol.push(c);
      r++;
    }
    // A zero row with a 1 on the right: no solution.
    for (let k = r; k < size; k++) if (rows[k][size]) return null;

    const isPivot = Array(size).fill(false);
    pivotCol.forEach(function (c) { isPivot[c] = true; });
    const free = [];
    for (let c = 0; c < size; c++) if (!isPivot[c]) free.push(c);

    // Each choice of the free variables gives one solution (the matrix is in
    // reduced form, so each pivot variable is its row's right side plus the
    // free variables in that row). Try them all and keep the smallest.
    let best = null;
    for (let mask = 0; mask < (1 << free.length); mask++) {
      const x = Array(size).fill(0);
      free.forEach(function (c, k) { x[c] = (mask >> k) & 1; });
      pivotCol.forEach(function (c, k) {
        let v = rows[k][size];
        free.forEach(function (f) { if (rows[k][f]) v ^= x[f]; });
        x[c] = v;
      });
      const cells = [];
      x.forEach(function (v, i) { if (v) cells.push(i); });
      if (!best || cells.length < best.length) best = cells;
    }
    return best;
  }

  const api = { LEVELS: LEVELS, MIN_PAR: MIN_PAR, puzzle: puzzle, neighbours: neighbours, press: press, pressAll: pressAll,
                isDark: isDark, generate: generate, solve: solve };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LightSwitch = api;
})(this);
