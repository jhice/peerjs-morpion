# CLAUDE.md

## Plan

Voir le fichier [plan](./docs/plan-morpion-peerjs.md).

## Commandes

- `npm run dev` : serveur de dev Vite. Ne pas ouvrir `index.html` avec un serveur statique (Live Server…) : l'import nu `peerjs` n'est résolu que par Vite.
- `npm test` : tests du moteur et des joueurs (`node --test`).
- `npm run build` : site statique dans `dist/`, publié sur GitHub Pages par `.github/workflows/pages.yml`.
