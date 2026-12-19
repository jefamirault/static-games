// Card screenshot: a Medium puzzle part-way through, with notes and a
// selected cell.
export default async function (t) {
  await t.ev(`localStorage.setItem('sudoku:settings', JSON.stringify({ level: 'medium', conflicts: true }))`);
  await t.go(t.url());
  await t.click('#new-game');
  const g = await t.ev(`JSON.parse(localStorage.getItem('sudoku:game'))`);
  const empties = [...g.puzzle].map((c, i) => (c === '0' ? i : -1)).filter((i) => i >= 0);
  // Fill about a third of the blanks, then pencil notes into a few others.
  for (const i of empties.filter((_, k) => k % 3 === 0)) {
    await t.ev(`document.querySelectorAll('.cell')[${i}].click()`);
    await t.key(g.solution[i]);
  }
  await t.key('n');
  for (const i of empties.filter((_, k) => k % 3 === 1).slice(0, 6)) {
    await t.ev(`document.querySelectorAll('.cell')[${i}].click()`);
    await t.key(g.solution[i]);
    await t.key(String((Number(g.solution[i]) % 9) + 1));
  }
  await t.key('n');
  // Leave the page first: its pagehide handler saves the game, which
  // would overwrite the time set below.
  await t.go(t.url('card/'));
  await t.ev(`(() => { const s = JSON.parse(localStorage.getItem('sudoku:game')); s.elapsed = 312000; localStorage.setItem('sudoku:game', JSON.stringify(s)); localStorage.setItem('sudoku:best', JSON.stringify({ medium: 271000 })); })()`);
  await t.go(t.url());
  const pick = empties.filter((_, k) => k % 3 === 2)[4];
  await t.ev(`document.querySelectorAll('.cell')[${pick}].click()`);
  await t.ev(`document.getElementById('status').textContent = ''`);
  // The whole panel, number pad included, fits the 860px-tall shot at 88%.
  await t.ev(`document.documentElement.style.zoom = '0.88'`);
}
