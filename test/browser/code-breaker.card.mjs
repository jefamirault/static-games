// Card screenshot: four guesses with clues, a fifth half entered. The secret
// is pinned (Math.random → 0.3 gives 2222 with repeats; without repeats on
// 4 pegs it is a fixed shuffle) so the clues look the same every time.
export default async function (t) {
  const { result } = await t.send('Page.addScriptToEvaluateOnNewDocument', { source: 'Math.random = () => 0.37;' });
  await t.ev(`localStorage.setItem('code-breaker', JSON.stringify({ variant: 'classic', repeats: false, stats: { played: 12, won: 10, best: 4 } }))`);
  await t.go(t.url());
  for (const guess of ['1234', '3456', '4361', '6413']) {
    for (const k of guess) await t.key(k);
    await t.key('Enter');
  }
  for (const k of '64') await t.key(k);
  await t.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: result.identifier });
}
