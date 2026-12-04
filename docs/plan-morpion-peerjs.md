# Morpion PeerJS : évaluation et plan du prototype

*Rédigé le 28/11/2026, d'après peerjs.com, la FAQ PeerJS et le dépôt peerjs-server. Mis à jour le même jour avec les décisions prises.*

## 0. Décisions prises

- **Qui commence :** le perdant de la partie précédente, dans tous les modes. En cas de nul, c'est le joueur qui n'avait pas commencé la partie précédente. La toute première partie est commencée par X (l'hôte en ligne).
- **CPU :** battable, avec un seul niveau.
- **Langage :** JavaScript vanilla.

## 1. Verdict de faisabilité

**C'est faisable, et ça reste petit.** Un morpion est le cas idéal pour PeerJS :
- peu de trafic (un index de case par coup), donc pas de souci de latence ni de bande passante ;
- tour par tour, donc pas de synchronisation temps réel ni de prédiction ;
- état minuscule (9 cases, un joueur courant), donc on peut le renvoyer en entier si besoin.

PeerJS enveloppe WebRTC derrière une API simple : `new Peer()` → `peer.connect(id)` → `conn.send(json)` / `conn.on('data')`. Il faut un serveur de signalisation pour la poignée de main. Ensuite, les données passent directement d'un navigateur à l'autre.

**Le seul vrai risque, c'est le réseau.** Avec STUN seul, certaines connexions échouent derrière des NAT stricts (réseaux d'entreprise, certains réseaux 4G). La parade est un serveur TURN, qu'on n'ajoute que si le problème apparaît en test.

## 2. Exigence clé : un seul code pour 3 modes

Modes visés : **local vs CPU**, **local vs humain** (même écran) et **en ligne vs humain**.

Principe : le moteur de jeu ne sait pas qui joue. Il demande simplement le coup au « joueur » dont c'est le tour. Chaque mode se résume à une paire de joueurs.

```
Game (moteur pur)  ←  Player X  +  Player O
                      ├─ HumanPlayer   (attend un clic sur la grille)
                      ├─ CpuPlayer     (calcule un coup)
                      └─ RemotePlayer  (attend un message PeerJS)
```

Interface commune (une seule méthode) :
```js
// renvoie une Promise<number> : l'index de case 0..8
player.getMove(state)
```

| Mode | Joueur X | Joueur O |
|---|---|---|
| Local vs CPU | HumanPlayer | CpuPlayer |
| Local vs humain | HumanPlayer | HumanPlayer |
| En ligne (côté hôte) | HumanPlayer | RemotePlayer |
| En ligne (côté invité) | RemotePlayer | HumanPlayer |

Les symboles restent fixes (X = hôte ou joueur 1). Seul le joueur qui commence change d'une partie à l'autre.

Boucle de jeu, identique pour tous les modes :
```js
while (!state.over) {
  const move = await players[state.turn].getMove(state);
  state = applyMove(state, move);   // valide le coup + détecte victoire/nul
  render(state);
  if (online && players[state.turn] instanceof RemotePlayer) conn.send({ t: 'move', i: move });
}
```
Concrètement, on envoie son propre coup à l'adversaire, et le `RemotePlayer` résout sa promesse quand le coup adverse arrive. Seul ce fichier dépend de PeerJS. Le reste ne s'en sert pas et se teste hors ligne.

**Règle « le perdant commence » (dans `game.js`, une fonction pure) :**
```js
function nextStarter(prev) {           // prev = état final de la partie précédente
  if (prev.winner) return other(prev.winner);   // le perdant
  return other(prev.starter);                    // nul : alternance
}
function newGame(prev) {
  const starter = prev ? nextStarter(prev) : 'X';
  return { board: Array(9).fill(null), turn: starter, starter, winner: null, over: false };
}
```
Comme les deux clients connaissent le même état final, ils calculent le même premier joueur. Le message `restart` n'a donc pas besoin de transporter cette information. En mode CPU, la même règle s'applique : si le CPU a perdu, c'est lui qui commence.

## 3. Connexion des joueurs en ligne

**Flux « salon par lien » (le plus simple) :**
1. L'hôte clique « Créer une partie » : `new Peer()`. Le serveur attribue un ID aléatoire.
2. L'app affiche un lien `https://…/?join=<ID>` à copier ou partager.
3. L'invité ouvre le lien : `peer.connect(ID)`.
4. À l'ouverture de la connexion, l'hôte joue X et commence la première partie. L'invité joue O.

Pas de lobby, pas de compte, pas de liste de parties.

**Protocole de messages (JSON) :**
- `{ t: 'move', i: 4 }` : un coup
- `{ t: 'restart' }` : rejouer. Chacun appelle `newGame(prev)`, et le perdant commence.
- fermeture de connexion (`conn.on('close')`) : afficher « adversaire déconnecté »

Chaque client applique les coups avec le même `applyMove`, donc les deux états restent identiques. Un coup invalide reçu est ignoré.

## 4. PeerServer : cloud ou auto-hébergé ?

| | PeerServer Cloud (gratuit) | Auto-hébergé |
|---|---|---|
| Mise en route | Rien à faire : `new Peer()` sans `host`/`key` | `docker run -p 9000:9000 peerjs/peerjs-server` ou `npx peerjs --port 9000` |
| Coût | 0 € | Petit VPS / PaaS (quelques €/mois), HTTPS obligatoire |
| Fiabilité | Partagé, sans garantie ni limites documentées | Sous votre contrôle |
| Pièges | IDs partagés avec tout le monde, collisions possibles si on choisit l'ID soi-même. Port 443 parfois bloqué. | Options `proxied: true` derrière un reverse proxy, WebSocket requis |

**Recommandation :** **Cloud pour le prototype**, en laissant le serveur attribuer les IDs. L'adresse du serveur reste dans un seul objet de config `PEER_OPTS`. Passer à l'auto-hébergement ne change alors qu'une ligne : `{ host, port, path, secure: true }`.

**STUN/TURN :** STUN par défaut au départ. Si des tests réels (4G vs Wi-Fi, réseau d'entreprise) échouent, ajouter un TURN dans `config.iceServers`. Options : Metered Open Relay (offre gratuite de quelques Go/mois), Cloudflare TURN, ou coturn auto-hébergé. Pour un morpion, le volume relayé est négligeable.

## 5. Stack minimale

- **HTML + JavaScript vanilla**, avec Vite pour le dev. Pas de framework : 9 boutons suffisent.
- `peerjs` (npm ou CDN).
- **Hébergement statique** : GitHub Pages, Netlify ou Cloudflare Pages. HTTPS est inclus, ce que WebRTC exige.
- Arborescence :
```
src/
  game.js       // état, applyMove, winner, newGame/nextStarter : fonctions pures
  players.js    // HumanPlayer, CpuPlayer, RemotePlayer
  net.js        // création Peer / connexion / lien d'invitation
  ui.js         // rendu de la grille + menu des 3 modes
  main.js       // assemble mode → paire de joueurs → boucle
```

**CPU battable : règles simples, sans minimax.** Le CPU choisit son coup dans cet ordre :
1. s'il peut gagner tout de suite, il joue ce coup ;
2. sinon, si l'adversaire menace de gagner, il bloque ;
3. sinon, il prend le centre s'il est libre ;
4. sinon, il joue une case libre au hasard.

C'est une vingtaine de lignes. Il ne fait pas d'erreur grossière, mais il ne voit pas les fourchettes (deux menaces à la fois), donc un humain peut le battre. Ajouter un petit délai (environ 400 ms) avant qu'il joue rend la partie plus naturelle.

## 6. Plan par étapes

| # | Étape | Livrable | Effort estimé |
|---|---|---|---|
| 1 | Moteur pur | `game.js` + quelques tests (victoires, nul, coup invalide, perdant qui commence) | ½ jour |
| 2 | UI + local vs humain | Grille cliquable, statut, bouton Rejouer | ½ jour |
| 3 | CPU | `CpuPlayer` à règles, mode « vs CPU » dans le menu | quelques heures |
| 4 | En ligne | `net.js` + `RemotePlayer`, lien d'invitation, messages move/restart/close | 1 jour |
| 5 | Tests réseau réels | 2 appareils sur 2 réseaux différents, ajout d'un TURN si échecs | ½ jour |
| 6 | Déploiement | Site statique en ligne | quelques heures |

**Total : environ 3 jours** pour une personne. Les étapes 1 à 3 donnent un jeu complet hors ligne avant même de toucher à PeerJS.

## 7. Hors périmètre (volontairement)

Comptes, matchmaking, lobby public, chat, spectateurs, reconnexion automatique, anti-triche, scores persistants, niveaux de difficulté. Tout cela pourrait venir plus tard sans toucher au moteur.

## Sources

- [PeerJS](https://peerjs.com/)
- [FAQ PeerJS (serveur, TURN)](https://peerjs.com/client/faq)
- [PeerServer Cloud](https://peerjs.com/server/cloud)
- [peerjs-server (auto-hébergement)](https://github.com/peers/peerjs-server)
- [Metered Open Relay TURN](https://metered.ca/tools/openrelay/)