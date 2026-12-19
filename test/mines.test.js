// Run with: node --test test/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../mines/game.js');

// A started game from a picture: '*' a mine, '.' safe. Counts are computed.
function board(rows) {
  const lines = rows.map((r) => r.replace(/\s/g, ''));
  const mines = lines.join('').split('').filter((c) => c === '*').length;
  const g = M.create({ cols: lines[0].length, rows: lines.length, mines: Math.max(mines, 1) });
  g.mines = mines;
  lines.join('').split('').forEach((c, i) => { g.cells[i].mine = c === '*'; });
  g.cells.forEach((c, i) => { c.count = M.neighbours(g, i).filter((n) => g.cells[n].mine).length; });
  g.started = true;
  return g;
}

test('levels have the standard sizes and mine counts', () => {
  assert.deepEqual([M.LEVELS.beginner.cols, M.LEVELS.beginner.rows, M.LEVELS.beginner.mines], [9, 9, 10]);
  assert.deepEqual([M.LEVELS.intermediate.cols, M.LEVELS.intermediate.rows, M.LEVELS.intermediate.mines], [16, 16, 40]);
  assert.deepEqual([M.LEVELS.expert.cols, M.LEVELS.expert.rows, M.LEVELS.expert.mines], [30, 16, 99]);
});

test('the first click is safe and opens an area, over many seeds and every level', () => {
  for (const level of Object.keys(M.LEVELS)) {
    for (let seed = 1; seed <= 300; seed++) {
      const random = M.seeded(seed);
      const g = M.create(level);
      const first = Math.floor(random() * g.cells.length);
      const opened = M.reveal(g, first, random);
      assert.equal(g.cells.filter((c) => c.mine).length, g.mines, 'exact mine count');
      assert.ok(!g.over || g.won, `${level} seed ${seed}: first click lost`);
      assert.equal(g.cells[first].count, 0, 'first cell is a zero');
      for (const n of M.neighbours(g, first)) assert.equal(g.cells[n].mine, false);
      assert.ok(opened.length > 1, 'opens an area');
    }
  }
});

test('clicking a flagged square before the first open places no mines (review #1)', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const random = M.seeded(seed);
    const g = M.create('beginner');
    M.toggleFlag(g, 40);
    assert.deepEqual(M.reveal(g, 40, random), []);
    assert.equal(g.started, false, 'still waiting for the first real open');
    assert.ok(g.cells.every((c) => !c.mine));
    // The real first open, anywhere else, is still safe and opens an area.
    const opened = M.reveal(g, 1, random);
    assert.equal(g.over, false, `seed ${seed}`);
    assert.ok(opened.length > 1);
    assert.equal(g.cells[1].count, 0);
  }
});

test('the first click in a corner is safe too', () => {
  for (let seed = 1; seed <= 100; seed++) {
    const g = M.create('expert');
    M.reveal(g, g.cells.length - 1, M.seeded(seed));
    assert.equal(g.over, false);
  }
});

test('counts are the number of neighbouring mines', () => {
  const g = board([
    '*..',
    '...',
    '..*'
  ]);
  assert.deepEqual(g.cells.map((c) => (c.mine ? '*' : c.count)).join(''), '*10121' + '01*');
});

test('neighbours stay on the board', () => {
  const g = M.create('beginner');
  assert.equal(M.neighbours(g, 0).length, 3);
  assert.equal(M.neighbours(g, 4).length, 5);
  assert.equal(M.neighbours(g, 40).length, 8);
  assert.deepEqual(M.neighbours(g, 8).sort((a, b) => a - b), [7, 16, 17]);
});

test('flood fill opens zeros and their numbered border, not past it', () => {
  const g = board([
    '.....',
    '.....',
    '...**',
    '...*.'
  ]);
  const opened = M.reveal(g, 0);
  const open = g.cells.map((c) => (c.open ? 'o' : '-')).join('');
  assert.equal(open, 'ooooo' + 'ooooo' + 'ooo--' + 'ooo--');
  assert.equal(opened.length, 16);
  assert.equal(g.opened, 16);
  assert.ok(!g.over);
});

test('flood fill of a huge empty board does not overflow the stack', () => {
  const g = M.create({ cols: 400, rows: 400, mines: 1 });
  g.cells[g.cells.length - 1].mine = true;
  g.cells.forEach((c, i) => { c.count = M.neighbours(g, i).filter((n) => g.cells[n].mine).length; });
  g.started = true;
  M.reveal(g, 0);
  assert.ok(g.won, 'opening everything else wins');
});

test('flags block reveals and flood fill; flags toggle and count', () => {
  const g = board([
    '....',
    '....',
    '...*'
  ]);
  assert.equal(M.toggleFlag(g, 1), true);
  assert.equal(g.flags, 1);
  assert.deepEqual(M.reveal(g, 1), [], 'a flagged cell does not open');
  M.reveal(g, 0);
  assert.equal(g.cells[1].open, false, 'flood fill stops at a flag');
  assert.equal(M.toggleFlag(g, 0), false, 'open cells cannot be flagged');
  M.toggleFlag(g, 1);
  assert.equal(g.flags, 0);
});

test('revealing a mine loses', () => {
  const g = board(['*..', '...']);
  M.reveal(g, 0);
  assert.ok(g.over && !g.won);
  assert.equal(g.exploded, 0);
  assert.deepEqual(M.reveal(g, 2), [], 'nothing opens after the game ends');
  assert.equal(M.toggleFlag(g, 2), false);
});

test('winning: every safe cell open; remaining mines get flagged', () => {
  const g = board(['*.', '..']);
  M.reveal(g, 1); M.reveal(g, 2);
  assert.ok(!g.over);
  M.reveal(g, 3);
  assert.ok(g.over && g.won);
  assert.equal(g.cells[0].flag, true);
  assert.equal(g.flags, 1);
});

test('chording opens the other neighbours when the flags match', () => {
  const g = board([
    '*..',
    '...',
    '...'
  ]);
  // Opening cell 4 (centre, count 1) alone doesn't flood.
  M.reveal(g, 4);
  assert.equal(g.opened, 1);
  assert.deepEqual(M.chord(g, 4), [], 'no flags yet: nothing happens');
  M.toggleFlag(g, 0);
  const opened = M.chord(g, 4);
  assert.ok(opened.length >= 7);
  assert.ok(g.won);
});

test('chording with a wrong flag loses', () => {
  const g = board([
    '*..',
    '...',
    '...'
  ]);
  M.reveal(g, 4);
  M.toggleFlag(g, 2); // wrong: the mine is at 0
  M.chord(g, 4);
  assert.ok(g.over && !g.won);
  assert.equal(g.exploded, 0);
});

test('a chord that hits two mines keeps exploded on the first (review #7)', () => {
  const g = board([
    '*.*',
    '...',
    '...'
  ]);
  M.reveal(g, 1); // a 2
  M.toggleFlag(g, 3);
  M.toggleFlag(g, 4); // two wrong flags: the 2 looks satisfied
  M.chord(g, 1);
  assert.ok(g.over && !g.won);
  assert.equal(g.exploded, 0, 'the first mine in neighbour order');
  assert.equal(g.cells[2].open, false, 'nothing opens after the first mine');
});

test('chording a zero or a closed cell does nothing; act picks reveal or chord', () => {
  const g = board(['*..', '...', '...']);
  assert.deepEqual(M.chord(g, 8), [], 'closed');
  M.act(g, 4);
  assert.equal(g.cells[4].open, true);
  M.toggleFlag(g, 0);
  M.act(g, 4);
  assert.ok(g.won);
});

test('seeded boards repeat', () => {
  const a = M.create('intermediate');
  const b = M.create('intermediate');
  M.reveal(a, 100, M.seeded(5));
  M.reveal(b, 100, M.seeded(5));
  assert.deepEqual(a.cells.map((c) => c.mine), b.cells.map((c) => c.mine));
});
