// Echo rules: the round/sequence state machine, no DOM, so
// test/echo.test.js can require() it. In the browser it's window.Echo.
//
// A game is a plain object:
//   { sequence: [0, 3, 1], step: 0, phase: 'show', strict: false, mistakes: 0 }
// phase:
//   'idle'   not started
//   'show'   the page is playing the sequence back; presses are ignored
//   'input'  the player repeats it; `step` is how far they've got
//   'over'   a mistake in strict mode ended the game
// Pads are numbered 0–3. Every function returns a new game object and never
// modifies the one passed in. `random` is injectable for the tests; it
// defaults to Math.random.
(function (root) {
  const PADS = 4;

  function randomPad(random) {
    return Math.floor((random || Math.random)() * PADS);
  }

  function create(strict) {
    return { sequence: [], step: 0, phase: 'idle', strict: !!strict, mistakes: 0 };
  }

  // A fresh game with a one-step sequence, ready to be shown.
  function start(strict, random) {
    return Object.assign(create(strict), { sequence: [randomPad(random)], phase: 'show' });
  }

  // The page has finished playing the sequence: the player's turn.
  function shown(game) {
    if (game.phase !== 'show') return game;
    return Object.assign({}, game, { phase: 'input', step: 0 });
  }

  // The player pressed `pad`. Returns { game, result }:
  //   'ignored'  not the player's turn (or not a pad)
  //   'ok'       right, more to go
  //   'round'    right and the sequence is complete: it grows by one and
  //              goes back to 'show'
  //   'retry'    wrong, not strict: the same sequence is shown again
  //   'over'     wrong, strict: the game ends
  function press(game, pad, random) {
    if (game.phase !== 'input' || !(pad >= 0 && pad < PADS && pad === Math.floor(pad))) {
      return { game: game, result: 'ignored' };
    }
    if (pad !== game.sequence[game.step]) {
      if (game.strict) return { game: Object.assign({}, game, { phase: 'over' }), result: 'over' };
      return { game: Object.assign({}, game, { phase: 'show', step: 0, mistakes: game.mistakes + 1 }), result: 'retry' };
    }
    const step = game.step + 1;
    if (step < game.sequence.length) return { game: Object.assign({}, game, { step: step }), result: 'ok' };
    return {
      game: Object.assign({}, game, { sequence: game.sequence.concat(randomPad(random)), step: 0, phase: 'show' }),
      result: 'round'
    };
  }

  // Score: the longest sequence repeated correctly.
  function score(game) {
    if (game.phase === 'idle') return 0;
    return game.sequence.length - 1;
  }

  // Playback timing for a sequence of `length` steps, in ms: how long each
  // pad stays lit and the pause between pads. Speeds up gently: from 560 ms
  // lit at the start to a floor of 260 ms by about step 18.
  function timing(length) {
    const on = Math.max(260, 560 - (Math.max(1, length) - 1) * 18);
    return { on: on, gap: Math.round(Math.max(110, on * 0.45)) };
  }

  const api = { PADS: PADS, create: create, start: start, shown: shown, press: press,
                score: score, timing: timing };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Echo = api;
})(this);
