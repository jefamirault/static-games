// Run with: node --test test/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../snake/game.js');

// A game with a given body (head first) heading `dir`, food out of the way.
function game(snake, dir, opts) {
  const g = S.newGame(Object.assign({ cols: 10, rows: 10 }, opts), () => 0);
  g.snake = snake.map(([x, y]) => ({ x, y }));
  g.dir = dir;
  g.food = { x: 9, y: 9 };
  return g;
}

test('a new game: 3 long, heading right, food not on the snake', () => {
  for (let seed = 1; seed < 50; seed++) {
    const g = S.newGame({ cols: 12, rows: 8 }, S.seeded(seed));
    assert.equal(g.snake.length, 3);
    assert.equal(g.dir, 'right');
    assert.ok(g.food);
    assert.ok(!g.snake.some((p) => p.x === g.food.x && p.y === g.food.y));
  }
});

test('moving keeps the length and follows the head', () => {
  const g = game([[5, 5], [4, 5], [3, 5]], 'right');
  assert.equal(S.step(g), 'move');
  assert.deepEqual(g.snake, [{ x: 6, y: 5 }, { x: 5, y: 5 }, { x: 4, y: 5 }]);
});

test('eating grows by one, scores, and places new food off the snake', () => {
  const g = game([[5, 5], [4, 5], [3, 5]], 'right');
  g.food = { x: 6, y: 5 };
  assert.equal(S.step(g, S.seeded(3)), 'eat');
  assert.equal(g.snake.length, 4);
  assert.equal(g.score, 1);
  assert.ok(!g.snake.some((p) => p.x === g.food.x && p.y === g.food.y));
});

test('food is never placed on the snake, and only free cell is found', () => {
  // A 3×3 board with 8 cells taken: the food must go to the one free cell.
  const g = S.newGame({ cols: 3, rows: 3 }, () => 0);
  g.snake = [[0, 0], [1, 0], [2, 0], [2, 1], [1, 1], [0, 1], [0, 2], [1, 2]].map(([x, y]) => ({ x, y }));
  for (let k = 0; k < 20; k++) assert.deepEqual(S.placeFood(g, Math.random), { x: 2, y: 2 });
  g.snake.push({ x: 2, y: 2 });
  assert.equal(S.placeFood(g, Math.random), null);
});

test('filling the board wins', () => {
  const g = S.newGame({ cols: 2, rows: 2 }, () => 0);
  g.snake = [{ x: 0, y: 1 }, { x: 0, y: 0 }, { x: 1, y: 0 }];
  g.dir = 'right';
  g.food = { x: 1, y: 1 };
  assert.equal(S.step(g), 'win');
  assert.ok(g.over && g.won);
});

test('walls kill; wrap-around comes back on the other side', () => {
  const walls = game([[9, 5], [8, 5], [7, 5]], 'right');
  assert.equal(S.step(walls), 'die');
  assert.ok(walls.over && !walls.won);
  assert.equal(S.step(walls), null, 'no moves after game over');

  const wrap = game([[9, 5], [8, 5], [7, 5]], 'right', { wrap: true });
  assert.equal(S.step(wrap), 'move');
  assert.deepEqual(wrap.snake[0], { x: 0, y: 5 });
  const up = game([[4, 0], [4, 1], [4, 2]], 'up', { wrap: true });
  S.step(up);
  assert.deepEqual(up.snake[0], { x: 4, y: 9 });
});

test('running into yourself kills', () => {
  // A hook shape: turning down runs into the body.
  const g = game([[5, 5], [6, 5], [6, 6], [5, 6], [4, 6]], 'left');
  S.turn(g, 'down');
  assert.equal(S.step(g), 'die');
});

test('the head may take the cell the tail is leaving, but not when growing', () => {
  // A 2×2 loop: the head moves into the tail's cell as the tail moves on.
  const loop = () => game([[0, 0], [1, 0], [1, 1], [0, 1]], 'down');
  assert.equal(S.step(loop()), 'move');
  const g = loop();
  g.food = { x: 0, y: 1 }; // can't really be there, but eating means the tail stays
  assert.equal(S.step(g), 'die');
});

test('a 180° reversal is ignored', () => {
  const g = game([[5, 5], [4, 5], [3, 5]], 'right');
  assert.equal(S.turn(g, 'left'), false);
  assert.equal(S.turn(g, 'right'), false, 'same direction is ignored too');
  S.step(g);
  assert.equal(g.dir, 'right');
});

test('two quick turns in one tick are both kept, in order', () => {
  // Going right, "up" then "left" before the next tick: the snake turns up,
  // then left, instead of reversing into itself.
  const g = game([[5, 5], [4, 5], [3, 5]], 'right');
  assert.equal(S.turn(g, 'up'), true);
  assert.equal(S.turn(g, 'left'), true);
  assert.equal(S.step(g), 'move');
  assert.deepEqual(g.snake[0], { x: 5, y: 4 });
  assert.equal(S.step(g), 'move');
  assert.deepEqual(g.snake[0], { x: 4, y: 4 });
  assert.equal(g.over, false);
});

test('a reversal of the queued turn is ignored, even if it is not a reversal of the current direction', () => {
  // Going right, "up" then "down" in one tick: down would reverse the
  // queued up, so it's dropped.
  const g = game([[5, 5], [4, 5], [3, 5]], 'right');
  S.turn(g, 'up');
  assert.equal(S.turn(g, 'down'), false);
  assert.deepEqual(g.queue, ['up']);
});

test('the queue holds at most QUEUE_MAX turns', () => {
  const g = game([[5, 5], [4, 5], [3, 5]], 'right');
  ['up', 'left', 'down', 'right', 'up'].forEach((d) => S.turn(g, d));
  assert.equal(g.queue.length, S.QUEUE_MAX);
});

test('speed rises gently with the score and has a floor', () => {
  assert.equal(S.tickMs(0), 150);
  assert.ok(S.tickMs(10) < S.tickMs(0));
  assert.ok(S.tickMs(0) - S.tickMs(1) <= 5, 'gently');
  assert.equal(S.tickMs(1000), 70);
});

test('seeded games repeat', () => {
  const a = S.newGame({}, S.seeded(42));
  const b = S.newGame({}, S.seeded(42));
  assert.deepEqual(a.food, b.food);
});
