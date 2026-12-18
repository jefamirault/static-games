// Typing Speed page: wires the maths in game.js and the passages in
// passages.js to the DOM.
//
// Typing goes into a real <input> laid transparently over the passage, so a
// physical keyboard, a phone keyboard, dictation and IMEs all work the same
// way: the page reads input.value on every 'input' event and never tries to
// interpret key codes. The caret is kept at the end (arrows, Home/End and
// mouse selection are blocked) and paste is refused, so the value is always
// "what you have typed so far". Each character of the passage is its own
// <span>, filled with textContent; only the spans that changed are touched.
//
// The clock starts on the first character. Timed rounds end at the time
// limit (or when the text runs out); Passage rounds end at the last
// character. Saved in localStorage: typing:mode, typing:history (last 10
// results), typing:best (best net WPM).
(function () {
  const T = window.Typing;
  const PASSAGES = window.TypingPassages.PASSAGES;
  const $ = function (id) { return document.getElementById(id); };
  const MODES = ['15', '30', '60', 'passage'];
  const HISTORY_SIZE = 10;
  const input = $('input');
  const textEl = $('text');

  function load(key, fallback) {
    try {
      const v = JSON.parse(localStorage.getItem(key));
      return v == null ? fallback : v;
    } catch (e) { return fallback; }
  }
  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }

  let mode = MODES.indexOf(load('typing:mode', '30')) >= 0 ? load('typing:mode', '30') : '30';
  let history = load('typing:history', []);
  if (!Array.isArray(history)) history = [];
  history = history.filter(function (h) { return h && Number.isFinite(h.net) && Number.isFinite(h.accuracy); }).slice(0, HISTORY_SIZE);
  let best = Math.max(0, Number(load('typing:best', 0)) || 0);

  const round = { target: '', typed: '', start: null, ms: 0, keystrokes: 0, errors: 0, done: false };
  let spans = [];
  let timer = 0;

  function seconds() { return mode === 'passage' ? 0 : Number(mode); }

  function formatTime(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000 - 1e-9));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  // ── Drawing ────────────────────────────────────────────────────────────
  function buildSpans() {
    textEl.replaceChildren();
    spans = round.target.split('').map(function (ch) {
      const s = document.createElement('span');
      s.textContent = ch;
      if (ch === ' ') s.className = 'space';
      textEl.appendChild(s);
      return s;
    });
    textEl.scrollTop = 0;
  }

  // Restyle characters from index `from` to `to` (exclusive).
  function paint(from, to) {
    const states = T.compare(round.target, round.typed);
    for (let i = Math.max(0, from); i < Math.min(to, spans.length); i++) {
      spans[i].classList.toggle('is-ok', states[i] === 'correct');
      spans[i].classList.toggle('is-bad', states[i] === 'incorrect');
      spans[i].classList.toggle('is-current', i === round.typed.length && !round.done);
    }
    keepCaretInView();
  }

  // Keep the line being typed as the second visible line.
  function keepCaretInView() {
    const cur = spans[Math.min(round.typed.length, spans.length - 1)];
    if (!cur) return;
    const line = parseFloat(getComputedStyle(textEl).lineHeight) || 30;
    const want = Math.max(0, cur.offsetTop - textEl.offsetTop - line);
    if (Math.abs(textEl.scrollTop - want) > line / 2) textEl.scrollTop = want;
  }

  function drawLive() {
    const s = T.stats(round.target, round.typed, round.ms, round.keystrokes, round.errors);
    $('wpm').textContent = round.ms >= 1000 || round.done ? s.net : 0;
    $('accuracy').textContent = s.accuracy + '%';
    if (mode === 'passage') {
      $('time-label').textContent = 'Time';
      $('time').textContent = formatTime(round.ms);
    } else {
      $('time-label').textContent = 'Time left';
      $('time').textContent = formatTime(seconds() * 1000 - round.ms);
    }
  }

  function drawOptions() {
    document.querySelectorAll('#mode button').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
    });
  }

  function modeName(m) { return m === 'passage' ? 'passage' : m + 's'; }

  function drawHistory() {
    const list = $('history');
    list.replaceChildren();
    history.forEach(function (h) {
      const li = document.createElement('li');
      const wpm = document.createElement('strong');
      wpm.textContent = h.net + ' WPM';
      const rest = document.createElement('span');
      rest.textContent = h.accuracy + '% \u00b7 ' + modeName(h.mode);
      li.append(wpm, rest);
      list.appendChild(li);
    });
    if (!history.length) {
      const li = document.createElement('li');
      li.className = 'empty';
      li.textContent = 'No results yet.';
      list.appendChild(li);
    }
    $('best').textContent = best ? String(best) : '\u2013';
    $('clear-history').hidden = !history.length && !best;
  }

  function say(text) { $('status').textContent = text; }

  // ── Rounds ─────────────────────────────────────────────────────────────
  function newRound() {
    clearInterval(timer);
    const secs = seconds();
    // Enough text that nobody runs out: 20 characters a second is 240 WPM.
    round.target = T.buildText(PASSAGES, secs ? secs * 20 : 0);
    round.typed = '';
    round.start = null;
    round.ms = 0;
    round.keystrokes = 0;
    round.errors = 0;
    round.done = false;
    input.value = '';
    input.readOnly = false;
    buildSpans();
    paint(0, 1);
    drawLive();
    drawOptions();
    say('Start typing when you\u2019re ready.');
  }

  function tick() {
    if (round.start === null || round.done) return;
    round.ms = performance.now() - round.start;
    if (seconds() && round.ms >= seconds() * 1000) {
      round.ms = seconds() * 1000;
      finish();
      return;
    }
    drawLive();
  }

  function finish() {
    clearInterval(timer);
    round.done = true;
    input.readOnly = true;
    paint(round.typed.length, round.typed.length + 1);
    const s = T.stats(round.target, round.typed, round.ms, round.keystrokes, round.errors);
    drawLive();
    const isBest = s.net > best;
    if (isBest) { best = s.net; save('typing:best', best); }
    history.unshift({ net: s.net, gross: s.gross, accuracy: s.accuracy, mode: mode, at: new Date().toISOString() });
    history = history.slice(0, HISTORY_SIZE);
    save('typing:history', history);
    drawHistory();
    say(s.net + ' WPM (' + s.gross + ' gross), ' + s.accuracy + '% accuracy' +
        (s.incorrect ? ', ' + s.incorrect + ' uncorrected' : '') + '.' +
        (isBest ? ' A new best!' : '') + ' Press Esc or New text to go again.');
  }

  function onInput() {
    if (round.done) { input.value = round.typed; return; }
    let value = T.normalize(input.value);
    if (value.length > round.target.length) value = value.slice(0, round.target.length);
    if (value !== input.value) input.value = value;
    if (value === round.typed) return;
    if (round.start === null) {
      round.start = performance.now();
      timer = setInterval(tick, 100);
      say('');
    }
    const counted = T.countInput(round.typed, value, round.target);
    round.keystrokes += counted.keystrokes;
    round.errors += counted.errors;
    const prevLen = round.typed.length;
    let same = 0;
    while (same < prevLen && same < value.length && round.typed[same] === value[same]) same++;
    round.typed = value;
    round.ms = performance.now() - round.start;
    paint(same, Math.max(prevLen, value.length) + 2);
    if (value.length === round.target.length) finish();
    else drawLive();
  }

  // ── Input plumbing ─────────────────────────────────────────────────────
  input.addEventListener('input', onInput);
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { e.preventDefault(); newRound(); return; }
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].indexOf(e.key) >= 0) e.preventDefault();
    if (e.key === 'Enter') e.preventDefault();
    if ((e.ctrlKey || e.metaKey) && (e.key === 'a' || e.key === 'z' || e.key === 'y')) e.preventDefault();
  });
  ['paste', 'drop', 'cut'].forEach(function (type) {
    input.addEventListener(type, function (e) { e.preventDefault(); });
  });
  function caretToEnd() {
    const n = input.value.length;
    if (input.selectionStart !== n || input.selectionEnd !== n) input.setSelectionRange(n, n);
  }
  ['select', 'click', 'focus', 'mouseup'].forEach(function (type) { input.addEventListener(type, caretToEnd); });
  document.addEventListener('selectionchange', function () { if (document.activeElement === input) caretToEnd(); });

  input.addEventListener('focus', function () { $('box').classList.add('is-focused'); });
  input.addEventListener('blur', function () { $('box').classList.remove('is-focused'); });

  // Typing anywhere on the page (outside a button or link) goes to the box.
  document.addEventListener('keydown', function (e) {
    if (e.target === input || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') { newRound(); input.focus(); return; }
    if (e.key.length !== 1) return;
    if (e.key === ' ' && e.target.closest && e.target.closest('button, a, input, select, textarea')) return;
    input.focus();
  });

  document.querySelectorAll('#mode button').forEach(function (b) {
    b.addEventListener('click', function () {
      mode = b.dataset.mode;
      save('typing:mode', mode);
      newRound();
      input.focus();
    });
  });
  $('restart').addEventListener('click', function () { newRound(); input.focus(); });
  $('clear-history').addEventListener('click', function () {
    history = [];
    best = 0;
    save('typing:history', history);
    save('typing:best', best);
    drawHistory();
    say('Results cleared.');
  });

  drawHistory();
  newRound();
})();
