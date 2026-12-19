// Snake page: wires the rules in game.js to a <canvas>, the keyboard, the
// on-screen pad and swipes.
//
// Timing: a fixed-timestep loop. requestAnimationFrame only measures elapsed
// time; the snake moves once per Snake.tickMs(score) of it, however many
// frames that spans, so it moves at the same speed at 30, 60 or 144 Hz. A
// long gap (a stalled tab) is capped at 250 ms so the snake never jumps
// several cells at once, and the game pauses itself when the tab is hidden.
// The board is redrawn only after a move or a resize, not on every frame.
//
// Crisp canvas: the backing store is the canvas's CSS size times
// devicePixelRatio, and the context is scaled by the same factor, so drawing
// happens in CSS pixels and stays sharp on high-DPI screens.
//
// Swipes are pointer events on the canvas (touch-action: none): once a
// finger has moved 24 px along one axis that's a turn, and the start point
// resets so a single drag can steer around a corner and on. A tap without a
// swipe starts, pauses or resumes.
//
// `?seed=<n>` in the URL makes food placement repeatable, and
// window.SnakePage exposes the live game for the browser tests.
(function () {
  const S = window.Snake;
  const $ = function (id) { return document.getElementById(id); };
  const canvas = $('board');
  const ctx = canvas.getContext('2d');
  const overlayEl = $('overlay');
  const statusEl = $('status');
  const COLS = 20;
  const ROWS = 20;
  const SWIPE = 24;
  const KEYS = {
    ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
    w: 'up', s: 'down', a: 'left', d: 'right'
  };

  const seed = new URLSearchParams(location.search).get('seed');
  const random = seed !== null && /^\d+$/.test(seed) ? S.seeded(Number(seed)) : Math.random;

  const state = {
    wrap: load('snake:wrap') === true,
    best: Object.assign({ walls: 0, wrap: 0 }, load('snake:best')),
    game: null,
    phase: 'ready', // ready | running | paused | over
    startBest: 0,   // the best score when this game began
    raf: 0,
    last: 0,
    acc: 0
  };

  function load(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; }
  }

  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }

  function mode() { return state.wrap ? 'wrap' : 'walls'; }

  // ── Drawing ─────────────────────────────────────────────────────────────
  let cssSize = 0;

  function resize() {
    const size = canvas.getBoundingClientRect().width;
    const dpr = window.devicePixelRatio || 1;
    if (!size) return;
    cssSize = size;
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    ctx.setTransform(canvas.width / size, 0, 0, canvas.height / size, 0, 0);
    draw();
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    ctx.fill();
  }

  // Head #a8d98a fading to a deeper green at the tail.
  function segmentColor(i, n) {
    const t = n > 1 ? i / (n - 1) : 0;
    const mix = function (a, b) { return Math.round(a + (b - a) * t); };
    return 'rgb(' + mix(168, 70) + ',' + mix(217, 128) + ',' + mix(138, 66) + ')';
  }

  function draw() {
    const g = state.game;
    if (!g || !cssSize) return;
    const c = cssSize / COLS;
    ctx.clearRect(0, 0, cssSize, cssSize);

    // A faint checkerboard so the grid reads without lines.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
    for (let y = 0; y < ROWS; y++) {
      for (let x = (y % 2); x < COLS; x += 2) ctx.fillRect(x * c, y * c, c, c);
    }

    if (g.food) {
      const fx = (g.food.x + 0.5) * c;
      const fy = (g.food.y + 0.5) * c;
      ctx.fillStyle = '#f0b35a';
      ctx.beginPath();
      ctx.arc(fx, fy, c * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.beginPath();
      ctx.arc(fx - c * 0.1, fy - c * 0.1, c * 0.09, 0, Math.PI * 2);
      ctx.fill();
    }

    const inset = c * 0.12;
    const n = g.snake.length;
    // Tail first, so the head is drawn on top.
    for (let i = n - 1; i >= 0; i--) {
      const p = g.snake[i];
      ctx.fillStyle = segmentColor(i, n);
      roundRect(p.x * c + inset, p.y * c + inset, c - 2 * inset, c - 2 * inset, c * 0.22);
      // Bridge the gap to the next segment toward the head, unless the body
      // wraps across the edge there.
      if (i > 0) {
        const q = g.snake[i - 1];
        if (Math.abs(p.x - q.x) + Math.abs(p.y - q.y) === 1) {
          const x0 = Math.min(p.x, q.x) * c + inset;
          const y0 = Math.min(p.y, q.y) * c + inset;
          const w = (Math.abs(p.x - q.x) + 1) * c - 2 * inset;
          const h = (Math.abs(p.y - q.y) + 1) * c - 2 * inset;
          ctx.fillRect(p.x === q.x ? x0 : x0 + c * 0.3, p.y === q.y ? y0 : y0 + c * 0.3,
                       p.x === q.x ? w : w - c * 0.6, p.y === q.y ? h : h - c * 0.6);
        }
      }
    }

    // Eyes, set toward the direction of travel.
    const head = g.snake[0];
    const d = S.DIRS[g.dir];
    const hx = (head.x + 0.5) * c;
    const hy = (head.y + 0.5) * c;
    ctx.fillStyle = g.over && !g.won ? '#ef7a7a' : '#1f2a1a';
    [-1, 1].forEach(function (side) {
      ctx.beginPath();
      ctx.arc(hx + d.x * c * 0.14 - d.y * side * c * 0.17,
              hy + d.y * c * 0.14 + d.x * side * c * 0.17, c * 0.075, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // ── Text ────────────────────────────────────────────────────────────────
  function drawText() {
    const g = state.game;
    $('score').textContent = g.score;
    $('best').textContent = state.best[mode()];
    const touch = window.matchMedia('(hover: none)').matches;
    const msg = {
      ready: touch ? 'Swipe or use the pad to start' : 'Press an arrow key or WASD to start',
      paused: 'Paused\n' + (touch ? 'Tap to resume' : 'Space or tap to resume'),
      over: (g.won ? 'The board is full: you win!' : 'Game over') + '\nScore ' + g.score +
            '\n' + (touch ? 'Tap for a new game' : 'Space or tap for a new game'),
      running: ''
    }[state.phase];
    overlayEl.textContent = msg;
    overlayEl.hidden = !msg;
    const pause = $('pause');
    pause.disabled = state.phase === 'ready' || state.phase === 'over';
    pause.textContent = state.phase === 'paused' ? 'Resume' : 'Pause';
    document.querySelectorAll('#edges button').forEach(function (b) {
      b.setAttribute('aria-pressed', String((b.dataset.wrap === 'true') === state.wrap));
    });
  }

  function announce(text) { statusEl.textContent = text; }

  // ── Loop ────────────────────────────────────────────────────────────────
  function frame(now) {
    state.raf = 0;
    if (state.phase !== 'running') return;
    state.acc += Math.max(0, Math.min(now - state.last, 250));
    state.last = now;
    let moved = false;
    while (state.phase === 'running' && state.acc >= S.tickMs(state.game.score)) {
      state.acc -= S.tickMs(state.game.score);
      tick();
      moved = true;
    }
    if (moved) draw();
    if (state.phase === 'running') state.raf = requestAnimationFrame(frame);
  }

  function tick() {
    const g = state.game;
    const r = S.step(g, random);
    if (r === 'eat' || r === 'win') {
      if (g.score > state.best[mode()]) {
        state.best[mode()] = g.score;
        save('snake:best', state.best);
      }
      drawText();
    }
    if (r === 'die' || r === 'win') {
      // Only beating the best that stood when this game began is news; a tie isn't.
      const best = g.score > state.startBest;
      state.phase = 'over';
      drawText();
      announce((r === 'win' ? 'You filled the board! ' : 'Game over. ') + 'Score ' + g.score + '.' + (best ? ' New best!' : ''));
    }
  }

  function run() {
    state.phase = 'running';
    state.last = performance.now();
    state.acc = 0;
    if (!state.raf) state.raf = requestAnimationFrame(frame);
    drawText();
    announce('');
  }

  function pause() {
    if (state.phase !== 'running') return;
    state.phase = 'paused';
    cancelAnimationFrame(state.raf);
    state.raf = 0;
    drawText();
    announce('Paused.');
  }

  function newGame() {
    cancelAnimationFrame(state.raf);
    state.raf = 0;
    state.game = S.newGame({ cols: COLS, rows: ROWS, wrap: state.wrap }, random);
    state.startBest = state.best[mode()];
    state.phase = 'ready';
    drawText();
    draw();
    announce('');
  }

  // A direction from any input: starts a waiting game, resumes a paused one.
  function steer(dir) {
    if (state.phase === 'over') return;
    S.turn(state.game, dir);
    if (state.phase !== 'running') run();
  }

  // Space, a tap or the Pause button.
  function toggle() {
    if (state.phase === 'running') pause();
    else if (state.phase === 'over') { newGame(); run(); }
    else run();
  }

  // ── Input ───────────────────────────────────────────────────────────────
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const onButton = e.target.closest && e.target.closest('button, a');
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (KEYS[key]) {
      e.preventDefault();
      steer(KEYS[key]);
    } else if (e.repeat) {
      // Held Space/P/N would flicker pause or restart over and over.
    } else if ((key === ' ' || key === 'Enter') && !onButton) {
      e.preventDefault();
      toggle();
    } else if (key === 'p' || key === 'Escape') {
      if (state.phase === 'paused') run(); else pause();
    } else if (key === 'n') {
      newGame();
    }
  });

  document.querySelectorAll('.pad-btn').forEach(function (b) {
    b.addEventListener('click', function () { steer(b.dataset.dir); });
  });

  let swipe = null;
  canvas.addEventListener('pointerdown', function (e) {
    if (e.button !== 0) return;
    swipe = { x: e.clientX, y: e.clientY, turned: false, id: e.pointerId };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!swipe || e.pointerId !== swipe.id) return;
    const dx = e.clientX - swipe.x;
    const dy = e.clientY - swipe.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE) return;
    steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
    swipe.x = e.clientX;
    swipe.y = e.clientY;
    swipe.turned = true;
  });
  canvas.addEventListener('pointerup', function (e) {
    if (!swipe || e.pointerId !== swipe.id) return;
    const tap = !swipe.turned;
    swipe = null;
    if (tap) toggle();
  });
  canvas.addEventListener('pointercancel', function () { swipe = null; });

  $('pause').addEventListener('click', toggle);
  $('new-game').addEventListener('click', newGame);

  document.querySelectorAll('#edges button').forEach(function (b) {
    b.addEventListener('click', function () {
      const wrap = b.dataset.wrap === 'true';
      if (wrap === state.wrap) return;
      state.wrap = wrap;
      save('snake:wrap', wrap);
      newGame();
    });
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) pause();
  });

  if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas);
  else window.addEventListener('resize', resize);

  window.SnakePage = {
    get game() { return state.game; },
    get phase() { return state.phase; }
  };

  newGame();
  resize();
})();
