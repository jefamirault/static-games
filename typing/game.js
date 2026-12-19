// Typing Speed maths and text handling: no DOM, so test/typing.test.js can
// require() it. In the browser it's window.Typing.
//
// Words per minute use the standard 5-characters-per-word convention:
//   gross WPM = (characters typed / 5) / minutes
//   net WPM   = gross WPM - (uncorrected errors / minutes), never below 0
// Accuracy counts every keystroke that added a character, including ones
// later fixed with Backspace: (keystrokes - wrong keystrokes) / keystrokes.
(function (root) {
  // Turn what phone keyboards insert into the ASCII the passages use:
  // curly quotes, dashes, the ellipsis character, non-breaking spaces.
  function normalize(s) {
    return String(s)
      .replace(/[\u2018\u2019\u201A\u2032]/g, "'")
      .replace(/[\u201C\u201D\u201E\u2033]/g, '"')
      .replace(/[\u2013\u2014]/g, '-')
      .replace(/\u2026/g, '...')
      .replace(/[\u00A0\u2007\u202F]/g, ' ')
      .replace(/[\r\n\t]/g, ' ');
  }

  // Per character of `target`: 'correct', 'incorrect' or 'pending'.
  function compare(target, typed) {
    const out = [];
    for (let i = 0; i < target.length; i++) {
      if (i >= typed.length) out.push('pending');
      else out.push(typed[i] === target[i] ? 'correct' : 'incorrect');
    }
    return out;
  }

  // Keystrokes and wrong keystrokes between two input values: the characters
  // added at the end (after the part both share), each checked against the
  // target at its position. Deleting adds nothing.
  function countInput(prev, next, target) {
    let same = 0;
    while (same < prev.length && same < next.length && prev[same] === next[same]) same++;
    let keystrokes = 0, errors = 0;
    for (let i = same; i < next.length; i++) {
      keystrokes++;
      if (next[i] !== target[i]) errors++;
    }
    return { keystrokes: keystrokes, errors: errors };
  }

  // { gross, net, accuracy, correct, incorrect } for `typed` against `target`
  // after `ms` milliseconds, with the keystroke counts from countInput.
  // WPM figures are rounded to whole words; accuracy to a whole percent.
  function stats(target, typed, ms, keystrokes, errors) {
    const states = compare(target, typed);
    let correct = 0, incorrect = 0;
    states.forEach(function (s) {
      if (s === 'correct') correct++;
      else if (s === 'incorrect') incorrect++;
    });
    const minutes = ms / 60000;
    const chars = Math.min(typed.length, target.length);
    const gross = minutes > 0 ? (chars / 5) / minutes : 0;
    const net = minutes > 0 ? Math.max(0, gross - incorrect / minutes) : 0;
    const accuracy = keystrokes > 0 ? ((keystrokes - errors) / keystrokes) * 100 : 100;
    return {
      gross: Math.round(gross),
      net: Math.round(net),
      accuracy: Math.round(accuracy),
      correct: correct,
      incorrect: incorrect
    };
  }

  function shuffle(list, random) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  // Text for a round: one passage, or for timed rounds enough passages
  // joined by spaces to reach `minChars` (no passage twice unless all have
  // been used). `random` is injectable for the tests.
  function buildText(passages, minChars, random) {
    random = random || Math.random;
    let order = shuffle(passages, random);
    if (!minChars) return order[0];
    let text = '';
    let k = 0;
    while (text.length < minChars) {
      if (k === order.length) { order = shuffle(passages, random); k = 0; }
      text += (text ? ' ' : '') + order[k++];
    }
    return text;
  }

  // m:ss for the clock. A countdown rounds up, so it reads 0:00 only when
  // time is really up; a count-up rounds down, so it reads 0:00 until a
  // whole second has passed.
  function clock(ms, countdown) {
    ms = Math.max(0, ms);
    const s = countdown ? Math.ceil(ms / 1000 - 1e-9) : Math.floor(ms / 1000);
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  const api = { clock: clock, normalize: normalize, compare: compare, countInput: countInput, stats: stats, buildText: buildText };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Typing = api;
})(this);
