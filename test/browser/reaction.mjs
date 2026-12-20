// Click-through for reaction/. Run: node dev/browser-test.mjs reaction
const phase = `document.getElementById('stage').dataset.phase`;
const text = (id) => `document.getElementById('${id}').textContent`;

async function until(t, expr, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await t.ev(expr)) return true;
    await t.sleep(20);
  }
  return false;
}

// Records each phase change with the page's own clock, so waits are
// measured without the test's round-trip latency.
const watch = `window.__phases = []; new MutationObserver(() => window.__phases.push([performance.now(), document.getElementById('stage').dataset.phase])).observe(document.getElementById('stage'), { attributes: true, attributeFilter: ['data-phase'] })`;
const lastWait = `(() => { const p = window.__phases; const go = p.map((x) => x[1]).lastIndexOf('go'); const w = p.slice(0, go).map((x) => x[1]).lastIndexOf('waiting'); return go > 0 && w >= 0 ? Math.round(p[go][0] - p[w][0]) : -1; })()`;

export default async function (t) {
  // One timed try: start it with `start`, wait for green, wait `react` ms,
  // then press with `hit`. Returns the time shown.
  const timedTry = async (start, hit, react) => {
    await start();
    const green = await until(t, `${phase} === 'go'`);
    const wait = await t.ev(lastWait);
    await t.sleep(react);
    await hit();
    return { green, wait, ms: parseInt(await t.ev(text('stage-big')).then((s) => s.replace(/^Average /, '')), 10) };
  };
  const space = () => t.key(' ');
  const click = () => t.click('#stage');

  await t.go(t.url());
  await t.ev('localStorage.clear()');
  await t.go(t.url());
  await t.ev(watch);

  t.check('starts idle with an invitation', await t.ev(phase) === 'idle' && (await t.ev(text('stage-big'))) === 'Press to start');

  // Too soon.
  await space();
  t.check('Space starts the wait', await t.ev(phase) === 'waiting');
  await t.sleep(300);
  await space();
  t.check('pressing during the wait is too soon', await t.ev(phase) === 'early' && (await t.ev(text('stage-big'))) === 'Too soon!');
  await t.sleep(5200);
  t.check('a too-soon never turns green and does not count', await t.ev(phase) === 'early' && (await t.ev(text('round'))).startsWith('–'));

  // Timed tries: keyboard, then mouse.
  const a = await timedTry(space, space, 200);
  t.check('history count is singular after one try (review #6)', await t.ev(text('history-count')) === '(1 try)', await t.ev(text('history-count')));
  t.check('turns green after 1.5–5 s', a.green && a.wait >= 1500 && a.wait <= 5100, a.wait);
  t.check('keyboard try measured close to the real delay', a.ms >= 180 && a.ms <= 330, a.ms);
  const b = await timedTry(click, click, 300);
  t.check('mouse try measured close to the real delay', b.ms >= 280 && b.ms <= 430, b.ms);
  t.check('round list shows both', (await t.ev(`[...document.querySelectorAll('#round li.is-done')].length`)) === 2);

  // Hiding the tab cancels a wait without counting it.
  await space();
  await t.ev(`Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange'))`);
  t.check('hidden tab cancels the try', await t.ev(phase) === 'idle' && (await t.ev(text('stage-big'))) === 'Press to continue');
  await t.ev(`Object.defineProperty(document, 'hidden', { value: false, configurable: true })`);
  await t.sleep(5200);
  t.check('a cancelled try never turns green', await t.ev(phase) === 'idle');

  // Finish the round.
  for (let k = 0; k < 3; k++) await timedTry(space, space, 150);
  t.check('five tries finish the round', await t.ev(phase) === 'done' && (await t.ev(text('stage-big'))).startsWith('Average '));
  const avg = await t.ev(text('avg'));
  t.check('round average shown', /^\d+ ms$/.test(avg) && (await t.ev(text('stage-big'))) === 'Average ' + avg, avg);
  t.check('best round recorded', await t.ev(text('best-round')) === avg);
  t.check('histogram counts all five', await t.ev(`[...document.querySelectorAll('.histogram .count')].reduce((a, c) => a + Number(c.textContent || 0), 0)`) === 5);
  t.check('history count shown', await t.ev(text('history-count')) === '(5 tries)');

  // Held Space doesn't spam presses.
  await t.key(' ', { repeat: true });
  t.check('held Space is ignored', await t.ev(phase) === 'done');

  // Persistence.
  const best = await t.ev(text('best'));
  await t.go(t.url());
  t.check('history persists across a reload', await t.ev(text('history-count')) === '(5 tries)' && await t.ev(text('best')) === best && await t.ev(text('best-round')) === avg);
  t.check('a reload starts a fresh round', await t.ev(phase) === 'idle' && await t.ev(text('avg')) === '–');

  // Enter on Clear history clears it and doesn't start a try.
  await t.ev(`document.getElementById('clear').focus()`);
  await t.key('Enter');
  t.check('Enter on a focused button keeps its meaning', await t.ev(phase) === 'idle' && await t.ev(text('history-count')) === '' && await t.ev(text('best')) === '–');
  await t.go(t.url());
  t.check('cleared history stays cleared', await t.ev(text('history-count')) === '');

  t.check('home link set from site.js', await t.ev(`document.querySelector('a[data-home]').getAttribute('href')`) !== '/');
  for (const w of [320, 390]) {
    await t.viewport(w, 800, { mobile: true });
    await t.go(t.url());
    t.check(`fits ${w}px`, await t.fitsWidth());
    if (w === 320) t.check('no page overflow at 320px: scrollWidth <= 320', await t.ev('document.documentElement.scrollWidth') <= 320, await t.ev('document.documentElement.scrollWidth'));
  }
}
