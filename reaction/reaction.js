// Reaction Time page: wires the state machine in game.js to the stage.
//
// How a try is timed:
//   - The press is measured on pointerdown / keydown, not click: click comes
//     only after the button is released, which would add the length of the
//     press to the result. The time is event.timeStamp (a high-resolution
//     timestamp of when the input happened, same clock as performance.now())
//     when it looks valid, i.e. positive, not in the future and under a
//     second old; otherwise performance.now() at the time the handler runs.
//   - The "go" moment: after the random wait (setTimeout), the color is
//     switched to green inside a requestAnimationFrame callback, so the
//     change is painted in that frame (its timestamp is the 'go' event).
//     The timestamp of the *next* frame's callback is when the previous
//     frame, the green one, has been handed to the screen: that's the
//     'shown' event, and the reaction time counts from it. Timing from
//     setTimeout itself would include up to a frame of the browser not yet
//     having painted anything. What no web page can measure is the display's
//     own latency and the input device's, so results read a little slower
//     than lab figures.
//   - If the tab is hidden during a wait, the try is cancelled (timers and
//     frames are throttled in background tabs, which would distort it).
//
// Every timed try is added to a history (the last 500) and every finished
// round's average to a list of rounds (the last 100), both in localStorage.
(function () {
  const R = window.Reaction;
  const $ = function (id) { return document.getElementById(id); };
  const stage = $('stage');
  const HISTORY_MAX = 500;
  const ROUNDS_MAX = 100;

  let s = R.initial();
  let timer = 0;
  let frame = 0;
  const saved = load();
  const history = { times: saved.times, rounds: saved.rounds };

  function load() {
    let v = null;
    try { v = JSON.parse(localStorage.getItem('reaction:history')); } catch (e) {}
    const nums = function (a) {
      return Array.isArray(a) ? a.filter(function (x) { return typeof x === 'number' && isFinite(x) && x >= 0; }) : [];
    };
    return { times: nums(v && v.times), rounds: nums(v && v.rounds) };
  }

  function save() {
    try { localStorage.setItem('reaction:history', JSON.stringify(history)); } catch (e) {}
  }

  function eventTime(e) {
    const now = performance.now();
    const ts = e.timeStamp;
    return ts > 0 && ts <= now && now - ts < 1000 ? ts : now;
  }

  // ── Drawing ─────────────────────────────────────────────────────────────
  function stageText() {
    const tries = s.times.length;
    const left = R.ATTEMPTS - tries;
    switch (s.phase) {
      case 'waiting': return ['Wait for green…', ''];
      case 'go': return ['Now!', ''];
      case 'early': return ['Too soon!', "That one doesn't count. Press to try again."];
      case 'result': return [s.last + ' ms', 'Try ' + tries + ' of ' + R.ATTEMPTS + '. Press for the next' + (left === 1 ? ' (last one).' : '.')];
      case 'done': return ['Average ' + R.stats(s.times).average + ' ms', 'Round complete. Press for a new round.'];
      default:
        return tries
          ? ['Press to continue', 'Try ' + (tries + 1) + ' of ' + R.ATTEMPTS + '.']
          : ['Press to start', 'Click, tap or press Space, then wait for green.'];
    }
  }

  function drawStage() {
    const t = stageText();
    stage.dataset.phase = s.phase;
    $('stage-big').textContent = t[0];
    $('stage-small').textContent = t[1];
    stage.setAttribute('aria-label', t[0] + (t[1] ? '. ' + t[1] : ''));
  }

  function drawRound() {
    const ol = $('round');
    ol.replaceChildren();
    const best = s.times.length ? Math.min.apply(null, s.times) : null;
    for (let i = 0; i < R.ATTEMPTS; i++) {
      const li = document.createElement('li');
      const t = s.times[i];
      li.textContent = t === undefined ? '–' : t + ' ms';
      li.classList.toggle('is-done', t !== undefined);
      li.classList.toggle('is-best', t !== undefined && s.times.length > 1 && t === best);
      li.setAttribute('aria-label', 'Try ' + (i + 1) + ': ' + (t === undefined ? 'not yet' : t + ' milliseconds'));
      ol.appendChild(li);
    }
  }

  function ms(v) { return v === null || v === undefined ? '–' : v + ' ms'; }

  function drawStats() {
    $('avg').textContent = ms(R.stats(s.times).average);
    $('best').textContent = ms(R.stats(history.times).best);
    $('best-round').textContent = ms(history.rounds.length ? Math.min.apply(null, history.rounds) : null);
  }

  function drawHistogram() {
    const el = $('histogram');
    const bins = R.histogram(history.times);
    const current = R.histogram(s.times);
    const max = Math.max.apply(null, bins.map(function (b) { return b.count; }));
    el.replaceChildren();
    bins.forEach(function (b, i) {
      const bin = document.createElement('div');
      bin.className = 'bin';
      bin.classList.toggle('is-last-round', current[i].count > 0);
      const count = document.createElement('span');
      count.className = 'count';
      count.textContent = b.count || '';
      const bar = document.createElement('div');
      bar.className = 'bar';
      bar.style.height = max ? (b.count / max) * 80 + '%' : '0';
      const label = document.createElement('span');
      label.className = 'label';
      label.textContent = b.label;
      bin.append(count, bar, label);
      el.appendChild(bin);
    });
    $('history-count').textContent = history.times.length ? '(' + history.times.length + (history.times.length === 1 ? ' try)' : ' tries)') : '';
    el.setAttribute('aria-label', history.times.length
      ? 'Tries by time: ' + bins.map(function (b) { return b.label + ' ms: ' + b.count; }).join(', ')
      : 'No tries yet');
    $('clear').disabled = !history.times.length;
  }

  function render() {
    drawStage();
    drawRound();
    drawStats();
    drawHistogram();
  }

  function announce(text) { $('status').textContent = text; }

  // ── Timing ──────────────────────────────────────────────────────────────
  function stopTimers() {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    timer = 0;
    frame = 0;
  }

  function schedule() {
    stopTimers();
    timer = setTimeout(function () {
      frame = requestAnimationFrame(function (t0) {
        s = R.next(s, { type: 'go', t: t0 });
        drawStage(); // painted in this frame
        frame = requestAnimationFrame(function (t1) {
          frame = 0;
          s = R.next(s, { type: 'shown', t: t1 });
        });
      });
    }, s.delay);
  }

  function press(t) {
    const before = s.phase;
    s = R.next(s, { type: 'press', t: t, delay: R.randomDelay() });
    if (s.phase === 'waiting') {
      schedule();
      announce('Wait for green.');
    } else if (before === 'go') {
      stopTimers();
      history.times.push(s.last);
      if (history.times.length > HISTORY_MAX) history.times.splice(0, history.times.length - HISTORY_MAX);
      if (s.phase === 'done') {
        history.rounds.push(R.stats(s.times).average);
        if (history.rounds.length > ROUNDS_MAX) history.rounds.splice(0, history.rounds.length - ROUNDS_MAX);
        announce(s.last + ' milliseconds. Round average ' + R.stats(s.times).average + ' milliseconds.');
      } else {
        announce(s.last + ' milliseconds.');
      }
      save();
    } else if (s.phase === 'early') {
      stopTimers();
      announce('Too soon. That try does not count.');
    }
    render();
  }

  // ── Input ───────────────────────────────────────────────────────────────
  stage.addEventListener('pointerdown', function (e) {
    if (e.button !== 0) return;
    e.preventDefault(); // no focus ring flash, no text selection
    press(eventTime(e));
  });

  // Space/Enter anywhere act on the stage, except on another button (Clear
  // history) or the home link, which keep their own meaning.
  document.addEventListener('keydown', function (e) {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const other = e.target.closest && e.target.closest('button, a, input, select, textarea');
    if (other && other !== stage) return;
    e.preventDefault();
    if (e.repeat) return;
    press(eventTime(e));
  });

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) return;
    const before = s.phase;
    s = R.next(s, { type: 'cancel' });
    if (s.phase !== before) {
      stopTimers();
      render();
    }
  });

  $('clear').addEventListener('click', function () {
    history.times = [];
    history.rounds = [];
    save();
    render();
    announce('History cleared.');
  });

  render();
})();
