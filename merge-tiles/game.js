// Merge Tiles rules: no DOM, so the tests in test/ can load them with
// require(). In the browser they're on window.MergeTiles.
//
// A game is { cells, score, nextId }. `cells` is an array of SIZE × SIZE
// slots, row by row (index = row * SIZE + col), each null or a tile
// { id, value }. Tiles keep their id while they slide, so the page can
// animate each one from its old slot to its new one. Functions never change
// the game they're given; they return a new one (undo keeps the old one).
(function (root) {
  const SIZE = 4;
  const TARGET = 2048;
  const DIRS = ['left', 'right', 'up', 'down'];

  // A small seeded generator (mulberry32) for repeatable games and tests.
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

  // The slots of line k (a row for left/right, a column for up/down),
  // ordered from the edge the tiles slide toward.
  function line(dir, k) {
    const out = [];
    for (let j = 0; j < SIZE; j++) {
      if (dir === 'left') out.push(k * SIZE + j);
      else if (dir === 'right') out.push(k * SIZE + (SIZE - 1 - j));
      else if (dir === 'up') out.push(j * SIZE + k);
      else out.push((SIZE - 1 - j) * SIZE + k);
    }
    return out;
  }

  // A game from a list of 16 numbers (0 = empty). Handy for tests and for
  // restoring a saved game.
  function fromValues(values, score) {
    let id = 1;
    const cells = values.map(function (v) { return v ? { id: id++, value: v } : null; });
    return { cells: cells, score: score || 0, nextId: id };
  }

  function values(game) {
    return game.cells.map(function (t) { return t ? t.value : 0; });
  }

  // Slide every line toward `dir`. Within a line, tiles are taken from the
  // edge outward; two equal neighbours merge into one tile of twice the
  // value, and a tile made by a merge can't merge again in the same move
  // (so [2,2,2,2] → [4,4,0,0] and [4,4,8,0] → [8,8,0,0], never 16).
  // Returns { game, moved, gained, slides: [{ id, from, to }], merges:
  // [{ id, value, at, from: [idA, idB] }] }. When nothing moves, `game` is
  // the same object.
  function move(game, dir) {
    if (DIRS.indexOf(dir) < 0) throw new Error('Unknown direction: ' + dir);
    const cells = Array(SIZE * SIZE).fill(null);
    const slides = [];
    const merges = [];
    let nextId = game.nextId;
    let gained = 0;
    let moved = false;
    for (let k = 0; k < SIZE; k++) {
      const slots = line(dir, k);
      const tiles = [];
      slots.forEach(function (s) { if (game.cells[s]) tiles.push({ tile: game.cells[s], from: s }); });
      let p = 0;
      for (let i = 0; i < tiles.length; i++) {
        const a = tiles[i];
        const b = tiles[i + 1];
        const to = slots[p++];
        if (b && b.tile.value === a.tile.value) {
          const merged = { id: nextId++, value: a.tile.value * 2 };
          cells[to] = merged;
          slides.push({ id: a.tile.id, from: a.from, to: to }, { id: b.tile.id, from: b.from, to: to });
          merges.push({ id: merged.id, value: merged.value, at: to, from: [a.tile.id, b.tile.id] });
          gained += merged.value;
          moved = true;
          i++;
        } else {
          cells[to] = a.tile;
          slides.push({ id: a.tile.id, from: a.from, to: to });
          if (a.from !== to) moved = true;
        }
      }
    }
    if (!moved) return { game: game, moved: false, gained: 0, slides: [], merges: [] };
    return {
      game: { cells: cells, score: game.score + gained, nextId: nextId },
      moved: true, gained: gained, slides: slides, merges: merges
    };
  }

  // A new tile in a random empty slot: a 2 nine times in ten, else a 4.
  // Returns { game, tile, at }, or { game } unchanged when the board is full.
  function spawn(game, random) {
    random = random || Math.random;
    const empty = [];
    game.cells.forEach(function (t, i) { if (!t) empty.push(i); });
    if (!empty.length) return { game: game, tile: null, at: -1 };
    const at = empty[Math.floor(random() * empty.length)];
    const tile = { id: game.nextId, value: random() < 0.9 ? 2 : 4 };
    const cells = game.cells.slice();
    cells[at] = tile;
    return { game: { cells: cells, score: game.score, nextId: game.nextId + 1 }, tile: tile, at: at };
  }

  // An empty board with two starting tiles.
  function newGame(random) {
    let game = { cells: Array(SIZE * SIZE).fill(null), score: 0, nextId: 1 };
    game = spawn(game, random).game;
    return spawn(game, random).game;
  }

  // True while some move would change the board.
  function canMove(game) {
    const c = game.cells;
    for (let i = 0; i < c.length; i++) {
      if (!c[i]) return true;
      const col = i % SIZE;
      if (col < SIZE - 1 && c[i + 1] && c[i + 1].value === c[i].value) return true;
      if (i + SIZE < c.length && c[i + SIZE] && c[i + SIZE].value === c[i].value) return true;
    }
    return false;
  }

  function maxTile(game) {
    return game.cells.reduce(function (m, t) { return t && t.value > m ? t.value : m; }, 0);
  }

  function hasWon(game) { return maxTile(game) >= TARGET; }

  const api = { SIZE: SIZE, TARGET: TARGET, DIRS: DIRS, seeded: seeded, line: line, fromValues: fromValues,
                values: values, move: move, spawn: spawn, newGame: newGame, canMove: canMove,
                maxTile: maxTile, hasWon: hasWon };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MergeTiles = api;
})(this);
