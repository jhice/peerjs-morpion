// Assemble : mode -> paire de joueurs -> boucle de jeu.
import { newGame, applyMove } from './game.js';
import { HumanPlayer, CpuPlayer, RemotePlayer, Cancelled } from './players.js';
import { hostGame, joinGame, inviteLink, errorMessage } from './net.js';
import { createUI } from './ui.js';

const ui = createUI();

let session = null; // partie en cours
let pendingNet = null; // hôte ou invité en attente de connexion

// ---------- Textes ----------

function statusText(s) {
  const { state, mode, me } = s;
  if (s.disconnected) return 'Adversaire déconnecté.';
  if (!state.over) {
    if (mode === 'local') return `Au tour de ${state.turn}`;
    if (state.turn === me) return `À vous de jouer (${me})`;
    return mode === 'cpu' ? "L'ordinateur réfléchit…" : "Tour de l'adversaire…";
  }
  if (!state.winner) return 'Match nul.';
  if (mode === 'local') return `${state.winner} gagne !`;
  if (state.winner === me) return 'Vous avez gagné !';
  return mode === 'cpu' ? "L'ordinateur a gagné." : 'Votre adversaire a gagné.';
}

function scoreText(s) {
  const { score, mode, me } = s;
  if (mode === 'local') return `X : ${score.X} · Nuls : ${score.draw} · O : ${score.O}`;
  const them = me === 'X' ? 'O' : 'X';
  const label = mode === 'cpu' ? 'Ordinateur' : 'Adversaire';
  return `Vous : ${score[me]} · Nuls : ${score.draw} · ${label} : ${score[them]}`;
}

function render(s) {
  ui.renderBoard(s.state);
  ui.setStatus(statusText(s));
  ui.setScore(scoreText(s));
  ui.showRestart(s.state.over && !s.disconnected);
}

// ---------- Boucle de jeu (identique pour les 3 modes) ----------

async function play(s) {
  render(s);
  while (!s.state.over) {
    const player = s.players[s.state.turn];
    let move;
    try {
      move = await player.getMove(s.state);
    } catch (err) {
      if (err instanceof Cancelled) return;
      throw err;
    }
    if (s !== session) return;

    const next = applyMove(s.state, move);
    if (!next) continue; // coup invalide : ignoré, on redemande
    s.state = next;
    if (s.channel && !(player instanceof RemotePlayer)) s.channel.send({ t: 'move', i: move });
    render(s);
  }
  s.score[s.state.winner ?? 'draw'] += 1;
  render(s);
}

function startSession({ mode, players, me = 'X', channel = null }) {
  session = {
    mode,
    players,
    me,
    channel,
    state: newGame(),
    score: { X: 0, O: 0, draw: 0 },
    disconnected: false,
  };
  ui.showScreen('game');
  play(session);
  return session;
}

function restart(s) {
  if (!s.state.over || s.disconnected) return;
  s.state = newGame(s.state); // le perdant commence
  play(s);
}

function stopSession() {
  if (!session) return;
  for (const p of new Set(Object.values(session.players))) p.cancel();
  session.channel?.destroy();
  session = null;
}

// ---------- En ligne ----------

function startOnline(channel, me) {
  const remote = new RemotePlayer();
  const local = new HumanPlayer(ui);
  const players = me === 'X' ? { X: local, O: remote } : { X: remote, O: local };
  const s = startSession({ mode: 'online', players, me, channel });

  channel.setHandlers({
    onMessage(msg) {
      if (s !== session) return;
      if (msg?.t === 'move') remote.receive(msg.i);
      else if (msg?.t === 'restart') restart(s);
    },
    onClose() {
      if (s !== session) return;
      s.disconnected = true;
      for (const p of Object.values(players)) p.cancel();
      render(s);
    },
  });
}

// Attend la connexion ; ignore le résultat si l'attente a été annulée entre-temps.
function waitConnection(handle, me) {
  pendingNet = handle;
  handle.promise.then(
    (channel) => {
      if (pendingNet !== handle) return channel.destroy();
      pendingNet = null;
      startOnline(channel, me);
    },
    (err) => {
      if (pendingNet !== handle) return;
      pendingNet = null;
      ui.setLobby(errorMessage(err));
    },
  );
}

function host() {
  ui.showScreen('lobby');
  ui.setLobby('Création de la partie…');
  const handle = hostGame((id) => {
    if (pendingNet !== handle) return;
    ui.setLobby('Envoyez ce lien à votre adversaire, puis attendez sa connexion :', inviteLink(id));
  });
  waitConnection(handle, 'X');
}

function join(hostId) {
  ui.showScreen('lobby');
  ui.setLobby('Connexion à la partie…');
  waitConnection(joinGame(hostId), 'O');
}

// ---------- Menu et boutons ----------

ui.onMenu((mode) => {
  if (mode === 'cpu') {
    startSession({ mode, players: { X: new HumanPlayer(ui), O: new CpuPlayer() } });
  } else if (mode === 'local') {
    startSession({ mode, players: { X: new HumanPlayer(ui), O: new HumanPlayer(ui) } });
  } else if (mode === 'online') {
    host();
  }
});

ui.onRestart(() => {
  const s = session;
  if (!s?.state.over) return;
  restart(s);
  s.channel?.send({ t: 'restart' });
});

ui.onQuit(() => {
  stopSession();
  pendingNet?.abort();
  pendingNet = null;
  ui.showScreen('menu');
});

ui.onCopy(async (link) => {
  try {
    await navigator.clipboard.writeText(link);
    ui.flashCopied();
  } catch {
    document.getElementById('invite-link').select();
  }
});

// Prévient l'adversaire tout de suite quand on ferme l'onglet.
window.addEventListener('pagehide', () => {
  session?.channel?.destroy();
  pendingNet?.abort();
});

// ---------- Démarrage ----------

const joinId = new URLSearchParams(window.location.search).get('join');
if (joinId) {
  // On retire ?join de l'URL : recharger la page ramène au menu.
  history.replaceState(null, '', window.location.pathname);
  join(joinId);
} else {
  ui.showScreen('menu');
}
