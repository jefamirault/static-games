// Mines rules and board generation: no DOM, so the tests in test/ can load
// them with require(). In the browser they're on window.Mines.
//
// A game is a plain object the functions below change in place:
//   { cols, rows, mines, cells: [{ mine, count, open, flag }, …] (row by
//     row, index = row * cols + col), started, over, won, exploded, opened,
//     flags }
// Mines are placed on the first reveal, never in the 3×3 block around it,
// so the first click is always safe and always opens an area.
(function (root) {
  const LEVELS = {
    beginner: { cols: 9, rows: 9, mines: 10, label: 'Beginner' },
    intermediate: { cols: 16, rows: 16, mines: 40, label: 'Intermediate' },
    expert: { cols: 30, rows: 16, mines: 99, label: 'Expert' }
  };

  // A small seeded generator (mulberry32) for repeatable boards and tests.
  function seeded(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function create(level) {
    const l = typeof level === 'string' ? LEVELS[level] : level;
    if (!l || l.mines >= l.cols * l.rows) throw new Error('Bad level');
    const cells = [];
    for (let i = 0; i < l.cols * l.rows; i++) cells.push({ mine: false, count: 0, open: false, flag: false });
    return { cols: l.cols, rows: l.rows, mines: l.mines, cells: cells, started: false,
             over: false, won: false, exploded: -1, opened: 0, flags: 0 };
  }

  // The up-to-8 cells around i.
  function neighbours(game, i) {
    const x = i % game.cols;
    const y = Math.floor(i / game.cols);
    const out = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < game.cols && ny < game.rows) out.push(ny * game.cols + nx);
      }
    }
    return out;
  }

  // Put the mines anywhere but `safe` and its neighbours (a partial
  // Fisher–Yates shuffle of the allowed cells), then count. If a custom
  // level is too dense to keep the whole 3×3 clear, only `safe` is kept.
  function placeMines(game, safe, random) {
    random = random || Math.random;
    const keep = new Set([safe].concat(neighbours(game, safe)));
    let pool = [];
    for (let i = 0; i < game.cells.length; i++) if (!keep.has(i)) pool.push(i);
    if (pool.length < game.mines) {
      pool = [];
      for (let i = 0; i < game.cells.length; i++) if (i !== safe) pool.push(i);
    }
    for (let k = 0; k < game.mines; k++) {
      const j = k + Math.floor(random() * (pool.length - k));
      const tmp = pool[k]; pool[k] = pool[j]; pool[j] = tmp;
      game.cells[pool[k]].mine = true;
    }
    game.cells.forEach(function (c, i) {
      c.count = neighbours(game, i).filter(function (n) { return game.cells[n].mine; }).length;
    });
    game.started = true;
  }

  function lose(game, i) {
    game.over = true;
    game.exploded = i;
    game.cells[i].open = true;
  }

  function checkWin(game) {
    if (game.over || game.opened !== game.cells.length - game.mines) return;
    game.over = true;
    game.won = true;
    // Every mine is known now: flag the rest for the player.
    game.cells.forEach(function (c) { if (c.mine && !c.flag) { c.flag = true; game.flags++; } });
  }

  // Open cell i. Zeros open their neighbours, using an explicit stack rather
  // than recursion so a big empty area can't overflow the call stack.
  // Returns the indices opened (empty if nothing happened). Opening a mine
  // ends the game.
  function reveal(game, i, random) {
    if (game.over || i < 0 || i >= game.cells.length) return [];
    const cell = game.cells[i];
    // A flagged square isn't opened, so it must not trigger mine placement
    // either: the first real open is the one that has to be safe.
    if (cell.open || cell.flag) return [];
    if (!game.started) placeMines(game, i, random);
    if (cell.mine) { lose(game, i); return [i]; }
    const opened = [];
    const stack = [i];
    while (stack.length) {
      const j = stack.pop();
      const c = game.cells[j];
      if (c.open || c.flag || c.mine) continue;
      c.open = true;
      game.opened++;
      opened.push(j);
      if (c.count === 0) {
        neighbours(game, j).forEach(function (n) { if (!game.cells[n].open) stack.push(n); });
      }
    }
    checkWin(game);
    return opened;
  }

  // Flag or unflag a closed cell. Returns true if it changed.
  function toggleFlag(game, i) {
    if (game.over) return false;
    const c = game.cells[i];
    if (!c || c.open) return false;
    c.flag = !c.flag;
    game.flags += c.flag ? 1 : -1;
    return true;
  }

  // Chord: on an open number with exactly that many flags around it, open
  // every other closed neighbour. A wrong flag means a mine gets opened and
  // the game is lost, as in the genre. Returns the indices opened.
  function chord(game, i) {
    if (game.over) return [];
    const c = game.cells[i];
    if (!c || !c.open || c.count === 0) return [];
    const around = neighbours(game, i);
    const flags = around.filter(function (n) { return game.cells[n].flag; }).length;
    if (flags !== c.count) return [];
    let opened = [];
    for (let k = 0; k < around.length; k++) {
      const n = around[k];
      const nc = game.cells[n];
      if (nc.open || nc.flag) continue;
      // The first mine hit ends it: `exploded` stays on that one.
      if (nc.mine) { lose(game, n); opened.push(n); break; }
      opened = opened.concat(reveal(game, n));
    }
    return opened;
  }

  // What a click does: reveal a closed cell, chord an open one.
  function act(game, i, random) {
    return game.cells[i] && game.cells[i].open ? chord(game, i) : reveal(game, i, random);
  }

  const api = { LEVELS: LEVELS, seeded: seeded, create: create, neighbours: neighbours, placeMines: placeMines,
                reveal: reveal, toggleFlag: toggleFlag, chord: chord, act: act };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Mines = api;
})(this);
