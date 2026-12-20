// Click-through for light-switch/. Run: node dev/browser-test.mjs light-switch
const board = `[...document.querySelectorAll('.light')].map((c) => c.getAttribute('aria-pressed') === 'true' ? 1 : 0)`;
const status = `document.getElementById('status').textContent`;
const text = (id) => `document.getElementById('${id}').textContent`;

export default async function (t) {
  await t.go(t.url());
  await t.ev('localStorage.clear()');
  await t.go(t.url());

  const start = await t.ev(board);
  t.check('a 5×5 board with lights on', start.length === 25 && start.some((v) => v));
  t.check('Medium by default', await t.ev(`document.querySelector('[data-level=medium]').getAttribute('aria-pressed')`) === 'true');

  // A click flips the cell and its neighbours.
  await t.click('.light:nth-child(13)');
  const after = await t.ev(board);
  const flipped = after.map((v, i) => (v !== start[i] ? i : -1)).filter((i) => i >= 0);
  t.check('a click flips the cell and its 4 neighbours', flipped.join() === '7,11,12,13,17', flipped.join());
  t.check('the move counts', await t.ev(text('moves')) === '1');

  // Keyboard: arrows move focus, Space presses.
  await t.ev(`document.activeElement.blur()`);
  await t.key('ArrowUp');
  t.check('an arrow from nowhere focuses the last cell used, moved', await t.ev(`[...document.querySelectorAll('.light')].indexOf(document.activeElement)`) === 7);
  await t.key('ArrowLeft');
  await t.key('ArrowLeft');
  await t.key('ArrowLeft');
  await t.key('ArrowUp');
  await t.key('ArrowUp');
  t.check('arrows stop at the edges', await t.ev(`[...document.querySelectorAll('.light')].indexOf(document.activeElement)`) === 0);
  const b1 = await t.ev(board);
  await t.key(' ');
  const b2 = await t.ev(board);
  t.check('Space presses the focused cell', [0, 1, 5].every((i) => b1[i] !== b2[i]) && b2.filter((v, i) => v !== b1[i]).length === 3);
  t.check('one cell in the tab order', await t.ev(`[...document.querySelectorAll('.light')].filter((c) => c.tabIndex === 0).length`) === 1);

  // Restart brings back the starting board.
  await t.ev(`document.getElementById('restart').click()`);
  t.check('restart', JSON.stringify(await t.ev(board)) === JSON.stringify(start) && await t.ev(text('moves')) === '0');

  // Solve without hints (the in-page solver tells us the presses): a best.
  const par = await t.ev(`LightSwitch.solve(${board}, 5).length`);
  const presses = await t.ev(`LightSwitch.solve(${board}, 5)`);
  for (const i of presses) await t.click(`.light:nth-child(${i + 1})`);
  t.check('solved', (await t.ev(status)).startsWith(`All dark in ${par} moves!`) && await t.ev(`document.getElementById('board').classList.contains('is-solved')`), await t.ev(status));
  t.check('best recorded', await t.ev(text('best')) === String(par));
  await t.click('.light:nth-child(1)');
  t.check('no presses after solving', await t.ev(text('moves')) === String(par));

  // Follow hints (H) to the end: solved, but no best.
  await t.key('n');
  let steps = 0;
  while (!(await t.ev(`document.getElementById('board').classList.contains('is-solved')`)) && steps < 30) {
    await t.key('h');
    const hint = await t.ev(`[...document.querySelectorAll('.light')].findIndex((c) => c.classList.contains('is-hint'))`);
    if (hint < 0) break;
    if (steps === 0) t.check('the hint says where', (await t.ev(status)).startsWith('Hint: press row'));
    await t.click(`.light:nth-child(${hint + 1})`);
    steps++;
  }
  t.check('following hints solves the puzzle', (await t.ev(status)).includes('Hints used'), await t.ev(status));
  t.check('a hinted solve keeps the old best', await t.ev(text('best')) === String(par));

  // Hard is a different puzzle and has its own best.
  await t.ev(`document.querySelector('[data-level=hard]').click()`);
  t.check('Hard has its own best', await t.ev(text('best-label')) === 'Best (Hard)' && await t.ev(text('best')) === '–');

  await t.go(t.url());
  t.check('level persists', await t.ev(`document.querySelector('[data-level=hard]').getAttribute('aria-pressed')`) === 'true');
  await t.ev(`document.querySelector('[data-level=medium]').click()`);
  t.check('best persists', await t.ev(text('best')) === String(par));

  // Review item 4: one light left reads "1 light". Press the cells that
  // turn the current board into just the centre lit (solvable on 5×5).
  await t.key('n');
  const toCentre = await t.ev(`LightSwitch.solve(${board}.map((v, i) => i === 12 ? v ^ 1 : v), 5)`);
  for (const i of toCentre) await t.click(`.light:nth-child(${i + 1})`);
  t.check('one light left: singular', await t.ev(status) === '1 light still on.', await t.ev(status));

  t.check('home link set from site.js', await t.ev(`document.querySelector('a[data-home]').getAttribute('href')`) !== '/');
  for (const w of [320, 390]) {
    await t.viewport(w, 800, { mobile: true });
    await t.ev(`localStorage.setItem('light-switch', JSON.stringify({ level: 'hard', best: { hard: 1234 } }))`);
    await t.go(t.url());
    await t.key('h');
    // Compare with w itself: under mobile emulation Chrome widens
    // innerWidth to fit overflow, so scrollWidth <= innerWidth always holds.
    const sw = await t.ev(`Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)`);
    t.check(`fits ${w}px with a hint showing`, await t.fitsWidth() && sw <= w, `scrollWidth ${sw}`);
  }
}
