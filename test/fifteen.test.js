// Run with: node --test test/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../fifteen/puzzle.js');

function seeded(seed) {
  return function () {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const parse = (s) => s.trim().split(/\s+/).map(Number);

// Every position reachable from solved, by breadth-first search over
// single-tile slides (3×3 has 9!/2 = 181440 of them).
function reachable(n) {
  const start = P.solved(n).join(',');
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length) {
    const tiles = queue.pop().split(',').map(Number);
    for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
      const i = P.arrowTarget(tiles, n, key);
      if (i < 0) continue;
      const k = P.slide(tiles, n, i).tiles.join(',');
      if (!seen.has(k)) { seen.add(k); queue.push(k); }
    }
  }
  return seen;
}

test('solved positions', () => {
  assert.deepEqual(P.solved(3), [1, 2, 3, 4, 5, 6, 7, 8, 0]);
  assert.ok(P.isSolved(P.solved(4)));
  assert.ok(!P.isSolved(parse('1 2 3 4 5 6 7 0 8')));
  assert.ok(!P.isSolved(parse('0 1 2 3 4 5 6 7 8')));
});

test('isSolvable on known 4×4 positions', () => {
  assert.ok(P.isSolvable(P.solved(4), 4));
  // The classic unsolvable one: 14 and 15 swapped.
  assert.ok(!P.isSolvable(parse('1 2 3 4 5 6 7 8 9 10 11 12 13 15 14 0'), 4));
  // One slide away from solved: solvable.
  assert.ok(P.isSolvable(parse('1 2 3 4 5 6 7 8 9 10 11 12 13 14 0 15'), 4));
  assert.ok(P.isSolvable(parse('1 2 3 4 5 6 7 8 9 10 11 0 13 14 15 12'), 4));
  // Gap moved up a row without any slide: parity flips, unsolvable.
  assert.ok(!P.isSolvable(parse('1 2 3 4 5 6 7 8 9 10 11 0 12 13 14 15'), 4));
  // Fully reversed with the gap first: 105 inversions + row 4 = 109, odd.
  assert.ok(P.isSolvable(parse('0 15 14 13 12 11 10 9 8 7 6 5 4 3 2 1'), 4));
  // Same tiles with the gap last: 105 + 1 = 106, even.
  assert.ok(!P.isSolvable(parse('15 14 13 12 11 10 9 8 7 6 5 4 3 2 1 0'), 4));
});

test('isSolvable agrees with an exhaustive search on 3×3', () => {
  const seen = reachable(3);
  assert.equal(seen.size, 181440);
  // Check a spread of permutations, solvable and not, against the search.
  const random = seeded(9);
  let yes = 0, no = 0;
  for (let k = 0; k < 3000; k++) {
    const tiles = P.solved(3);
    for (let i = tiles.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
    }
    const expected = seen.has(tiles.join(','));
    assert.equal(P.isSolvable(tiles, 3), expected, tiles.join(' '));
    expected ? yes++ : no++;
  }
  assert.ok(yes > 1000 && no > 1000);
  assert.ok(!P.isSolvable(parse('1 2 3 4 5 6 8 7 0'), 3));
});

test('random slides from solved always stay solvable (4×4)', () => {
  const random = seeded(1);
  let tiles = P.solved(4);
  for (let k = 0; k < 5000; k++) {
    tiles = P.slide(tiles, 4, Math.floor(random() * 16)).tiles;
    assert.ok(P.isSolvable(tiles, 4));
  }
});

test('shuffles are always solvable, never solved, and use every tile once', () => {
  const random = seeded(2);
  const seen3 = reachable(3);
  for (const n of [3, 4]) {
    for (let k = 0; k < 2000; k++) {
      const tiles = P.shuffle(n, random);
      assert.ok(P.isSolvable(tiles, n));
      assert.ok(!P.isSolved(tiles));
      assert.deepEqual([...tiles].sort((a, b) => a - b), [...P.solved(n)].sort((a, b) => a - b));
      if (n === 3) assert.ok(seen3.has(tiles.join(',')));
    }
  }
});

test('makeSolvable fixes unsolvable positions wherever the gap is', () => {
  const cases = [
    ['0 1 2 3 4 5 6 8 7', 3], ['1 0 2 3 4 5 6 8 7', 3], ['2 1 0 3 4 5 6 7 8', 3],
    ['1 2 3 4 5 6 7 8 9 10 11 12 13 15 14 0', 4],
    ['0 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15', 4],
    ['1 0 2 3 4 5 6 7 8 9 10 11 12 13 14 15', 4]
  ];
  for (const [s, n] of cases) {
    const tiles = parse(s);
    assert.ok(!P.isSolvable(tiles, n), `fixture ${s} is unsolvable`);
    const fixed = P.makeSolvable(tiles, n);
    assert.ok(P.isSolvable(fixed, n), s);
    assert.equal(fixed.indexOf(0), tiles.indexOf(0), 'the gap stays put');
    assert.equal(fixed.filter((v, i) => v !== tiles[i]).length, 2, 'one swap');
  }
  const ok = P.solved(4);
  assert.equal(P.makeSolvable(ok, 4), ok);
});

test('slide moves one tile, or a whole line in the gap’s row or column', () => {
  const start = parse('1 2 3 4 5 6 7 8 0');
  // Next to the gap.
  assert.deepEqual(P.slide(start, 3, 7), { tiles: parse('1 2 3 4 5 6 7 0 8'), moved: 1 });
  // Two away in the same row: both slide.
  assert.deepEqual(P.slide(start, 3, 6), { tiles: parse('1 2 3 4 5 6 0 7 8'), moved: 2 });
  // Same column, two away.
  assert.deepEqual(P.slide(start, 3, 2), { tiles: parse('1 2 0 4 5 3 7 8 6'), moved: 2 });
  // Not in line, or the gap itself: nothing moves.
  assert.equal(P.slide(start, 3, 0).moved, 0);
  assert.equal(P.slide(start, 3, 8).moved, 0);
  assert.equal(P.slide(start, 3, 4).moved, 0);
});

test('arrow keys move the tile on the far side of the gap', () => {
  const mid = parse('1 2 3 4 0 5 6 7 8');
  assert.equal(P.arrowTarget(mid, 3, 'ArrowLeft'), 5);
  assert.equal(P.arrowTarget(mid, 3, 'ArrowRight'), 3);
  assert.equal(P.arrowTarget(mid, 3, 'ArrowUp'), 7);
  assert.equal(P.arrowTarget(mid, 3, 'ArrowDown'), 1);
  const corner = P.solved(3);
  assert.equal(P.arrowTarget(corner, 3, 'ArrowLeft'), -1);
  assert.equal(P.arrowTarget(corner, 3, 'ArrowUp'), -1);
  assert.equal(P.arrowTarget(corner, 3, 'ArrowRight'), 7);
  assert.equal(P.arrowTarget(corner, 3, 'ArrowDown'), 5);
});
