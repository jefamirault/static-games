// Hangman rules: no DOM, so test/hangman.test.js can require() them. In the
// browser they're on window.Hangman. A game is a plain object (JSON-safe, so
// the page can save it and resume after a reload):
//   { word: 'otter', category: 'Animals', guessed: ['e', 'x'] }
// Wrong guesses are derived from `guessed`, never stored twice.
(function (root) {
  const MAX_WRONG = 6;

  function newGame(entry) {
    return { word: entry.word, category: entry.category, guessed: [] };
  }

  // A single letter a–z, lower-cased, or null for anything else (digits,
  // punctuation, "Shift", accented letters).
  function normalize(key) {
    if (typeof key !== 'string' || key.length !== 1) return null;
    const k = key.toLowerCase();
    return k >= 'a' && k <= 'z' ? k : null;
  }

  function wrongLetters(game) {
    return game.guessed.filter(function (l) { return game.word.indexOf(l) < 0; });
  }

  function wrongCount(game) {
    return wrongLetters(game).length;
  }

  // 'won', 'lost' or 'playing'.
  function status(game) {
    if (wrongCount(game) >= MAX_WRONG) return 'lost';
    const all = game.word.split('').every(function (l) { return game.guessed.indexOf(l) >= 0; });
    return all ? 'won' : 'playing';
  }

  // The word with unguessed letters as null: 'otter' + ['t'] → [null,'t','t',null,null].
  function mask(game) {
    return game.word.split('').map(function (l) { return game.guessed.indexOf(l) >= 0 ? l : null; });
  }

  // Guess a key. Returns { game, result } where result is
  //   'hit' | 'miss'   the letter was new
  //   'repeat'         already guessed: nothing changes, it costs nothing
  //   'invalid'        not a letter a–z
  //   'over'           the game has already ended
  // The game passed in is never modified.
  function guess(game, key) {
    if (status(game) !== 'playing') return { game: game, result: 'over' };
    const letter = normalize(key);
    if (!letter) return { game: game, result: 'invalid' };
    if (game.guessed.indexOf(letter) >= 0) return { game: game, result: 'repeat' };
    const next = Object.assign({}, game, { guessed: game.guessed.concat(letter) });
    return { game: next, result: game.word.indexOf(letter) >= 0 ? 'hit' : 'miss' };
  }

  // Choose the next word from `words` ([{ word, category }]) that isn't in
  // `used` (an array of words already played). Once every word has been
  // played the used set starts over, skipping `last` so the same word never
  // comes twice in a row. Returns { entry, used } with the new used list.
  // `random` is injectable for the tests; it defaults to Math.random.
  function pickWord(words, used, random, last) {
    random = random || Math.random;
    const seen = new Set(used || []);
    let pool = words.filter(function (w) { return !seen.has(w.word); });
    let nextUsed = Array.from(seen);
    if (!pool.length) {
      pool = words.filter(function (w) { return w.word !== last; });
      if (!pool.length) pool = words.slice();
      nextUsed = [];
    }
    const entry = pool[Math.floor(random() * pool.length)];
    nextUsed.push(entry.word);
    return { entry: entry, used: nextUsed };
  }

  // Win/loss tally with a running streak of wins and the best streak.
  function record(stats, won) {
    const s = Object.assign({ wins: 0, losses: 0, streak: 0, best: 0 }, stats);
    if (won) {
      s.wins += 1;
      s.streak += 1;
      s.best = Math.max(s.best, s.streak);
    } else {
      s.losses += 1;
      s.streak = 0;
    }
    return s;
  }

  const api = { MAX_WRONG: MAX_WRONG, newGame: newGame, normalize: normalize, guess: guess,
                status: status, mask: mask, wrongLetters: wrongLetters, wrongCount: wrongCount,
                pickWord: pickWord, record: record };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Hangman = api;
})(this);
