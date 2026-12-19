// Click-through for sudoku/. Run: node dev/browser-test.mjs sudoku
const saved = (t) => t.ev(`JSON.parse(localStorage.getItem('sudoku:game'))`);
const status = (t) => t.ev(`document.getElementById('status').textContent`);
const cellText = (t, i) => t.ev(`document.querySelectorAll('.cell')[${i}].querySelector('.value').textContent`);

export default async function (t) {
  await t.go(t.url());
  await t.ev('localStorage.clear()');
  await t.go(t.url());

  let g = await saved(t);
  t.check('a puzzle is generated and saved', /^[0-9]{81}$/.test(g.puzzle) && g.level === 'easy', g.level);
  const givens = await t.ev(`document.querySelectorAll('.cell.is-given').length`);
  t.check('givens drawn', givens === g.puzzle.replace(/0/g, '').length, givens);

  const empties = [...g.puzzle].map((c, i) => (c === '0' ? i : -1)).filter((i) => i >= 0);
  const sol = g.solution;
  const a = empties[0];

  // Wrong number by keyboard, conflict highlighting, Check, undo / redo.
  await t.click(`.cell:nth-child(${a + 1})`);
  const peers = await t.ev(`[...document.querySelectorAll('.cell')].map((c, i) => c.classList.contains('is-peer') ? i : -1).filter((i) => i >= 0).length`);
  t.check('row, column and box highlighted', peers === 20, peers);
  // A digit that's a given in the same row: a guaranteed conflict.
  const row = Math.floor(a / 9);
  const rowGiven = [...g.puzzle.slice(row * 9, row * 9 + 9)].find((c) => c !== '0');
  await t.key(rowGiven);
  t.check('typed digit appears', (await cellText(t, a)) === rowGiven);
  t.check('conflict highlighted', await t.ev(`document.querySelectorAll('.cell')[${a}].classList.contains('is-conflict')`));
  await t.click('#show-conflicts');
  t.check('conflict toggle off hides it', !(await t.ev(`document.querySelectorAll('.cell')[${a}].classList.contains('is-conflict')`)));
  await t.click('#show-conflicts');
  await t.click('#check');
  t.check('Check marks the wrong number', (await status(t)).includes('1 number is wrong') && await t.ev(`document.querySelectorAll('.cell.is-wrong').length`) === 1);
  await t.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers: 2 });
  await t.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers: 2 });
  t.check('Ctrl+Z undoes', (await cellText(t, a)) === '');
  await t.click('#redo');
  t.check('Redo puts it back', (await cellText(t, a)) === rowGiven);
  await t.key('Backspace');
  t.check('Backspace clears', (await cellText(t, a)) === '');

  // Notes: N toggles notes mode, digits pencil in, placing a number clears
  // that note from peers.
  await t.key('n');
  t.check('N turns notes on', await t.ev(`document.getElementById('notes').getAttribute('aria-pressed')`) === 'true');
  await t.key(sol[a]);
  await t.key('9' === sol[a] ? '8' : '9');
  const notesA = await t.ev(`document.querySelectorAll('.cell')[${a}].querySelector('.notes').textContent`);
  t.check('notes pencilled in', notesA.length === 2, notesA);
  await t.click('#notes');
  // Arrow keys move the selection.
  const right = a % 9 < 8 ? a + 1 : a - 1;
  await t.key(a % 9 < 8 ? 'ArrowRight' : 'ArrowLeft');
  t.check('arrow keys move the selection', await t.ev(`document.querySelectorAll('.cell')[${right}].classList.contains('is-selected')`));

  // Hint reveals a correct number.
  await t.click(`.cell:nth-child(${a + 1})`);
  await t.click('#hint');
  t.check('Hint reveals the right number', (await cellText(t, a)) === sol[a] && (await status(t)).startsWith('Hint'));

  // Reload: the game, the number and the time survive.
  await t.sleep(1300);
  await t.go(t.url());
  g = await saved(t);
  t.check('reload resumes the same game', g.solution === sol && (await cellText(t, a)) === sol[a]);
  t.check('timer kept counting from where it was', g.elapsed >= 1000, g.elapsed);

  // Fill the rest: half by clicking the number pad, half by keyboard.
  const rest = [...g.values].map((c, i) => (c === '0' ? i : -1)).filter((i) => i >= 0);
  for (let k = 0; k < rest.length; k++) {
    const i = rest[k];
    await t.ev(`document.querySelectorAll('.cell')[${i}].click()`);
    if (k % 2) await t.ev(`document.querySelector('.digit[data-digit="${sol[i]}"]').click()`);
    else await t.key(sol[i]);
  }
  t.check('solved', (await status(t)).startsWith('Solved') && await t.ev(`document.getElementById('board').classList.contains('is-solved')`), await status(t));
  t.check('a hint means no best time', (await status(t)).includes('no best time'));
  t.check('pad locked after solving', await t.ev(`document.querySelector('.digit').disabled`));
  await t.key('n');
  t.check('N does nothing after solving', (await status(t)).startsWith('Solved') && await t.ev(`document.getElementById('notes').getAttribute('aria-pressed')`) === 'false');

  // Difficulty only applies to the next game.
  await t.click('[data-level="hard"]');
  t.check('difficulty pick waits for New game', (await saved(t)).level === 'easy');
  await t.click('#new-game');
  g = await saved(t);
  t.check('New game makes a Hard puzzle', g.level === 'hard' && g.values === g.puzzle);
  await t.go(t.url());
  t.check('settings persist', await t.ev(`document.querySelector('[data-level="hard"]').getAttribute('aria-pressed')`) === 'true');
  t.check('givens cannot be changed', await (async () => {
    const given = [...g.puzzle].findIndex((c) => c !== '0');
    await t.click(`.cell:nth-child(${given + 1})`);
    await t.key(g.puzzle[given] === '1' ? '2' : '1');
    return (await cellText(t, given)) === g.puzzle[given];
  })());

  t.check('home link set from site.js', await t.ev(`document.querySelector('a[data-home]').getAttribute('href')`) !== '/');
  for (const w of [320, 390]) {
    await t.viewport(w, 800, { mobile: true });
    await t.go(t.url());
    t.check(`fits ${w}px`, await t.fitsWidth());
    // fitsWidth() compares with innerWidth, which mobile emulation can widen
    // to fit overflowing content: check the real width too.
    if (w === 320) {
      const sw = await t.ev('document.documentElement.scrollWidth');
      t.check('no horizontal overflow at 320px', sw <= 320, sw);
    }
  }
}
