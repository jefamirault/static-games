// Run with: node --test test/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../sudoku/game.js');

// The Wikipedia example (singles only) and a well-known very hard puzzle.
const EASY = '530070000600195000098000060800060003400803001700020006060000280000419005000080079';
const EASY_SOL = '534678912672195348198342567859761423426853791713924856961537284287419635345286179';
const HARD = '800000000003600000070090200050007000000045700000100030001000068008500010090000400';
const HARD_SOL = '812753649943682175675491283154237896369845721287169534521974368438526917796318452';

test('solver solves known puzzles, including a very hard one', () => {
  assert.equal(S.solve(S.parse(EASY)).join(''), EASY_SOL);
  assert.equal(S.solve(S.parse(HARD)).join(''), HARD_SOL);
  assert.equal(S.countSolutions(S.parse(HARD)), 1);
});

test('countSolutions: none, unique and several', () => {
  assert.equal(S.countSolutions(Array(81).fill(0)), 2, 'an empty grid has many');
  const clash = S.parse(EASY);
  clash[2] = 5; // a second 5 in row 1
  assert.equal(S.countSolutions(clash), 0);
  assert.equal(S.solve(clash), null);
  // A puzzle with only a few clues is far from unique.
  assert.equal(S.countSolutions(S.parse(EASY.slice(0, 18) + '0'.repeat(63))), 2);
});

test('conflicts and isSolved', () => {
  const g = S.parse(EASY_SOL);
  assert.equal(S.conflicts(g).size, 0);
  assert.ok(S.isSolved(g));
  g[0] = g[1]; // duplicate in row, also clashes in its column/box
  assert.ok(S.conflicts(g).has(0) && S.conflicts(g).has(1));
  assert.ok(!S.isSolved(g));
  const blank = S.parse(EASY_SOL);
  blank[40] = 0;
  assert.equal(S.conflicts(blank).size, 0);
  assert.ok(!S.isSolved(blank));
});

test('singles solving and grading', () => {
  assert.ok(S.isSolved(S.solveWithSingles(S.parse(EASY), false)));
  assert.equal(S.grade(S.parse(EASY)), 'easy');
  assert.equal(S.grade(S.parse(HARD)), 'hard');
  // Logic never writes a wrong digit.
  const partial = S.solveWithSingles(S.parse(HARD), true);
  partial.forEach((v, i) => { if (v) assert.equal(v, Number(HARD_SOL[i])); });
});

test('fullGrid makes valid complete grids', () => {
  for (let seed = 1; seed <= 20; seed++) assert.ok(S.isSolved(S.fullGrid(S.rng(seed))));
});

test('generated puzzles have exactly one solution, match it, and suit the level', () => {
  for (const level of ['easy', 'medium', 'hard']) {
    for (let seed = 1; seed <= 25; seed++) {
      const g = S.generate(level, S.rng(seed * 7919 + level.length));
      assert.equal(g.level, level);
      assert.ok(S.isSolved(g.solution));
      assert.equal(S.countSolutions(g.puzzle), 1, `${level} seed ${seed}`);
      assert.deepEqual(S.solve(g.puzzle), g.solution);
      g.puzzle.forEach((v, i) => { if (v) assert.equal(v, g.solution[i]); });
      // Clues are removed in symmetric pairs.
      g.puzzle.forEach((v, i) => assert.equal(!!v, !!g.puzzle[80 - i]));
      assert.equal(S.grade(g.puzzle), level, `${level} seed ${seed} graded ${S.grade(g.puzzle)}`);
      const clues = g.puzzle.filter(Boolean).length;
      if (level === 'easy') assert.ok(clues >= 36, `${clues}`);
      if (level === 'hard') assert.ok(clues <= 34, `${clues}`);
    }
  }
});

test('the same seed gives the same puzzle', () => {
  assert.deepEqual(S.generate('hard', S.rng(42)), S.generate('hard', S.rng(42)));
});

test('generation is fast, even on hard', () => {
  const t = performance.now();
  for (let seed = 1; seed <= 10; seed++) S.generate('hard', S.rng(seed));
  const each = (performance.now() - t) / 10;
  assert.ok(each < 200, `${each.toFixed(1)} ms per hard puzzle`);
});
