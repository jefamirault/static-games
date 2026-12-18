// Tic-Tac-Toe rules and the computer player: no DOM, so the tests in test/
// can load them with require(). In the browser they're on window.TicTacToe.
//
// A board is an array of 9 cells, each 'X', 'O' or null, numbered
//   0 1 2
//   3 4 5
//   6 7 8
(function (root) {
  const LINES = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6]
  ];

  function other(player) {
    return player === 'X' ? 'O' : 'X';
  }

  function emptyCells(board) {
    const cells = [];
    board.forEach(function (c, i) { if (!c) cells.push(i); });
    return cells;
  }

  // { winner: 'X' | 'O', line: [a, b, c] }, { winner: null, draw: true },
  // or null while the game is still on.
  function result(board) {
    for (let i = 0; i < LINES.length; i++) {
      const [a, b, c] = LINES[i];
      if (board[a] && board[a] === board[b] && board[a] === board[c]) {
        return { winner: board[a], line: LINES[i] };
      }
    }
    return emptyCells(board).length === 0 ? { winner: null, draw: true } : null;
  }

  // Score of the position for `me`, with `turn` to move: +10 − depth for a
  // win (sooner is better), −10 + depth for a loss (later is better), 0 for a
  // draw. Plain minimax: the tree is under 550k nodes from an empty board
  // and a few thousand after the first move, so pruning isn't needed.
  function score(board, me, turn, depth) {
    const r = result(board);
    if (r) return r.draw ? 0 : (r.winner === me ? 10 - depth : depth - 10);
    let best = turn === me ? -Infinity : Infinity;
    emptyCells(board).forEach(function (i) {
      board[i] = turn;
      const s = score(board, me, other(turn), depth + 1);
      board[i] = null;
      best = turn === me ? Math.max(best, s) : Math.min(best, s);
    });
    return best;
  }

  // Every move that plays perfectly for `player`.
  function bestMoves(board, player) {
    const work = board.slice();
    let best = -Infinity;
    let moves = [];
    emptyCells(work).forEach(function (i) {
      work[i] = player;
      const s = score(work, player, other(player), 1);
      work[i] = null;
      if (s > best) { best = s; moves = [i]; } else if (s === best) moves.push(i);
    });
    return moves;
  }

  // The cell that wins on the spot for `player`, or -1.
  function winningMove(board, player) {
    const cells = emptyCells(board);
    for (let k = 0; k < cells.length; k++) {
      const work = board.slice();
      work[cells[k]] = player;
      const r = result(work);
      if (r && r.winner === player) return cells[k];
    }
    return -1;
  }

  function pick(list, random) {
    return list[Math.floor(random() * list.length)];
  }

  // The computer's move for `player`, or -1 if the board is full.
  //   easy:   any empty cell.
  //   medium: takes a win, blocks a loss, otherwise any empty cell. Beatable
  //           with a fork.
  //   hard:   perfect play (never loses), picking at random among equally
  //           good moves so games don't repeat.
  // `random` is injectable for the tests; it defaults to Math.random.
  function computerMove(board, player, level, random) {
    random = random || Math.random;
    const cells = emptyCells(board);
    if (!cells.length || result(board)) return -1;
    if (level === 'hard') {
      // The empty board is the slowest case and the answer is known: every
      // first move draws with perfect play, so any is "best". Corners and
      // the center are the strongest practical openings.
      if (cells.length === 9) return pick([0, 2, 4, 6, 8], random);
      return pick(bestMoves(board, player), random);
    }
    if (level === 'medium') {
      const win = winningMove(board, player);
      if (win !== -1) return win;
      const block = winningMove(board, other(player));
      if (block !== -1) return block;
    }
    return pick(cells, random);
  }

  const api = { LINES: LINES, other: other, emptyCells: emptyCells, result: result,
                bestMoves: bestMoves, winningMove: winningMove, computerMove: computerMove };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TicTacToe = api;
})(this);
