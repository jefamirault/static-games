// Card screenshot: a long, winding snake mid-game, heading for the food.
// The game is paused for the shot and the "Paused" overlay hidden, so the
// snake holds still while the screenshot waits for transitions.
export default async function (t) {
  await t.ev(`localStorage.setItem('snake:best', JSON.stringify({ walls: 34, wrap: 0 }))`);
  await t.go(t.url('?seed=5'));
  await t.key('ArrowUp');
  await t.ev(`(() => {
    const g = window.SnakePage.game;
    const path = [[6, 7], [6, 8], [6, 9], [7, 9], [8, 9], [9, 9], [9, 8], [9, 7], [9, 6], [10, 6], [11, 6],
      [12, 6], [13, 6], [13, 7], [13, 8], [13, 9], [13, 10], [13, 11], [12, 11], [11, 11], [10, 11], [9, 11],
      [8, 11], [8, 12], [8, 13], [8, 14], [9, 14], [10, 14], [11, 14], [12, 14]];
    g.snake = path.map(([x, y]) => ({ x, y }));
    g.dir = 'up';
    g.queue = [];
    g.score = 27;
    g.food = { x: 6, y: 3 };
  })()`);
  // Let one move happen (it redraws and updates the score), then pause.
  await t.sleep(160);
  await t.key('p');
  await t.ev(`document.getElementById('score').textContent = window.SnakePage.game.score; document.getElementById('overlay').hidden = true; document.getElementById('status').textContent = ''`);
}
