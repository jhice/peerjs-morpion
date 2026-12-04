import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, applyMove } from '../src/game.js';
import { chooseCpuMove, CpuPlayer, RemotePlayer, Cancelled } from '../src/players.js';

function play(moves) {
  let s = newGame();
  for (const i of moves) s = applyMove(s, i);
  return s;
}

test('CPU : gagne quand il le peut (avant de bloquer)', () => {
  // X:0,1  O:3,4  -> au tour de X ; X peut gagner en 2, O menace en 5
  const s = play([0, 3, 1, 4]);
  assert.equal(chooseCpuMove(s), 2);
});

test('CPU : bloque la menace adverse', () => {
  // X:0,1  O:4  -> au tour de O, doit bloquer en 2
  const s = play([0, 4, 1]);
  assert.equal(chooseCpuMove(s), 2);
});

test('CPU : prend le centre', () => {
  const s = play([0]);
  assert.equal(chooseCpuMove(s), 4);
});

test('CPU : sinon une case libre au hasard', () => {
  const s = play([4]); // centre pris, aucune menace
  const free = [0, 1, 2, 3, 5, 6, 7, 8];
  assert.equal(chooseCpuMove(s, () => 0), free[0]);
  assert.equal(chooseCpuMove(s, () => 0.999), free[7]);
});

test('CpuPlayer : annulation', async () => {
  const cpu = new CpuPlayer({ delay: 50 });
  const p = cpu.getMove(newGame());
  cpu.cancel();
  await assert.rejects(p, Cancelled);
});

test('RemotePlayer : coup reçu avant ou après getMove', async () => {
  const r = new RemotePlayer();
  r.receive(3);
  assert.equal(await r.getMove(), 3);
  const p = r.getMove();
  r.receive(7);
  assert.equal(await p, 7);
});
