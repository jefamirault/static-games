// Run with: node --test test/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../typing/game.js');
const { PASSAGES } = require('../typing/passages.js');

test('passages: about 20, plain printable ASCII, 2–4 sentences, no doubled spaces', () => {
  assert.ok(PASSAGES.length >= 18, `${PASSAGES.length}`);
  assert.equal(new Set(PASSAGES).size, PASSAGES.length, 'no duplicates');
  for (const p of PASSAGES) {
    assert.match(p, /^[\x20-\x7e]+$/, p.slice(0, 30));
    assert.ok(!/ {2}/.test(p) && p === p.trim(), p.slice(0, 30));
    const sentences = p.split(/[.!?](?= |$)/).filter((s) => s.trim()).length;
    assert.ok(sentences >= 2 && sentences <= 4, `${sentences} sentences: ${p.slice(0, 30)}`);
  }
});

test('compare marks each character correct, incorrect or pending', () => {
  assert.deepEqual(T.compare('cat', ''), ['pending', 'pending', 'pending']);
  assert.deepEqual(T.compare('cat', 'cut'), ['correct', 'incorrect', 'correct']);
  assert.deepEqual(T.compare('cat', 'ca'), ['correct', 'correct', 'pending']);
  assert.deepEqual(T.compare('cat', 'Cat'), ['incorrect', 'correct', 'correct'], 'case matters');
  assert.deepEqual(T.compare('a b', 'a_b'), ['correct', 'incorrect', 'correct'], 'spaces count');
  assert.equal(T.compare('ab', 'abcdef').length, 2, 'extra input is ignored');
});

test('normalize turns phone punctuation into plain ASCII', () => {
  assert.equal(T.normalize('it\u2019s \u201Cok\u201D \u2014 fine\u2026'), 'it\'s "ok" - fine...');
  assert.equal(T.normalize('a\u00A0b\nc'), 'a b c');
});

test('countInput counts added characters, not deletions', () => {
  const target = 'hello';
  assert.deepEqual(T.countInput('', 'h', target), { keystrokes: 1, errors: 0 });
  assert.deepEqual(T.countInput('h', 'hx', target), { keystrokes: 1, errors: 1 });
  assert.deepEqual(T.countInput('hx', 'h', target), { keystrokes: 0, errors: 0 });
  assert.deepEqual(T.countInput('h', 'hel', target), { keystrokes: 2, errors: 0 }, 'several at once (IME, autocomplete)');
  // A replaced word counts the changed tail as new keystrokes.
  assert.deepEqual(T.countInput('hexlo', 'hello', target), { keystrokes: 3, errors: 0 });
});

test('WPM: 5 characters a word, gross and net', () => {
  // 250 characters in one minute, all correct: 50 WPM.
  const target = 'abcde'.repeat(60);
  const typed = target.slice(0, 250);
  let s = T.stats(target, typed, 60000, 250, 0);
  assert.equal(s.gross, 50);
  assert.equal(s.net, 50);
  assert.equal(s.accuracy, 100);
  // Same, in 30 seconds: 100 WPM.
  assert.equal(T.stats(target, typed, 30000, 250, 0).gross, 100);
  // 10 uncorrected errors in one minute cost 10 WPM net.
  const wrong = 'x'.repeat(10) + typed.slice(10);
  s = T.stats(target, wrong, 60000, 250, 10);
  assert.equal(s.gross, 50);
  assert.equal(s.net, 40);
  assert.equal(s.incorrect, 10);
  assert.equal(s.accuracy, 96);
  // Net never goes below zero.
  assert.equal(T.stats('abcde', 'xxxxx', 60000, 5, 5).net, 0);
});

test('accuracy counts corrected mistakes too', () => {
  // 100 keystrokes, 5 of them wrong (then fixed): 95%, and nothing uncorrected.
  const target = 'a'.repeat(95);
  const s = T.stats(target, target, 60000, 100, 5);
  assert.equal(s.accuracy, 95);
  assert.equal(s.incorrect, 0);
  assert.equal(s.net, s.gross);
});

test('no time, no typing: zeros and 100%, never NaN', () => {
  const s = T.stats('abc', '', 0, 0, 0);
  assert.deepEqual([s.gross, s.net, s.accuracy], [0, 0, 100]);
});

test('buildText: one passage, or enough joined passages for a timed round', () => {
  let seed = 3;
  const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const one = T.buildText(PASSAGES, 0, random);
  assert.ok(PASSAGES.includes(one));
  const long = T.buildText(PASSAGES, 1200, random);
  assert.ok(long.length >= 1200);
  assert.ok(!/ {2}/.test(long));
  // Built only from whole passages, none twice within one pass of the list.
  const parts = PASSAGES.filter((p) => long.includes(p));
  assert.ok(parts.length >= 4);
  const huge = T.buildText(PASSAGES, 20000, random);
  assert.ok(huge.length >= 20000, 'reuses passages once all are used');
});
