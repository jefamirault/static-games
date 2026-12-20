// Code Breaker page: wires the board to the rules in code.js.
//
// The whole board (10 rows) is drawn up front so the layout never jumps;
// the current row is the raised one. Pegs show their number (color n is the
// digit n+1, the same key that places it), and clue pins are solid or rings,
// so the game never relies on telling colors apart. Clicking a peg in the
// current row removes it.
//
// Palette and row buttons don't take focus on a mouse click (mousedown is
// cancelled), so Enter afterwards checks the guess instead of pressing the
// last clicked color again. Keyboard users still Tab to them as usual.
(function () {
  const C = window.CodeBreaker;
  const $ = function (id) { return document.getElementById(id); };
  const KEY = 'code-breaker';
  const NAMES = ['red', 'orange', 'yellow', 'green', 'blue', 'violet', 'pink', 'white'];

  const saved = load();
  const state = {
    variant: C.VARIANTS[saved.variant] ? saved.variant : 'classic',
    repeats: saved.repeats !== false,
    stats: Object.assign({ played: 0, won: 0, best: null }, saved.stats),
    secret: [],
    guesses: [], // [{ code, exact, partial }]
    current: [],
    over: false,
    message: null
  };

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; }
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ variant: state.variant, repeats: state.repeats, stats: state.stats }));
    } catch (e) {}
  }

  function v() { return C.VARIANTS[state.variant]; }

  function peg(color, label) {
    const el = document.createElement('span');
    el.className = 'peg';
    if (color !== undefined && color !== null) {
      el.dataset.color = color;
      el.textContent = String(color + 1);
    } else if (label) {
      el.textContent = label;
    }
    return el;
  }

  function describe(code) {
    return code.map(function (c) { return (c + 1) + ' ' + NAMES[c]; }).join(', ');
  }

  // ── Drawing ─────────────────────────────────────────────────────────────
  function drawSecret() {
    const el = $('secret');
    el.replaceChildren();
    state.secret.forEach(function (c) { el.appendChild(state.over ? peg(c) : peg(null, '?')); });
    el.setAttribute('aria-label', state.over ? 'The code: ' + describe(state.secret) : 'Hidden code');
  }

  function drawGuesses(newPeg) {
    const list = $('guesses');
    const pegs = v().pegs;
    list.replaceChildren();
    for (let row = 0; row < C.GUESSES; row++) {
      const done = state.guesses[row];
      const isCurrent = !state.over && row === state.guesses.length;
      const li = document.createElement('li');
      li.className = 'guess' + (isCurrent ? ' is-current' : '') + (!done && !isCurrent ? ' is-future' : '');

      const no = document.createElement('span');
      no.className = 'guess-no';
      no.textContent = String(row + 1);
      no.setAttribute('aria-hidden', 'true');
      li.appendChild(no);

      const box = document.createElement('span');
      box.className = 'guess-pegs';
      const code = done ? done.code : isCurrent ? state.current : [];
      for (let i = 0; i < pegs; i++) {
        const p = peg(code[i]);
        if (isCurrent && i === newPeg) p.classList.add('is-new');
        if (isCurrent && code[i] !== undefined) {
          p.addEventListener('click', function () { removeAt(i); });
          p.title = 'Remove';
        }
        box.appendChild(p);
      }
      li.appendChild(box);

      const pins = document.createElement('span');
      pins.className = 'pins';
      pins.style.gridTemplateColumns = 'repeat(' + Math.ceil(pegs / 2) + ', 0.6em)';
      for (let i = 0; i < pegs; i++) {
        const pin = document.createElement('span');
        pin.className = 'pin' + (done ? (i < done.exact ? ' pin--exact' : i < done.exact + done.partial ? ' pin--partial' : '') : '');
        pins.appendChild(pin);
      }
      pins.setAttribute('aria-hidden', 'true');
      li.appendChild(pins);

      if (done) {
        li.setAttribute('aria-label', 'Guess ' + (row + 1) + ': ' + describe(done.code) + '. ' +
          done.exact + ' right place, ' + done.partial + ' wrong place.');
      } else if (isCurrent) {
        li.setAttribute('aria-label', 'Guess ' + (row + 1) + ', in progress: ' +
          (state.current.length ? describe(state.current) : 'empty'));
      } else {
        li.setAttribute('aria-hidden', 'true');
      }
      list.appendChild(li);
    }
  }

  function drawPalette() {
    const el = $('palette');
    el.replaceChildren();
    for (let c = 0; c < v().colors; c++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.color = c;
      b.setAttribute('aria-label', (c + 1) + ' ' + NAMES[c]);
      b.appendChild(peg(c));
      b.addEventListener('mousedown', function (e) { e.preventDefault(); });
      b.addEventListener('click', function () { add(c); });
      el.appendChild(b);
    }
  }

  function drawControls() {
    const full = state.current.length === v().pegs;
    $('palette').querySelectorAll('button').forEach(function (b) { b.disabled = state.over || full; });
    $('undo').disabled = state.over || !state.current.length;
    $('check').disabled = state.over || !full;
    document.querySelectorAll('#variant button').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.variant === state.variant));
    });
    document.querySelectorAll('#repeats button').forEach(function (b) {
      b.setAttribute('aria-pressed', String((b.dataset.repeats === 'true') === state.repeats));
    });
    document.querySelector('.keys kbd:nth-of-type(2)').textContent = String(v().colors);
  }

  function drawStats() {
    $('stat-played').textContent = state.stats.played;
    $('stat-won').textContent = state.stats.won;
    $('stat-best').textContent = state.stats.best ? String(state.stats.best) : '–';
  }

  function drawStatus() {
    const el = $('status');
    el.replaceChildren();
    if (state.message) {
      el.textContent = state.message;
      return;
    }
    const last = state.guesses[state.guesses.length - 1];
    if (state.over && last && C.isWin(last, v().pegs)) {
      const span = document.createElement('span');
      span.className = 'is-win';
      const n = state.guesses.length;
      span.textContent = 'Cracked in ' + n + (n === 1 ? ' guess!' : ' guesses!');
      el.appendChild(span);
    } else if (state.over) {
      el.textContent = 'Out of guesses. The code was ' + state.secret.map(function (c) { return c + 1; }).join(' ') + '.';
    } else if (last) {
      el.textContent = last.exact + ' right place, ' + last.partial + ' wrong place. ' +
        (C.GUESSES - state.guesses.length) + ' left.';
    } else {
      el.textContent = 'Pick ' + v().pegs + ' colors' + (state.repeats ? ' (repeats allowed).' : ' (all different).');
    }
  }

  function render(newPeg) {
    drawSecret();
    drawGuesses(newPeg);
    drawControls();
    drawStats();
    drawStatus();
  }

  // ── Play ────────────────────────────────────────────────────────────────
  function add(c) {
    if (state.over || state.current.length >= v().pegs || c >= v().colors) return;
    state.current.push(c);
    state.message = null;
    render(state.current.length - 1);
  }

  function removeAt(i) {
    if (state.over || i >= state.current.length) return;
    state.current.splice(i, 1);
    state.message = null;
    render();
  }

  function check() {
    if (state.over) return;
    if (state.current.length < v().pegs) {
      state.message = 'Fill all ' + v().pegs + ' pegs first.';
      return render();
    }
    const r = C.score(state.secret, state.current);
    state.guesses.push({ code: state.current, exact: r.exact, partial: r.partial });
    state.current = [];
    state.message = null;
    const won = C.isWin(r, v().pegs);
    if (won || state.guesses.length === C.GUESSES) {
      state.over = true;
      state.stats.played += 1;
      if (won) {
        state.stats.won += 1;
        if (!state.stats.best || state.guesses.length < state.stats.best) state.stats.best = state.guesses.length;
      }
      save();
    }
    render();
  }

  function newGame() {
    state.secret = C.makeSecret(v().pegs, v().colors, state.repeats);
    state.guesses = [];
    state.current = [];
    state.over = false;
    state.message = null;
    drawPalette();
    render();
  }

  // ── Controls ────────────────────────────────────────────────────────────
  // A different kind of code is a different game, so changing either option
  // starts a new one. The record covers every kind.
  document.querySelectorAll('#variant button').forEach(function (b) {
    b.addEventListener('click', function () {
      if (b.dataset.variant === state.variant) return;
      state.variant = b.dataset.variant;
      save();
      newGame();
    });
  });
  document.querySelectorAll('#repeats button').forEach(function (b) {
    b.addEventListener('click', function () {
      const on = b.dataset.repeats === 'true';
      if (on === state.repeats) return;
      state.repeats = on;
      save();
      newGame();
    });
  });

  // None of the buttons keeps focus after a mouse click, so Enter goes on
  // checking the guess (the option pills included: they're clicked
  // mid-game too).
  document.querySelectorAll('#undo, #check, #new-game, #variant button, #repeats button').forEach(function (b) {
    b.addEventListener('mousedown', function (e) { e.preventDefault(); });
  });
  $('undo').addEventListener('click', function () { removeAt(state.current.length - 1); });
  $('check').addEventListener('click', check);
  $('new-game').addEventListener('click', newGame);

  // Digits place colors, Backspace deletes, Enter checks. Enter and Space on
  // a focused button are left to the button.
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // A disabled button can't act on Enter, but Chrome leaves focus on it
    // (a palette button disables itself when its press fills the row), so
    // it doesn't count as a focused button.
    const active = document.activeElement;
    const onButton = active && active.tagName === 'BUTTON' && !active.disabled;
    if (/^[1-8]$/.test(e.key) && !e.repeat) {
      add(Number(e.key) - 1);
    } else if (e.key === 'Backspace') {
      e.preventDefault();
      removeAt(state.current.length - 1);
    } else if (e.key === 'Enter' && !onButton && !e.repeat) {
      e.preventDefault();
      check();
    } else if ((e.key === 'n' || e.key === 'N') && !e.repeat) {
      newGame();
    }
  });

  newGame();
})();
