// Run with: node --test test/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../merge-tiles/game.js');

// Slide one row (as the top row of an otherwise empty board) to the left.
function row(values, dir = 'left') {
  const r = M.move(M.fromValues(values.concat(Array(12).fill(0))), dir);
  return { row: M.values(r.game).slice(0, 4), gained: r.gained, moved: r.moved };
}

test('genre merge rules on a single row', () => {
  const cases = [
    [[2, 2, 2, 2], [4, 4, 0, 0], 8],
    [[4, 4, 8, 0], [8, 8, 0, 0], 8], // the new 8 doesn't merge again into 16
    [[2, 0, 2, 4], [4, 4, 0, 0], 4],
    [[2, 2, 4, 4], [4, 8, 0, 0], 12],
    [[2, 2, 2, 0], [4, 2, 0, 0], 4], // the pair nearest the edge merges
    [[0, 0, 0, 2], [2, 0, 0, 0], 0],
    [[8, 4, 2, 2], [8, 4, 4, 0], 4],
    [[4, 0, 0, 4], [8, 0, 0, 0], 8],
    [[2, 4, 8, 16], [2, 4, 8, 16], 0]
  ];
  for (const [input, want, gained] of cases) {
    const r = row(input);
    assert.deepEqual(r.row, want, `${input} → ${r.row}`);
    assert.equal(r.gained, gained, `score for ${input}`);
  }
});

test('moving right merges toward the right edge', () => {
  assert.deepEqual(row([2, 2, 2, 0], 'right').row, [0, 0, 2, 4]);
  assert.deepEqual(row([2, 2, 2, 2], 'right').row, [0, 0, 4, 4]);
  assert.deepEqual(row([4, 4, 8, 0], 'right').row, [0, 0, 8, 8]);
});

test('up and down work on columns', () => {
  const g = M.fromValues([
    2, 0, 0, 0,
    2, 0, 0, 0,
    4, 0, 0, 0,
    4, 0, 0, 2
  ]);
  assert.deepEqual(M.values(M.move(g, 'up').game), [
    4, 0, 0, 2,
    8, 0, 0, 0,
    0, 0, 0, 0,
    0, 0, 0, 0
  ]);
  assert.deepEqual(M.values(M.move(g, 'down').game), [
    0, 0, 0, 0,
    0, 0, 0, 0,
    4, 0, 0, 0,
    8, 0, 0, 2
  ]);
});

test('a move that changes nothing reports no move and returns the same game', () => {
  const g = M.fromValues([2, 4, 8, 16, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const r = M.move(g, 'left');
  assert.equal(r.moved, false);
  assert.equal(r.game, g);
  assert.equal(M.move(g, 'up').moved, false);
  assert.equal(M.move(g, 'down').moved, true);
});

test('score adds the value of every merged tile', () => {
  const g = M.fromValues([2, 2, 4, 4, 8, 8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 100);
  const r = M.move(g, 'left');
  assert.equal(r.gained, 4 + 8 + 16);
  assert.equal(r.game.score, 128);
});

test('move does not change the game it was given (undo relies on it)', () => {
  const g = M.fromValues([2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const before = JSON.stringify(g);
  M.move(g, 'left');
  M.spawn(g, M.seeded(1));
  assert.equal(JSON.stringify(g), before);
});

test('slides and merges track tile ids for the animation', () => {
  const g = M.fromValues([0, 2, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const [a, b] = [g.cells[1].id, g.cells[3].id];
  const r = M.move(g, 'left');
  assert.deepEqual(r.slides, [{ id: a, from: 1, to: 0 }, { id: b, from: 3, to: 0 }]);
  assert.equal(r.merges.length, 1);
  assert.deepEqual(r.merges[0].from, [a, b]);
  assert.equal(r.merges[0].at, 0);
  assert.equal(r.game.cells[0].id, r.merges[0].id);
  assert.ok(r.merges[0].id !== a && r.merges[0].id !== b, 'merged tile gets a new id');
});

test('spawn: an empty slot, 2 with probability 0.9 else 4, seeded and repeatable', () => {
  const g = M.fromValues([2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 8]);
  // random() values drive (slot, value): 0 → first empty slot; 0.95 → a 4.
  const seq = (...xs) => () => xs.shift();
  let s = M.spawn(g, seq(0, 0.5));
  assert.equal(s.at, 1);
  assert.equal(s.tile.value, 2);
  s = M.spawn(g, seq(0.999, 0.95));
  assert.equal(s.at, 14);
  assert.equal(s.tile.value, 4);
  assert.equal(M.spawn(g, M.seeded(9)).at, M.spawn(g, M.seeded(9)).at);

  let fours = 0;
  const random = M.seeded(123);
  for (let k = 0; k < 2000; k++) {
    const r = M.spawn(g, random);
    assert.equal(g.cells[r.at], null);
    if (r.tile.value === 4) fours++;
  }
  assert.ok(fours > 140 && fours < 260, `${fours} fours in 2000`);
});

test('spawn on a full board does nothing', () => {
  const full = M.fromValues([2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2]);
  assert.equal(M.spawn(full, Math.random).game, full);
});

test('a new game has exactly two tiles', () => {
  for (let seed = 1; seed < 30; seed++) {
    const vals = M.values(M.newGame(M.seeded(seed))).filter(Boolean);
    assert.equal(vals.length, 2);
    assert.ok(vals.every((v) => v === 2 || v === 4));
  }
});

test('canMove: empty slots or equal neighbours, else game over', () => {
  assert.equal(M.canMove(M.fromValues([2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2])), false);
  assert.equal(M.canMove(M.fromValues([2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 4])), true, 'pair in a row');
  assert.equal(M.canMove(M.fromValues([2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 2, 4, 2, 4])), true, 'pair in a column');
  assert.equal(M.canMove(M.fromValues([2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 0])), true, 'empty slot');
  // The last two in a row don't wrap around to the next row's first.
  assert.equal(M.canMove(M.fromValues([2, 4, 2, 4, 4, 2, 4, 8, 8, 4, 2, 4, 4, 2, 4, 2])), false);
});

test('win at 2048', () => {
  assert.equal(M.hasWon(M.fromValues([1024, 1024, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])), false);
  const r = M.move(M.fromValues([1024, 1024, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), 'left');
  assert.equal(M.hasWon(r.game), true);
  assert.equal(M.maxTile(r.game), 2048);
});

test('random play keeps the invariants: tile count, sums, unique ids', () => {
  const random = M.seeded(77);
  let g = M.newGame(random);
  for (let k = 0; k < 500 && M.canMove(g); k++) {
    const dir = M.DIRS[Math.floor(random() * 4)];
    const sum = M.values(g).reduce((a, b) => a + b, 0);
    const r = M.move(g, dir);
    assert.equal(M.values(r.game).reduce((a, b) => a + b, 0), sum, 'sliding keeps the total');
    if (!r.moved) continue;
    const ids = r.game.cells.filter(Boolean).map((t) => t.id);
    assert.equal(new Set(ids).size, ids.length);
    g = M.spawn(r.game, random).game;
  }
});
