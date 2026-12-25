# Le Cockpit

React 19 + Vite, Supabase, fonctions Vercel. Interface et commentaires en français.

- Vérifier : `npm test`, `npm run lint:plafond`, `npm run build`.
- Un push sur `main` met en production. **Jamais sans l'accord explicite de Marwann.** Travailler sur une branche.
- Essayer l'interface sans toucher aux vraies données : `.env.local` avec une adresse Supabase factice, puis « Continuer en local ».
- La logique métier va dans `src/lib/`, sans React, avec des imports relatifs en `.js` : le serveur MCP l'utilise aussi.
- Un nouveau champ de l'état se déclare dans `INITIAL_STATE`, `loadState` et `HYDRATE_STATE` (`src/store/useStore.jsx`).
- Aucun secret dans un fichier versionné. Contrôles automatiques : `pre-commit install`.
- Repères : `docs/QG.md`, `docs/CERVEAU.md`, `docs/AGENTS_MISSIONS.md`, `agents/uly/README.md`.
