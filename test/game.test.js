import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, applyMove, nextStarter } from '../src/game.js';

function play(state, moves) {
  for (const i of moves) {
    state = applyMove(state, i);
    assert.ok(state, `coup ${i} refusé`);
  }
  return state;
}

test('première partie : X commence', () => {
  const s = newGame();
  assert.equal(s.turn, 'X');
  assert.equal(s.starter, 'X');
  assert.deepEqual(s.board, Array(9).fill(null));
});

test('les tours alternent', () => {
  const s = play(newGame(), [0]);
  assert.equal(s.board[0], 'X');
  assert.equal(s.turn, 'O');
});

test('victoire en ligne, colonne et diagonale', () => {
  // X : 0,1,2 ; O : 3,4
  let s = play(newGame(), [0, 3, 1, 4, 2]);
  assert.equal(s.winner, 'X');
  assert.deepEqual(s.winLine, [0, 1, 2]);
  assert.ok(s.over);

  // O gagne en colonne 1,4,7
  s = play(newGame(), [0, 1, 2, 4, 3, 7]);
  assert.equal(s.winner, 'O');
  assert.deepEqual(s.winLine, [1, 4, 7]);

  // X gagne en diagonale 2,4,6
  s = play(newGame(), [2, 0, 4, 1, 6]);
  assert.equal(s.winner, 'X');
  assert.deepEqual(s.winLine, [2, 4, 6]);
});

test('match nul', () => {
  // X O X / X O O / O X X
  const s = play(newGame(), [0, 1, 2, 4, 3, 5, 7, 6, 8]);
  assert.ok(s.over);
  assert.equal(s.winner, null);
});

test('coups invalides', () => {
  const s = play(newGame(), [4]);
  assert.equal(applyMove(s, 4), null, 'case occupée');
  assert.equal(applyMove(s, -1), null);
  assert.equal(applyMove(s, 9), null);
  assert.equal(applyMove(s, 1.5), null);
  assert.equal(applyMove(s, '3'), null);
  const won = play(newGame(), [0, 3, 1, 4, 2]);
  assert.equal(applyMove(won, 8), null, 'partie terminée');
});

test('le perdant commence la partie suivante', () => {
  const xWins = play(newGame(), [0, 3, 1, 4, 2]);
  assert.equal(nextStarter(xWins), 'O');
  const next = newGame(xWins);
  assert.equal(next.turn, 'O');
  assert.equal(next.starter, 'O');

  // O gagne alors que O avait commencé : X (perdant) commence
  const oWins = play(next, [0, 3, 1, 4, 2]);
  assert.equal(oWins.winner, 'O');
  assert.equal(newGame(oWins).turn, 'X');
});

test('nul : alternance du premier joueur', () => {
  const draw = play(newGame(), [0, 1, 2, 4, 3, 5, 7, 6, 8]);
  assert.equal(draw.starter, 'X');
  assert.equal(newGame(draw).turn, 'O');
});
