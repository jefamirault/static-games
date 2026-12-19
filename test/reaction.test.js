// Run with: node --test test/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../reaction/game.js');

// One timed attempt from idle/result: wait, go at `go`, shown at go + 16,
// press at `press`.
function attempt(s, go, press) {
  s = R.next(s, { type: 'press', t: go - 2000, delay: 2000 });
  s = R.next(s, { type: 'go', t: go });
  s = R.next(s, { type: 'shown', t: go + 16 });
  return R.next(s, { type: 'press', t: press });
}

test('random waits are between 1.5 and 5 s', () => {
  const random = R.seeded(1);
  for (let k = 0; k < 1000; k++) {
    const d = R.randomDelay(random);
    assert.ok(d >= 1500 && d < 5000, d);
  }
  assert.equal(R.randomDelay(() => 0), 1500);
  assert.ok(R.randomDelay(() => 0.999999) < 5000);
});

test('a press starts the wait; go turns it green; a press is timed from the shown frame', () => {
  let s = R.initial();
  s = R.next(s, { type: 'press', t: 0, delay: 2500 });
  assert.equal(s.phase, 'waiting');
  assert.equal(s.delay, 2500);
  s = R.next(s, { type: 'go', t: 2500 });
  assert.equal(s.phase, 'go');
  s = R.next(s, { type: 'shown', t: 2516.7 });
  s = R.next(s, { type: 'press', t: 2800 });
  assert.equal(s.phase, 'result');
  assert.equal(s.last, 283);
  assert.deepEqual(s.times, [283]);
});

test('a press stamped between the go frame and the shown frame is timed from go', () => {
  let s = R.next(R.initial(), { type: 'press', t: 0, delay: 2000 });
  s = R.next(s, { type: 'go', t: 2000 });
  s = R.next(s, { type: 'shown', t: 2016 });
  s = R.next(s, { type: 'press', t: 2010 });
  assert.equal(s.last, 10);
});

test('a press before the shown frame arrives is timed from go', () => {
  let s = R.next(R.initial(), { type: 'press', t: 0, delay: 2000 });
  s = R.next(s, { type: 'go', t: 2000 });
  s = R.next(s, { type: 'press', t: 2250 });
  assert.equal(s.last, 250);
});

test('pressing during the wait is too soon and does not count', () => {
  let s = R.next(R.initial(), { type: 'press', t: 0, delay: 3000 });
  s = R.next(s, { type: 'press', t: 1000 });
  assert.equal(s.phase, 'early');
  assert.deepEqual(s.times, []);
  // The scheduled go that fires late is ignored.
  assert.equal(R.next(s, { type: 'go', t: 3000 }).phase, 'early');
  s = R.next(s, { type: 'press', t: 1500, delay: 2000 });
  assert.equal(s.phase, 'waiting');
});

test('five attempts make a round; the next press starts a new one', () => {
  let s = R.initial();
  const want = [250, 300, 220, 400, 275];
  want.forEach((rt, k) => {
    s = attempt(s, 10000 * (k + 1), 10000 * (k + 1) + 16 + rt);
    assert.equal(s.phase, k < 4 ? 'result' : 'done');
  });
  assert.deepEqual(s.times, want);
  s = R.next(s, { type: 'press', t: 99999, delay: 2000 });
  assert.equal(s.phase, 'waiting');
  assert.deepEqual(s.times, [], 'a new round starts empty');
});

test('a too-soon in the middle of a round keeps the earlier times', () => {
  let s = attempt(R.initial(), 5000, 5300);
  s = R.next(s, { type: 'press', t: 6000, delay: 2000 });
  s = R.next(s, { type: 'press', t: 6500 });
  assert.equal(s.phase, 'early');
  assert.equal(s.times.length, 1);
});

test('hiding the tab cancels the attempt but keeps the round', () => {
  let s = attempt(R.initial(), 5000, 5300);
  s = R.next(s, { type: 'press', t: 6000, delay: 2000 });
  s = R.next(s, { type: 'cancel' });
  assert.equal(s.phase, 'idle');
  assert.deepEqual(s.times, [284]);
  const go = R.next(R.next(s, { type: 'press', t: 7000, delay: 2000 }), { type: 'go', t: 9000 });
  assert.equal(R.next(go, { type: 'cancel' }).phase, 'idle');
  assert.equal(R.next(s, { type: 'cancel' }), s, 'cancel when idle changes nothing');
});

test('next never changes the state it is given', () => {
  const s = attempt(R.initial(), 5000, 5300);
  const copy = JSON.stringify(s);
  R.next(s, { type: 'press', t: 9000, delay: 2000 });
  assert.equal(JSON.stringify(s), copy);
});

test('times are never negative', () => {
  let s = R.next(R.initial(), { type: 'press', t: 0, delay: 2000 });
  s = R.next(s, { type: 'go', t: 2000 });
  s = R.next(s, { type: 'press', t: 1999 });
  assert.equal(s.last, 0);
});

test('stats: average, best, worst', () => {
  assert.deepEqual(R.stats([]), { count: 0, average: null, best: null, worst: null });
  assert.deepEqual(R.stats([250, 300, 220, 400, 275]), { count: 5, average: 289, best: 220, worst: 400 });
  assert.equal(R.stats([1, 2]).average, 2, 'rounded');
});

test('histogram: fixed bins, open-ended first and last, every time counted', () => {
  const h = R.histogram([120, 199, 200, 249, 250, 330, 499, 500, 900]);
  assert.equal(h.length, 8);
  assert.deepEqual(h.map((b) => b.label), ['<200', '200', '250', '300', '350', '400', '450', '500+']);
  assert.deepEqual(h.map((b) => b.count), [2, 2, 1, 1, 0, 0, 1, 2]);
  assert.equal(h.reduce((a, b) => a + b.count, 0), 9);
  assert.equal(h[0].from, -Infinity);
  assert.equal(h[7].to, Infinity);
  assert.deepEqual(R.histogram([], { bins: 3 }).map((b) => b.count), [0, 0, 0]);
  assert.deepEqual(R.histogram([100, 140], { min: 100, width: 20, bins: 3 }).map((b) => b.count), [1, 0, 1]);
});
