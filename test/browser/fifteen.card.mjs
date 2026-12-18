// Card screenshot: a 4×4 game a few moves in, with the clock running and
// saved bests. Math.random is pinned to a seeded generator so the shuffle
// is the same on every render.
export default async function (t) {
  const { result } = await t.send('Page.addScriptToEvaluateOnNewDocument', {
    source: 'Math.random = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();'
  });
  await t.ev(`localStorage.setItem('fifteen', JSON.stringify({ size: 4, best: { 4: { moves: 142, ms: 151000 }, 3: { moves: 24, ms: 19000 } } }))`);
  await t.go(t.url());
  for (const k of ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']) await t.key(k);
  await t.sleep(2200);
  await t.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: result.identifier });
}
