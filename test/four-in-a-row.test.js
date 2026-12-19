// Run with: node --test test/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../four-in-a-row/board.js');

// A board from 6 strings of 7 characters, top row first: X, O or '.'.
const parse = (rows) => rows.join('').split('').map((c) => (c === '.' ? null : c));
const at = (r, c) => r * 7 + c;

// A small seeded PRNG (mulberry32), so the batch games replay exactly.
function seeded(seed) {
  return function () {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('there are 69 lines of four', () => {
  assert.equal(F.WINDOWS.length, 69);
});

test('result finds every line in every direction, including at the edges', () => {
  for (const w of F.WINDOWS) {
    const b = F.emptyBoard();
    w.forEach((i) => { b[i] = 'O'; });
    const r = F.result(b);
    assert.equal(r.winner, 'O');
    assert.deepEqual([...r.line].sort((a, b) => a - b), [...w].sort((a, b) => a - b));
  }
});

test('winAt sees lines in all four directions through the last disc', () => {
  const cases = {
    horizontal: [at(5, 3), at(5, 4), at(5, 5), at(5, 6)],
    vertical: [at(2, 0), at(3, 0), at(4, 0), at(5, 0)],
    diagonal: [at(2, 0), at(3, 1), at(4, 2), at(5, 3)],
    antidiagonal: [at(5, 3), at(4, 4), at(3, 5), at(2, 6)]
  };
  for (const [name, line] of Object.entries(cases)) {
    for (const last of line) {
      const b = F.emptyBoard();
      line.forEach((i) => { b[i] = 'X'; });
      const sorted = (a) => [...a].sort((x, y) => x - y);
      assert.deepEqual(sorted(F.winAt(b, last)), sorted(line), `${name} through ${last}`);
    }
  }
  // Three in a row is not a win, nor are four broken by the opponent.
  const b = parse(['.......', '.......', '.......', '.......', '.......', 'XXX.XXX']);
  assert.equal(F.winAt(b, at(5, 2)), null);
  assert.equal(F.result(b), null);
  b[at(5, 3)] = 'O';
  assert.equal(F.result(b), null);
  // Five in a row is one line of five.
  b[at(5, 3)] = 'X';
  assert.equal(F.winAt(b, at(5, 3)).length, 7);
});

test('a full board without a line is a draw; with one it is a win', () => {
  const draw = parse([
    'XXOOXXO',
    'OOXXOOX',
    'XXOOXXO',
    'OOXXOOX',
    'XXOOXXO',
    'OOXXOOX'
  ]);
  assert.deepEqual(F.result(draw), { winner: null, draw: true });
  draw[at(0, 2)] = 'X';
  draw[at(0, 3)] = 'X'; // row 0 now XXXXXXO
  assert.equal(F.result(draw).winner, 'X');
});

test('discs land in the lowest empty cell; a full column refuses them', () => {
  const b = F.emptyBoard();
  for (let k = 0; k < 6; k++) {
    assert.equal(F.landingRow(b, 2), 5 - k);
    assert.equal(F.drop(b, 2, k % 2 ? 'O' : 'X'), at(5 - k, 2));
  }
  assert.equal(F.landingRow(b, 2), -1);
  const before = b.slice();
  assert.equal(F.drop(b, 2, 'X'), -1);
  assert.deepEqual(b, before);
  assert.deepEqual(F.legalMoves(b), [0, 1, 3, 4, 5, 6]);
  assert.equal(F.landingRow(b, 7), -1);
  assert.equal(F.landingRow(b, -1), -1);
});

test('the computer never picks a full column', () => {
  const b = parse([
    'X.O.X.O',
    'O.X.O.X',
    'X.O.X.O',
    'O.X.O.X',
    'X.O.X.O',
    'O.X.O.X'
  ]);
  for (const level of ['easy', 'medium', 'hard']) {
    for (let k = 0; k < 10; k++) {
      assert.ok([1, 3, 5].includes(F.computerMove(b, 'X', level, seeded(k))), level);
    }
  }
});

test('computerMove returns -1 once the game is over', () => {
  const b = parse(['.......', '.......', '.......', '.......', '.......', 'XXXXOOO']);
  assert.equal(F.computerMove(b, 'O', 'hard'), -1);
});

// Positions where `player` can win at once in `col`; each level must take it
// (even when it also faces a threat: winning beats blocking).
const WINS = [
  { player: 'O', col: 3, rows: ['.......', '.......', '.......', '.......', 'XXX....', 'OOO.XX.'] },
  { player: 'X', col: 0, rows: ['.......', '.......', '.......', 'X......', 'X......', 'XOO.O..'] },
  { player: 'X', col: 3, rows: ['.......', '.......', '.......', '..XO...', '.XOX...', 'XOOO...'] },
  { player: 'O', col: 6, rows: ['.......', '.......', '...O...', '...XOX.', '...XXO.', 'X..OXX.'] }
];

test('every level takes an immediate win', () => {
  for (const { player, col, rows } of WINS) {
    const b = parse(rows);
    const w = b.slice();
    assert.ok(F.winAt(w, F.drop(w, col, player)), `fixture wins at ${col}`);
    for (const level of ['easy', 'medium', 'hard']) {
      for (let k = 0; k < 5; k++) {
        assert.equal(F.computerMove(b, player, level, seeded(k)), col, `${level} ${rows.join('/')}`);
      }
    }
  }
});

// Positions where the opponent threatens to win in `col` and `player` can't
// win first: every level must block.
const BLOCKS = [
  { player: 'O', col: 3, rows: ['.......', '.......', '.......', '.......', '.......', 'XXX.OO.'] },
  { player: 'X', col: 5, rows: ['.......', '.......', '.....O.', '.....O.', '.....O.', '.XX..X.'] },
  { player: 'O', col: 0, rows: ['.......', '.......', '...X...', '..XO...', '.XOO...', '.OXXO..'] },
  { player: 'X', col: 6, rows: ['.......', '.......', '...O...', '...XO..', '...XXO.', 'X..OXX.'] }
];

test('every level blocks an immediate loss', () => {
  for (const { player, col, rows } of BLOCKS) {
    const b = parse(rows);
    assert.equal(F.winningMove(b.slice(), player), -1, 'fixture has no win for the mover');
    assert.equal(F.winningMove(b.slice(), F.other(player)), col, 'fixture threatens at col');
    for (const level of ['easy', 'medium', 'hard']) {
      for (let k = 0; k < 5; k++) {
        assert.equal(F.computerMove(b, player, level, seeded(k)), col, `${level} ${rows.join('/')}`);
      }
    }
  }
});

test('hard does not set up a win for the opponent', () => {
  // X threatens to win in column 3 on row 4 (the 2nd row up): if O plays
  // column 3 now, X drops on top of it and wins. O must not play there.
  const b = parse(['.......', '.......', '.......', '.......', 'XXX....', 'OOX.O.O']);
  assert.equal(F.winningMove(b.slice(), 'O'), -1);
  assert.equal(F.winningMove(b.slice(), 'X'), -1);
  for (let k = 0; k < 5; k++) assert.notEqual(F.computerMove(b, 'O', 'hard', seeded(k)), 3);
  for (let k = 0; k < 5; k++) assert.notEqual(F.computerMove(b, 'O', 'medium', seeded(k)), 3);
});

function playGame(levels, first, random) {
  const b = F.emptyBoard();
  let p = first;
  for (;;) {
    const r = F.result(b);
    if (r) return r.winner;
    const col = F.computerMove(b, p, levels[p], random);
    assert.notEqual(F.drop(b, col, p), -1, 'computer chose a legal column');
    p = F.other(p);
  }
}

test('hard beats easy over a batch of seeded games, moving first or second', () => {
  const tally = { X: 0, O: 0, null: 0 };
  for (let g = 0; g < 12; g++) {
    tally[playGame({ X: 'hard', O: 'easy' }, g % 2 ? 'X' : 'O', seeded(100 + g))]++;
  }
  assert.ok(tally.X >= 11, JSON.stringify(tally));
});

test('hard beats medium more often than not', () => {
  const tally = { X: 0, O: 0, null: 0 };
  for (let g = 0; g < 8; g++) {
    tally[playGame({ X: 'hard', O: 'medium' }, g % 2 ? 'X' : 'O', seeded(200 + g))]++;
  }
  assert.ok(tally.X > tally.O, JSON.stringify(tally));
});

test('a hard move takes well under 300 ms', () => {
  const random = seeded(7);
  const b = F.emptyBoard();
  let p = 'X';
  let worst = 0;
  while (!F.result(b)) {
    const t = Date.now();
    const col = F.computerMove(b, p, 'hard', random);
    worst = Math.max(worst, Date.now() - t);
    F.drop(b, col, p);
    p = F.other(p);
  }
  assert.ok(worst < 300, `worst move took ${worst} ms`);
});
