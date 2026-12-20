// Sliding Fifteen page: wires the tray to the rules in puzzle.js.
//
// Tiles are buttons in tile-number order, placed with CSS variables, so a
// slide is a transform transition and the moved tile keeps focus. Clicking
// a tile in the gap's row or column slides it and every tile between it and
// the gap; each tile that moves counts as one move.
//
// The clock starts on the first move and is computed from performance.now()
// timestamps, so a throttled background tab doesn't lose time; the display
// ticks every 200 ms only while a game is running. Best moves and best time
// are kept separately per size (they rarely come from the same game).
(function () {
  const P = window.SlidingPuzzle;
  const $ = function (id) { return document.getElementById(id); };
  const KEY = 'fifteen';
  const trayEl = $('board');

  const saved = load();
  const state = {
    n: saved.size === 3 ? 3 : 4,
    best: Object.assign({}, saved.best),
    tiles: [],
    moves: 0,
    started: 0,
    elapsed: 0,
    solved: false,
    record: [],
    timer: 0
  };

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; }
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify({ size: state.n, best: state.best })); } catch (e) {}
  }

  function clock(ms) {
    const s = Math.floor(ms / 1000);
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  // ── Tray ────────────────────────────────────────────────────────────────
  let tileEls = [];

  function buildTray() {
    trayEl.replaceChildren();
    trayEl.style.setProperty('--n', state.n);
    trayEl.dataset.n = state.n;
    tileEls = [null];
    for (let t = 1; t < state.n * state.n; t++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tile';
      b.textContent = String(t);
      b.addEventListener('click', function () { move(state.tiles.indexOf(t)); });
      trayEl.appendChild(b);
      tileEls.push(b);
    }
  }

  function now() {
    return state.started ? (state.solved ? state.elapsed : performance.now() - state.started) : 0;
  }

  function drawTime() {
    $('time').textContent = clock(now());
  }

  function render() {
    const n = state.n;
    const gap = state.tiles.indexOf(0);
    state.tiles.forEach(function (t, i) {
      if (!t) return;
      const b = tileEls[t];
      const r = Math.floor(i / n), c = i % n;
      b.style.setProperty('--x', c);
      b.style.setProperty('--y', r);
      b.classList.toggle('is-home', t === i + 1);
      b.classList.toggle('is-movable', !state.solved && P.slidePath(state.tiles, n, i).length > 0);
      b.setAttribute('aria-label', 'Tile ' + t + ', row ' + (r + 1) + ', column ' + (c + 1));
      b.disabled = state.solved;
    });
    trayEl.classList.toggle('is-solved', state.solved);
    $('moves').textContent = state.moves;
    drawTime();
    const best = state.best[n];
    $('best').textContent = best ? best.moves + ' · ' + clock(best.ms) : '–';
    document.querySelectorAll('#size button').forEach(function (b) {
      b.setAttribute('aria-pressed', String(Number(b.dataset.size) === n));
    });
    drawStatus(gap);
  }

  function drawStatus(gap) {
    const el = $('status');
    el.replaceChildren();
    if (state.solved) {
      const span = document.createElement('span');
      span.className = 'is-win';
      span.textContent = 'Solved in ' + state.moves + (state.moves === 1 ? ' move, ' : ' moves, ') + clock(state.elapsed) + '!';
      el.appendChild(span);
      if (state.record.length) el.appendChild(document.createTextNode(' New best ' + state.record.join(' and ') + '.'));
      return;
    }
    if (!state.moves) {
      el.textContent = 'Shuffled. The clock starts with your first move.';
      return;
    }
    el.textContent = 'Gap at row ' + (Math.floor(gap / state.n) + 1) + ', column ' + (gap % state.n + 1) + '.';
  }

  // ── Play ────────────────────────────────────────────────────────────────
  function move(i) {
    if (state.solved || i < 0) return false;
    const r = P.slide(state.tiles, state.n, i);
    if (!r.moved) return false;
    if (!state.started) {
      state.started = performance.now();
      state.timer = setInterval(drawTime, 200);
    }
    state.tiles = r.tiles;
    state.moves += r.moved;
    if (P.isSolved(state.tiles)) finish();
    render();
    return true;
  }

  function finish() {
    state.elapsed = performance.now() - state.started;
    state.solved = true;
    clearInterval(state.timer);
    const best = state.best[state.n] || {};
    state.record = [];
    if (best.moves == null || state.moves < best.moves) { best.moves = state.moves; state.record.push('moves'); }
    // A best of 0 ms is real (a one-move solve within one timer tick).
    if (best.ms == null || state.elapsed < best.ms) { best.ms = state.elapsed; state.record.push('time'); }
    state.best[state.n] = best;
    save();
  }

  function newGame() {
    clearInterval(state.timer);
    state.tiles = P.shuffle(state.n);
    state.moves = 0;
    state.started = 0;
    state.elapsed = 0;
    state.solved = false;
    state.record = [];
    render();
  }

  // ── Controls ────────────────────────────────────────────────────────────
  document.querySelectorAll('#size button').forEach(function (b) {
    b.addEventListener('click', function () {
      const n = Number(b.dataset.size);
      if (n === state.n) return;
      state.n = n;
      save();
      buildTray();
      newGame();
    });
  });

  $('new-game').addEventListener('click', newGame);

  // Arrows push the tile on the far side of the gap into it (← moves the
  // tile right of the gap leftward). Only a real move cancels scrolling.
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^Arrow/.test(e.key)) {
      if (move(P.arrowTarget(state.tiles, state.n, e.key))) e.preventDefault();
    } else if ((e.key === 'n' || e.key === 'N') && !e.repeat) {
      newGame();
    }
  });

  buildTray();
  newGame();
})();
