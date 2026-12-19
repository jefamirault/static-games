// Card screenshot: a Medium puzzle a few presses in, with a hint showing.
// Math.random is pinned to a seeded generator so the puzzle is the same on
// every render.
export default async function (t) {
  const { result } = await t.send('Page.addScriptToEvaluateOnNewDocument', {
    source: 'Math.random = (() => { let s = 42; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();'
  });
  await t.ev(`localStorage.setItem('light-switch', JSON.stringify({ level: 'medium', best: { easy: 5, medium: 11 } }))`);
  await t.go(t.url());
  await t.click('.light:nth-child(8)');
  await t.click('.light:nth-child(19)');
  await t.ev(`document.getElementById('hint').click()`);
  await t.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: result.identifier });
}
