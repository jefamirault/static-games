// Run with: node --test test/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../tic-tac-toe/game.js');

const parse = (s) => s.replace(/\s/g, '').split('').map((c) => (c === '.' ? null : c));

test('result finds every line, draws, and games in progress', () => {
  for (const line of G.LINES) {
    const b = Array(9).fill(null);
    line.forEach((i) => { b[i] = 'O'; });
    assert.deepEqual(G.result(b), { winner: 'O', line });
  }
  assert.deepEqual(G.result(parse('XOX XOO OXX')), { winner: null, draw: true });
  assert.equal(G.result(parse('X.. .O. ...')), null);
  // A full board with a line is a win, not a draw.
  assert.equal(G.result(parse('XXX OOX OXO')).winner, 'X');
});

test('computerMove returns -1 on a finished board', () => {
  assert.equal(G.computerMove(parse('XXX OO. ...'), 'O', 'hard'), -1);
  assert.equal(G.computerMove(parse('XOX XOO OXX'), 'O', 'easy'), -1);
});

test('medium takes a win before blocking, and blocks otherwise', () => {
  // O can win at 5; X threatens at 2.
  assert.equal(G.computerMove(parse('XX. OO. X..'), 'O', 'medium', () => 0), 5);
  // X threatens at 2; O has no win.
  assert.equal(G.computerMove(parse('XX. .O. ...'), 'O', 'medium', () => 0), 2);
});

test('hard blocks a fork setup and takes the center against a corner', () => {
  // X in a corner: the only non-losing reply is the center.
  assert.deepEqual(G.bestMoves(parse('X.. ... ...'), 'O'), [4]);
  // X in opposite corners, O center: O must play an edge, not a corner.
  assert.deepEqual(G.bestMoves(parse('X.. .O. ..X'), 'O').sort(), [1, 3, 5, 7]);
});

test('easy only ever picks empty cells', () => {
  const b = parse('XO. X.O ..X');
  for (let k = 0; k < 50; k++) {
    const m = G.computerMove(b, 'O', 'easy');
    assert.equal(b[m], null);
  }
});

// Hard never loses: play every possible opponent line against it, with the
// computer as either player. Exhaustive over the opponent, and over the
// computer's tie-breaks too, since it explores every one of its best moves.
function explore(board, turn, computer, stats) {
  const r = G.result(board);
  if (r) {
    if (r.winner && r.winner !== computer) stats.losses++;
    stats.games++;
    return;
  }
  const moves = turn === computer
    ? (G.emptyCells(board).length === 9 ? [0, 2, 4, 6, 8] : G.bestMoves(board, computer))
    : G.emptyCells(board);
  for (const m of moves) {
    board[m] = turn;
    explore(board, G.other(turn), computer, stats);
    board[m] = null;
  }
}

test('hard never loses, moving first or second', () => {
  for (const [first, computer] of [['X', 'X'], ['X', 'O']]) {
    const stats = { games: 0, losses: 0 };
    explore(Array(9).fill(null), first, computer, stats);
    assert.ok(stats.games > 100, `explored ${stats.games} games`);
    assert.equal(stats.losses, 0);
  }
});

test('hard wins when it can instead of dragging the game out', () => {
  // O can win now at 5 (middle row), or block X at 2 and win later: only the
  // immediate win counts as best.
  const b = parse('XX. OO. X..');
  assert.deepEqual(G.bestMoves(b, 'O'), [5]);
});
