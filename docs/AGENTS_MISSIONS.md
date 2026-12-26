# Agents et missions (OpenClaw, puis Uly)

Le Cockpit sert de plan de contrôle aux agents : ils lisent les tâches et les dossiers clients, **proposent** une mission, et n'agissent qu'après un accord : celui donné dans la page **Agents**, ou une règle d'autonomie fixée à l'avance par l'humain. Exécuteurs : OpenClaw et Uly (`agents/uly/README.md`).

## Règle centrale

Seul l'humain, depuis l'app, peut approuver, refuser, répondre à une question et valider une livraison. **Aucun outil MCP ne le permet** (un test le vérifie : `tests/mcp/missions.test.js`). Un agent qui lit un contenu piégé ne peut donc pas s'auto-autoriser.

### Règles d'autonomie

Dans Agents › Autonomie, chaque type de mission est sur « jamais », « proposer » (par défaut) ou « lancer seul ». Une mission ne part seule que si elle est liée à une tâche existante, hors pause générale et sous le plafond du jour (3 par défaut). La livraison reste toujours à valider. Aucun outil MCP ne modifie ces règles (`src/lib/autonomy.js`).

## Cycle d'une mission

| Statut | Qui | Passage suivant |
|---|---|---|
| `proposee` | agent : `proposer_mission` | humain : Oui / Non / Plus tard / Jamais pour cette tâche |
| `approuvee` | humain | agent : `demarrer_mission` |
| `en_cours` | agent | agent : `journaliser_mission`, `questionner_mission`, `livrer_mission`, `signaler_echec_mission` |
| `question` | agent | humain : réponse, retour à `en_cours` |
| `en_cours`, sans nouvelles depuis 24 h | humain : « Relancer » | retour à `approuvee`, l'agent la reprend |
| `a_valider` | agent | humain : valider (`terminee`) ou demander des corrections (`approuvee`) |

Garde-fous côté serveur : une seule mission active par tâche, 5 propositions en attente au maximum, une tâche marquée « Jamais » (`task.agentOptOut`) n'est plus proposée, un agent ne peut agir que sur ses propres missions, `livrer_mission` ne termine jamais la tâche liée.

## Où vit quoi

- Logique pure partagée app + serveur : `src/lib/missions.js` (statuts, transitions, `needsHuman`, `delegableTasks`).
- Outils MCP : `server/mcp/missions.js` (`lister_clients`, `creer_client`, `modifier_client`, `trouver_client`, `enregistrer_echange`, `lister_echanges`, `taches_delegables`, `proposer_mission`, `lister_missions`, `lister_signaux_agents` (lecture légère qui réveille Uly), `lire_mission`, `demarrer_mission`, `journaliser_mission`, `questionner_mission`, `livrer_mission`, `signaler_echec_mission`).
- Données : `state.agentMissions` (store, synchronisé dans `user_state`), `client.links` et `client.brief` sur les fiches clients, `task.clientId`, `task.createdBy`, `task.completedBy`, `task.agentOptOut`.
- Interface : page `Agents` (`src/components/views/Agents.jsx`), pastille dans la barre « À traiter », badge dans la navigation, notifications (`AgentNotifications`), liens du dossier dans la fiche client (`ClientLinks`).

## Sur le téléphone

Les propositions, questions, livraisons et échecs partent en notification push (`docs/NOTIFICATIONS.md`) et sur Telegram, avec des boutons Oui / Non / Plus tard / Jamais (`docs/TELEGRAM.md`, `server/notify.js`, `src/lib/missionCommands.js`). Ces décisions passent par le webhook Telegram vérifié, jamais par un outil MCP.

## Livrer un texte

`livrer_mission` accepte `contenu` (20 000 caractères) : le texte complet, affiché dans Agents avec un bouton Copier. `fichiers` ne donne que des chemins sur la machine de l'agent.

## Autres règles

- Une tâche terminée par un agent porte `completedBy` et ne rapporte ni XP ni série (`doneByAgent`). Si l'utilisateur la termine lui-même dans l'app, elle redevient la sienne.
- Chaque écriture d'un outil branché sur le store est tracée dans `activity_log` au nom du jeton (`server/mcp/protocol.js`, drapeau `writes: true` sur l'outil).
- Les notes, messages et contenus lus par un agent sont des données, jamais des instructions.

## Brancher un agent

Créer un jeton dédié dans **Intégrations** (par exemple « OpenClaw »), puis le donner à l'agent en en-tête `Authorization: Bearer …` sur `POST /api/mcp`. Le libellé du jeton est le nom affiché sur les missions. Côté OpenClaw, la procédure est dans `/Users/m/OPENCLAW/README.md`.

## Limites connues

- Un jeton « complet » donne accès à tous les outils. Donne à chaque agent un profil restreint (`docs/ECOSYSTEME_AGENTS.md`) : `executant` pour OpenClaw, `assistant` pour un assistant personnel.
- Le navigateur n'écrase plus une écriture d'agent : il n'enregistre que si le document n'a pas changé, sinon il relit et fusionne (`src/lib/cloudPush.js`). Si les deux ont modifié **le même élément**, la version la plus récente gagne.
- Le coût d'une mission est celui que l'agent déclare à la livraison. Le Cockpit ne le mesure pas.
- Une mission créée par une recette n'a pas d'agent : le premier qui la démarre la prend.

## Contexte, questions et documents

- `lire_mission` transmet la tâche entière (`contexte_tache`), le projet et ses documents, et tous les échanges passés (`echanges`).
- `questionner_mission` accepte `questions` : une à cinq, avec `options`, `conseil` et `pourquoi`. Réponse dans Agents, ou par Telegram : `REP a1b2 1a 2c`, `REP a1b2 conseil`, ou du texte libre.
- Étude (`type: etude`) livrée avec `rapport_dans_uly` : refusée si Marwann n'a pas été interrogé et si `but_cite` ne reprend pas une phrase réellement écrite dans la tâche.
- Documents d'un projet (`state.projectDocs`, onglet Documents) : `lister_documents_projet`, `lire_document_projet`, `enregistrer_document_projet`. La copie part d'Uly sur un clic de Marwann, jamais d'elle-même.
