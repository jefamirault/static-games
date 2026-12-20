// Life rules (Conway's Game of Life) on a fixed grid: no DOM, so
// test/life.test.js can require() them. In the browser they're on
// window.Life.
//
// A grid is a Uint8Array of width × height cells, row by row, 1 = alive.
// step() is a plain pass over the array with neighbour offsets worked out
// once per row, fast enough for 200 × 120 at 60 generations a second.
// With `wrap` the edges join up (a torus); without it, cells outside the
// grid are always dead.
(function (root) {
  function create(width, height) {
    return new Uint8Array(width * height);
  }

  // Live neighbours of (x, y).
  function neighbors(cells, width, height, x, y, wrap) {
    let n = 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        let nx = x + dx, ny = y + dy;
        if (wrap) {
          nx = (nx + width) % width;
          ny = (ny + height) % height;
        } else if (nx < 0 || ny < 0 || nx >= width || ny >= height) {
          continue;
        }
        n += cells[ny * width + nx];
      }
    }
    return n;
  }

  // The next generation, as a new array (B3/S23: a dead cell with exactly
  // three neighbours is born, a live one with two or three survives).
  function step(cells, width, height, wrap) {
    const next = new Uint8Array(cells.length);
    for (let y = 0; y < height; y++) {
      let up = y - 1, down = y + 1;
      if (wrap) { up = (up + height) % height; down = down % height; }
      const rowUp = up >= 0 && up < height ? up * width : -1;
      const row = y * width;
      const rowDown = down >= 0 && down < height ? down * width : -1;
      for (let x = 0; x < width; x++) {
        let left = x - 1, right = x + 1;
        if (wrap) { left = (left + width) % width; right = right % width; }
        const hasLeft = left >= 0 && left < width;
        const hasRight = right >= 0 && right < width;
        let n = 0;
        if (rowUp >= 0) {
          if (hasLeft) n += cells[rowUp + left];
          n += cells[rowUp + x];
          if (hasRight) n += cells[rowUp + right];
        }
        if (hasLeft) n += cells[row + left];
        if (hasRight) n += cells[row + right];
        if (rowDown >= 0) {
          if (hasLeft) n += cells[rowDown + left];
          n += cells[rowDown + x];
          if (hasRight) n += cells[rowDown + right];
        }
        next[row + x] = n === 3 || (n === 2 && cells[row + x]) ? 1 : 0;
      }
    }
    return next;
  }

  function population(cells) {
    let n = 0;
    for (let i = 0; i < cells.length; i++) n += cells[i];
    return n;
  }

  // Classic patterns, as rows of 'O' (alive) and '.' (dead).
  const PATTERNS = {
    glider: { name: 'Glider', rows: ['.O.', '..O', 'OOO'] },
    lwss: { name: 'Spaceship', rows: ['.O..O', 'O....', 'O...O', 'OOOO.'] },
    pulsar: { name: 'Pulsar', rows: [
      '..OOO...OOO..',
      '.............',
      'O....O.O....O',
      'O....O.O....O',
      'O....O.O....O',
      '..OOO...OOO..',
      '.............',
      '..OOO...OOO..',
      'O....O.O....O',
      'O....O.O....O',
      'O....O.O....O',
      '.............',
      '..OOO...OOO..'
    ] },
    gun: { name: 'Glider gun', rows: [
      '........................O...........',
      '......................O.O...........',
      '............OO......OO............OO',
      '...........O...O....OO............OO',
      'OO........O.....O...OO..............',
      'OO........O...O.OO....O.O...........',
      '..........O.....O.......O...........',
      '...........O...O....................',
      '............OO......................'
    ] },
    rpentomino: { name: 'R-pentomino', rows: ['.OO', 'OO.', '.O.'] }
  };

  // A copy of `cells` with `rows` stamped so its centre is at (cx, cy),
  // clipped at the edges (or wrapped, with `wrap`).
  function place(cells, width, height, rows, cx, cy, wrap) {
    const out = new Uint8Array(cells);
    const h = rows.length, w = Math.max.apply(null, rows.map(function (r) { return r.length; }));
    const x0 = cx - Math.floor(w / 2), y0 = cy - Math.floor(h / 2);
    rows.forEach(function (r, dy) {
      for (let dx = 0; dx < r.length; dx++) {
        if (r[dx] !== 'O') continue;
        let x = x0 + dx, y = y0 + dy;
        if (wrap) { x = ((x % width) + width) % width; y = ((y % height) + height) % height; }
        if (x < 0 || y < 0 || x >= width || y >= height) continue;
        out[y * width + x] = 1;
      }
    });
    return out;
  }

  // Each cell alive with probability `density`. `random` is injectable for
  // the tests; it defaults to Math.random.
  function randomFill(width, height, density, random) {
    random = random || Math.random;
    const out = new Uint8Array(width * height);
    for (let i = 0; i < out.length; i++) out[i] = random() < density ? 1 : 0;
    return out;
  }

  // Frame pacing for the page's requestAnimationFrame loop: given the time
  // of the last step, now, and the step interval (ms), returns the new "last
  // step" time if a step is due, or null. It keeps the fraction of an
  // interval left over, so frames that come a hair early (16.60 ms frames
  // at 60 steps a second, 16.67 ms) don't skip every other step; and it
  // never owes more than one step, so a tab coming back from the
  // background doesn't burst.
  function due(last, now, interval) {
    const elapsed = now - last;
    if (elapsed < interval) return null;
    return now - Math.min(elapsed % interval, interval);
  }

  const api = { due: due, create: create, neighbors: neighbors, step: step, population: population,
                PATTERNS: PATTERNS, place: place, randomFill: randomFill };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Life = api;
})(this);
