# Le QG

Un seul endroit pour les entreprises, l'argent, les clients et les agents. Raccourci : `G` puis `Q`.

## Ce qui existe

| Écran | Rôle | Logique |
|---|---|---|
| QG | Chiffres du mois, une carte et un détail par entreprise, remise en ordre | `src/lib/qg.js`, `src/lib/triage.js` |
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
