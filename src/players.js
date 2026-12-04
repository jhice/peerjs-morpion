// Les trois types de joueurs. Interface commune :
//   getMove(state) -> Promise<number>  (index de case 0..8)
//   cancel()       -> rejette le coup en attente (retour au menu, déconnexion…)
// Aucun import de PeerJS ici : RemotePlayer reçoit ses coups via receive().

import { LINES, other } from './game.js';

export class Cancelled extends Error {
  constructor() {
    super('cancelled');
    this.name = 'Cancelled';
  }
}

// Petite base : une seule promesse en attente à la fois, annulable.
class BasePlayer {
  _wait() {
    return new Promise((resolve, reject) => {
      this._pending = { resolve, reject };
    });
  }

  _resolve(i) {
    const p = this._pending;
    this._pending = null;
    p?.resolve(i);
  }

  cancel() {
    const p = this._pending;
    this._pending = null;
    p?.reject(new Cancelled());
  }
}

// Attend un clic sur la grille. `ui` doit fournir enableCells(onPick) / disableCells().
export class HumanPlayer extends BasePlayer {
  constructor(ui) {
    super();
    this.ui = ui;
  }

  getMove() {
    const promise = this._wait();
    this.ui.enableCells((i) => {
      this.ui.disableCells();
      this._resolve(i);
    });
    return promise;
  }

  cancel() {
    this.ui.disableCells();
    super.cancel();
  }
}

// Coup du CPU, en fonction pure pour pouvoir la tester.
// Ordre : gagner > bloquer > centre > case libre au hasard.
export function chooseCpuMove(state, random = Math.random) {
  const me = state.turn;
  const free = state.board.flatMap((c, i) => (c === null ? [i] : []));

  const winningCell = (symbol) => {
    for (const line of LINES) {
      const cells = line.map((i) => state.board[i]);
      if (cells.filter((c) => c === symbol).length === 2 && cells.includes(null)) {
        return line[cells.indexOf(null)];
      }
    }
    return null;
  };

  return (
    winningCell(me) ??
    winningCell(other(me)) ??
    (state.board[4] === null ? 4 : free[Math.floor(random() * free.length)])
  );
}

export class CpuPlayer extends BasePlayer {
  constructor({ delay = 400, random = Math.random } = {}) {
    super();
    this.delay = delay;
    this.random = random;
  }

  getMove(state) {
    const promise = this._wait();
    this._timer = setTimeout(() => this._resolve(chooseCpuMove(state, this.random)), this.delay);
    return promise;
  }

  cancel() {
    clearTimeout(this._timer);
    super.cancel();
  }
}

// Coups adverses reçus par le réseau. Un coup arrivé avant getMove() est mis en file.
export class RemotePlayer extends BasePlayer {
  constructor() {
    super();
    this.queue = [];
  }

  receive(i) {
    if (this._pending) this._resolve(i);
    else this.queue.push(i);
  }

  getMove() {
    const promise = this._wait();
    if (this.queue.length) this._resolve(this.queue.shift());
    return promise;
  }

  cancel() {
    this.queue = [];
    super.cancel();
  }
}
