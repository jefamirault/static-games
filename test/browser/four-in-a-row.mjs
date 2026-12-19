// Click-through for four-in-a-row/. Run: node dev/browser-test.mjs four-in-a-row
// The board as 6 strings, top row first: X (blue), O (amber) or '.'.
const board = `(() => {
  const cols = [...document.querySelectorAll('.col')];
  const rows = [];
  for (let r = 0; r < 6; r++) rows.push(cols.map((c) => { const d = c.children[r].firstChild; return !d ? '.' : d.classList.contains('disc--x') ? 'X' : 'O'; }).join(''));
  return rows.join('/');
})()`;
const status = `document.getElementById('status').textContent`;
const over = `document.getElementById('board').classList.contains('is-over')`;

export default async function (t) {
  await t.go(t.url());
  await t.ev('localStorage.clear()');
  await t.go(t.url());

  t.check('empty board, your move', (await t.ev(board)) === '......./......./......./......./......./.......' && (await t.ev(status)).includes('Your move'));

  // Click a column: the disc lands at the bottom, the computer answers.
  await t.click('.col[data-col="3"]');
  t.check('click drops to the bottom', (await t.ev(board)).endsWith('...X...'));
  t.check('the new disc falls', await t.ev(`!!document.querySelector('.disc.is-new')`));
  await t.sleep(900);
  t.check('the computer replies', ((await t.ev(board)).match(/O/g) || []).length === 1 && (await t.ev(status)).includes('Your move'));

  // Keys 1–7 play; ← → + Enter play too.
  await t.key('1');
  await t.sleep(900);
  await t.ev(`document.activeElement.blur()`);
  await t.key('ArrowRight');
  t.check('→ from nowhere focuses the middle column', await t.ev(`document.activeElement.dataset.col`) === '3');
  await t.key('ArrowRight');
  await t.key('ArrowRight');
  await t.key('ArrowRight');
  await t.key('ArrowRight');
  t.check('arrows wrap around', await t.ev(`document.activeElement.dataset.col`) === '0');
  await t.key('Enter');
  await t.sleep(900);
  t.check('Enter drops in the focused column', ((await t.ev(board)).match(/X/g) || []).length === 3 && (await t.ev(`document.querySelectorAll('.col')[0].querySelectorAll('.disc--x').length`)) === 2);

  // Play out games against Hard with random columns: it never loses.
  await t.ev(`document.querySelector('[data-level=hard]').click()`);
  for (let g = 0; g < 2; g++) {
    for (let step = 0; step < 30 && !(await t.ev(over)); step++) {
      const open = await t.ev(`[...document.querySelectorAll('.col')].map((c, i) => c.getAttribute('aria-disabled') === 'true' ? -1 : i).filter((i) => i >= 0)`);
      if (open.length) await t.ev(`document.querySelectorAll('.col')[${open[Math.floor(Math.random() * open.length)]}].click()`);
      await t.sleep(650);
    }
    t.check(`game ${g + 1} finished`, await t.ev(over));
    await t.ev(`document.getElementById('new-game').click()`);
    await t.sleep(900);
  }
  const score = await t.ev(`['score-x', 'score-draw', 'score-o'].map((id) => document.getElementById(id).textContent).join('/')`);
  t.check('Hard beats random play', score.split('/')[0] === '0' && score.split('/')[2] !== '0', score);

  // 2 players: a vertical four by keyboard, winning discs highlighted.
  await t.ev(`document.querySelector('[data-mode=friend]').click()`);
  t.check('2 players hides difficulty', await t.ev(`document.getElementById('level').hidden`));
  t.check('2 players resets the score', await t.ev(`document.getElementById('score-x').textContent`) === '0');
  for (const k of ['5', '6', '5', '6', '5', '6', '5']) await t.key(k);
  t.check('blue wins with four up column 5', (await t.ev(status)) === 'Blue wins!', await t.ev(status));
  t.check('winning four highlighted', await t.ev(`document.querySelectorAll('.slot.is-win').length`) === 4);
  await t.key('6');
  t.check('no moves after the win', ((await t.ev(board)).match(/O/g) || []).length === 3);

  // A full column refuses more discs.
  await t.key('n');
  for (const k of ['2', '2', '2', '2', '2', '2']) await t.key(k);
  t.check('column 2 full', await t.ev(`document.querySelectorAll('.col')[1].getAttribute('aria-disabled')`) === 'true');
  const before = await t.ev(board);
  await t.key('2');
  t.check('a full column is ignored', (await t.ev(board)) === before && (await t.ev(status)).includes('Amber to move'));
  await t.key('n', { repeat: true });
  t.check('held N is ignored', (await t.ev(board)) === before);

  await t.go(t.url());
  t.check('mode and score persist', await t.ev(`document.querySelector('[data-mode=friend]').getAttribute('aria-pressed') + document.getElementById('score-x').textContent`) === 'true1');

  t.check('home link set from site.js', await t.ev(`document.querySelector('a[data-home]').getAttribute('href')`) !== '/');
  for (const w of [320, 390]) {
    await t.viewport(w, 800, { mobile: true });
    await t.ev(`localStorage.setItem('four-in-a-row', JSON.stringify({ mode: 'friend', level: 'hard', score: { X: 1234, O: 5678, draw: 910 } }))`);
    await t.go(t.url());
    // Three passes left to right: 21 discs in alternating colors, which
    // makes no four in any direction (a diagonal would need a 4th row).
    for (let round = 0; round < 3; round++) {
      for (const c of ['1', '2', '3', '4', '5', '6', '7']) await t.key(c);
    }
    t.check(`${w}px: 21 discs, game still on`, await t.ev(`document.querySelectorAll('.disc').length`) === 21 && !(await t.ev(over)));
    // Compare with w itself: under mobile emulation Chrome widens
    // innerWidth to fit overflow, so scrollWidth <= innerWidth always holds.
    const sw = await t.ev(`Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)`);
    t.check(`fits ${w}px with 21 discs and 4-digit scores`, await t.fitsWidth() && sw <= w, `scrollWidth ${sw}`);
  }
}
