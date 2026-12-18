// Click-through for tic-tac-toe/. Run: node dev/browser-test.mjs tic-tac-toe
const cells = `[...document.querySelectorAll('.cell')]`;
const board = `${cells}.map((c) => c.classList.contains('cell--x') ? 'X' : c.classList.contains('cell--o') ? 'O' : '.').join('')`;

export default async function (t) {
  await t.go(t.url());
  await t.ev('localStorage.clear()');
  await t.go(t.url());

  t.check('empty board, your move', await t.ev(board) === '.........' && (await t.ev(`document.getElementById('status').textContent`)).includes('Your move'));

  // Hard never loses to random clicks.
  await t.ev(`document.querySelector('[data-level=hard]').click()`);
  for (let g = 0; g < 4; g++) {
    for (let step = 0; step < 12; step++) {
      if (await t.ev(`document.getElementById('board').classList.contains('is-over')`)) break;
      await t.sleep(550);
      const open = await t.ev(`${cells}.map((c, i) => c.disabled ? -1 : i).filter((i) => i >= 0)`);
      if (open.length) await t.ev(`document.querySelectorAll('.cell')[${open[Math.floor(Math.random() * open.length)]}].click()`);
    }
    await t.ev(`document.getElementById('new-game').click()`);
    await t.sleep(100);
  }
  const score = await t.ev(`['score-x', 'score-draw', 'score-o'].map((id) => document.getElementById(id).textContent).join('/')`);
  t.check('Hard never loses', score.split('/')[0] === '0', score);

  await t.ev(`document.getElementById('reset-score').click()`);
  await t.ev(`document.getElementById('new-game').click()`);
  await t.sleep(700);
  t.check('the computer opens every other game', (await t.ev(board)).replace(/\./g, '') === 'O');

  await t.ev(`document.querySelector('[data-mode=friend]').click()`);
  t.check('2 players hides difficulty', await t.ev(`document.getElementById('level').hidden`));
  for (const k of ['1', '4', '2', '5', '3']) await t.key(k);
  t.check('keypad keys play, X wins', await t.ev(board) === 'XXXOO....' && await t.ev(`document.getElementById('status').textContent`) === 'X wins!');
  t.check('winning line highlighted', await t.ev(`document.querySelectorAll('.cell.is-win').length`) === 3);
  await t.key('n', { repeat: true });
  t.check('held N is ignored', await t.ev(board) === 'XXXOO....');
  await t.go(t.url());
  t.check('mode and score persist', await t.ev(`document.querySelector('[data-mode=friend]').getAttribute('aria-pressed') + document.getElementById('score-x').textContent`) === 'true1');

  t.check('home link set from site.js', await t.ev(`document.querySelector('a[data-home]').getAttribute('href')`) !== '/');
  for (const w of [320, 390]) {
    await t.viewport(w, 800, { mobile: true });
    await t.go(t.url());
    t.check(`fits ${w}px`, await t.fitsWidth());
  }
}
