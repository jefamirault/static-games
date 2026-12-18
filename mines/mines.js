// Mines page: wires the rules in game.js to a grid of buttons.
//
// Input: a click opens a closed square, or chords an open number (opens its
// other neighbours once all its flags are placed). A right-click, a long
// press (450 ms, touch and pen) or a click with the Flag tool flags. Some
// mobile browsers also fire `contextmenu` on a long press, so after a touch
// the long-press timer alone decides, and the click that follows a long
// press is swallowed.
//
// Keyboard: the board is one tab stop with a roving tabindex. Arrows move
// the focus, Space/Enter press the focused square (the button's own click),
// F flags it, Home/End jump along the row.
//
// Timer: starts on the first open, from performance.now() timestamps (so a
// throttled background tab doesn't lose time), shown in whole seconds while
// playing and to a tenth on a win. Best times are kept per level.
//
// `?seed=<n>` in the URL makes the mine layout repeatable, and
// window.MinesPage exposes the live game for the browser tests.
(function () {
  const M = window.Mines;
  const $ = function (id) { return document.getElementById(id); };
  const boardEl = $('board');
  const statusEl = $('status');
  const LONG_PRESS = 450;

  const seed = new URLSearchParams(location.search).get('seed');
  const random = seed !== null && /^\d+$/.test(seed) ? M.seeded(Number(seed)) : Math.random;

  const savedLevel = load('mines:level');
  const state = {
    level: M.LEVELS[savedLevel] ? savedLevel : 'beginner',
    flagMode: false,
    best: Object.assign({}, load('mines:best')),
    game: null,
    startAt: 0,
    elapsed: 0,
    timer: 0,
    focus: 0
  };

  function load(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; }
  }

  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }

  // ── Icons ───────────────────────────────────────────────────────────────
  const SVG = 'http://www.w3.org/2000/svg';
  function svg(cls, parts) {
    const s = document.createElementNS(SVG, 'svg');
    s.setAttribute('viewBox', '0 0 20 20');
    s.setAttribute('aria-hidden', 'true');
    s.setAttribute('class', cls);
    parts.forEach(function (p) {
      const node = document.createElementNS(SVG, p[0]);
      Object.keys(p[1]).forEach(function (k) { node.setAttribute(k, p[1][k]); });
      s.appendChild(node);
    });
    return s;
  }
  const FLAG = svg('flag-icon', [['line', { x1: 6, y1: 3, x2: 6, y2: 17 }], ['path', { d: 'M7 3.5l9 3.5-9 3.5z' }]]);
  const MINE = svg('mine-icon', [
    ['line', { x1: 10, y1: 2.5, x2: 10, y2: 17.5 }], ['line', { x1: 2.5, y1: 10, x2: 17.5, y2: 10 }],
    ['line', { x1: 4.7, y1: 4.7, x2: 15.3, y2: 15.3 }], ['line', { x1: 15.3, y1: 4.7, x2: 4.7, y2: 15.3 }],
    ['circle', { cx: 10, cy: 10, r: 5 }]
  ]);

  // ── Board ───────────────────────────────────────────────────────────────
  let cells = [];

  function build() {
    const g = state.game;
    boardEl.replaceChildren();
    boardEl.style.setProperty('--cols', g.cols);
    boardEl.setAttribute('aria-label', 'Minefield, ' + g.cols + ' columns by ' + g.rows + ' rows');
    cells = g.cells.map(function (c, i) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cell';
      b.tabIndex = i === state.focus ? 0 : -1;
      b.dataset.i = i;
      boardEl.appendChild(b);
      return b;
    });
  }

  function cellLabel(c, i) {
    const g = state.game;
    const where = 'Row ' + (Math.floor(i / g.cols) + 1) + ', column ' + (i % g.cols + 1) + ', ';
    if (c.open && c.mine) return where + 'mine';
    if (c.open) return where + (c.count ? c.count + (c.count === 1 ? ' mine' : ' mines') + ' around' : 'empty');
    if (c.flag) return where + 'flagged';
    if (g.over && c.mine) return where + 'mine';
    return where + 'hidden';
  }

  function draw() {
    const g = state.game;
    const lost = g.over && !g.won;
    cells.forEach(function (b, i) {
      const c = g.cells[i];
      const showMine = c.mine && (c.open || (lost && !c.flag));
      b.classList.toggle('is-open', c.open || showMine);
      b.classList.toggle('is-exploded', i === g.exploded);
      b.classList.toggle('is-wrong', lost && c.flag && !c.mine);
      if (c.open && !c.mine) b.dataset.n = c.count; else delete b.dataset.n;
      const want = showMine ? 'mine' : c.flag ? 'flag' : c.open && c.count ? String(c.count) : '';
      if (b.dataset.shows !== want) {
        b.dataset.shows = want;
        if (want === 'mine') b.replaceChildren(MINE.cloneNode(true));
        else if (want === 'flag') b.replaceChildren(FLAG.cloneNode(true));
        else b.textContent = want;
      }
      b.setAttribute('aria-label', cellLabel(c, i));
    });
    boardEl.classList.toggle('is-won', g.won);
    $('left').textContent = g.mines - g.flags;
    drawBest();
  }

  function fmt(ms) { return (Math.floor(ms / 100) / 10).toFixed(1); }

  function drawBest() {
    const b = state.best[state.level];
    $('best').textContent = b ? fmt(b) : '–';
  }

  function drawOptions() {
    document.querySelectorAll('#level button').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.level === state.level));
    });
    document.querySelectorAll('#tool button').forEach(function (b) {
      b.setAttribute('aria-pressed', String((b.dataset.flag === 'true') === state.flagMode));
    });
  }

  // ── Timer ───────────────────────────────────────────────────────────────
  function tickTimer() {
    const ms = state.elapsed || performance.now() - state.startAt;
    $('time').textContent = state.elapsed ? fmt(ms) : Math.min(999, Math.floor(ms / 1000));
  }

  function startTimer() {
    state.startAt = performance.now();
    state.elapsed = 0;
    clearInterval(state.timer);
    state.timer = setInterval(tickTimer, 250);
    tickTimer();
  }

  function stopTimer() {
    clearInterval(state.timer);
    state.timer = 0;
    if (state.startAt) state.elapsed = performance.now() - state.startAt;
    tickTimer();
  }

  // ── Play ────────────────────────────────────────────────────────────────
  function afterMove(wasOver) {
    const g = state.game;
    if (g.started && !state.startAt) startTimer();
    if (g.over && !wasOver) {
      stopTimer();
      if (g.won) {
        const prev = state.best[state.level];
        const best = !prev || state.elapsed < prev;
        if (best) {
          state.best[state.level] = Math.round(state.elapsed);
          save('mines:best', state.best);
        }
        statusEl.textContent = 'Cleared in ' + fmt(state.elapsed) + ' s.' + (best ? ' New best!' : '');
      } else {
        statusEl.textContent = 'Boom. That was a mine.';
      }
    }
    draw();
  }

  function open(i) {
    const wasOver = state.game.over;
    M.act(state.game, i, random);
    afterMove(wasOver);
  }

  function flag(i) {
    if (M.toggleFlag(state.game, i)) draw();
  }

  function press(i) {
    if (state.flagMode && !state.game.cells[i].open) flag(i);
    else open(i);
  }

  function newGame() {
    clearInterval(state.timer);
    state.game = M.create(state.level);
    state.startAt = 0;
    state.elapsed = 0;
    state.focus = 0;
    $('time').textContent = '0';
    statusEl.textContent = '';
    build();
    draw();
    drawOptions();
  }

  function setFocus(i) {
    if (cells[state.focus]) cells[state.focus].tabIndex = -1;
    state.focus = i;
    cells[i].tabIndex = 0;
    cells[i].focus();
  }

  // ── Input ───────────────────────────────────────────────────────────────
  const cellAt = function (e) {
    const b = e.target.closest && e.target.closest('.cell');
    return b ? Number(b.dataset.i) : -1;
  };

  let longPress = { timer: 0, fired: false, x: 0, y: 0, touch: false };

  boardEl.addEventListener('pointerdown', function (e) {
    const i = cellAt(e);
    longPress.touch = e.pointerType !== 'mouse';
    longPress.fired = false;
    clearTimeout(longPress.timer);
    if (i < 0 || !longPress.touch) return;
    longPress.x = e.clientX;
    longPress.y = e.clientY;
    longPress.timer = setTimeout(function () {
      longPress.fired = true;
      if (!state.game.cells[i].open) flag(i);
      if (navigator.vibrate) { try { navigator.vibrate(15); } catch (err) {} }
    }, LONG_PRESS);
  });
  boardEl.addEventListener('pointermove', function (e) {
    if (Math.abs(e.clientX - longPress.x) + Math.abs(e.clientY - longPress.y) > 10) clearTimeout(longPress.timer);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (type) {
    boardEl.addEventListener(type, function () { clearTimeout(longPress.timer); });
  });

  boardEl.addEventListener('click', function (e) {
    const i = cellAt(e);
    if (i < 0) return;
    // The click that ends a long press (a pointer click: detail > 0).
    if (longPress.fired) {
      longPress.fired = false;
      if (e.detail) return;
    }
    press(i);
  });

  boardEl.addEventListener('contextmenu', function (e) {
    const i = cellAt(e);
    if (i < 0) return;
    e.preventDefault();
    if (longPress.touch) return; // the long-press timer handles touch
    flag(i);
  });

  // Whatever focused a square (click, Tab, script), it becomes the board's
  // one tab stop.
  boardEl.addEventListener('focusin', function (e) {
    const i = cellAt(e);
    if (i >= 0 && i !== state.focus) {
      if (cells[state.focus]) cells[state.focus].tabIndex = -1;
      state.focus = i;
      cells[i].tabIndex = 0;
    }
  });

  boardEl.addEventListener('keydown', function (e) {
    const i = cellAt(e);
    if (i < 0 || e.ctrlKey || e.metaKey || e.altKey) return;
    const g = state.game;
    const x = i % g.cols;
    const y = Math.floor(i / g.cols);
    const to = {
      ArrowLeft: x > 0 ? i - 1 : i,
      ArrowRight: x < g.cols - 1 ? i + 1 : i,
      ArrowUp: y > 0 ? i - g.cols : i,
      ArrowDown: y < g.rows - 1 ? i + g.cols : i,
      Home: y * g.cols,
      End: y * g.cols + g.cols - 1
    }[e.key];
    if (to !== undefined) {
      e.preventDefault();
      setFocus(to);
    } else if ((e.key === 'f' || e.key === 'F') && !e.repeat) {
      e.preventDefault();
      flag(i);
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.key === 'n' || e.key === 'N') newGame();
  });

  document.querySelectorAll('#level button').forEach(function (b) {
    b.addEventListener('click', function () {
      state.level = b.dataset.level;
      save('mines:level', state.level);
      newGame();
    });
  });

  document.querySelectorAll('#tool button').forEach(function (b) {
    b.addEventListener('click', function () {
      state.flagMode = b.dataset.flag === 'true';
      drawOptions();
    });
  });

  $('new-game').addEventListener('click', newGame);

  window.MinesPage = {
    get game() { return state.game; }
  };

  newGame();
})();
