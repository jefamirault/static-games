// Tic-Tac-Toe page: wires the board to the rules in game.js. Against the
// computer you are always X; who moves first alternates every game, so the
// computer opens every other one.
(function () {
  const T = window.TicTacToe;
  const $ = function (id) { return document.getElementById(id); };
  const boardEl = $('board');
  const statusEl = $('status');
  const COMPUTER_DELAY = 450;

  // Options and score survive a reload.
  const saved = load();
  const state = {
    mode: saved.mode === 'friend' ? 'friend' : 'computer',
    level: ['easy', 'medium', 'hard'].indexOf(saved.level) >= 0 ? saved.level : 'medium',
    score: Object.assign({ X: 0, O: 0, draw: 0 }, saved.score),
    starter: 'X',
    board: [],
    turn: 'X',
    over: false,
    pending: 0
  };

  function load() {
    try { return JSON.parse(localStorage.getItem('tictactoe') || '{}') || {}; } catch (e) { return {}; }
  }

  function save() {
    try {
      localStorage.setItem('tictactoe', JSON.stringify({ mode: state.mode, level: state.level, score: state.score }));
    } catch (e) {}
  }

  // ── Board ───────────────────────────────────────────────────────────────
  const SVG = 'http://www.w3.org/2000/svg';
  function markSvg(player) {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('aria-hidden', 'true');
    const shapes = player === 'X'
      ? [['line', { x1: 15, y1: 15, x2: 85, y2: 85 }], ['line', { x1: 85, y1: 15, x2: 15, y2: 85 }]]
      : [['circle', { cx: 50, cy: 50, r: 36 }]];
    shapes.forEach(function (s) {
      const node = document.createElementNS(SVG, s[0]);
      Object.keys(s[1]).forEach(function (k) { node.setAttribute(k, s[1][k]); });
      node.setAttribute('pathLength', '100');
      svg.appendChild(node);
    });
    return svg;
  }

  const cells = [];
  for (let i = 0; i < 9; i++) {
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'cell';
    cell.addEventListener('click', function () { humanMove(i); });
    boardEl.appendChild(cell);
    cells.push(cell);
  }

  function computersTurn() {
    return state.mode === 'computer' && state.turn === 'O' && !state.over;
  }

  function drawBoard() {
    const r = T.result(state.board);
    const win = r && r.line ? r.line : [];
    boardEl.dataset.turn = state.over || computersTurn() ? '' : state.turn;
    boardEl.classList.toggle('is-over', state.over);
    cells.forEach(function (cell, i) {
      const mark = state.board[i];
      const row = Math.floor(i / 3) + 1;
      const col = (i % 3) + 1;
      cell.disabled = !!mark || state.over || computersTurn();
      cell.dataset.preview = state.turn;
      cell.classList.toggle('cell--x', mark === 'X');
      cell.classList.toggle('cell--o', mark === 'O');
      cell.classList.toggle('is-win', win.indexOf(i) >= 0);
      cell.setAttribute('aria-label', 'Row ' + row + ', column ' + col + ', ' + (mark || 'empty'));
      // Only add the SVG when the mark is new, so earlier marks don't redraw.
      if (mark && !cell.firstChild) cell.appendChild(markSvg(mark));
      if (!mark && cell.firstChild) cell.replaceChildren();
    });
  }

  function setStatus(parts) {
    statusEl.replaceChildren();
    parts.forEach(function (p) {
      if (typeof p === 'string') return statusEl.appendChild(document.createTextNode(p));
      const span = document.createElement('span');
      span.className = 'mark-' + p.mark.toLowerCase();
      span.textContent = p.text;
      statusEl.appendChild(span);
    });
  }

  function drawStatus() {
    const r = T.result(state.board);
    if (r && r.draw) return setStatus(['A draw. ', 'Nobody wins.']);
    if (r) {
      if (state.mode === 'computer') {
        return setStatus(r.winner === 'X' ? [{ mark: 'X', text: 'You win!' }] : [{ mark: 'O', text: 'The computer wins.' }]);
      }
      return setStatus([{ mark: r.winner, text: r.winner }, ' wins!']);
    }
    if (computersTurn()) return setStatus([{ mark: 'O', text: 'Computer' }, ' is thinking…']);
    if (state.mode === 'computer') return setStatus(['Your move (', { mark: 'X', text: 'X' }, ')']);
    return setStatus([{ mark: state.turn, text: state.turn }, ' to move']);
  }

  function drawScore() {
    $('score-x').textContent = state.score.X;
    $('score-o').textContent = state.score.O;
    $('score-draw').textContent = state.score.draw;
    $('label-x').textContent = state.mode === 'computer' ? 'You (X)' : 'X';
    $('label-o').textContent = state.mode === 'computer' ? 'Computer (O)' : 'O';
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
  function place(i) {
    if (state.over || state.board[i]) return;
    state.board[i] = state.turn;
    const r = T.result(state.board);
    if (r) {
      state.over = true;
      state.score[r.draw ? 'draw' : r.winner] += 1;
      save();
    } else {
      state.turn = T.other(state.turn);
    }
    render();
    if (computersTurn()) scheduleComputer();
  }

  function humanMove(i) {
    if (computersTurn()) return;
    place(i);
  }

  function scheduleComputer() {
    clearTimeout(state.pending);
    state.pending = setTimeout(function () {
      if (!computersTurn()) return;
      place(T.computerMove(state.board, 'O', state.level));
    }, COMPUTER_DELAY);
  }

  // A new game alternates who starts. `fresh` (after changing opponent or
  // resetting the score) starts over with X.
  function newGame(fresh) {
    clearTimeout(state.pending);
    state.starter = fresh ? 'X' : T.other(state.starter);
    state.board = Array(9).fill(null);
    state.turn = state.starter;
    state.over = false;
    cells.forEach(function (c) { c.replaceChildren(); });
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

  // 1–9 laid out like a phone keypad: 1 is the top-left square.
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (/^[1-9]$/.test(e.key)) {
      const i = Number(e.key) - 1;
      if (!cells[i].disabled) humanMove(i);
    } else if (e.key === 'n' || e.key === 'N') {
      newGame(false);
    }
  });

  // The first game of a visit starts with X; newGame(false) flips the
  // starter, so seed it with O.
  state.starter = 'O';
  newGame(false);
})();
