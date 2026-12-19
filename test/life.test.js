// Run with: node --test test/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../life/game.js');

const W = 20, H = 12;
const at = (cells, w, x, y) => cells[y * w + x];
const live = (cells, w) => {
  const out = [];
  cells.forEach((v, i) => { if (v) out.push([i % w, Math.floor(i / w)]); });
  return out;
};
const shift = (list, dx, dy, w, h) => list.map(([x, y]) => [(x + dx + w) % w, (y + dy + h) % h])
  .sort((a, b) => a[1] - b[1] || a[0] - b[0]);
const sorted = (list) => list.slice().sort((a, b) => a[1] - b[1] || a[0] - b[0]);

test('a block is still life', () => {
  for (const wrap of [false, true]) {
    const c = L.place(L.create(W, H), W, H, ['OO', 'OO'], 5, 5, wrap);
    assert.deepEqual(L.step(c, W, H, wrap), c);
  }
});

test('a blinker oscillates with period 2', () => {
  for (const wrap of [false, true]) {
    const a = L.place(L.create(W, H), W, H, ['OOO'], 10, 6, wrap);
    const b = L.step(a, W, H, wrap);
    assert.notDeepEqual(b, a);
    assert.deepEqual(sorted(live(b, W)), [[10, 5], [10, 6], [10, 7]], 'vertical after one step');
    assert.deepEqual(L.step(b, W, H, wrap), a);
  }
});

test('a glider moves one cell diagonally every 4 generations', () => {
  for (const wrap of [false, true]) {
    let c = L.place(L.create(W, H), W, H, L.PATTERNS.glider.rows, 5, 4, wrap);
    const start = live(c, W);
    for (let k = 1; k <= 3; k++) {
      for (let g = 0; g < 4; g++) c = L.step(c, W, H, wrap);
      assert.deepEqual(sorted(live(c, W)), shift(start, k, k, W, H), `wrap=${wrap}, after ${4 * k}`);
    }
  }
});

test('with wrap, a glider crosses the edge and comes back intact', () => {
  let c = L.place(L.create(W, H), W, H, L.PATTERNS.glider.rows, 17, 9, true);
  const start = live(c, W);
  // 4 × lcm-ish steps: after 4·n generations it has moved n cells; after
  // 4·W·H/gcd it returns home. 4 · 60 = 240 (lcm(20, 12) = 60).
  for (let g = 0; g < 240; g++) c = L.step(c, W, H, true);
  assert.equal(L.population(c), 5);
  assert.deepEqual(sorted(live(c, W)), sorted(start));
  // Part-way across the corner it is split over the edges but still 5 cells.
  c = L.place(L.create(W, H), W, H, L.PATTERNS.glider.rows, 17, 9, true);
  for (let g = 0; g < 12; g++) c = L.step(c, W, H, true);
  assert.deepEqual(sorted(live(c, W)), shift(start, 3, 3, W, H));
});

test('without wrap, a glider hitting the corner breaks up into a block', () => {
  let c = L.place(L.create(W, H), W, H, L.PATTERNS.glider.rows, 15, 7, false);
  for (let g = 0; g < 60; g++) c = L.step(c, W, H, false);
  assert.deepEqual(sorted(live(c, W)), [[W - 2, H - 2], [W - 1, H - 2], [W - 2, H - 1], [W - 1, H - 1]]);
});

test('neighbour counts at edges and corners', () => {
  const c = L.create(W, H);
  // Live cells in all four corners.
  for (const [x, y] of [[0, 0], [W - 1, 0], [0, H - 1], [W - 1, H - 1]]) c[y * W + x] = 1;
  assert.equal(L.neighbors(c, W, H, 0, 0, false), 0);
  assert.equal(L.neighbors(c, W, H, 0, 0, true), 3, 'the other three corners touch it on a torus');
  assert.equal(L.neighbors(c, W, H, 0, 5, true), 0);
  c[1 * W + 0] = 1; // (0, 1)
  assert.equal(L.neighbors(c, W, H, W - 1, 0, true), 4, '(0,0) and (0,1) across the side, (W-1,H-1) and (0,H-1) across the top');
  assert.equal(L.neighbors(c, W, H, W - 1, 0, false), 0);
  // step() agrees with neighbors() everywhere, with and without wrap.
  const r = L.randomFill(W, H, 0.4, (() => { let s = 9; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })());
  for (const wrap of [false, true]) {
    const next = L.step(r, W, H, wrap);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const n = L.neighbors(r, W, H, x, y, wrap);
      assert.equal(at(next, W, x, y), n === 3 || (n === 2 && at(r, W, x, y)) ? 1 : 0, `${x},${y} wrap=${wrap}`);
    }
  }
});

test('presets: the gun fires a glider every 30 generations', () => {
  const w = 80, h = 40;
  let c = L.place(L.create(w, h), w, h, L.PATTERNS.gun.rows, 20, 10, false);
  assert.equal(L.population(c), 36);
  for (let g = 0; g < 60; g++) c = L.step(c, w, h, false);
  assert.equal(L.population(c), 46);
  const pulsar = L.place(L.create(w, h), w, h, L.PATTERNS.pulsar.rows, 40, 20, false);
  let p = pulsar;
  for (let g = 0; g < 3; g++) p = L.step(p, w, h, false);
  assert.deepEqual(p, pulsar, 'pulsar has period 3');
  let s = L.place(L.create(w, h), w, h, L.PATTERNS.lwss.rows, 40, 20, false);
  for (let g = 0; g < 4; g++) s = L.step(s, w, h, false);
  assert.equal(L.population(s), 9, 'spaceship keeps its shape');
});

test('place clips at the edges unless wrapping', () => {
  const c = L.place(L.create(W, H), W, H, ['OOO'], 0, 0, false);
  assert.equal(L.population(c), 2);
  assert.equal(L.population(L.place(L.create(W, H), W, H, ['OOO'], 0, 0, true)), 3);
});

test('due: frame pacing keeps full speed when frames come a hair early', () => {
  // 60 steps a second (16.67 ms) on a display whose frames come every
  // 16.60 ms: resetting to `now` would step only every other frame.
  const interval = 1000 / 60;
  let last = 0, steps = 0;
  for (let f = 1; f <= 600; f++) {
    const next = L.due(last, f * 16.6, interval);
    if (next !== null) { last = next; steps++; }
  }
  assert.ok(steps >= 590, `${steps} steps in 600 frames`);
  // Never more than one step owed: after a long pause it steps once, then
  // waits for the next interval.
  const back = L.due(0, 5005, interval);
  assert.ok(back !== null && 5005 - back < interval);
  assert.equal(L.due(back, 5006, interval), null);
  // Slow speeds: 2 a second at 60 fps steps every 30 frames.
  last = 0; steps = 0;
  for (let f = 1; f <= 600; f++) {
    const next = L.due(last, f * (1000 / 60), 500);
    if (next !== null) { last = next; steps++; }
  }
  assert.ok(steps >= 19 && steps <= 20, `${steps}`);
});
