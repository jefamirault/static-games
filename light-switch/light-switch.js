// Light Switch page: wires the grid to the rules in lights.js.
//
// Puzzles come from lights.js's puzzle(): distinct random presses on a
// dark board, so each is solvable, redrawn until the fewest presses that
// solve it reach the level's minimum. "Fewest possible" and the hint both come
// from solve(), which works out the smallest set of presses from the current
// board (Gaussian elimination over GF(2)); the hint marks one cell of it. A
// puzzle solved after taking a hint doesn't count towards the best score.
//
// The grid uses a roving tabindex: one cell is in the tab order, arrows move
// focus, and Space/Enter press the focused cell as its own button keys.
(function () {
  const L = window.LightSwitch;
  const $ = function (id) { return document.getElementById(id); };
  const N = 5;
  const KEY = 'light-switch';
  const LEVEL_NAME = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
  const boardEl = $('board');

  const saved = load();
  const state = {
    level: L.LEVELS[saved.level] ? saved.level : 'medium',
    best: Object.assign({}, saved.best),
    start: [],
    board: [],
    moves: 0,
    hinted: false,
    hint: -1,
    solved: false,
    focus: 12
  };

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; }
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify({ level: state.level, best: state.best })); } catch (e) {}
  }

  const cells = [];
  for (let i = 0; i < N * N; i++) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'light';
    b.addEventListener('click', function () { pressCell(i); });
    b.addEventListener('focus', function () { state.focus = i; drawFocus(); });
    boardEl.appendChild(b);
    cells.push(b);
  }

  // ── Drawing ─────────────────────────────────────────────────────────────
  function drawFocus() {
    cells.forEach(function (c, i) { c.tabIndex = i === state.focus ? 0 : -1; });
  }

  function lit() {
    return state.board.reduce(function (s, v) { return s + v; }, 0);
  }

  function render() {
    boardEl.classList.toggle('is-solved', state.solved);
    cells.forEach(function (c, i) {
      const on = !!state.board[i];
      c.setAttribute('aria-pressed', String(on));
      c.setAttribute('aria-label', 'Row ' + (Math.floor(i / N) + 1) + ', column ' + (i % N + 1) +
        (i === state.hint ? ', hint' : ''));
      c.classList.toggle('is-hint', i === state.hint);
      c.disabled = state.solved;
    });
    drawFocus();
    $('moves').textContent = state.moves;
    $('lit').textContent = lit();
    $('best-label').textContent = 'Best (' + LEVEL_NAME[state.level] + ')';
    $('best').textContent = state.best[state.level] ? String(state.best[state.level]) : '–';
    $('hint').disabled = state.solved;
    $('restart').disabled = state.moves === 0 && !state.solved;
    document.querySelectorAll('#level button').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.level === state.level));
    });
    drawStatus();
  }

  function drawStatus() {
    const el = $('status');
    el.replaceChildren();
    if (state.solved) {
      const span = document.createElement('span');
      span.className = 'is-win';
      span.textContent = 'All dark in ' + state.moves + (state.moves === 1 ? ' move' : ' moves') + '!';
      el.appendChild(span);
      el.appendChild(document.createTextNode(' Fewest possible: ' + state.par + '.' +
        (state.hinted ? ' (Hints used, so no best score.)' : '')));
      return;
    }
    if (state.hint >= 0) {
      el.textContent = 'Hint: press row ' + (Math.floor(state.hint / N) + 1) + ', column ' + (state.hint % N + 1) + '.';
      return;
    }
    const on = lit();
    el.textContent = state.moves ? on + (on === 1 ? ' light still on.' : ' lights still on.') : 'Turn all the lights off.';
  }

  // ── Play ────────────────────────────────────────────────────────────────
  function pressCell(i) {
    if (state.solved) return;
    state.board = L.press(state.board, i, N);
    state.moves += 1;
    state.hint = -1;
    if (L.isDark(state.board)) {
      state.solved = true;
      if (!state.hinted && (!state.best[state.level] || state.moves < state.best[state.level])) {
        state.best[state.level] = state.moves;
        save();
      }
    }
    render();
  }

  function showHint() {
    if (state.solved) return;
    const solution = L.solve(state.board, N);
    if (!solution || !solution.length) return;
    // Prefer a hint cell near where the player is looking.
    const fr = Math.floor(state.focus / N);
    const fc = state.focus % N;
    solution.sort(function (a, b) {
      return (Math.abs(Math.floor(a / N) - fr) + Math.abs(a % N - fc)) -
             (Math.abs(Math.floor(b / N) - fr) + Math.abs(b % N - fc));
    });
    state.hint = solution[0];
    state.hinted = true;
    render();
  }

  function begin(board, hinted) {
    state.start = board;
    state.board = board.slice();
    state.par = L.solve(board, N).length;
    state.moves = 0;
    state.hint = -1;
    state.hinted = !!hinted;
    state.solved = false;
    render();
  }

  function newPuzzle() {
    begin(L.puzzle(N, state.level).board);
  }

  // ── Controls ────────────────────────────────────────────────────────────
  document.querySelectorAll('#level button').forEach(function (b) {
    b.addEventListener('click', function () {
      if (b.dataset.level === state.level) return;
      state.level = b.dataset.level;
      save();
      newPuzzle();
    });
  });

  $('hint').addEventListener('click', showHint);
  // Restart keeps the "hints used" mark: the puzzle has been seen solved-in-part.
  $('restart').addEventListener('click', function () { begin(state.start, state.hinted); });
  $('new-game').addEventListener('click', newPuzzle);

  const MOVES = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] };
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const onCell = cells.indexOf(document.activeElement) >= 0;
    const idle = !document.activeElement || document.activeElement === document.body;
    if (MOVES[e.key] && (onCell || idle)) {
      e.preventDefault();
      const r = Math.min(N - 1, Math.max(0, Math.floor(state.focus / N) + MOVES[e.key][0]));
      const c = Math.min(N - 1, Math.max(0, state.focus % N + MOVES[e.key][1]));
      state.focus = r * N + c;
      drawFocus();
      // A solved board's cells are disabled and can't take focus; the
      // position still moves, ready for the next puzzle.
      cells[state.focus].focus();
    } else if ((e.key === 'h' || e.key === 'H') && !e.repeat) {
      showHint();
    } else if ((e.key === 'n' || e.key === 'N') && !e.repeat) {
      newPuzzle();
    }
  });

  newPuzzle();
})();
