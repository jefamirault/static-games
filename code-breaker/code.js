// Code Breaker rules: no DOM, so the tests in test/ can load them with
// require(). In the browser they're on window.CodeBreaker.
//
// A code is an array of color numbers, 0 … colors-1. The page shows color
// n as the digit n+1 on a colored peg, so it reads without color too.
(function (root) {
  const GUESSES = 10;
  const VARIANTS = {
    classic: { pegs: 4, colors: 6 },
    big: { pegs: 5, colors: 8 }
  };

  // Feedback for a guess: `exact` pegs are the right color in the right
  // place; `partial` pegs are a right color in the wrong place. With
  // repeats, each secret peg can be matched once: count each color's
  // overlap (the smaller of its counts in secret and guess), sum them, and
  // the exact matches are part of that sum.
  function score(secret, guess) {
    if (secret.length !== guess.length) throw new Error('secret and guess differ in length');
    let exact = 0;
    const inSecret = {};
    const inGuess = {};
    for (let i = 0; i < secret.length; i++) {
      if (secret[i] === guess[i]) exact++;
      inSecret[secret[i]] = (inSecret[secret[i]] || 0) + 1;
      inGuess[guess[i]] = (inGuess[guess[i]] || 0) + 1;
    }
    let common = 0;
    Object.keys(inGuess).forEach(function (c) { common += Math.min(inGuess[c], inSecret[c] || 0); });
    return { exact: exact, partial: common - exact };
  }

  // A random secret. Without repeats every peg is a different color, so
  // there must be at least as many colors as pegs.
  function makeSecret(pegs, colors, repeats, random) {
    random = random || Math.random;
    if (!repeats && colors < pegs) throw new Error('not enough colors for a code without repeats');
    if (repeats) {
      const code = [];
      for (let i = 0; i < pegs; i++) code.push(Math.floor(random() * colors));
      return code;
    }
    // A partial Fisher-Yates shuffle: the first `pegs` of a shuffled palette.
    const pool = [];
    for (let c = 0; c < colors; c++) pool.push(c);
    for (let i = 0; i < pegs; i++) {
      const j = i + Math.floor(random() * (colors - i));
      const t = pool[i]; pool[i] = pool[j]; pool[j] = t;
    }
    return pool.slice(0, pegs);
  }

  function isWin(result, pegs) {
    return result.exact === pegs;
  }

  const api = { GUESSES: GUESSES, VARIANTS: VARIANTS, score: score, makeSecret: makeSecret, isWin: isWin };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CodeBreaker = api;
})(this);
