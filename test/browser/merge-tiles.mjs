// Click-through for merge-tiles/. Run: node dev/browser-test.mjs merge-tiles
// The board is read back from the tiles on screen (ghosts excluded), as 16
// numbers row by row.
const board = `(() => {
  const v = Array(16).fill(0);
  document.querySelectorAll('#tiles .tile:not(.tile--ghost)').forEach((el) => {
    v[Number(el.style.getPropertyValue('--r')) * 4 + Number(el.style.getPropertyValue('--c'))] = Number(el.textContent);
  });
  return v;
})()`;
const text = (id) => `document.getElementById('${id}').textContent`;

export default async function (t) {
  const setBoard = async (values, extra = {}, seed = 3) => {
    await t.ev(`localStorage.setItem('merge-tiles:game', JSON.stringify(${JSON.stringify(Object.assign({ values, score: 0 }, extra))}))`);
    await t.go(t.url(`?seed=${seed}`));
  };
  const swipe = (dx, dy) => t.ev(`(() => {
    const b = document.getElementById('board').getBoundingClientRect();
    const x = b.left + b.width / 2, y = b.top + b.height / 2;
    const fire = (name, px, py) => document.getElementById('board').dispatchEvent(new PointerEvent(name, { clientX: px, clientY: py, pointerId: 3, pointerType: 'touch', button: 0, bubbles: true }));
    fire('pointerdown', x, y);
    fire('pointerup', x + ${dx}, y + ${dy});
  })()`);

  await t.go(t.url());
  await t.ev('localStorage.clear()');
  await t.go(t.url('?seed=3'));
  t.check('a new game starts with two tiles', (await t.ev(board)).filter(Boolean).length === 2);
  t.check('overlay buttons are not inside role="img" (review #2)', await t.ev(`document.querySelector('[role=img] button') === null && document.getElementById('overlay').closest('[role=img]') === null`));
  t.check('the board grid carries the description', (await t.ev(`document.getElementById('grid').getAttribute('aria-label')`)).startsWith('Board. Row 1:'));

  // Keyboard move and merge.
  await setBoard([2, 2, 4, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  await t.key('ArrowLeft');
  await t.sleep(250);
  let b = await t.ev(board);
  t.check('ArrowLeft merges [2,2,4,4] → [4,8]', b[0] === 4 && b[1] === 8 && b[2] === 0 && b[3] === 0, b.join());
  t.check('one new tile after the move', b.filter(Boolean).length === 3);
  t.check('score and best', await t.ev(text('score')) === '12' && await t.ev(text('best')) === '12');

  // Undo by button, then the key does nothing more.
  await t.ev(`document.getElementById('undo').click()`);
  b = await t.ev(board);
  t.check('Undo restores the board and score', b.slice(0, 4).join() === '2,2,4,4' && b.filter(Boolean).length === 4 && await t.ev(text('score')) === '0');
  t.check('only one undo', await t.ev(`document.getElementById('undo').disabled`));
  t.check('best is kept after undo', await t.ev(text('best')) === '12');

  // Swipe right.
  await swipe(80, 10);
  await t.sleep(250);
  b = await t.ev(board);
  t.check('swipe right merges toward the right', b[2] === 4 && b[3] === 8, b.join());
  // Review #3: a swipe released outside the board still moves.
  await t.ev(`(() => {
    const b = document.getElementById('board').getBoundingClientRect();
    const o = (x, y) => ({ clientX: x, clientY: y, pointerId: 4, pointerType: 'touch', button: 0, bubbles: true });
    document.getElementById('board').dispatchEvent(new PointerEvent('pointerdown', o(b.left + b.width / 2, b.top + b.height / 2)));
    document.body.dispatchEvent(new PointerEvent('pointerup', o(b.left + b.width / 2, b.bottom + 120)));
  })()`);
  await t.sleep(250);
  const down = await t.ev(board);
  t.check('a swipe released past the board edge still counts', down[14] === 4 && down[15] === 8, down.join());
  b = down;
  await swipe(10, 8);
  await t.sleep(200);
  t.check('a short drag is not a move', (await t.ev(board)).join() === b.join());

  // Reload keeps the game.
  await t.go(t.url('?seed=3'));
  t.check('the game in progress persists', (await t.ev(board)).join() === b.join() && await t.ev(text('score')) === '12');
  t.check('best persists', await t.ev(text('best')) === '12');

  // A move that changes nothing adds no tile.
  await setBoard([2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  await t.key('a');
  await t.key('w');
  await t.sleep(200);
  t.check('no-change moves add no tile', (await t.ev(board)).filter(Boolean).length === 1);

  // Quick presses: every one counts, and the screen matches the saved game.
  await setBoard([2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  for (const k of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']) await t.key(k);
  await t.sleep(300);
  const saved = await t.ev(`JSON.parse(localStorage.getItem('merge-tiles:game')).values`);
  b = await t.ev(board);
  t.check('quick presses: four moves, screen matches the state', b.filter(Boolean).length >= 4 && b.join() === saved.join(), b.join());

  // Win at 2048, then keep going.
  await setBoard([1024, 1024, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  await t.key('ArrowLeft');
  await t.sleep(250);
  t.check('2048 wins', !(await t.ev(`document.getElementById('overlay').hidden`)) && (await t.ev(text('overlay-title'))).includes('2048') && (await t.ev(text('status'))).includes('2048'));
  const atWin = (await t.ev(board)).join();
  await t.key('ArrowRight');
  t.check('moves wait while the win is shown', (await t.ev(board)).join() === atWin);
  await t.ev(`document.getElementById('keep-going').click()`);
  await t.key('ArrowRight');
  await t.sleep(250);
  t.check('Keep going hides the overlay and play continues', await t.ev(`document.getElementById('overlay').hidden`) && (await t.ev(board)).join() !== atWin);
  await t.go(t.url('?seed=3'));
  t.check('keep going persists (no second win screen)', await t.ev(`document.getElementById('overlay').hidden`));

  // Game over: one move left, after which the board locks.
  await setBoard([2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 8, 8], {}, 1);
  await t.key('ArrowLeft');
  await t.sleep(250);
  t.check('no moves left: game over', (await t.ev(text('overlay-title'))) === 'No moves left' && (await t.ev(text('status'))).includes('No moves left'), (await t.ev(board)).join());
  t.check('game over offers undo', !(await t.ev(`document.getElementById('overlay-undo').hidden`)));
  await t.ev(`document.getElementById('overlay-undo').click()`);
  t.check('undo from game over', await t.ev(`document.getElementById('overlay').hidden`) && (await t.ev(board)).join() === '2,4,2,4,4,2,4,2,2,4,2,4,4,2,8,8');
  await t.ev(`document.getElementById('new-game').click()`);
  t.check('New game: two tiles, score 0, best kept', (await t.ev(board)).filter(Boolean).length === 2 && await t.ev(text('score')) === '0' && Number(await t.ev(text('best'))) >= 2048 && await t.ev(text('best')) === await t.ev(`localStorage.getItem('merge-tiles:best')`));

  t.check('home link set from site.js', await t.ev(`document.querySelector('a[data-home]').getAttribute('href')`) !== '/');
  for (const w of [320, 390]) {
    await t.viewport(w, 800, { mobile: true });
    await t.go(t.url());
    t.check(`fits ${w}px`, await t.fitsWidth());
    if (w === 320) t.check('no page overflow at 320px: scrollWidth <= 320', await t.ev('document.documentElement.scrollWidth') <= 320, await t.ev('document.documentElement.scrollWidth'));
  }
}
