// Rendu DOM : grille, statut, écrans. Ne connaît ni les modes ni le réseau.

const $ = (id) => document.getElementById(id);

export function createUI() {
  const boardEl = $('board');
  const cells = Array.from({ length: 9 }, (_, i) => {
    const b = document.createElement('button');
    b.className = 'cell';
    b.dataset.i = i;
    boardEl.append(b);
    return b;
  });

  let onPick = null;
  boardEl.addEventListener('click', (e) => {
    const cell = e.target.closest('.cell');
    if (!cell || !onPick || !cell.classList.contains('playable')) return;
    onPick(Number(cell.dataset.i));
  });

  const ui = {
    showScreen(name) {
      for (const s of ['menu', 'lobby', 'game']) $(s).hidden = s !== name;
    },

    renderBoard(state) {
      cells.forEach((cell, i) => {
        const v = state.board[i];
        cell.textContent = v ?? '';
        cell.classList.toggle('x', v === 'X');
        cell.classList.toggle('o', v === 'O');
        cell.classList.toggle('win', Boolean(state.winLine?.includes(i)));
        cell.setAttribute('aria-label', `Case ${i + 1} : ${v ?? 'vide'}`);
      });
    },

    // Rend cliquables les cases vides jusqu'au prochain disableCells().
    enableCells(callback) {
      onPick = callback;
      for (const cell of cells) {
        const playable = cell.textContent === '';
        cell.classList.toggle('playable', playable);
        cell.disabled = !playable;
      }
    },

    disableCells() {
      onPick = null;
      for (const cell of cells) {
        cell.classList.remove('playable');
        cell.disabled = true;
      }
    },

    setStatus(text) {
      $('status').textContent = text;
    },

    setScore(text) {
      $('score').textContent = text;
    },

    showRestart(visible) {
      $('restart').hidden = !visible;
    },

    setLobby(text, link = null) {
      $('lobby-text').textContent = text;
      $('invite').hidden = !link;
      if (link) $('invite-link').value = link;
    },

    // Abonnements aux boutons, câblés par main.js.
    onMenu(handler) {
      $('menu').addEventListener('click', (e) => {
        const mode = e.target.closest('button')?.dataset.mode;
        if (mode) handler(mode);
      });
    },
    onRestart(handler) {
      $('restart').addEventListener('click', handler);
    },
    onQuit(handler) {
      $('quit').addEventListener('click', handler);
      $('lobby-cancel').addEventListener('click', handler);
    },
    onCopy(handler) {
      $('copy-link').addEventListener('click', () => handler($('invite-link').value));
    },
    flashCopied() {
      const b = $('copy-link');
      b.textContent = 'Copié !';
      setTimeout(() => (b.textContent = 'Copier'), 1500);
    },
  };

  ui.disableCells();
  return ui;
}
