// Life page: a 200 × 120 world from game.js drawn on a <canvas>.
//
// The canvas backing store is sized to CSS pixels × devicePixelRatio, so
// cells stay crisp on high-DPI screens; it's resized when the layout width
// changes. Cells are drawn as filled rects each frame (24,000 cells is cheap),
// with faint grid lines only when cells are big enough to show them.
//
// Drawing: the first cell touched decides the stroke. Starting on a dead
// cell draws, starting on a live one erases, for the whole drag. Moves
// between pointer events are joined with a line so fast drags leave no gaps.
//
// Running: requestAnimationFrame, stepping whenever 1/speed seconds have
// passed: at most once a frame, keeping the leftover fraction (see due()
// in game.js). Saved in localStorage: life:settings (speed, wrap).
(function () {
  const L = window.Life;
  const $ = function (id) { return document.getElementById(id); };
  const W = 200, H = 120;
  const canvas = $('world');
  const ctx = canvas.getContext('2d');

  function load() {
    try { return JSON.parse(localStorage.getItem('life:settings')) || {}; } catch (e) { return {}; }
  }
  function save() {
    try { localStorage.setItem('life:settings', JSON.stringify({ speed: speed, wrap: wrap })); } catch (e) {}
  }

  const saved = load();
  let speed = Math.min(60, Math.max(1, Math.round(Number(saved.speed)) || 10));
  let wrap = saved.wrap !== false;
  let cells = L.create(W, H);
  let generation = 0;
  let running = false;
  let lastStep = 0;
  let dirty = true;

  // ── Drawing ────────────────────────────────────────────────────────────
  let cssWidth = 0;
  function resize() {
    const w = canvas.clientWidth;
    const dpr = window.devicePixelRatio || 1;
    if (w === cssWidth && canvas.width === Math.round(w * dpr)) return;
    cssWidth = w;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(w * H / W * dpr);
    dirty = true;
  }

  function draw() {
    if (!dirty) return;
    dirty = false;
    const cw = canvas.width / W, ch = canvas.height / H;
    ctx.fillStyle = '#1f2331';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (cw >= 6) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 1; x < W; x++) { ctx.moveTo(Math.round(x * cw) + 0.5, 0); ctx.lineTo(Math.round(x * cw) + 0.5, canvas.height); }
      for (let y = 1; y < H; y++) { ctx.moveTo(0, Math.round(y * ch) + 0.5); ctx.lineTo(canvas.width, Math.round(y * ch) + 0.5); }
      ctx.stroke();
    }
    ctx.fillStyle = '#a8d98a';
    const gap = cw >= 4 ? 1 : 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (!cells[y * W + x]) continue;
        const x0 = Math.round(x * cw), y0 = Math.round(y * ch);
        ctx.fillRect(x0, y0, Math.round((x + 1) * cw) - x0 - gap, Math.round((y + 1) * ch) - y0 - gap);
      }
    }
  }

  // Counters update at once (not on the next frame), so they're always
  // in step with the world.
  function drawCounters() {
    const pop = L.population(cells);
    $('generation').textContent = generation;
    $('population').textContent = pop;
    canvas.setAttribute('aria-label', 'Life grid, ' + W + ' by ' + H + ', ' + pop + ' cells alive');
  }

  function drawControls() {
    $('play').textContent = running ? 'Pause' : 'Play';
    $('play').classList.toggle('btn--stop', running);
    $('play').classList.toggle('btn--primary', !running);
    $('speed').value = speed;
    $('speed-value').textContent = speed;
    $('wrap').checked = wrap;
  }

  function say(text) { $('status').textContent = text; }

  // ── World ──────────────────────────────────────────────────────────────
  function stepOnce() {
    cells = L.step(cells, W, H, wrap);
    generation++;
    dirty = true;
    drawCounters();
  }

  function setRunning(on) {
    running = on;
    lastStep = performance.now();
    drawControls();
    say(on ? 'Running.' : 'Paused at generation ' + generation + '.');
  }

  function reset(next, message) {
    cells = next;
    generation = 0;
    dirty = true;
    drawCounters();
    say(message);
  }

  function frame(now) {
    resize();
    const next = running ? L.due(lastStep, now, 1000 / speed) : null;
    if (next !== null) {
      lastStep = next;
      stepOnce();
    }
    draw();
    requestAnimationFrame(frame);
  }

  // ── Pointer drawing ────────────────────────────────────────────────────
  let painting = null; // { value, x, y } while a drag is in progress

  function cellAt(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: Math.min(W - 1, Math.max(0, Math.floor((e.clientX - r.left) / r.width * W))),
      y: Math.min(H - 1, Math.max(0, Math.floor((e.clientY - r.top) / r.height * H)))
    };
  }

  function paintLine(x0, y0, x1, y1, value) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let k = 0; k <= n; k++) {
      const x = Math.round(x0 + (x1 - x0) * k / n), y = Math.round(y0 + (y1 - y0) * k / n);
      cells[y * W + x] = value;
    }
    dirty = true;
    drawCounters();
  }

  canvas.addEventListener('pointerdown', function (e) {
    if (e.button !== 0) return;
    e.preventDefault();
    const c = cellAt(e);
    painting = { value: cells[c.y * W + c.x] ? 0 : 1, x: c.x, y: c.y };
    paintLine(c.x, c.y, c.x, c.y, painting.value);
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!painting) return;
    const c = cellAt(e);
    if (c.x === painting.x && c.y === painting.y) return;
    paintLine(painting.x, painting.y, c.x, c.y, painting.value);
    painting.x = c.x;
    painting.y = c.y;
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (type) {
    canvas.addEventListener(type, function () { painting = null; });
  });

  // ── Controls ───────────────────────────────────────────────────────────
  Object.keys(L.PATTERNS).forEach(function (key) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.dataset.pattern = key;
    b.textContent = L.PATTERNS[key].name;
    b.addEventListener('click', function () { preset(key); });
    $('presets').appendChild(b);
  });

  function preset(key) {
    reset(L.place(L.create(W, H), W, H, L.PATTERNS[key].rows, W / 2, H / 2, wrap), L.PATTERNS[key].name + ' placed in the centre.');
  }

  function randomize() { reset(L.randomFill(W, H, 0.25), 'Random fill.'); }
  function clearAll() { setRunning(false); reset(L.create(W, H), 'Cleared.'); }

  $('play').addEventListener('click', function () { setRunning(!running); });
  $('step').addEventListener('click', function () { if (running) setRunning(false); stepOnce(); });
  $('random').addEventListener('click', randomize);
  $('clear').addEventListener('click', clearAll);
  $('speed').addEventListener('input', function () {
    speed = Number($('speed').value);
    $('speed-value').textContent = speed;
    save();
  });
  $('wrap').addEventListener('change', function () { wrap = $('wrap').checked; save(); });

  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    // Space and Enter belong to a focused button; arrows to the slider.
    if (t.closest && t.closest('input, textarea, select')) return;
    if (e.key === ' ') {
      if (t.closest && t.closest('button, a')) return;
      e.preventDefault();
      if (!e.repeat) setRunning(!running);
    } else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowRight') {
      e.preventDefault();
      if (running) setRunning(false);
      stepOnce();
    } else if (!e.repeat && (e.key === 'r' || e.key === 'R')) {
      randomize();
    } else if (!e.repeat && (e.key === 'c' || e.key === 'C')) {
      clearAll();
    }
  });

  drawControls();
  // Start with a glider gun so there's something to watch.
  preset('gun');
  say('');
  resize();
  requestAnimationFrame(frame);
})();
