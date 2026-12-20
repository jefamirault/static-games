// Four in a Row page: wires the board to the rules in board.js. Against the
// computer you are always blue (X internally); who moves first alternates
// every game, so the computer opens every other one.
//
// Each column is one <button>: a click anywhere in it drops a disc, and the
// keyboard moves between 7 targets instead of 42. Columns use aria-disabled
// rather than disabled so a keyboard user's focus stays put while the
// computer thinks. The computer waits for the falling disc to land before it
// moves; its search runs on the main thread, which is fine at under ~70 ms.
(function () {
  const F = window.FourInARow;
  const $ = function (id) { return document.getElementById(id); };
  const boardEl = $('board');
  const COMPUTER_DELAY = 500;
  const NAME = { X: 'Blue', O: 'Amber' };
  const KEY = 'four-in-a-row';

  // Options and score survive a reload.
  const saved = load();
  const state = {
    mode: saved.mode === 'friend' ? 'friend' : 'computer',
    level: ['easy', 'medium', 'hard'].indexOf(saved.level) >= 0 ? saved.level : 'medium',
    score: Object.assign({ X: 0, O: 0, draw: 0 }, saved.score),
    starter: 'X',
    board: F.emptyBoard(),
    turn: 'X',
    over: false,
    last: -1,
    pending: 0
  };

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; }
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ mode: state.mode, level: state.level, score: state.score }));
    } catch (e) {}
  }

  // ── Board ───────────────────────────────────────────────────────────────
  const cols = [];
  const slots = [];
  for (let c = 0; c < F.COLS; c++) {
    const col = document.createElement('button');
    col.type = 'button';
    col.className = 'col';
    col.dataset.col = c;
    col.addEventListener('click', function () { humanMove(c); });
    for (let r = 0; r < F.ROWS; r++) {
      const slot = document.createElement('span');
      slot.className = 'slot';
      col.appendChild(slot);
      slots[r * F.COLS + c] = slot;
    }
    boardEl.appendChild(col);
    cols.push(col);
  }

  function computersTurn() {
    return state.mode === 'computer' && state.turn === 'O' && !state.over;
  }

  function drawBoard() {
    const r = F.result(state.board);
    const win = r && r.line ? r.line : [];
    boardEl.dataset.turn = state.over || computersTurn() ? '' : state.turn;
    boardEl.classList.toggle('is-over', state.over);
    slots.forEach(function (slot, i) {
      const mark = state.board[i];
      slot.classList.toggle('is-win', win.indexOf(i) >= 0);
      slot.classList.remove('is-next');
      const disc = slot.firstChild;
      if (mark && !disc) {
        const d = document.createElement('span');
        d.className = 'disc disc--' + mark.toLowerCase();
        if (i === state.last) {
          d.classList.add('is-new');
          d.style.setProperty('--fall', Math.floor(i / F.COLS) + 1);
        }
        slot.appendChild(d);
      } else if (!mark && disc) {
        slot.replaceChildren();
      }
    });
    cols.forEach(function (col, c) {
      const row = F.landingRow(state.board, c);
      if (row >= 0) slots[row * F.COLS + c].classList.add('is-next');
      col.setAttribute('aria-disabled', String(row < 0 || state.over || computersTurn()));
      // Bottom to top, as a player reads a column.
      const discs = [];
      for (let r = F.ROWS - 1; r >= 0; r--) {
        const m = state.board[r * F.COLS + c];
        if (m) discs.push(NAME[m].toLowerCase());
      }
      col.setAttribute('aria-label', 'Column ' + (c + 1) + ': ' +
        (discs.length ? discs.join(', ') : 'empty') + (row < 0 ? ' (full)' : ''));
    });
  }

  function setStatus(parts) {
    const statusEl = $('status');
    statusEl.replaceChildren();
    parts.forEach(function (p) {
      if (typeof p === 'string') return statusEl.appendChild(document.createTextNode(p));
      const span = document.createElement('span');
      span.className = 'mark-' + p.mark.toLowerCase();
      span.textContent = p.text;
      statusEl.appendChild(span);
    });
  }

  // "Computer played 4. " / "Blue played 4. ": where the last disc went,
  // for anyone not watching it fall.
  function lastMove() {
    if (state.last < 0) return [];
    const who = state.board[state.last];
    const name = state.mode === 'computer' ? (who === 'O' ? 'Computer' : 'You') : NAME[who];
    return [{ mark: who, text: name }, ' played ' + (state.last % F.COLS + 1) + '. '];
  }

  function drawStatus() {
    const r = F.result(state.board);
    if (r && r.draw) return setStatus(['The board is full: a draw.']);
    if (r) {
      if (state.mode === 'computer') {
        return setStatus(r.winner === 'X' ? [{ mark: 'X', text: 'You win!' }] : [{ mark: 'O', text: 'The computer wins.' }]);
      }
      return setStatus([{ mark: r.winner, text: NAME[r.winner] }, ' wins!']);
    }
    if (computersTurn()) return setStatus([{ mark: 'O', text: 'Computer' }, ' is thinking…']);
    if (state.mode === 'computer') return setStatus(lastMove().concat(['Your move (', { mark: 'X', text: 'blue' }, ')']));
    return setStatus(lastMove().concat([{ mark: state.turn, text: NAME[state.turn] }, ' to move']));
  }

  function drawScore() {
    $('score-x').textContent = state.score.X;
    $('score-o').textContent = state.score.O;
    $('score-draw').textContent = state.score.draw;
    $('label-x').textContent = state.mode === 'computer' ? 'You' : NAME.X;
    $('label-o').textContent = state.mode === 'computer' ? 'Computer' : NAME.O;
  }

  function drawOptions() {
    document.querySelectorAll('#mode button').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.mode === state.mode));
    });
    document.querySelectorAll('#level button').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.level === state.level));
    });
    $('level').hidden = state.mode !== 'computer';
  }

  function render() {
    drawBoard();
    drawStatus();
    drawScore();
    drawOptions();
  }

  // ── Play ────────────────────────────────────────────────────────────────
  function place(c) {
    if (state.over) return;
    const cell = F.drop(state.board, c, state.turn);
    if (cell < 0) return;
    state.last = cell;
    const r = F.result(state.board);
    if (r) {
      state.over = true;
      state.score[r.draw ? 'draw' : r.winner] += 1;
      save();
    } else {
      state.turn = F.other(state.turn);
    }
    render();
    if (computersTurn()) scheduleComputer();
  }

  function humanMove(c) {
    if (computersTurn()) return;
    place(c);
  }

  function scheduleComputer() {
    clearTimeout(state.pending);
    state.pending = setTimeout(function () {
      if (!computersTurn()) return;
      place(F.computerMove(state.board, 'O', state.level));
    }, COMPUTER_DELAY);
  }

  // A new game alternates who starts. `fresh` (after changing opponent or
  // resetting the score) starts over with blue.
  function newGame(fresh) {
    clearTimeout(state.pending);
    state.starter = fresh ? 'X' : F.other(state.starter);
    state.board = F.emptyBoard();
    state.turn = state.starter;
    state.over = false;
    state.last = -1;
    render();
    if (computersTurn()) scheduleComputer();
  }

  // ── Controls ────────────────────────────────────────────────────────────
  document.querySelectorAll('#mode button').forEach(function (b) {
    b.addEventListener('click', function () {
      if (b.dataset.mode === state.mode) return;
      state.mode = b.dataset.mode;
      state.score = { X: 0, O: 0, draw: 0 };
      save();
      newGame(true);
    });
  });

  // Changing difficulty keeps the score and the game in progress: the new
  // level applies from the computer's next move.
  document.querySelectorAll('#level button').forEach(function (b) {
    b.addEventListener('click', function () {
      state.level = b.dataset.level;
      save();
      drawOptions();
    });
  });

  $('new-game').addEventListener('click', function () { newGame(false); });
  $('reset-score').addEventListener('click', function () {
    state.score = { X: 0, O: 0, draw: 0 };
    save();
    newGame(true);
  });

  // 1–7 drop straight into a column. ← → move focus between columns (from
  // anywhere but another control), and Enter or Space, the focused button's
  // own keys, drop there.
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const active = document.activeElement;
    const onCol = cols.indexOf(active);
    if (/^[1-7]$/.test(e.key)) {
      const c = Number(e.key) - 1;
      if (cols[c].getAttribute('aria-disabled') !== 'true') humanMove(c);
    } else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') &&
               (onCol >= 0 || !active || active === document.body)) {
      e.preventDefault();
      const step = e.key === 'ArrowLeft' ? -1 : 1;
      const next = onCol < 0 ? 3 : (onCol + step + F.COLS) % F.COLS;
      cols[next].focus();
    } else if (e.key === 'n' || e.key === 'N') {
      newGame(false);
    }
  });

  // The first game of a visit starts with blue; newGame(false) flips the
  // starter, so seed it with amber.
  state.starter = 'O';
  newGame(false);
})();
