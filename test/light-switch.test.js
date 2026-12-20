// Run with: node --test test/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../light-switch/lights.js');

function seeded(seed) {
  return function () {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const parse = (s) => s.replace(/\s/g, '').split('').map((c) => (c === '#' ? 1 : 0));
const show = (b, n = 5) => b.map((v, i) => (v ? '#' : '.') + ((i + 1) % n ? '' : ' ')).join('').trim();

test('a press flips the cell and its orthogonal neighbours, clipped at edges', () => {
  const dark = Array(25).fill(0);
  assert.equal(show(L.press(dark, 12, 5)), '..... ..#.. .###. ..#.. .....');
  assert.equal(show(L.press(dark, 0, 5)), '##... #.... ..... ..... .....');
  assert.equal(show(L.press(dark, 24, 5)), '..... ..... ..... ....# ...##');
  assert.equal(show(L.press(dark, 2, 5)), '.###. ..#.. ..... ..... .....');
  // Pressing twice undoes it, and press doesn't change its input.
  assert.deepEqual(L.press(L.press(dark, 7, 5), 7, 5), dark);
  assert.ok(L.isDark(dark));
});

test('generate makes lit boards by pressing distinct cells', () => {
  const random = seeded(1);
  for (const count of Object.values(L.LEVELS)) {
    for (let k = 0; k < 100; k++) {
      const { board, presses } = L.generate(5, count, random);
      assert.equal(presses.length, count);
      assert.equal(new Set(presses).size, count);
      assert.ok(!L.isDark(board));
      assert.deepEqual(L.pressAll(Array(25).fill(0), presses, 5), board);
    }
  }
});

test('the solver solves every generated board, in no more presses than made it', () => {
  const random = seeded(2);
  for (const count of [1, ...Object.values(L.LEVELS), 20, 25]) {
    for (let k = 0; k < 150; k++) {
      const { board, presses } = L.generate(5, count, random);
      const solution = L.solve(board, 5);
      assert.ok(solution, 'solvable');
      assert.ok(L.isDark(L.pressAll(board, solution, 5)), show(board));
      assert.ok(solution.length <= presses.length);
      assert.equal(new Set(solution).size, solution.length);
    }
  }
});

test('the solver finds the minimum: one press undoes one press', () => {
  for (let i = 0; i < 25; i++) {
    assert.deepEqual(L.solve(L.press(Array(25).fill(0), i, 5), 5), [i]);
  }
  assert.deepEqual(L.solve(Array(25).fill(0), 5), []);
});

test('the solver reports unsolvable 5×5 boards', () => {
  // Only 1 board in 4 is solvable on 5×5 (the system has rank 23): a board
  // must have an even number of lit cells on each of the two "quiet"
  // patterns below. A lit corner is odd on the second, the cell next to it
  // on the first. The lone centre is on neither, so it is solvable.
  //   .###.   #.#.#
  //   #.#.#   #.#.#
  //   ##.##   .....
  //   #.#.#   #.#.#
  //   .###.   #.#.#
  assert.equal(L.solve(parse('#.... ..... ..... ..... .....'), 5), null);
  assert.equal(L.solve(parse('.#... ..... ..... ..... .....'), 5), null);
  const centre = L.solve(parse('..... ..... ..#.. ..... .....'), 5);
  assert.ok(centre && L.isDark(L.pressAll(parse('..... ..... ..#.. ..... .....'), centre, 5)));
});

test('the solver works on other sizes', () => {
  const random = seeded(3);
  for (const n of [3, 4, 6, 7]) {
    for (let k = 0; k < 30; k++) {
      const { board } = L.generate(n, n + 2, random);
      const s = L.solve(board, n);
      assert.ok(s && L.isDark(L.pressAll(board, s, n)), `n=${n}`);
    }
  }
});

test('a hint is always one step of a real solution', () => {
  // Following hints one at a time always reaches dark, each step shrinking
  // the remaining solution by one.
  const random = seeded(4);
  for (let k = 0; k < 40; k++) {
    let { board } = L.generate(5, 15, random);
    let left = L.solve(board, 5).length;
    while (!L.isDark(board)) {
      board = L.press(board, L.solve(board, 5)[0], 5);
      assert.equal(L.solve(board, 5).length, left - 1);
      left--;
    }
  }
});

test('puzzle() meets each level\'s minimum, and Hard is clearly harder than Medium', () => {
  const random = seeded(6);
  const avg = {};
  for (const level of Object.keys(L.LEVELS)) {
    let sum = 0;
    for (let k = 0; k < 300; k++) {
      const p = L.puzzle(5, level, random);
      const solution = L.solve(p.board, 5);
      assert.equal(p.par, solution.length);
      assert.ok(p.par >= L.MIN_PAR[level], `${level} par ${p.par}`);
      assert.equal(p.presses.length, L.LEVELS[level]);
      assert.ok(L.isDark(L.pressAll(p.board, solution, 5)));
      sum += p.par;
    }
    avg[level] = sum / 300;
  }
  assert.ok(avg.hard >= avg.medium + 3, JSON.stringify(avg));
  assert.ok(avg.medium > avg.easy, JSON.stringify(avg));
});

test('generate refuses zero presses instead of looping forever', () => {
  assert.throws(() => L.generate(5, 0), RangeError);
  assert.throws(() => L.generate(5, -1), RangeError);
});
