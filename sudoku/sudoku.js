// Sudoku page: wires the generator and rules in game.js to the DOM.
//
// A move is a list of cell changes [{ i, v0, n0, v1, n1 }] (value and notes
// bitmask before and after), so undo/redo is just replaying them backwards
// or forwards. Placing a number also clears that digit from the notes of its
// row, column and box, in the same move, so one undo brings them all back.
//
// The timer adds up performance.now() deltas only while the tab is visible
// and the game unsolved, so a background tab doesn't count against you.
//
// Saved in localStorage:
//   sudoku:game      the puzzle, solution, your numbers and notes, time,
//                    hints used and the undo/redo history: a reload resumes
//   sudoku:settings  difficulty for new games, conflict highlighting
//   sudoku:best      best time per difficulty (solves without hints only)
(function () {
  const S = window.Sudoku;
  const $ = function (id) { return document.getElementById(id); };
  const LEVELS = ['easy', 'medium', 'hard'];
  const LEVEL_NAMES = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
  const MAX_HISTORY = 500;

  function load(key, fallback) {
    try {
      const v = JSON.parse(localStorage.getItem(key));
      return v == null ? fallback : v;
    } catch (e) { return fallback; }
  }
  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }

  const savedSettings = load('sudoku:settings', {});
  const settings = {
    level: LEVELS.indexOf(savedSettings.level) >= 0 ? savedSettings.level : 'easy',
    conflicts: savedSettings.conflicts !== false
  };
  let best = load('sudoku:best', {});
  if (typeof best !== 'object' || Array.isArray(best)) best = {};

  let game = null;
  let selected = 40;
  let notesMode = false;
  let wrong = new Set(); // cells marked by Check, until the next edit

  // ── Saved game ─────────────────────────────────────────────────────────
  function digits(s) { return typeof s === 'string' && /^[0-9]{81}$/.test(s); }

  // Trust a saved game only if it is internally consistent: a valid solved
  // grid, givens that match it, and your numbers keeping the givens.
  function validGame(g) {
    if (!g || !digits(g.puzzle) || !digits(g.solution) || !digits(g.values)) return null;
    const puzzle = S.parse(g.puzzle), solution = S.parse(g.solution), values = S.parse(g.values);
    if (!S.isSolved(solution)) return null;
    for (let i = 0; i < 81; i++) {
      if (puzzle[i] && (puzzle[i] !== solution[i] || values[i] !== puzzle[i])) return null;
    }
    const notes = Array.isArray(g.notes) && g.notes.length === 81
      ? g.notes.map(function (n) { return (Number(n) & 0x3fe) || 0; })
      : Array(81).fill(0);
    const cleanMoves = function (list) {
      if (!Array.isArray(list)) return [];
      return list.filter(function (m) {
        return Array.isArray(m) && m.every(function (c) {
          return c && c.i >= 0 && c.i < 81 && !puzzle[c.i] &&
            [c.v0, c.v1].every(function (v) { return Number.isInteger(v) && v >= 0 && v <= 9; }) &&
            [c.n0, c.n1].every(Number.isInteger);
        });
      }).slice(-MAX_HISTORY);
    };
    return {
      level: LEVELS.indexOf(g.level) >= 0 ? g.level : 'medium',
      puzzle: puzzle,
      solution: solution,
      values: values,
      notes: notes,
      elapsed: Math.max(0, Number(g.elapsed) || 0),
      hints: Math.max(0, Math.floor(Number(g.hints) || 0)),
      done: S.isSolved(values),
      undo: cleanMoves(g.undo),
      redo: cleanMoves(g.redo),
      selected: Number.isInteger(g.selected) && g.selected >= 0 && g.selected < 81 ? g.selected : 40
    };
  }

  function saveGame() {
    if (!game) return;
    save('sudoku:game', {
      level: game.level,
      puzzle: S.stringify(game.puzzle),
      solution: S.stringify(game.solution),
      values: S.stringify(game.values),
      notes: game.notes,
      elapsed: Math.round(game.elapsed),
      hints: game.hints,
      undo: game.undo,
      redo: game.redo,
      selected: selected
    });
  }

  function saveSettings() { save('sudoku:settings', settings); }

  // ── Board ──────────────────────────────────────────────────────────────
  const boardEl = $('board');
  const cells = [];
  for (let i = 0; i < 81; i++) {
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'cell';
    if (S.COL[i] === 2 || S.COL[i] === 5) cell.classList.add('edge-r');
    if (S.ROW[i] === 2 || S.ROW[i] === 5) cell.classList.add('edge-b');
    cell.tabIndex = -1;
    const value = document.createElement('span');
    value.className = 'value';
    const notes = document.createElement('span');
    notes.className = 'notes';
    for (let d = 1; d <= 9; d++) notes.appendChild(document.createElement('span'));
    cell.append(value, notes);
    cell.addEventListener('click', function () { select(i, false); });
    boardEl.appendChild(cell);
    cells.push(cell);
  }

  const padButtons = [];
  for (let d = 1; d <= 9; d++) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'digit';
    b.textContent = String(d);
    b.dataset.digit = String(d);
    b.addEventListener('click', function () { enter(d); });
    $('pad').appendChild(b);
    padButtons.push(b);
  }

  function formatTime(ms) {
    const s = Math.floor(ms / 1000);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = String(s % 60).padStart(2, '0');
    return h ? h + ':' + String(m).padStart(2, '0') + ':' + sec : m + ':' + sec;
  }

  function render() {
    const conflicts = settings.conflicts ? S.conflicts(game.values) : new Set();
    const selValue = game.values[selected];
    cells.forEach(function (cell, i) {
      const v = game.values[i];
      const given = !!game.puzzle[i];
      const peer = i !== selected && (S.ROW[i] === S.ROW[selected] || S.COL[i] === S.COL[selected] || S.BOX[i] === S.BOX[selected]);
      cell.classList.toggle('is-given', given);
      cell.classList.toggle('is-selected', i === selected);
      cell.classList.toggle('is-peer', peer);
      cell.classList.toggle('is-same', !!selValue && v === selValue && i !== selected);
      cell.classList.toggle('is-conflict', conflicts.has(i) && !given);
      cell.classList.toggle('is-clash', conflicts.has(i) && given);
      cell.classList.toggle('is-wrong', wrong.has(i));
      cell.tabIndex = i === selected ? 0 : -1;
      cell.firstChild.textContent = v ? String(v) : '';
      const noteSpans = cell.lastChild.children;
      for (let d = 1; d <= 9; d++) {
        const on = !v && (game.notes[i] & (1 << d));
        noteSpans[d - 1].textContent = on ? String(d) : '';
        noteSpans[d - 1].classList.toggle('is-same', !!on && d === selValue);
      }
      let label = 'Row ' + (S.ROW[i] + 1) + ', column ' + (S.COL[i] + 1) + ': ';
      if (v) label += v + (given ? ', given' : '');
      else {
        const ns = [];
        for (let d = 1; d <= 9; d++) if (game.notes[i] & (1 << d)) ns.push(d);
        label += 'empty' + (ns.length ? ', notes ' + ns.join(' ') : '');
      }
      if (wrong.has(i)) label += ', wrong';
      else if (conflicts.has(i)) label += ', conflict';
      cell.setAttribute('aria-label', label);
    });
    boardEl.classList.toggle('is-solved', game.done);

    const counts = Array(10).fill(0);
    game.values.forEach(function (v) { counts[v]++; });
    padButtons.forEach(function (b, k) {
      b.classList.toggle('is-complete', counts[k + 1] >= 9);
      b.disabled = game.done;
    });

    $('notes').setAttribute('aria-pressed', String(notesMode));
    $('undo').disabled = game.done || !game.undo.length;
    $('redo').disabled = game.done || !game.redo.length;
    ['erase', 'hint', 'check'].forEach(function (id) { $(id).disabled = game.done; });
    $('notes').disabled = game.done;
    document.querySelectorAll('#level button').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.level === settings.level));
    });
    $('show-conflicts').checked = settings.conflicts;
    $('game-level').textContent = LEVEL_NAMES[game.level];
    $('best').textContent = best[game.level] ? 'Best ' + formatTime(best[game.level]) : '';
    drawTimer();
  }

  function drawTimer() {
    $('timer').textContent = formatTime(game.elapsed);
  }

  function say(text) { $('status').textContent = text; }

  // ── Editing ────────────────────────────────────────────────────────────
  function apply(move, forward) {
    move.forEach(function (c) {
      game.values[c.i] = forward ? c.v1 : c.v0;
      game.notes[c.i] = forward ? c.n1 : c.n0;
    });
  }

  function commit(move) {
    if (!move.length) return;
    apply(move, true);
    game.undo.push(move);
    if (game.undo.length > MAX_HISTORY) game.undo.shift();
    game.redo = [];
    afterEdit();
  }

  function afterEdit() {
    wrong = new Set();
    if (!game.done && S.isSolved(game.values) && game.values.every(function (v, i) { return v === game.solution[i]; })) {
      finish();
    } else {
      say('');
    }
    saveGame();
    render();
  }

  function finish() {
    tick();
    game.done = true;
    let text = 'Solved in ' + formatTime(game.elapsed) + '!';
    if (game.hints) {
      text += ' (' + game.hints + (game.hints === 1 ? ' hint' : ' hints') + ', so no best time)';
    } else if (!best[game.level] || game.elapsed < best[game.level]) {
      best[game.level] = Math.round(game.elapsed);
      save('sudoku:best', best);
      text += ' A new best for ' + LEVEL_NAMES[game.level] + '.';
    }
    say(text);
  }

  function editable(i) {
    if (game.done) return false;
    if (game.puzzle[i]) { say('That number is part of the puzzle.'); return false; }
    return true;
  }

  // Put digit d in the selected cell: a number, or a note in notes mode.
  // Entering the number a cell already holds clears it.
  function enter(d) {
    const i = selected;
    if (!editable(i)) return;
    const v = game.values[i], n = game.notes[i];
    if (notesMode) {
      if (v) { say('Clear the number first to add notes.'); return; }
      commit([{ i: i, v0: v, n0: n, v1: 0, n1: n ^ (1 << d) }]);
      return;
    }
    if (v === d) { commit([{ i: i, v0: v, n0: n, v1: 0, n1: 0 }]); return; }
    const move = [{ i: i, v0: v, n0: n, v1: d, n1: 0 }];
    S.PEERS[i].forEach(function (j) {
      if (!game.values[j] && (game.notes[j] & (1 << d))) {
        move.push({ i: j, v0: 0, n0: game.notes[j], v1: 0, n1: game.notes[j] & ~(1 << d) });
      }
    });
    commit(move);
  }

  function erase() {
    const i = selected;
    if (!editable(i)) return;
    if (!game.values[i] && !game.notes[i]) return;
    commit([{ i: i, v0: game.values[i], n0: game.notes[i], v1: 0, n1: 0 }]);
  }

  function undo() {
    if (game.done || !game.undo.length) return;
    const move = game.undo.pop();
    apply(move, false);
    game.redo.push(move);
    selected = move[0].i;
    afterEdit();
  }

  function redo() {
    if (game.done || !game.redo.length) return;
    const move = game.redo.pop();
    apply(move, true);
    game.undo.push(move);
    selected = move[0].i;
    afterEdit();
  }

  // Reveal the selected cell if it's empty or wrong, otherwise the first
  // empty or wrong cell in reading order.
  function hint() {
    if (game.done) return;
    const needs = function (i) { return !game.puzzle[i] && game.values[i] !== game.solution[i]; };
    let i = needs(selected) ? selected : -1;
    for (let k = 0; i < 0 && k < 81; k++) if (needs(k)) i = k;
    if (i < 0) return;
    selected = i;
    game.hints++;
    const d = game.solution[i];
    notesMode = false;
    const move = [{ i: i, v0: game.values[i], n0: game.notes[i], v1: d, n1: 0 }];
    S.PEERS[i].forEach(function (j) {
      if (!game.values[j] && (game.notes[j] & (1 << d))) {
        move.push({ i: j, v0: 0, n0: game.notes[j], v1: 0, n1: game.notes[j] & ~(1 << d) });
      }
    });
    commit(move);
    if (!game.done) say('Hint: row ' + (S.ROW[i] + 1) + ', column ' + (S.COL[i] + 1) + ' is ' + d + '.');
    cells[i].focus();
  }

  function check() {
    if (game.done) return;
    const bad = new Set();
    game.values.forEach(function (v, i) { if (v && !game.puzzle[i] && v !== game.solution[i]) bad.add(i); });
    wrong = bad;
    render();
    say(bad.size ? bad.size + (bad.size === 1 ? ' number is wrong.' : ' numbers are wrong.') : 'No mistakes so far.');
  }

  function select(i, focus) {
    selected = i;
    render();
    if (focus !== false) cells[i].focus();
    saveGame();
  }

  // ── Timer ──────────────────────────────────────────────────────────────
  let lastTick = performance.now();
  let lastSave = 0;
  function running() {
    return game && !game.done && document.visibilityState === 'visible';
  }
  function tick() {
    const now = performance.now();
    if (running()) game.elapsed += now - lastTick;
    lastTick = now;
  }
  setInterval(function () {
    if (!game) return;
    tick();
    drawTimer();
    if (performance.now() - lastSave > 5000 && running()) { lastSave = performance.now(); saveGame(); }
  }, 250);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') {
      // Count up to the moment the tab was hidden, then stop.
      const now = performance.now();
      if (game && !game.done) game.elapsed += now - lastTick;
      lastTick = now;
      saveGame();
    } else {
      lastTick = performance.now();
    }
  });
  window.addEventListener('pagehide', function () { tick(); saveGame(); });

  // ── New game ───────────────────────────────────────────────────────────
  function newGame() {
    const g = S.generate(settings.level);
    game = {
      level: settings.level,
      puzzle: g.puzzle,
      solution: g.solution,
      values: g.puzzle.slice(),
      notes: Array(81).fill(0),
      elapsed: 0,
      hints: 0,
      done: false,
      undo: [],
      redo: []
    };
    lastTick = performance.now();
    wrong = new Set();
    notesMode = false;
    selected = game.puzzle.indexOf(0);
    saveGame();
    render();
    say('New ' + LEVEL_NAMES[game.level] + ' puzzle: ' + game.puzzle.filter(Boolean).length + ' clues.');
  }

  // ── Controls ───────────────────────────────────────────────────────────
  // Picking a difficulty sets it for the next game; New game starts one.
  // That way a misclick never throws away a game in progress.
  document.querySelectorAll('#level button').forEach(function (b) {
    b.addEventListener('click', function () {
      settings.level = b.dataset.level;
      saveSettings();
      render();
      if (game.level !== settings.level && !game.done) say(LEVEL_NAMES[settings.level] + ' is set for your next game: press New game.');
    });
  });
  $('new-game').addEventListener('click', newGame);
  $('notes').addEventListener('click', function () { notesMode = !notesMode; render(); });
  $('undo').addEventListener('click', undo);
  $('redo').addEventListener('click', redo);
  $('erase').addEventListener('click', erase);
  $('hint').addEventListener('click', hint);
  $('check').addEventListener('click', check);
  $('show-conflicts').addEventListener('change', function () {
    settings.conflicts = $('show-conflicts').checked;
    saveSettings();
    render();
  });

  const ARROWS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
  document.addEventListener('keydown', function (e) {
    if (e.altKey || !game) return;
    if (e.target.closest && e.target.closest('input, textarea, select')) return;
    const k = e.key;
    if (e.ctrlKey || e.metaKey) {
      if (k === 'z' || k === 'Z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if (k === 'y' || k === 'Y') { e.preventDefault(); redo(); }
      return;
    }
    if (ARROWS.indexOf(k) >= 0) {
      e.preventDefault();
      const r = S.ROW[selected], c = S.COL[selected];
      let nr = r, nc = c;
      if (k === 'ArrowUp') nr = Math.max(0, r - 1);
      if (k === 'ArrowDown') nr = Math.min(8, r + 1);
      if (k === 'ArrowLeft') nc = Math.max(0, c - 1);
      if (k === 'ArrowRight') nc = Math.min(8, c + 1);
      select(nr * 9 + nc);
      return;
    }
    if (e.repeat) return;
    if (/^[1-9]$/.test(k)) { e.preventDefault(); enter(Number(k)); }
    else if (k === '0' || k === 'Backspace' || k === 'Delete') { e.preventDefault(); erase(); }
    else if ((k === 'n' || k === 'N') && !game.done) { notesMode = !notesMode; render(); say(notesMode ? 'Notes on.' : 'Notes off.'); }
  });

  game = validGame(load('sudoku:game', null));
  if (game) {
    selected = game.selected;
    render();
    say(game.done ? 'Solved. Press New game for another.' : 'Welcome back: your game is where you left it.');
  } else {
    newGame();
  }
})();
