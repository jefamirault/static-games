// Card screenshot: a game in progress on Hard with a running score.
export default async function (t) {
  await t.ev(`localStorage.setItem('tictactoe', JSON.stringify({ mode: 'computer', level: 'hard', score: { X: 2, O: 5, draw: 7 } }))`);
  await t.go(t.url());
  await t.ev(`document.querySelectorAll('.cell')[0].click()`);
  await t.sleep(900);
  const corner = await t.ev(`[2, 6, 8].find((i) => !document.querySelectorAll('.cell')[i].disabled)`);
  await t.ev(`document.querySelectorAll('.cell')[${corner}].click()`);
  await t.sleep(1500);
}
