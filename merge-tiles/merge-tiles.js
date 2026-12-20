// Merge Tiles page: wires the rules in game.js to the board, the keyboard
// and swipes.
//
// Animation: every tile is one absolutely positioned element keyed by its
// id, placed with --r/--c and a CSS transform, so a move only changes those
// two properties and the transition slides it. The two tiles of a merge both
// slide to the merged slot as "ghosts" and are removed once the slide is done
// (SLIDE_MS), while the merged tile pops in on top and the new tile appears.
// The state changes at once and the animation only catches up, so quick key
// presses are never dropped: a move that arrives mid-animation first
// finishes the previous one. With prefers-reduced-motion nothing animates and
// ghosts are removed at once.
//
// Swipes are pointer events on the board (touch-action: none): a drag of at
// least 30 px, along its longer axis, is one move.
//
// The game in progress (tiles, score, won/keep-going) and the best score are
// saved in localStorage after each move, so a reload carries on where you
// were. Undo keeps the one previous position in memory only.
//
// `?seed=<n>` in the URL makes the new tiles repeatable (for the tests).
(function () {
  const M = window.MergeTiles;
  const $ = function (id) { return document.getElementById(id); };
  const tilesEl = $('tiles');
  const boardEl = $('board');
  const statusEl = $('status');
  const SLIDE_MS = 120;
  const SWIPE = 30;
  const KEYS = {
    ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
    w: 'up', s: 'down', a: 'left', d: 'right'
  };
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  const seed = new URLSearchParams(location.search).get('seed');
  const random = seed !== null && /^\d+$/.test(seed) ? M.seeded(Number(seed)) : Math.random;

  const state = {
    game: null,
    previous: null, // { game, won, keepGoing } before the last move, for Undo
    won: false,     // reached 2048 this game
    keepGoing: false,
    best: Number(load('merge-tiles:best')) || 0
  };

  function load(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; }
  }

  function store(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }

  function save() {
    store('merge-tiles:game', {
      values: M.values(state.game), score: state.game.score, won: state.won, keepGoing: state.keepGoing
    });
    if (state.game.score > state.best) {
      state.best = state.game.score;
      store('merge-tiles:best', state.best);
    }
  }

  function restore() {
    const s = load('merge-tiles:game');
    if (!s || !Array.isArray(s.values) || s.values.length !== M.SIZE * M.SIZE) return false;
    const ok = s.values.every(function (v) { return v === 0 || (Number.isInteger(v) && v >= 2 && (v & (v - 1)) === 0); });
    if (!ok || !s.values.some(Boolean)) return false;
    state.game = M.fromValues(s.values, Number(s.score) || 0);
    state.won = !!s.won;
    state.keepGoing = !!s.keepGoing;
    return true;
  }

  // ── Tiles ───────────────────────────────────────────────────────────────
  const slots = $('grid');
  for (let i = 0; i < M.SIZE * M.SIZE; i++) {
    const span = document.createElement('span');
    span.setAttribute('aria-hidden', 'true');
    slots.appendChild(span);
  }

  const els = new Map(); // tile id → element
  let ghosts = [];
  let ghostTimer = 0;

  function place(el, at) {
    el.style.setProperty('--r', Math.floor(at / M.SIZE));
    el.style.setProperty('--c', at % M.SIZE);
  }

  function makeTile(tile, at, cls) {
    const el = document.createElement('div');
    el.className = 'tile' + (cls ? ' ' + cls : '');
    el.dataset.v = tile.value;
    el.dataset.digits = String(tile.value).length;
    if (tile.value > M.TARGET) el.classList.add('is-big');
    el.textContent = tile.value;
    place(el, at);
    tilesEl.appendChild(el);
    els.set(tile.id, el);
    return el;
  }

  function clearGhosts() {
    clearTimeout(ghostTimer);
    ghosts.forEach(function (el) { el.remove(); });
    ghosts = [];
  }

  // Draw the whole board from scratch, without animation.
  function drawAll() {
    clearGhosts();
    tilesEl.replaceChildren();
    els.clear();
    state.game.cells.forEach(function (t, i) { if (t) makeTile(t, i); });
  }

  // Animate one move: `r` from M.move, `spawned` from M.spawn.
  function drawMove(r, spawned) {
    clearGhosts();
    els.forEach(function (el) { el.classList.remove('tile--new', 'tile--merged'); });
    const merging = new Set();
    r.merges.forEach(function (m) { m.from.forEach(function (id) { merging.add(id); }); });
    r.slides.forEach(function (s) {
      const el = els.get(s.id);
      if (!el) return;
      place(el, s.to);
      if (merging.has(s.id)) {
        el.classList.add('tile--ghost');
        els.delete(s.id);
        ghosts.push(el);
      }
    });
    r.merges.forEach(function (m) { makeTile({ id: m.id, value: m.value }, m.at, 'tile--merged'); });
    if (spawned.tile) makeTile(spawned.tile, spawned.at, 'tile--new');
    if (reduced.matches) clearGhosts();
    else ghostTimer = setTimeout(clearGhosts, SLIDE_MS);
  }

  // ── Text ────────────────────────────────────────────────────────────────
  function showGain(n) {
    const el = $('gain');
    if (!n || reduced.matches) return;
    el.textContent = '+' + n;
    el.classList.remove('is-shown');
    void el.offsetWidth; // restart the animation
    el.classList.add('is-shown');
  }

  function describe() {
    const v = M.values(state.game);
    const rows = [];
    for (let r = 0; r < M.SIZE; r++) {
      rows.push('Row ' + (r + 1) + ': ' + v.slice(r * M.SIZE, r * M.SIZE + M.SIZE)
        .map(function (x) { return x || 'empty'; }).join(', '));
    }
    // The label lives on the slots grid, not the whole board: role="img"
    // would hide the overlay's buttons, which are inside the board too.
    $('grid').setAttribute('aria-label', 'Board. ' + rows.join('. ') + '.');
  }

  function blocked() {
    return (state.won && !state.keepGoing) || !M.canMove(state.game);
  }

  function drawText() {
    $('score').textContent = state.game.score;
    $('best').textContent = Math.max(state.best, state.game.score);
    $('undo').disabled = !state.previous;
    describe();
    const overlay = $('overlay');
    const winning = state.won && !state.keepGoing;
    const over = !M.canMove(state.game);
    overlay.hidden = !winning && !over;
    $('overlay-title').textContent = winning ? 'You made ' + M.TARGET + '!' : over ? 'No moves left' : '';
    $('keep-going').hidden = !winning;
    $('overlay-undo').hidden = winning || !state.previous;
  }

  function announce(text) { statusEl.textContent = text; }

  // ── Play ────────────────────────────────────────────────────────────────
  function slide(dir) {
    if (blocked()) return;
    const r = M.move(state.game, dir);
    if (!r.moved) return;
    state.previous = { game: state.game, won: state.won, keepGoing: state.keepGoing };
    const spawned = M.spawn(r.game, random);
    state.game = spawned.game;
    drawMove(r, spawned);
    showGain(r.gained);
    let news = '';
    if (!state.won && M.hasWon(state.game)) {
      state.won = true;
      news = 'You made ' + M.TARGET + '! Keep going or start a new game.';
    } else if (!M.canMove(state.game)) {
      news = 'No moves left. Final score ' + state.game.score + '.';
    }
    save();
    drawText();
    announce(news);
  }

  function undo() {
    if (!state.previous) return;
    state.game = state.previous.game;
    state.won = state.previous.won;
    state.keepGoing = state.previous.keepGoing;
    state.previous = null;
    save();
    drawAll();
    drawText();
    announce('Took back the last move.');
  }

  function newGame() {
    state.game = M.newGame(random);
    state.previous = null;
    state.won = false;
    state.keepGoing = false;
    save();
    drawAll();
    drawText();
    announce('');
  }

  // ── Input ───────────────────────────────────────────────────────────────
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (KEYS[key]) {
      e.preventDefault();
      slide(KEYS[key]);
    } else if ((key === 'u' || key === 'z') && !e.repeat) {
      undo();
    }
  });

  let swipe = null;
  boardEl.addEventListener('pointerdown', function (e) {
    if (e.button !== 0 || e.target.closest('button')) return;
    swipe = { x: e.clientX, y: e.clientY, id: e.pointerId };
    try { boardEl.setPointerCapture(e.pointerId); } catch (err) {}
  });
  // On window, so a swipe released past the board's edge still counts
  // (pointer capture alone isn't available for every pointer).
  window.addEventListener('pointerup', function (e) {
    if (!swipe || e.pointerId !== swipe.id) return;
    const dx = e.clientX - swipe.x;
    const dy = e.clientY - swipe.y;
    swipe = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE) return;
    slide(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
  });
  boardEl.addEventListener('pointercancel', function () { swipe = null; });

  $('undo').addEventListener('click', undo);
  $('overlay-undo').addEventListener('click', undo);
  $('new-game').addEventListener('click', newGame);
  $('overlay-new').addEventListener('click', newGame);
  $('keep-going').addEventListener('click', function () {
    state.keepGoing = true;
    save();
    drawText();
    announce('Keep going: aim for ' + M.TARGET * 2 + '.');
  });

  if (restore()) {
    drawAll();
    drawText();
  } else {
    newGame();
  }
})();
