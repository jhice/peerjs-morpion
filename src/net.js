// Seul fichier qui dépend de PeerJS.
import { Peer } from 'peerjs';

// Config du serveur de signalisation : vide = PeerServer Cloud.
// Auto-hébergé : { host, port, path, secure: true }.
// Ajouter un TURN si besoin : config: { iceServers: [...] }.
export const PEER_OPTS = { debug: 1 };

const CONN_OPTS = { reliable: true, serialization: 'json' };

const ERROR_TEXT = {
  'peer-unavailable': 'Partie introuvable : le lien est peut-être expiré.',
  network: 'Impossible de joindre le serveur de connexion.',
  'server-error': 'Le serveur de connexion ne répond pas.',
  'browser-incompatible': 'Ce navigateur ne gère pas WebRTC.',
};

export function errorMessage(err) {
  return ERROR_TEXT[err?.type] ?? `Erreur réseau (${err?.type ?? err?.message ?? 'inconnue'}).`;
}

export function inviteLink(id) {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('join', id);
  return url.toString();
}

// Enveloppe une DataConnection ouverte en canal minimal.
// handlers : { onMessage(msg), onClose() } ; onClose n'est appelé qu'une fois.
function makeChannel(peer, conn) {
  let handlers = {};
  let closed = false;

  const close = () => {
    if (closed) return;
    closed = true;
    handlers.onClose?.();
  };

  conn.on('data', (msg) => handlers.onMessage?.(msg));
  conn.on('close', close);
  conn.on('error', close);
  conn.on('iceStateChanged', (s) => {
    if (s === 'failed' || s === 'closed') close();
  });

  return {
    setHandlers(h) {
      handlers = h;
    },
    send(msg) {
      if (!closed && conn.open) conn.send(msg);
    },
    // Fermeture volontaire : n'appelle pas onClose.
    destroy() {
      closed = true;
      conn.close();
      peer.destroy();
    },
  };
}

function openPeer() {
  return new Promise((resolve, reject) => {
    const peer = new Peer(PEER_OPTS);
    peer.once('open', () => resolve(peer));
    peer.once('error', (err) => {
      peer.destroy();
      reject(err);
    });
  });
}

// Hôte : crée le Peer, appelle onId(id) pour afficher le lien,
// puis résout avec le canal quand un invité est connecté.
// Renvoie { promise, abort } pour pouvoir annuler l'attente.
export function hostGame(onId) {
  let peer = null;
  let aborted = false;

  const promise = (async () => {
    peer = await openPeer();
    if (aborted) {
      peer.destroy();
      throw new Error('aborted');
    }
    onId(peer.id);

    return new Promise((resolve, reject) => {
      peer.on('error', reject);
      peer.on('connection', (conn) => {
        // Une seule partie par hôte : on refuse les connexions suivantes.
        if (peer._guest) {
          conn.on('open', () => conn.close());
          return;
        }
        peer._guest = conn;
        conn.on('open', () => resolve(makeChannel(peer, conn)));
      });
    });
  })();

  return {
    promise,
    abort() {
      aborted = true;
      peer?.destroy();
    },
  };
}

// Invité : se connecte à l'hôte, résout avec le canal une fois ouvert.
export function joinGame(hostId) {
  let peer = null;
  let aborted = false;

  const promise = (async () => {
    peer = await openPeer();
    if (aborted) {
      peer.destroy();
      throw new Error('aborted');
    }
    return new Promise((resolve, reject) => {
      peer.on('error', reject);
      const conn = peer.connect(hostId, CONN_OPTS);
      conn.on('open', () => resolve(makeChannel(peer, conn)));
    });
  })();

  return {
    promise,
    abort() {
      aborted = true;
      peer?.destroy();
    },
  };
}
