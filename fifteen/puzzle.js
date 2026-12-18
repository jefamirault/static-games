// Sliding puzzle rules: no DOM, so the tests in test/ can load them with
// require(). In the browser they're on window.SlidingPuzzle.
//
// A position is an array of n*n numbers, row by row: tiles 1 … n*n-1 and 0
// for the gap. Solved is 1, 2, … in order with the gap last.
//
// Solvability (the parity rule): a slide never changes the parity of
// "inversions + the gap's row", counted the right way for the board width.
//   odd width:  solvable iff the number of inversions is even.
//   even width: solvable iff inversions + the gap's row counted from the
//               bottom (bottom row = 1) is odd.
// An inversion is a pair of tiles (not the gap) in the wrong order when
// read row by row. Swapping two tiles flips the parity, so a random
// permutation that fails the rule is fixed by one swap.
(function (root) {
  function solved(n) {
    const tiles = [];
    for (let i = 1; i < n * n; i++) tiles.push(i);
    tiles.push(0);
    return tiles;
  }

  function isSolved(tiles) {
    for (let i = 0; i < tiles.length - 1; i++) if (tiles[i] !== i + 1) return false;
    return tiles[tiles.length - 1] === 0;
  }

  function inversions(tiles) {
    const t = tiles.filter(function (v) { return v !== 0; });
    let count = 0;
    for (let i = 0; i < t.length; i++) {
      for (let j = i + 1; j < t.length; j++) if (t[i] > t[j]) count++;
    }
    return count;
  }

  function isSolvable(tiles, n) {
    const inv = inversions(tiles);
    if (n % 2 === 1) return inv % 2 === 0;
    const gapRowFromBottom = n - Math.floor(tiles.indexOf(0) / n);
    return (inv + gapRowFromBottom) % 2 === 1;
  }

  // A random solvable position that isn't already solved: a uniformly random
  // permutation, with the first two tiles swapped if it fails the parity
  // rule (which maps the unsolvable half one-to-one onto the solvable half,
  // so solvable positions stay uniformly likely).
  function shuffle(n, random) {
    random = random || Math.random;
    for (;;) {
      const tiles = solved(n);
      for (let i = tiles.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        const t = tiles[i]; tiles[i] = tiles[j]; tiles[j] = t;
      }
      const fixed = makeSolvable(tiles, n);
      if (!isSolved(fixed)) return fixed;
    }
  }

  // `tiles` if it is solvable, else a copy with its first two tiles (not
  // the gap) swapped, which flips the parity and makes it solvable.
  function makeSolvable(tiles, n) {
    if (isSolvable(tiles, n)) return tiles;
    const next = tiles.slice();
    const a = next[0] === 0 ? 1 : 0;
    const b = next[a + 1] === 0 ? a + 2 : a + 1;
    const t = next[a]; next[a] = next[b]; next[b] = t;
    return next;
  }

  // The cells whose tiles would slide if the tile at `i` were pushed toward
  // the gap, nearest the gap first: a tile in the gap's row or column moves
  // together with every tile between it and the gap. [] if i isn't in line
  // with the gap (or is the gap).
  function slidePath(tiles, n, i) {
    const gap = tiles.indexOf(0);
    if (i === gap || i < 0 || i >= tiles.length) return [];
    const gr = Math.floor(gap / n), gc = gap % n;
    const r = Math.floor(i / n), c = i % n;
    if (r !== gr && c !== gc) return [];
    const step = r === gr ? (c > gc ? 1 : -1) : (r > gr ? n : -n);
    const path = [];
    for (let k = gap + step; ; k += step) {
      path.push(k);
      if (k === i) return path;
    }
  }

  // Slides the tile(s) at `i` toward the gap. Returns the new position and
  // how many tiles moved (0, with the same array, if none could).
  function slide(tiles, n, i) {
    const path = slidePath(tiles, n, i);
    if (!path.length) return { tiles: tiles, moved: 0 };
    const next = tiles.slice();
    let gap = next.indexOf(0);
    path.forEach(function (k) {
      next[gap] = next[k];
      next[k] = 0;
      gap = k;
    });
    return { tiles: next, moved: path.length };
  }

  // The cell whose tile an arrow key moves: ArrowLeft moves the tile right
  // of the gap leftward into it, and so on. -1 at the edge.
  function arrowTarget(tiles, n, key) {
    const gap = tiles.indexOf(0);
    const r = Math.floor(gap / n), c = gap % n;
    if (key === 'ArrowLeft') return c < n - 1 ? gap + 1 : -1;
    if (key === 'ArrowRight') return c > 0 ? gap - 1 : -1;
    if (key === 'ArrowUp') return r < n - 1 ? gap + n : -1;
    if (key === 'ArrowDown') return r > 0 ? gap - n : -1;
    return -1;
  }

  const api = { solved: solved, isSolved: isSolved, inversions: inversions, isSolvable: isSolvable,
                shuffle: shuffle, makeSolvable: makeSolvable, slidePath: slidePath, slide: slide, arrowTarget: arrowTarget };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SlidingPuzzle = api;
})(this);
