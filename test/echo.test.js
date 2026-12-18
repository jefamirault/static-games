// Run with: node --test test/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../echo/game.js');

// A seeded random (mulberry32) so sequences are repeatable.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Echo the whole current sequence correctly.
function echoAll(game, random) {
  let r;
  for (const pad of game.sequence) {
    r = E.press(game, pad, random);
    game = r.game;
  }
  return r;
}

test('a new game shows one step, and presses are ignored while showing', () => {
  const random = rng(1);
  const g = E.start(false, random);
  assert.equal(g.phase, 'show');
  assert.equal(g.sequence.length, 1);
  assert.ok(g.sequence[0] >= 0 && g.sequence[0] < 4);
  assert.equal(E.press(g, g.sequence[0]).result, 'ignored');
  assert.equal(E.press(E.create(), 0).result, 'ignored');
  assert.equal(E.score(E.create()), 0);
});

test('each correct round adds exactly one step and keeps the old ones', () => {
  const random = rng(7);
  let g = E.start(false, random);
  for (let round = 1; round <= 20; round++) {
    const before = g.sequence.slice();
    g = E.shown(g);
    assert.equal(g.phase, 'input');
    // Every step but the last is 'ok'; the last completes the round.
    for (let k = 0; k < before.length; k++) {
      const r = E.press(g, before[k], random);
      assert.equal(r.result, k < before.length - 1 ? 'ok' : 'round');
      g = r.game;
    }
    assert.equal(g.phase, 'show');
    assert.equal(g.sequence.length, before.length + 1);
    assert.deepEqual(g.sequence.slice(0, -1), before);
    assert.equal(E.score(g), round);
  }
});

test('the same seed gives the same sequence; all four pads come up', () => {
  const play = (seed) => {
    const random = rng(seed);
    let g = E.start(false, random);
    for (let i = 0; i < 30; i++) g = echoAll(E.shown(g), random).game;
    return g.sequence;
  };
  assert.deepEqual(play(3), play(3));
  assert.notDeepEqual(play(3), play(4));
  assert.deepEqual([...new Set(play(3))].sort(), [0, 1, 2, 3]);
});

test('a mistake in normal mode replays the same sequence', () => {
  const random = rng(11);
  let g = E.start(false, random);
  g = echoAll(E.shown(g), random).game;
  g = E.shown(g);
  const seq = g.sequence.slice();
  g = E.press(g, seq[0]).game;
  const r = E.press(g, (seq[1] + 1) % 4);
  assert.equal(r.result, 'retry');
  assert.equal(r.game.phase, 'show');
  assert.equal(r.game.step, 0);
  assert.equal(r.game.mistakes, 1);
  assert.deepEqual(r.game.sequence, seq);
  assert.equal(E.score(r.game), 1);
  // And the replay can still be completed.
  assert.equal(echoAll(E.shown(r.game), random).result, 'round');
});

test('a mistake in strict mode ends the game, and the score stands', () => {
  const random = rng(5);
  let g = E.start(true, random);
  for (let i = 0; i < 3; i++) g = echoAll(E.shown(g), random).game;
  g = E.shown(g);
  const r = E.press(g, (g.sequence[0] + 1) % 4);
  assert.equal(r.result, 'over');
  assert.equal(r.game.phase, 'over');
  assert.equal(E.score(r.game), 3);
  assert.equal(E.press(r.game, 0).result, 'ignored');
});

test('bad pad numbers are ignored', () => {
  const g = E.shown(E.start(false, rng(2)));
  for (const p of [-1, 4, 1.5, NaN, undefined, '1']) assert.equal(E.press(g, p).result, 'ignored', String(p));
});

test('timing speeds up gently and never below the floor', () => {
  let prev = Infinity;
  for (let n = 1; n <= 40; n++) {
    const t = E.timing(n);
    assert.ok(t.on <= prev);
    assert.ok(t.on >= 260 && t.gap >= 110);
    prev = t.on;
  }
  assert.equal(E.timing(1).on, 560);
  assert.equal(E.timing(100).on, 260);
});
