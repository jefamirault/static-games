// Sudoku rules, solver and puzzle generator: no DOM, so test/sudoku.test.js
// can require() them. In the browser they're on window.Sudoku.
//
// A grid is an array of 81 numbers, row by row, 0 for an empty cell.
//
// Generator: fill an empty grid with a random valid solution (backtracking
// over shuffled digits), then empty cells in random symmetric pairs, keeping
// each removal only if the puzzle still has exactly one solution (a solver
// that stops counting at 2) and still suits the difficulty:
//   easy    ~38 clues, solvable by naked singles alone
//   medium  ~30 clues, solvable by naked + hidden singles, and needs the
//           hidden ones
//   hard    as few clues as uniqueness allows (usually mid-20s), and NOT
//           solvable by singles alone, so it needs harder deductions
// The solver uses bitmasks and picks the cell with the fewest candidates
// first, so a uniqueness check takes well under a millisecond and a whole
// Hard puzzle under 10 ms on a laptop: no Web Worker is needed.
(function (root) {
  const ALL = 0x3fe; // bits 1–9

  // Unit membership, computed once.
  const ROW = [], COL = [], BOX = [], PEERS = [];
  for (let i = 0; i < 81; i++) {
    ROW[i] = Math.floor(i / 9);
    COL[i] = i % 9;
    BOX[i] = Math.floor(ROW[i] / 3) * 3 + Math.floor(COL[i] / 3);
  }
  const UNITS = [];
  for (let u = 0; u < 9; u++) {
    UNITS.push([], [], []);
  }
  for (let i = 0; i < 81; i++) {
    UNITS[ROW[i] * 3].push(i);
    UNITS[COL[i] * 3 + 1].push(i);
    UNITS[BOX[i] * 3 + 2].push(i);
  }
  for (let i = 0; i < 81; i++) {
    PEERS[i] = [];
    for (let j = 0; j < 81; j++) {
      if (j !== i && (ROW[j] === ROW[i] || COL[j] === COL[i] || BOX[j] === BOX[i])) PEERS[i].push(j);
    }
  }

  function bitCount(m) {
    let n = 0;
    while (m) { m &= m - 1; n++; }
    return n;
  }

  // Seeded random in [0, 1) (mulberry32), for repeatable puzzles and tests.
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(list, random) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      const t = list[i]; list[i] = list[j]; list[j] = t;
    }
    return list;
  }

  function parse(s) {
    return s.replace(/\s/g, '').split('').map(function (c) { return c === '.' ? 0 : Number(c); });
  }

  function stringify(grid) {
    return grid.join('');
  }

  // Indices of filled cells that clash with another filled cell in a row,
  // column or box.
  function conflicts(grid) {
    const bad = new Set();
    for (let i = 0; i < 81; i++) {
      const v = grid[i];
      if (!v) continue;
      for (const j of PEERS[i]) if (grid[j] === v) { bad.add(i); break; }
    }
    return bad;
  }

  // Backtracking search. Calls onSolution(grid) for each solution found and
  // stops once it returns true (or the search is exhausted). Returns false
  // straight away if the givens already clash.
  function search(grid, onSolution) {
    const g = grid.slice();
    const rows = Array(9).fill(0), cols = Array(9).fill(0), boxes = Array(9).fill(0);
    const empty = [];
    for (let i = 0; i < 81; i++) {
      const v = g[i];
      if (!v) { empty.push(i); continue; }
      const bit = 1 << v;
      if ((rows[ROW[i]] | cols[COL[i]] | boxes[BOX[i]]) & bit) return;
      rows[ROW[i]] |= bit; cols[COL[i]] |= bit; boxes[BOX[i]] |= bit;
    }
    let stop = false;
    (function step(depth) {
      if (depth === empty.length) { stop = onSolution(g.slice()) === true; return; }
      // The empty cell with the fewest candidates goes next.
      let bestK = -1, bestMask = 0, bestN = 10;
      for (let k = depth; k < empty.length; k++) {
        const i = empty[k];
        const m = ALL & ~(rows[ROW[i]] | cols[COL[i]] | boxes[BOX[i]]);
        const n = bitCount(m);
        if (n < bestN) { bestN = n; bestK = k; bestMask = m; if (n <= 1) break; }
      }
      if (bestN === 0) return;
      const t = empty[depth]; empty[depth] = empty[bestK]; empty[bestK] = t;
      const i = empty[depth];
      for (let v = 1; v <= 9 && !stop; v++) {
        const bit = 1 << v;
        if (!(bestMask & bit)) continue;
        g[i] = v;
        rows[ROW[i]] |= bit; cols[COL[i]] |= bit; boxes[BOX[i]] |= bit;
        step(depth + 1);
        rows[ROW[i]] &= ~bit; cols[COL[i]] &= ~bit; boxes[BOX[i]] &= ~bit;
        g[i] = 0;
      }
      empty[depth] = t; empty[bestK] = i;
    })(0);
  }

  // Number of solutions, counting no further than `limit` (default 2: enough
  // to tell "none", "unique" and "several" apart).
  function countSolutions(grid, limit) {
    limit = limit || 2;
    let n = 0;
    search(grid, function () { n++; return n >= limit; });
    return n;
  }

  // The first solution found, or null.
  function solve(grid) {
    let found = null;
    search(grid, function (g) { found = g; return true; });
    return found;
  }

  // Solve with logic alone: naked singles (a cell with one candidate) and,
  // if `hidden`, hidden singles (a digit with one place in a row, column or
  // box). Returns the grid as far as that gets; it's solved if no 0 is left.
  function solveWithSingles(grid, hidden) {
    const g = grid.slice();
    const cand = function (i) {
      let m = ALL;
      for (const j of PEERS[i]) if (g[j]) m &= ~(1 << g[j]);
      return m;
    };
    let progress = true;
    while (progress) {
      progress = false;
      for (let i = 0; i < 81; i++) {
        if (g[i]) continue;
        const m = cand(i);
        if (m === 0) return g; // contradiction: stuck
        if (bitCount(m) === 1) { g[i] = 31 - Math.clz32(m); progress = true; }
      }
      if (progress || !hidden) continue;
      for (const unit of UNITS) {
        for (let v = 1; v <= 9; v++) {
          let spot = -1, count = 0;
          for (const i of unit) {
            if (g[i] === v) { count = -1; break; }
            if (!g[i] && (cand(i) & (1 << v))) { spot = i; count++; }
          }
          if (count === 1) { g[spot] = v; progress = true; }
        }
      }
    }
    return g;
  }

  function isSolved(grid) {
    return grid.every(function (v) { return v > 0; }) && conflicts(grid).size === 0;
  }

  // A random complete grid.
  function fullGrid(random) {
    const g = Array(81).fill(0);
    (function fill(i) {
      if (i === 81) return true;
      const used = new Set(PEERS[i].map(function (j) { return g[j]; }));
      const digits = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], random);
      for (const v of digits) {
        if (used.has(v)) continue;
        g[i] = v;
        if (fill(i + 1)) return true;
      }
      g[i] = 0;
      return false;
    })(0);
    return g;
  }

  const LEVELS = {
    easy: { target: 38, fits: function (p) { return isSolved(solveWithSingles(p, false)); } },
    medium: { target: 30, fits: function (p) { return isSolved(solveWithSingles(p, true)); } },
    hard: { target: 17, fits: function (p) { return countSolutions(p) === 1; } }
  };

  function carve(solution, level, random) {
    const spec = LEVELS[level];
    const puzzle = solution.slice();
    let clues = 81;
    const order = [];
    for (let i = 0; i <= 40; i++) order.push(i);
    shuffle(order, random);
    for (const i of order) {
      if (clues <= spec.target) break;
      const pair = i === 40 ? [40] : [i, 80 - i];
      const saved = pair.map(function (k) { return puzzle[k]; });
      pair.forEach(function (k) { puzzle[k] = 0; });
      if (spec.fits(puzzle)) clues -= pair.length;
      else pair.forEach(function (k, n) { puzzle[k] = saved[n]; });
    }
    return puzzle;
  }

  // How hard a puzzle (with a unique solution) is to solve by hand.
  function grade(puzzle) {
    if (isSolved(solveWithSingles(puzzle, false))) return 'easy';
    if (isSolved(solveWithSingles(puzzle, true))) return 'medium';
    return 'hard';
  }

  // A new puzzle: { puzzle, solution, level }, both grids as arrays.
  // `random` is injectable for the tests; it defaults to Math.random.
  // Medium and hard retry a few times for a puzzle that actually needs the
  // harder technique, then settle for the last one tried.
  function generate(level, random) {
    random = random || Math.random;
    if (!LEVELS[level]) level = 'medium';
    let best = null;
    for (let tries = 0; tries < 30; tries++) {
      const solution = fullGrid(random);
      const puzzle = carve(solution, level, random);
      best = { puzzle: puzzle, solution: solution, level: level };
      if (grade(puzzle) === level) break;
    }
    return best;
  }

  const api = { ROW: ROW, COL: COL, BOX: BOX, PEERS: PEERS, UNITS: UNITS,
                rng: rng, parse: parse, stringify: stringify, conflicts: conflicts,
                countSolutions: countSolutions, solve: solve, solveWithSingles: solveWithSingles,
                isSolved: isSolved, fullGrid: fullGrid, grade: grade, generate: generate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Sudoku = api;
})(this);
