// Card screenshot: a strong mid-game board with a running score.
export default async function (t) {
  await t.ev(`localStorage.setItem('merge-tiles:best', '9128')`);
  await t.ev(`localStorage.setItem('merge-tiles:game', JSON.stringify({
    values: [512, 256, 64, 8, 128, 64, 16, 4, 16, 32, 4, 2, 4, 2, 0, 0], score: 5236 }))`);
  await t.go(t.url('?seed=4'));
}
