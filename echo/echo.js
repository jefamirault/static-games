// Echo page: plays the sequence from game.js on four pads and checks the
// player's answer.
//
// Each pad differs three ways, so nobody depends on one of them: its colour,
// its place (top, right, bottom, left, clockwise like the 1–4 keys and the
// arrows) and its symbol (circle, triangle, square, star). Sound is a bonus:
// every pad flashes, and the game plays the same with sound off or if the
// browser refuses audio. The AudioContext is only created inside a click or
// key handler, because browsers block audio that doesn't start from one.
//
// Playback is a chain of setTimeouts tagged with a token; starting a new
// game bumps the token so a playback still running stops at its next step.
//
// Saved in localStorage: echo:settings (strict, sound), echo:best (best
// score in normal and in strict mode).
(function () {
  const E = window.Echo;
  const $ = function (id) { return document.getElementById(id); };
  const pads = Array.from(document.querySelectorAll('.pad'));
  const TONES = [392.0, 523.25, 659.25, 783.99]; // G4 C5 E5 G5: a friendly major chord
  const KEYS = { '1': 0, '2': 1, '3': 2, '4': 3, ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 };
  const PRESS_FLASH = 180;
  const NEXT_ROUND_DELAY = 800;
  const RETRY_DELAY = 1100;

  function load(key, fallback) {
    try {
      const v = JSON.parse(localStorage.getItem(key));
      return v && typeof v === 'object' ? v : fallback;
    } catch (e) { return fallback; }
  }
  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }

  const saved = load('echo:settings', {});
  const settings = { strict: saved.strict === true, sound: saved.sound !== false };
  const savedBest = load('echo:best', {});
  const best = {
    normal: Math.max(0, Math.floor(Number(savedBest.normal)) || 0),
    strict: Math.max(0, Math.floor(Number(savedBest.strict)) || 0)
  };

  let game = E.create(settings.strict);
  let token = 0;

  // ── Sound ──────────────────────────────────────────────────────────────
  let audio = null;
  // Create the AudioContext on the first gesture, and resume it on every
  // later one if the browser has suspended it (a backgrounded tab, an
  // earlier refusal). resume() returns a promise: a refusal is swallowed,
  // since the game plays fine without sound.
  function primeAudio() {
    if (!settings.sound) return;
    try {
      if (!audio) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) audio = new Ctx();
      }
      if (audio && audio.state === 'suspended') Promise.resolve(audio.resume()).catch(function () {});
    } catch (e) { audio = null; }
  }

  function tone(freq, ms, type) {
    if (!settings.sound || !audio) return;
    try {
      const t = audio.currentTime;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = type || 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.25, t + 0.015);
      gain.gain.setValueAtTime(0.25, t + Math.max(0.02, ms / 1000 - 0.06));
      gain.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
      osc.connect(gain).connect(audio.destination);
      osc.start(t);
      osc.stop(t + ms / 1000 + 0.02);
    } catch (e) {}
  }

  // ── Drawing ────────────────────────────────────────────────────────────
  // One timer per pad (and one for the buzz), so a new flash of the same
  // pad isn't cut short by the old one's timer, and Restart can cancel them.
  const flashTimers = [0, 0, 0, 0];
  let buzzTimer = 0;

  function flash(pad, ms) {
    clearTimeout(flashTimers[pad]);
    pads[pad].classList.add('is-lit');
    tone(TONES[pad], ms);
    flashTimers[pad] = setTimeout(function () { pads[pad].classList.remove('is-lit'); }, ms);
  }

  function mode() { return game.strict ? 'strict' : 'normal'; }

  function render() {
    $('panel').dataset.phase = game.phase;
    $('score').textContent = E.score(game);
    $('best').textContent = best[mode()];
    $('best-label').textContent = game.strict ? 'Best (strict)' : 'Best';
    $('round').textContent = game.phase === 'idle' ? '–' : String(game.sequence.length);
    $('start').textContent = game.phase === 'idle' ? 'Start' : 'Restart';
    $('strict').checked = settings.strict;
    $('sound').checked = settings.sound;
    pads.forEach(function (p) { p.classList.toggle('is-waiting', game.phase === 'input'); });
  }

  function say(text) { $('status').textContent = text; }

  // ── Flow ───────────────────────────────────────────────────────────────
  function play(delay) {
    const mine = ++token;
    const seq = game.sequence;
    const t = E.timing(seq.length);
    render();
    let k = 0;
    function next() {
      if (mine !== token) return;
      if (k === seq.length) {
        game = E.shown(game);
        render();
        say('Your turn: ' + seq.length + (seq.length === 1 ? ' step.' : ' steps.'));
        return;
      }
      // "Watch…" only once playback starts, so a message like "Not quite"
      // stays readable during the pause before it.
      if (k === 0) say('Watch…');
      flash(seq[k], t.on);
      k++;
      setTimeout(next, t.on + t.gap);
    }
    setTimeout(next, delay);
  }

  function clearEffects() {
    flashTimers.forEach(clearTimeout);
    clearTimeout(buzzTimer);
    pads.forEach(function (p) { p.classList.remove('is-lit', 'is-wrong'); });
    $('pads').classList.remove('is-wrong');
  }

  function start() {
    primeAudio();
    clearEffects();
    game = E.start(settings.strict);
    play(500);
  }

  function pressPad(pad) {
    if (game.phase !== 'input') return;
    primeAudio();
    const r = E.press(game, pad);
    game = r.game;
    if (r.result === 'ok' || r.result === 'round') flash(pad, PRESS_FLASH);
    if (r.result === 'round') {
      const s = E.score(game);
      if (s > best[mode()]) { best[mode()] = s; save('echo:best', best); }
      render();
      say('Round ' + s + ' done!');
      play(NEXT_ROUND_DELAY);
    } else if (r.result === 'retry') {
      buzz(pad);
      render();
      say('Not quite. Watch it again.');
      play(RETRY_DELAY);
    } else if (r.result === 'over') {
      token++;
      buzz(pad);
      render();
      const s = E.score(game);
      say('Game over: you echoed ' + s + (s === 1 ? ' step' : ' steps') + '. Press Restart to go again.');
    } else {
      render();
    }
  }

  function buzz(pad) {
    clearTimeout(buzzTimer);
    pads[pad].classList.add('is-wrong');
    $('pads').classList.add('is-wrong');
    tone(110, 450, 'sawtooth');
    buzzTimer = setTimeout(function () {
      pads.forEach(function (p) { p.classList.remove('is-wrong'); });
      $('pads').classList.remove('is-wrong');
    }, 450);
  }

  // ── Controls ───────────────────────────────────────────────────────────
  // pointerdown answers faster than click on touch screens. A click with
  // detail 0 is keyboard activation (Space/Enter on a focused pad) or a
  // scripted .click(); pointer clicks (detail >= 1) were already handled on
  // pointerdown. Keying off the event itself means a press dragged off the
  // pad (no click at all) can't leave any state behind.
  pads.forEach(function (p, i) {
    p.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      pressPad(i);
    });
    p.addEventListener('click', function (e) {
      if (e.detail !== 0) return;
      pressPad(i);
    });
  });

  $('start').addEventListener('click', start);

  // Strict applies from the next game, so switching it can't rescue a game.
  $('strict').addEventListener('change', function () {
    settings.strict = $('strict').checked;
    save('echo:settings', settings);
    if (game.phase === 'idle' || game.phase === 'over') {
      game = E.create(settings.strict);
      render();
      say('Press Start, then watch.');
    } else {
      say((settings.strict ? 'Strict' : 'Normal') + ' mode starts with your next game.');
    }
  });

  $('sound').addEventListener('change', function () {
    settings.sound = $('sound').checked;
    save('echo:settings', settings);
    if (settings.sound) primeAudio();
  });

  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.target.closest && e.target.closest('input, textarea, select')) {
      if (e.key.indexOf('Arrow') === 0) return;
    }
    if (KEYS[e.key] === undefined) return;
    e.preventDefault();
    pressPad(KEYS[e.key]);
  });

  render();
})();
