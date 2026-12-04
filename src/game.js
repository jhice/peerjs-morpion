// Moteur pur : aucune dépendance au DOM ni au réseau.

export const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

export function other(symbol) {
  return symbol === 'X' ? 'O' : 'X';
}

// Renvoie { symbol, line } si une ligne est complète, sinon null.
export function findWin(board) {
  for (const line of LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { symbol: board[a], line };
    }
  }
  return null;
}

export function isValidMove(state, i) {
  return !state.over && Number.isInteger(i) && i >= 0 && i < 9 && state.board[i] === null;
}

// Renvoie le nouvel état, ou null si le coup est invalide.
export function applyMove(state, i) {
  if (!isValidMove(state, i)) return null;
  const board = state.board.slice();
  board[i] = state.turn;
  const win = findWin(board);
  const full = board.every((c) => c !== null);
  return {
    ...state,
    board,
    turn: win || full ? state.turn : other(state.turn),
    winner: win ? win.symbol : null,
    winLine: win ? win.line : null,
    over: Boolean(win) || full,
  };
}

// Le perdant commence ; en cas de nul, celui qui n'avait pas commencé.
export function nextStarter(prev) {
  if (prev.winner) return other(prev.winner);
  return other(prev.starter);
}

export function newGame(prev) {
  const starter = prev ? nextStarter(prev) : 'X';
  return {
    board: Array(9).fill(null),
    turn: starter,
    starter,
    winner: null,
    winLine: null,
    over: false,
  };
}
