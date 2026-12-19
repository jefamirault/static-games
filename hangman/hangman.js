// Hangman page: wires the rules in game.js and the list in words.js to the
// DOM. The figure is a basket held up by six balloons: each wrong letter pops
// one and the basket sinks a step, landing on the ground at the sixth.
//
// Saved in localStorage:
//   hangman:game   the word in play and the letters guessed, so a reload
//                  resumes it (and can't be used to skip a hard word)
//   hangman:used   words already played; no word repeats until all have been
//   hangman:stats  wins, losses, current and best streak
// Skipping a word after guessing at least one letter counts as a loss, so the
// streak means something.
(function () {
  const H = window.Hangman;
  const WORDS = window.HangmanWords.WORDS;
  const $ = function (id) { return document.getElementById(id); };
  const SVG = 'http://www.w3.org/2000/svg';
  const SINK = 8; // px (SVG units) the basket drops per wrong guess

  function load(key, fallback) {
    try {
      const v = JSON.parse(localStorage.getItem(key));
      return v == null ? fallback : v;
    } catch (e) { return fallback; }
  }
  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }

  let stats = cleanStats(load('hangman:stats', {}));
  function cleanStats(s) {
    const out = {};
    ['wins', 'losses', 'streak', 'best'].forEach(function (k) {
      const n = Math.floor(Number(s && s[k]));
      out[k] = n > 0 ? n : 0;
    });
    return out;
  }
  let used = load('hangman:used', []);
  if (!Array.isArray(used)) used = [];
  let game = validGame(load('hangman:game', null));

  // A saved game is only trusted if its word is still in the list and its
  // guesses are single letters.
  function validGame(g) {
    if (!g || typeof g.word !== 'string' || !Array.isArray(g.guessed)) return null;
    const entry = WORDS.find(function (w) { return w.word === g.word; });
    if (!entry) return null;
    const guessed = g.guessed.filter(function (l, i, a) { return H.normalize(l) === l && a.indexOf(l) === i; });
    return { word: entry.word, category: entry.category, guessed: guessed };
  }

  // ── The balloons ───────────────────────────────────────────────────────
  // Drawn back to front; popped in POP_ORDER (outer ones first).
  const BALLOONS = [
    { x: 100, y: 28, color: '#8fc7ff' },
    { x: 64, y: 42, color: '#ef7a7a' },
    { x: 136, y: 42, color: '#a8d98a' },
    { x: 80, y: 74, color: '#f0b35a' },
    { x: 120, y: 74, color: '#c9a7f5' },
    { x: 100, y: 92, color: '#f5a3c7' }
  ];
  const POP_ORDER = [1, 2, 0, 3, 4, 5];
  const ride = $('ride');

  function el(name, attrs, parent) {
    const node = document.createElementNS(SVG, name);
    Object.keys(attrs).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(node);
    return node;
  }

  const balloonEls = BALLOONS.map(function (b) {
    const g = el('g', { class: 'balloon' }, ride);
    el('path', { class: 'string', d: 'M' + b.x + ' ' + (b.y + 21) + ' Q' + ((b.x + 100) / 2 + 4) + ' ' + ((b.y + 150) / 2) + ' 100 130' }, g);
    el('ellipse', { cx: b.x, cy: b.y, rx: 17, ry: 21, fill: b.color }, g);
    el('path', { class: 'knot', d: 'M' + (b.x - 3) + ' ' + (b.y + 24) + 'l3 -4 3 4z', fill: b.color }, g);
    el('path', { class: 'shine', d: 'M' + (b.x - 9) + ' ' + (b.y - 6) + ' q2 -9 9 -11' }, g);
    return g;
  });
  const passenger = el('g', { class: 'passenger' }, ride);
  el('circle', { class: 'head', cx: 100, cy: 121, r: 8 }, passenger);
  el('circle', { class: 'eye', cx: 97, cy: 120, r: 1.2 }, passenger);
  el('circle', { class: 'eye', cx: 103, cy: 120, r: 1.2 }, passenger);
  const mouth = el('path', { class: 'mouth', d: 'M97 124 q3 2.5 6 0' }, passenger);
  el('path', { class: 'basket', d: 'M84 129 h32 l-4 25 h-24 z' }, ride);
  el('path', { class: 'weave', d: 'M85.5 137 h29 M86.8 145 h26.4' }, ride);

  // ── Letters ────────────────────────────────────────────────────────────
  const letterButtons = {};
  'abcdefghijklmnopqrstuvwxyz'.split('').forEach(function (l) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'letter';
    b.textContent = l.toUpperCase();
    b.dataset.letter = l;
    b.addEventListener('click', function () { play(l); });
    $('letters').appendChild(b);
    letterButtons[l] = b;
  });

  // ── Drawing ────────────────────────────────────────────────────────────
  function render() {
    const st = H.status(game);
    const wrong = H.wrongCount(game);
    const over = st !== 'playing';

    POP_ORDER.forEach(function (bi, k) { balloonEls[bi].classList.toggle('is-popped', k < wrong); });
    ride.style.transform = 'translateY(' + (wrong * SINK) + 'px)';
    ride.classList.toggle('is-won', st === 'won');
    mouth.setAttribute('d', st === 'lost' ? 'M97 125.5 q3 -2.5 6 0' : 'M97 124 q3 2.5 6 0');
    $('sky-label').textContent = (H.MAX_WRONG - wrong) + ' of ' + H.MAX_WRONG + ' balloons left';

    $('category').textContent = game.category;
    const wordEl = $('word');
    wordEl.replaceChildren();
    H.mask(game).forEach(function (l, i) {
      const span = document.createElement('span');
      span.className = 'slot';
      if (l) span.textContent = l.toUpperCase();
      else if (st === 'lost') { span.textContent = game.word[i].toUpperCase(); span.classList.add('is-missed'); }
      wordEl.appendChild(span);
    });
    wordEl.setAttribute('aria-label', 'Word: ' + H.mask(game).map(function (l, i) {
      return l || (st === 'lost' ? game.word[i] : 'blank');
    }).join(' '));

    Object.keys(letterButtons).forEach(function (l) {
      const b = letterButtons[l];
      const tried = game.guessed.indexOf(l) >= 0;
      const hit = tried && game.word.indexOf(l) >= 0;
      b.disabled = tried || over;
      b.classList.toggle('is-hit', hit);
      b.classList.toggle('is-miss', tried && !hit);
      b.setAttribute('aria-label', l.toUpperCase() + (tried ? (hit ? ', in the word' : ', not in the word') : ''));
    });

    $('wins').textContent = stats.wins;
    $('losses').textContent = stats.losses;
    $('streak').textContent = stats.streak;
    $('best').textContent = stats.best;
    $('new-game').textContent = over ? 'Next word' : 'New word';
  }

  function say(text) { $('status').textContent = text; }

  function describe(result, letter) {
    const st = H.status(game);
    const word = game.word.toUpperCase();
    if (st === 'won') return say('You got it: ' + word + '! Streak ' + stats.streak + '.');
    if (st === 'lost') return say('The basket has landed. The word was ' + word + '.');
    const left = H.MAX_WRONG - H.wrongCount(game);
    if (result === 'hit') return say(letter.toUpperCase() + ' is in the word.');
    if (result === 'miss') return say('No ' + letter.toUpperCase() + '. ' + left + (left === 1 ? ' balloon' : ' balloons') + ' left.');
    if (result === 'repeat') return say('You already tried ' + letter.toUpperCase() + '.');
    say('Guess a letter.');
  }

  // ── Play ───────────────────────────────────────────────────────────────
  function play(key) {
    const r = H.guess(game, key);
    if (r.result === 'invalid' || r.result === 'over') return false;
    const before = H.status(game);
    game = r.game;
    const after = H.status(game);
    if (before === 'playing' && after !== 'playing') {
      stats = H.record(stats, after === 'won');
      save('hangman:stats', stats);
    }
    save('hangman:game', game);
    render();
    describe(r.result, H.normalize(key));
    return true;
  }

  function nextWord() {
    const abandoned = H.status(game) === 'playing' && game.guessed.length > 0;
    if (abandoned) {
      stats = H.record(stats, false);
      save('hangman:stats', stats);
    }
    const pick = H.pickWord(WORDS, used, Math.random, game && game.word);
    used = pick.used;
    game = H.newGame(pick.entry);
    save('hangman:used', used);
    save('hangman:game', game);
    render();
    say(abandoned ? 'Skipped: that counts as a loss. New word.' : 'New word. Guess a letter.');
  }

  $('new-game').addEventListener('click', nextWord);
  $('reset').addEventListener('click', function () {
    stats = { wins: 0, losses: 0, streak: 0, best: 0 };
    save('hangman:stats', stats);
    render();
    say('Score reset.');
  });

  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.key === 'Enter') {
      // Enter on a focused button or link activates it; elsewhere it moves
      // on once the game is over.
      if (e.target.closest && e.target.closest('button, a')) return;
      if (H.status(game) !== 'playing') { e.preventDefault(); nextWord(); }
      return;
    }
    if (H.normalize(e.key) && play(e.key)) e.preventDefault();
  });

  if (game) {
    if (game.word && used.indexOf(game.word) < 0) { used.push(game.word); save('hangman:used', used); }
    render();
    describe(null);
  } else {
    game = { word: '', category: '', guessed: [] };
    nextWord();
  }
})();
