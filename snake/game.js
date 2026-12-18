// Snake rules: no DOM, so the tests in test/ can load them with require().
// In the browser they're on window.Snake.
//
// A game is a plain object the functions below change in place:
//   { cols, rows, wrap, snake: [{x, y}, …] (head first), dir: 'right',
//     queue: ['up', …], food: {x, y} | null, score, over, won }
// x grows to the right, y grows downward; (0, 0) is the top-left cell.
(function (root) {
  const DIRS = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 }
  };
  const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };
  // Turns pressed faster than the snake moves wait here, one per tick, so a
  // quick "up, left" while going right turns twice instead of losing one.
  const QUEUE_MAX = 3;

  // A small seeded generator (mulberry32) for repeatable games and tests.
  function seeded(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Milliseconds per move: starts at 150 and gets 2 ms faster per food
  // eaten, never below 70, so the speed-up is felt over a long game rather
  // than all at once.
  function tickMs(score) {
    return Math.max(70, 150 - 2 * score);
  }

  // A random free cell, uniformly among the cells the snake doesn't cover,
  // or null when there are none (the snake fills the board).
  function placeFood(game, random) {
    const taken = new Set(game.snake.map(function (p) { return p.y * game.cols + p.x; }));
    const free = [];
    for (let i = 0; i < game.cols * game.rows; i++) if (!taken.has(i)) free.push(i);
    if (!free.length) return null;
    const i = free[Math.floor((random || Math.random)() * free.length)];
    return { x: i % game.cols, y: Math.floor(i / game.cols) };
  }

  // A new game: a 3-long snake in the middle row, heading right, and food.
  function newGame(opts, random) {
    opts = opts || {};
    const cols = opts.cols || 20;
    const rows = opts.rows || 20;
    const y = Math.floor(rows / 2);
    const x = Math.floor(cols / 2) - 3;
    const game = {
      cols: cols,
      rows: rows,
      wrap: !!opts.wrap,
      snake: [{ x: x, y: y }, { x: x - 1, y: y }, { x: x - 2, y: y }],
      dir: 'right',
      queue: [],
      food: null,
      score: 0,
      over: false,
      won: false
    };
    game.food = placeFood(game, random);
    return game;
  }

  // Queue a turn. It's compared with the last queued turn (or the current
  // direction if none is queued): the same direction and a 180° reversal are
  // ignored, so two quick presses in one tick can't fold the snake back onto
  // itself. Returns true if the turn was queued.
  function turn(game, dir) {
    if (!DIRS[dir] || game.over) return false;
    const last = game.queue.length ? game.queue[game.queue.length - 1] : game.dir;
    if (dir === last || dir === OPPOSITE[last] || game.queue.length >= QUEUE_MAX) return false;
    game.queue.push(dir);
    return true;
  }

  // One move. Returns 'move', 'eat', 'die' or 'win' (the snake fills the
  // board), or null if the game is already over.
  function step(game, random) {
    if (game.over) return null;
    if (game.queue.length) game.dir = game.queue.shift();
    const d = DIRS[game.dir];
    const head = game.snake[0];
    let x = head.x + d.x;
    let y = head.y + d.y;
    if (game.wrap) {
      x = (x + game.cols) % game.cols;
      y = (y + game.rows) % game.rows;
    } else if (x < 0 || y < 0 || x >= game.cols || y >= game.rows) {
      game.over = true;
      return 'die';
    }
    const eats = !!game.food && game.food.x === x && game.food.y === y;
    // The tail moves out of the way this tick unless the snake grows, so the
    // head may take the cell the tail is leaving.
    const body = eats ? game.snake : game.snake.slice(0, -1);
    if (body.some(function (p) { return p.x === x && p.y === y; })) {
      game.over = true;
      return 'die';
    }
    game.snake.unshift({ x: x, y: y });
    if (!eats) {
      game.snake.pop();
      return 'move';
    }
    game.score += 1;
    game.food = placeFood(game, random);
    if (!game.food) {
      game.over = true;
      game.won = true;
      return 'win';
    }
    return 'eat';
  }

  const api = { DIRS: DIRS, OPPOSITE: OPPOSITE, QUEUE_MAX: QUEUE_MAX, seeded: seeded, tickMs: tickMs,
                placeFood: placeFood, newGame: newGame, turn: turn, step: step };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Snake = api;
})(this);
