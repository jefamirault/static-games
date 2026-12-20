// Run with: node --test test/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../code-breaker/code.js');

function seeded(seed) {
  return function () {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const code = (s) => s.split('').map(Number);
const fb = (secret, guess) => { const r = C.score(code(secret), code(guess)); return [r.exact, r.partial]; };

test('score: no repeats', () => {
  assert.deepEqual(fb('0123', '0123'), [4, 0]);
  assert.deepEqual(fb('0123', '3210'), [0, 4]);
  assert.deepEqual(fb('0123', '4545'), [0, 0]);
  assert.deepEqual(fb('0123', '0132'), [2, 2]);
  assert.deepEqual(fb('0123', '1045'), [0, 2]);
});

test('score: repeated colors are matched once each', () => {
  // A guess repeating a color the secret has once: one match, not two.
  assert.deepEqual(fb('0123', '0000'), [1, 0]);
  assert.deepEqual(fb('0123', '1111'), [1, 0]);
  assert.deepEqual(fb('0123', '4400'), [0, 1]);
  // The exact match uses up the secret's only 0, so no partial for the other 0.
  assert.deepEqual(fb('0123', '0400'), [1, 0]);
  // Secret repeats a color the guess has once.
  assert.deepEqual(fb('0011', '0234'), [1, 0]);
  assert.deepEqual(fb('0011', '2340'), [0, 1]);
  assert.deepEqual(fb('0011', '1100'), [0, 4]);
  assert.deepEqual(fb('0011', '0101'), [2, 2]);
  // Both repeat: overlaps of each color, minus the exact ones.
  assert.deepEqual(fb('1122', '2211'), [0, 4]);
  assert.deepEqual(fb('1122', '1212'), [2, 2]);
  assert.deepEqual(fb('1122', '1112'), [3, 0]);
  assert.deepEqual(fb('1112', '2111'), [2, 2]);
  assert.deepEqual(fb('5555', '5550'), [3, 0]);
  assert.deepEqual(fb('5005', '0550'), [0, 4]);
  // Five pegs.
  assert.deepEqual(fb('01234', '43210'), [1, 4]);
  assert.deepEqual(fb('77001', '07710'), [1, 4]);
});

test('score is symmetric in secret and guess', () => {
  const random = seeded(3);
  for (let k = 0; k < 500; k++) {
    const a = C.makeSecret(4, 6, true, random);
    const b = C.makeSecret(4, 6, true, random);
    assert.deepEqual(C.score(a, b), C.score(b, a));
    const r = C.score(a, b);
    assert.ok(r.exact >= 0 && r.partial >= 0 && r.exact + r.partial <= 4);
  }
});

test('score refuses codes of different lengths', () => {
  assert.throws(() => C.score([0, 1, 2, 3], [0, 1, 2]));
});

test('makeSecret: right length and range, distinct colors without repeats', () => {
  const random = seeded(11);
  for (const v of Object.values(C.VARIANTS)) {
    for (const repeats of [true, false]) {
      for (let k = 0; k < 300; k++) {
        const s = C.makeSecret(v.pegs, v.colors, repeats, random);
        assert.equal(s.length, v.pegs);
        assert.ok(s.every((c) => Number.isInteger(c) && c >= 0 && c < v.colors), String(s));
        if (!repeats) assert.equal(new Set(s).size, v.pegs, String(s));
      }
    }
  }
});

test('makeSecret: every color shows up in every position, and repeats do happen', () => {
  const random = seeded(5);
  const seen = Array.from({ length: 4 }, () => new Set());
  let withRepeat = 0;
  for (let k = 0; k < 2000; k++) {
    const s = C.makeSecret(4, 6, true, random);
    s.forEach((c, i) => seen[i].add(c));
    if (new Set(s).size < 4) withRepeat++;
  }
  seen.forEach((set) => assert.equal(set.size, 6));
  // P(some repeat) = 1 - 6*5*4*3/6^4 ≈ 0.72.
  assert.ok(withRepeat > 1200 && withRepeat < 1700, String(withRepeat));
});

test('makeSecret without repeats needs enough colors', () => {
  assert.throws(() => C.makeSecret(5, 4, false));
  assert.deepEqual(C.makeSecret(3, 3, false, () => 0).sort(), [0, 1, 2]);
});

test('isWin only when every peg is exact', () => {
  assert.equal(C.isWin({ exact: 4, partial: 0 }, 4), true);
  assert.equal(C.isWin({ exact: 4, partial: 0 }, 5), false);
  assert.equal(C.isWin({ exact: 2, partial: 2 }, 4), false);
});
