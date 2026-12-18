// Run with: node --test test/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const H = require('../hangman/game.js');
const { WORDS, CATEGORIES } = require('../hangman/words.js');

const game = (word, guessed = []) => ({ word, category: 'Test', guessed });

test('the word list: lowercase a–z, 4–10 letters, no duplicates, ~400 words', () => {
  const seen = new Set();
  for (const { word, category } of WORDS) {
    assert.match(word, /^[a-z]{4,10}$/, `${word} (${category})`);
    assert.ok(!seen.has(word), `duplicate: ${word}`);
    seen.add(word);
  }
  assert.ok(WORDS.length >= 380, `${WORDS.length} words`);
  for (const c of Object.keys(CATEGORIES)) assert.ok(CATEGORIES[c].length >= 30, c);
});

test('normalize accepts one letter in either case and nothing else', () => {
  assert.equal(H.normalize('a'), 'a');
  assert.equal(H.normalize('Q'), 'q');
  for (const k of ['', 'ab', '1', ' ', '-', 'é', 'Shift', 'Enter', null, undefined, 5]) {
    assert.equal(H.normalize(k), null, String(k));
  }
});

test('guess: hits, misses, case, repeats and non-letters', () => {
  let g = game('otter');
  let r = H.guess(g, 'T');
  assert.equal(r.result, 'hit');
  assert.deepEqual(r.game.guessed, ['t']);
  assert.deepEqual(g.guessed, [], 'the game passed in is not modified');
  g = r.game;
  r = H.guess(g, 'z');
  assert.equal(r.result, 'miss');
  g = r.game;
  assert.equal(H.wrongCount(g), 1);
  // Repeats, in either case, cost nothing.
  for (const k of ['t', 'T', 'z', 'Z']) {
    r = H.guess(g, k);
    assert.equal(r.result, 'repeat');
    assert.equal(r.game, g);
  }
  for (const k of ['1', '!', ' ', 'ArrowLeft']) assert.equal(H.guess(g, k).result, 'invalid');
  assert.equal(H.wrongCount(g), 1);
  assert.deepEqual(H.mask(g), [null, 't', 't', null, null]);
});

test('win when every letter is found, including repeated ones', () => {
  let g = game('otter');
  for (const l of 'oter') g = H.guess(g, l).game;
  assert.equal(H.status(g), 'won');
  assert.equal(H.guess(g, 'q').result, 'over');
});

test('lose on the sixth wrong letter, not before', () => {
  let g = game('otter');
  const misses = 'abcdfg';
  for (let i = 0; i < misses.length; i++) {
    assert.equal(H.status(g), 'playing');
    g = H.guess(g, misses[i]).game;
  }
  assert.equal(H.wrongCount(g), H.MAX_WRONG);
  assert.equal(H.status(g), 'lost');
  assert.equal(H.guess(g, 'o').result, 'over');
  assert.deepEqual(H.wrongLetters(g), misses.split(''));
});

test('pickWord never repeats a word until every word has been used', () => {
  const words = WORDS.slice(0, 25);
  let used = [];
  let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const seen = new Set();
  let last;
  for (let i = 0; i < words.length; i++) {
    const p = H.pickWord(words, used, random, last);
    assert.ok(!seen.has(p.entry.word), `repeat of ${p.entry.word}`);
    seen.add(p.entry.word);
    used = p.used;
    last = p.entry.word;
  }
  assert.equal(seen.size, words.length);
  // The list is used up: it starts over, but not with the word just played.
  for (let k = 0; k < 20; k++) {
    const p = H.pickWord(words, used, random, last);
    assert.notEqual(p.entry.word, last);
    assert.deepEqual(p.used, [p.entry.word]);
  }
});

test('record keeps wins, losses and streaks', () => {
  let s = {};
  for (const won of [true, true, true, false, true]) s = H.record(s, won);
  assert.deepEqual(s, { wins: 4, losses: 1, streak: 1, best: 3 });
});
