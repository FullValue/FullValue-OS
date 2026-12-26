# Vue d'ensemble (ex-QG)

Répond à une question : où en est chaque projet, et lequel a besoin de Marwann. Remplace les anciennes pages QG et Projets. Raccourci : `G` puis `Q` (ou `P`).

État d'un projet (`src/lib/vueEnsemble.js`), toujours accompagné de sa raison :

- **A besoin de toi** : question, livraison ou proposition d'agent, facture en retard, ou au moins 3 tâches en retard.
- **À surveiller** : 1 ou 2 tâches en retard, client à relancer, ou rien n'a bougé depuis 7 jours.
- **Ça avance** : des tâches ouvertes, rien de tout cela. **Rien de prévu** : aucune tâche.

« Confier à Uly » crée une mission déjà approuvée (le clic vaut accord) que le premier agent libre prend. L'argent n'apparaît que si le projet a des factures. Les chiffres suivis sont dans le projet, onglet Tableau de bord.

## Ce qui existe

| Écran | Rôle | Logique |
|---|---|---|
| Vue d'ensemble | Une carte par projet, la plus urgente en premier, et le rangement | `src/lib/vueEnsemble.js`, `src/lib/triage.js` |
| Agents › Salle de contrôle | Qui fait quoi, coût déclaré, livrables acceptés, pause générale | `src/lib/controlRoom.js` |
| Agents › Autonomie | Par type : jamais, proposer, lancer seul ; plafond par jour | `src/lib/autonomy.js` |
| Agents › Recettes | Un événement crée des tâches et prépare des missions | `src/lib/recipes.js` |
| Client › Mémoire | Accès, charte, décisions, préférences, contexte | `src/lib/clientMemory.js` |
| Studio › Contenus | Idée, script, visuel, validation, publication | `src/lib/content.js` |

La logique est partagée par l'app et le serveur MCP (`server/mcp/`) : une règle s'applique pareil au clic et à l'agent.

## Critères d'acceptation

- [x] Le chiffre d'affaires d'une entreprise vient des factures de ses clients, sans double compte. `tests/qg/qg.test.js`
- [x] Un nouveau client crée ses tâches une seule fois, même avec deux appareils ouverts. `tests/qg/recipes.test.js`
- [x] Un agent ne démarre sans accord que si le type est sur « lancer seul », avec une tâche liée, hors pause et sous le plafond. `tests/qg/autonomy.test.js`
- [x] Un agent ne peut ni valider un contenu, ni confirmer une mémoire, ni changer une règle. `tests/qg/`, `tests/uly/`
- [x] Un mot de passe, une clé ou un IBAN est refusé dans la mémoire client. `tests/qg/qg.test.js`
- [x] Deux enregistrements simultanés fusionnent au lieu de s'écraser. `tests/sync/push.test.js`
- [x] Les données de la version 8 s'ouvrent sans perte. Vérifié à l'écran.

## Hors périmètre

- Déclenchement immédiat d'un agent Uly : demande le code source d'Uly (`agents/uly/README.md`).
- Publication automatique sur les réseaux : la publication reste un geste humain.
- Coûts réels : le Cockpit affiche ce que l'agent déclare et compte les missions sans coût.
