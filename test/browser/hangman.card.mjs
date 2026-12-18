// Card screenshot: an Animals word part-solved, two balloons popped.
export default async function (t) {
  await t.ev(`localStorage.setItem('hangman:stats', JSON.stringify({ wins: 14, losses: 3, streak: 5, best: 9 }))`);
  await t.ev(`localStorage.setItem('hangman:game', JSON.stringify({ word: 'penguin', category: 'Animals', guessed: ['e', 'a', 'n', 's', 'g'] }))`);
  await t.go(t.url());
  await t.sleep(600);
}
