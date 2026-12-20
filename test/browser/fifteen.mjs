// Click-through for fifteen/. Run: node dev/browser-test.mjs fifteen
import { createRequire } from 'node:module';
const P = createRequire(import.meta.url)('../../fifteen/puzzle.js');

// The position as the page shows it, read from each tile's --x/--y.
const tiles = `(() => {
  const n = Number(document.getElementById('board').dataset.n);
  const out = Array(n * n).fill(0);
  document.querySelectorAll('.tile').forEach((b) => {
    out[Number(b.style.getPropertyValue('--y')) * n + Number(b.style.getPropertyValue('--x'))] = Number(b.textContent);
  });
  return out;
})()`;
const text = (id) => `document.getElementById('${id}').textContent`;

// The shortest list of arrow keys that solves a 3×3 position (BFS).
function solveKeys(start, n) {
  const goal = P.solved(n).join(',');
  const prev = new Map([[start.join(','), null]]);
  const queue = [start];
  for (let q = 0; q < queue.length; q++) {
    const cur = queue[q];
    const k = cur.join(',');
    if (k === goal) {
      const keys = [];
      for (let s = k; prev.get(s); s = prev.get(s)[0]) keys.unshift(prev.get(s)[1]);
      return keys;
    }
    for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
      const i = P.arrowTarget(cur, n, key);
      if (i < 0) continue;
      const next = P.slide(cur, n, i).tiles;
      const nk = next.join(',');
      if (!prev.has(nk)) { prev.set(nk, [k, key]); queue.push(next); }
    }
  }
  return null;
}

export default async function (t) {
  await t.go(t.url());
  await t.ev('localStorage.clear()');
  await t.go(t.url());

  const start = await t.ev(tiles);
  t.check('a solvable 4×4 shuffle', start.length === 16 && P.isSolvable(start, 4) && !P.isSolved(start));
  t.check('clock waits for the first move', await t.ev(text('time')) === '0:00' && (await t.ev(text('status'))).startsWith('Shuffled'));

  // Click a tile next to the gap: it slides in.
  const gap = start.indexOf(0);
  const next = gap % 4 > 0 ? gap - 1 : gap + 1;
  await t.click(`.tile:nth-child(${start[next]})`);
  const after = await t.ev(tiles);
  t.check('a click slides the tile into the gap', after[gap] === start[next] && after[next] === 0);
  t.check('one move counted', await t.ev(text('moves')) === '1');

  // Clicking a tile not in line with the gap does nothing.
  const g2 = after.indexOf(0);
  const off = after.findIndex((v, i) => v && Math.floor(i / 4) !== Math.floor(g2 / 4) && i % 4 !== g2 % 4);
  await t.click(`.tile:nth-child(${after[off]})`);
  t.check('a tile out of line stays put', JSON.stringify(await t.ev(tiles)) === JSON.stringify(after));

  // A tile two away in the gap's row slides both.
  const pos = await t.ev(tiles);
  const g3 = pos.indexOf(0);
  const far = g3 % 4 < 2 ? g3 + 2 : g3 - 2;
  await t.click(`.tile:nth-child(${pos[far]})`);
  t.check('a tile two away slides the line (2 moves)', (await t.ev(tiles))[far] === 0 && await t.ev(text('moves')) === '3');

  // Arrow keys.
  const before = await t.ev(tiles);
  const key = P.arrowTarget(before, 4, 'ArrowLeft') >= 0 ? 'ArrowLeft' : 'ArrowRight';
  await t.key(key);
  t.check(`${key} slides a tile into the gap`, JSON.stringify(await t.ev(tiles)) === JSON.stringify(P.slide(before, 4, P.arrowTarget(before, 4, key)).tiles));
  await t.sleep(1300);
  t.check('the clock runs', await t.ev(text('time')) === '0:01');

  // 3×3: solve it by keyboard with a BFS solution.
  await t.ev(`document.querySelector('[data-size="3"]').click()`);
  const s3 = await t.ev(tiles);
  t.check('3×3 shuffle is solvable', s3.length === 9 && P.isSolvable(s3, 3) && await t.ev(text('moves')) === '0');
  const keys = solveKeys(s3, 3);
  for (const k of keys) await t.key(k);
  t.check('solved by keyboard', (await t.ev(text('status'))).startsWith(`Solved in ${keys.length} moves`), await t.ev(text('status')));
  t.check('first solve sets both bests', (await t.ev(text('status'))).includes('New best moves and time') && (await t.ev(text('best'))).startsWith(`${keys.length} · `));
  await t.key('ArrowLeft');
  await t.key('ArrowRight');
  t.check('no moves after solving', await t.ev(text('moves')) === String(keys.length));

  await t.go(t.url());
  t.check('size and best persist', await t.ev(`document.querySelector('[data-size="3"]').getAttribute('aria-pressed')`) === 'true' && (await t.ev(text('best'))).startsWith(`${keys.length} · `));
  await t.key('n', { repeat: true });
  await t.key('n');
  t.check('N reshuffles', await t.ev(text('moves')) === '0');

  // Review items 2 and 4: a stored best of 0 ms stays best, and a one-move
  // solve reads "1 move". The page's shuffle is swapped (as puzzle.js
  // defines window.SlidingPuzzle) for one a single slide from solved.
  const { result } = await t.send('Page.addScriptToEvaluateOnNewDocument', { source: `
    Object.defineProperty(window, 'SlidingPuzzle', { configurable: true,
      get() { return this.__sp; },
      set(api) { api.shuffle = (n) => { const t = api.solved(n); t[n * n - 1] = t[n * n - 2]; t[n * n - 2] = 0; return t; }; this.__sp = api; } });` });
  await t.ev(`localStorage.setItem('fifteen', JSON.stringify({ size: 4, best: { 4: { moves: 1, ms: 0 } } }))`);
  await t.go(t.url());
  await t.key('ArrowLeft');
  const won = await t.ev(text('status'));
  t.check('one-move solve: singular', won.startsWith('Solved in 1 move, '), won);
  t.check('a 0 ms best is not beaten by a slower solve', !won.includes('New best') && await t.ev(text('best')) === '1 · 0:00', won);
  await t.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: result.identifier });

  t.check('home link set from site.js', await t.ev(`document.querySelector('a[data-home]').getAttribute('href')`) !== '/');
  for (const w of [320, 390]) {
    await t.viewport(w, 800, { mobile: true });
    await t.ev(`localStorage.setItem('fifteen', JSON.stringify({ size: 4, best: { 4: { moves: 12345, ms: 35999000 } } }))`);
    await t.go(t.url());
    for (const k of ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown']) await t.key(k);
    // Compare with w itself: under mobile emulation Chrome widens
    // innerWidth to fit overflow, so scrollWidth <= innerWidth always holds.
    const sw = await t.ev(`Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)`);
    t.check(`fits ${w}px with 4×4 and long best times`, await t.fitsWidth() && sw <= w, `scrollWidth ${sw}`);
  }
}
