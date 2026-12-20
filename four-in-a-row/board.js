// Four in a Row rules and the computer player: no DOM, so the tests in test/
// can load them with require(). In the browser they're on window.FourInARow.
//
// A board is an array of 42 cells, each 'X', 'O' or null, row by row from
// the top: cell = row * 7 + col, so row 0 is the top and row 5 the bottom.
// A disc dropped into a column lands in its lowest empty cell.
(function (root) {
  const COLS = 7;
  const ROWS = 6;
  const SIZE = COLS * ROWS;
  // Centre first: central columns take part in more lines, so searching
  // them first finds good moves early and lets alpha-beta prune more.
  const ORDER = [3, 2, 4, 1, 5, 0, 6];
  const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]]; // →, ↓, ↘, ↙ as [dRow, dCol]

  // Every run of four cells a line can be made in (69 of them).
  const WINDOWS = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      DIRS.forEach(function (d) {
        const er = r + 3 * d[0];
        const ec = c + 3 * d[1];
        if (er < 0 || er >= ROWS || ec < 0 || ec >= COLS) return;
        WINDOWS.push([0, 1, 2, 3].map(function (k) { return (r + k * d[0]) * COLS + c + k * d[1]; }));
      });
    }
  }

  function other(player) {
    return player === 'X' ? 'O' : 'X';
  }

  function emptyBoard() {
    return Array(SIZE).fill(null);
  }

  // The row a disc dropped in `col` lands on, or -1 if the column is full
  // (or not a column).
  function landingRow(board, col) {
    if (!(col >= 0 && col < COLS) || col !== Math.floor(col)) return -1;
    for (let r = ROWS - 1; r >= 0; r--) if (!board[r * COLS + col]) return r;
    return -1;
  }

  function legalMoves(board) {
    return ORDER.filter(function (c) { return !board[c]; }).sort(function (a, b) { return a - b; });
  }

  // Drops `player`'s disc in `col`, changing `board`. Returns the cell it
  // landed in, or -1 (board unchanged) if the column is full.
  function drop(board, col, player) {
    const r = landingRow(board, col);
    if (r < 0) return -1;
    board[r * COLS + col] = player;
    return r * COLS + col;
  }

  // The whole line through `cell` in direction d, if it is 4 or longer.
  function lineThrough(board, cell, d) {
    const p = board[cell];
    if (!p) return null;
    const r0 = Math.floor(cell / COLS);
    const c0 = cell % COLS;
    const line = [cell];
    for (const s of [1, -1]) {
      let r = r0 + s * d[0];
      let c = c0 + s * d[1];
      while (r >= 0 && r < ROWS && c >= 0 && c < COLS && board[r * COLS + c] === p) {
        if (s === 1) line.push(r * COLS + c); else line.unshift(r * COLS + c);
        r += s * d[0];
        c += s * d[1];
      }
    }
    return line.length >= 4 ? line : null;
  }

  // Does the disc in `cell` complete a line? Returns its cells or null.
  function winAt(board, cell) {
    for (let k = 0; k < DIRS.length; k++) {
      const line = lineThrough(board, cell, DIRS[k]);
      if (line) return line;
    }
    return null;
  }

  // { winner, line: [cells…] } (one line of 4 or more), { winner: null,
  // draw: true } when the board is full, or null while the game is on.
  function result(board) {
    for (let w = 0; w < WINDOWS.length; w++) {
      const [a, b, c, d] = WINDOWS[w];
      if (board[a] && board[a] === board[b] && board[a] === board[c] && board[a] === board[d]) {
        return { winner: board[a], line: winAt(board, a) };
      }
    }
    for (let c = 0; c < COLS; c++) if (!board[c]) return null;
    return { winner: null, draw: true };
  }

  // The column where `player` wins on the spot, or -1.
  function winningMove(board, player) {
    for (let k = 0; k < ORDER.length; k++) {
      const col = ORDER[k];
      const cell = drop(board, col, player);
      if (cell < 0) continue;
      const won = winAt(board, cell);
      board[cell] = null;
      if (won) return col;
    }
    return -1;
  }

  // ── Search ───────────────────────────────────────────────────────────────
  const WIN = 100000;

  // Static score for `me`: open windows with 2 or 3 of my discs and none of
  // the opponent's are worth something, and the centre column a little.
  function evaluate(board, me) {
    let s = 0;
    for (let w = 0; w < WINDOWS.length; w++) {
      let mine = 0;
      let theirs = 0;
      const win = WINDOWS[w];
      for (let k = 0; k < 4; k++) {
        const v = board[win[k]];
        if (v === me) mine++; else if (v) theirs++;
      }
      if (mine && theirs) continue;
      if (mine === 3) s += 50; else if (mine === 2) s += 10;
      else if (theirs === 3) s -= 50; else if (theirs === 2) s -= 10;
    }
    for (let r = 0; r < ROWS; r++) {
      const v = board[r * COLS + 3];
      if (v === me) s += 6; else if (v) s -= 6;
    }
    return s;
  }

  // Negamax with alpha-beta: the score of the position for `player`, who is
  // to move, searching `depth` plies. Wins score WIN + plies left, so a
  // sooner win beats a later one and a later loss beats a sooner one.
  function negamax(board, player, depth, alpha, beta, filled) {
    if (filled === SIZE) return 0;
    // An immediate win ends the search here: nothing beats it.
    for (let k = 0; k < ORDER.length; k++) {
      const cell = drop(board, ORDER[k], player);
      if (cell < 0) continue;
      const won = winAt(board, cell);
      board[cell] = null;
      if (won) return WIN + depth;
    }
    if (depth === 0) return evaluate(board, player);
    let best = -Infinity;
    for (let k = 0; k < ORDER.length; k++) {
      const cell = drop(board, ORDER[k], player);
      if (cell < 0) continue;
      const s = -negamax(board, other(player), depth - 1, -beta, -alpha, filled + 1);
      board[cell] = null;
      if (s > best) best = s;
      if (s > alpha) alpha = s;
      if (alpha >= beta) break;
    }
    return best;
  }

  // Columns for `player` that score best searching `depth` plies, each
  // searched with a window just under the best so far, so ties are exact and
  // the computer can pick among them at random.
  function bestMoves(board, player, depth) {
    const work = board.slice();
    let filled = 0;
    for (let i = 0; i < SIZE; i++) if (work[i]) filled++;
    let best = -Infinity;
    let moves = [];
    for (let k = 0; k < ORDER.length; k++) {
      const col = ORDER[k];
      const cell = drop(work, col, player);
      if (cell < 0) continue;
      const s = winAt(work, cell) ? WIN + depth
        : -negamax(work, other(player), depth - 1, -Infinity, -(best - 1), filled + 1);
      work[cell] = null;
      if (s > best) { best = s; moves = [col]; } else if (s === best) moves.push(col);
    }
    return moves;
  }

  const DEPTH = { medium: 2, hard: 8 };

  function pick(list, random) {
    return list[Math.floor(random() * list.length)];
  }

  // The computer's column for `player`, or -1 if the game is over.
  //   every level wins if it can and blocks an immediate threat; then
  //   easy:   any column.
  //   medium: a 2-ply search: also sees which moves hand you a win.
  //   hard:   an 8-ply negamax with alpha-beta (under 70 ms a move on a
  //           desktop, worst case; a few times that on a slow phone).
  // `random` is injectable for the tests; it defaults to Math.random.
  function computerMove(board, player, level, random) {
    random = random || Math.random;
    const moves = legalMoves(board);
    if (!moves.length || result(board)) return -1;
    const work = board.slice();
    const win = winningMove(work, player);
    if (win !== -1) return win;
    // Not blocking an immediate threat loses at once, so every level blocks.
    const block = winningMove(work, other(player));
    if (block !== -1) return block;
    if (!DEPTH[level]) return pick(moves, random);
    return pick(bestMoves(board, player, DEPTH[level]), random);
  }

  const api = {
    COLS: COLS, ROWS: ROWS, WINDOWS: WINDOWS, other: other, emptyBoard: emptyBoard,
    landingRow: landingRow, legalMoves: legalMoves, drop: drop, winAt: winAt,
    result: result, winningMove: winningMove, bestMoves: bestMoves, computerMove: computerMove
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FourInARow = api;
})(this);
