// Click-through for snake/. Run: node dev/browser-test.mjs snake
// window.SnakePage exposes the live game (see the header of snake/snake.js).
const G = 'window.SnakePage.game';
const phase = () => `window.SnakePage.phase`;
const head = `JSON.stringify(${G}.snake[0])`;

async function until(t, expr, ms = 4000) {
  for (let i = 0; i < ms / 50; i++) {
    if (await t.ev(expr)) return true;
    await t.sleep(50);
  }
  return false;
}

// A synthetic pointer gesture on the canvas: down at the centre, then moves
// by each [dx, dy], then up.
function gesture(moves, type = 'touch') {
  return `(() => {
    const c = document.getElementById('board');
    const r = c.getBoundingClientRect();
    let x = r.left + r.width / 2, y = r.top + r.height / 2;
    const fire = (name) => c.dispatchEvent(new PointerEvent(name, { clientX: x, clientY: y, pointerId: 7, pointerType: '${type}', button: 0, bubbles: true }));
    fire('pointerdown');
    for (const [dx, dy] of ${JSON.stringify(moves)}) { x += dx; y += dy; fire('pointermove'); }
    fire('pointerup');
  })()`;
}

export default async function (t) {
  await t.go(t.url());
  await t.ev('localStorage.clear()');
  await t.go(t.url('?seed=7'));

  t.check('waits to start', await t.ev(phase()) === 'ready' && !(await t.ev(`document.getElementById('overlay').hidden`)));
  const dpr = await t.ev(`(() => { const c = document.getElementById('board'); return c.width / c.getBoundingClientRect().width; })()`);
  t.check('canvas backing store follows devicePixelRatio', Math.abs(dpr - (await t.ev('devicePixelRatio'))) < 0.05, dpr);

  // Keyboard: an arrow starts the game; a reversal in the same tick is ignored.
  const start = JSON.parse(await t.ev(head));
  await t.key('ArrowUp');
  await t.key('ArrowDown');
  t.check('arrow starts the game', await t.ev(phase()) === 'running');
  await t.sleep(400);
  const up = JSON.parse(await t.ev(head));
  t.check('moves up; the reversal was ignored', up.x === start.x && up.y < start.y && await t.ev(`${G}.dir`) === 'up', JSON.stringify(up));
  await t.key('a');
  await t.sleep(250);
  t.check('WASD steers', await t.ev(`${G}.dir`) === 'left');

  // Pause and resume.
  await t.key('p');
  const paused = await t.ev(head);
  await t.sleep(450);
  t.check('P pauses: the snake stays put', await t.ev(phase()) === 'paused' && await t.ev(head) === paused);
  await t.key(' ');
  t.check('Space resumes', await t.ev(phase()) === 'running');

  // Eat: put food two cells ahead.
  await t.ev(`(() => { const g = ${G}; const h = g.snake[0]; g.food = { x: h.x - 2, y: h.y }; })()`);
  t.check('eating scores and grows', await until(t, `${G}.score === 1 && ${G}.snake.length === 4`, 1500));
  t.check('score and best shown', await t.ev(`document.getElementById('score').textContent + '/' + document.getElementById('best').textContent`) === '1/1');

  // Walls: keep going left into the wall.
  t.check('the wall ends the game', await until(t, `window.SnakePage.phase === 'over'`, 4000));
  t.check('game over announced', (await t.ev(`document.getElementById('status').textContent`)).includes('Game over. Score 1.'));
  const frozen = await t.ev(head);
  await t.key('ArrowUp');
  await t.sleep(300);
  t.check('arrows do nothing after game over', await t.ev(head) === frozen && await t.ev(phase()) === 'over');

  await t.go(t.url('?seed=7'));
  t.check('best score persists', await t.ev(`document.getElementById('best').textContent`) === '1');

  // Review #5: equalling the best is not a new best.
  await t.ev(`(() => { const g = ${G}; const h = g.snake[0]; g.food = { x: h.x + 2, y: h.y }; })()`);
  await t.key('ArrowRight'); // starts it, heading right toward the food and the wall
  t.check('tie: scores 1 again', await until(t, `${G}.score === 1`, 2000));
  t.check('tie: game ends at a wall', await until(t, `window.SnakePage.phase === 'over'`, 4000));
  t.check('a tie with the best is not announced as a new best', (await t.ev(`document.getElementById('status').textContent`)) === 'Game over. Score 1.', await t.ev(`document.getElementById('status').textContent`));
  await t.go(t.url('?seed=7'));

  // Wrap-around: drive right across the edge; also check the fixed timestep
  // (150 ms per move at score 0) over 1.5 s.
  await t.ev(`document.querySelector('[data-wrap=true]').click()`);
  t.check('wrap option selected', await t.ev(`document.querySelector('[data-wrap=true]').getAttribute('aria-pressed')`) === 'true' && await t.ev(`${G}.wrap`));
  const x0 = await t.ev(`${G}.snake[0].x`);
  await t.key('ArrowRight');
  await t.sleep(1500);
  const moved = (await t.ev(`${G}.snake[0].x`) - x0 + 20) % 20;
  t.check('fixed timestep: ~10 moves in 1.5 s', moved >= 8 && moved <= 11, moved);
  await t.sleep(1000);
  t.check('wrap: crossing the edge is fine', await t.ev(phase()) === 'running' && await t.ev(`${G}.snake[0].x`) < x0);

  // Hiding the tab pauses.
  await t.ev(`Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange'))`);
  t.check('hidden tab pauses', await t.ev(phase()) === 'paused');
  await t.go(t.url('?seed=7'));
  t.check('wrap option persists', await t.ev(`${G}.wrap`));

  // On-screen pad (a real click) and swipes.
  await t.click('.pad-up');
  t.check('pad button starts and steers', await t.ev(phase()) === 'running' && (await t.ev(`${G}.queue.concat(${G}.dir).join()`)).includes('up'));
  await t.sleep(200);
  await t.ev(gesture([[0, 12], [-30, 0]]));
  await t.sleep(200);
  t.check('swipe left turns left', await t.ev(`${G}.dir`) === 'left');
  await t.ev(gesture([[0, 40], [30, 0]]));
  await t.sleep(400);
  t.check('one drag turns twice (down, then right)', await t.ev(`${G}.dir`) === 'right', await t.ev(`${G}.dir`));
  await t.ev(gesture([[3, 2]]));
  t.check('a tap pauses', await t.ev(phase()) === 'paused');
  await t.ev(gesture([]));
  t.check('a tap resumes', await t.ev(phase()) === 'running');
  await t.ev(`document.getElementById('new-game').click()`);
  t.check('New game waits to start', await t.ev(phase()) === 'ready' && await t.ev(`${G}.score`) === 0);

  t.check('home link set from site.js', await t.ev(`document.querySelector('a[data-home]').getAttribute('href')`) !== '/');
  for (const w of [320, 390]) {
    await t.viewport(w, 800, { mobile: true });
    await t.go(t.url());
    t.check(`fits ${w}px`, await t.fitsWidth());
    if (w === 320) t.check('no page overflow at 320px: scrollWidth <= 320', await t.ev('document.documentElement.scrollWidth') <= 320, await t.ev('document.documentElement.scrollWidth'));
  }
  await t.viewport(390, 800, { mobile: true, scale: 2 });
  await t.go(t.url());
  const ratio = await t.ev(`(() => { const c = document.getElementById('board'); return c.width / c.getBoundingClientRect().width; })()`);
  t.check('crisp at 2x: backing store is twice the CSS size', Math.abs(ratio - 2) < 0.05, ratio);
}
