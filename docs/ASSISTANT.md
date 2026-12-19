# Assistant IA du Cockpit

Un assistant personnel accessible partout dans le Cockpit, branché sur Vertex AI (ou Gemini, ou une API compatible OpenAI). Il lit tes données, te répond avec des cartes structurées et **prépare** des actions. Il n'écrit rien, ne lance aucune mission et n'envoie rien sans ton clic.

## Ce que tu vois

- **Bouton flottant** (orbe bleu), monté depuis `src/App.jsx`. Desktop : pilule « Assistant » en bas à droite. Téléphone : orbe seule, au-dessus de la barre d'onglets, sans masquer le bouton « + ». Sur les pages plein écran (Open space, Ascension), il se place à gauche du panneau latéral.
- **Quatre états** :
  - au repos (l'orbe respire et cligne des yeux) ;
  - « réfléchit » (anneau qui tourne, yeux qui balaient, libellé « Réfléchit… ») ;
  - « une décision t'attend » : pastille rouge avec le nombre de `needsHuman(state.agentMissions)`, et une bannière dans le panneau qui mène à la page Agents ;
  - panneau ouvert ou fermé.
- **Panneau** : tiroir à droite sur desktop, plein écran sur téléphone. Il contient un fil de discussion, des cartes (chiffres, tâches, rendez-vous, clients, projets, missions) et six raccourcis : « Résumé de ma journée », « État des clients », « Projets », « Tâches en retard », « Rendez-vous », « Déléguer à un agent ».
- Thèmes clair et sombre : uniquement les variables du projet (`--brand-*`, `--hero-gradient`, `--hero-dark`, `--glass-*`, `--bg-*`, `--text-*`). Tout le CSS est dans `src/components/assistant/assistant.css`, sans toucher aux variables `--sb-*`.

Référence visuelle : la vidéo « AI Dashboard » (orbe à deux yeux, pilule « Ask… » en bas à droite, tiroir avec accueil, grille de suggestions et champ en bas), adaptée au bleu « Donezo » et aux pilules en verre de la sidebar.

## Architecture

```
Navigateur (AssistantDock)                         Vercel                                   Fournisseur IA
──────────────────────────                         ──────                                   ──────────────
POST /api/assistant  ── Bearer <session Supabase> ─▶ api/mcp.js (?assistant=1)
  { message, history, provider? }                    └─ server/assistant/handler.js
                                                         ├─ vérifie la session (db.auth.getUser)
                                                         ├─ lit user_state une fois (noms des pôles)
                                                         └─ boucle (6 tours max, 12 appels d'outils max)
                                                              modèle ──▶ appel d'outil ──▶ outil MCP (ctx.userId)
                                                              ◀── résultat ──┘     │
                                                              cartes ◀─ cardsFromTool(résultat)
◀─ { reply, cards, actions, tools, provider }
POST /api/assistant { confirm: { tool, args } } ─▶ exécute l'outil d'écriture, journalise (activity_log, source « assistant »)
```

- **Pas de nouveau fichier `api/`** : le projet a déjà 12 fonctions, la limite du plan Hobby de Vercel. `vercel.json` réécrit `/api/assistant` vers `/api/mcp?assistant=1`, comme `/api/brief`. Le code est dans `server/assistant/`.
- **Authentification** : jeton de session Supabase en `Authorization: Bearer`, comme `api/telegram/setup.js`. Le contexte d'outil est `{ db, userId: user.id, actorLabel: 'Assistant IA' }`.
- **Outils** : ceux du serveur MCP (`server/mcp/tools.js`), réutilisés tels quels. Chacun filtre déjà sur `ctx.userId` dans `user_state`. Les schémas JSON sont convertis au format attendu par le modèle (`toGeminiSchema`).
  - Lecture, exécutée pendant la conversation : `tableau_de_bord`, `brief_du_jour`, `lister_projets`, `lister_taches`, `lister_rendez_vous`, `lister_clients`, `trouver_client`, `lister_echanges`, `lister_missions`, `taches_delegables`, `lister_inbox`, `lister_habitudes`, `lister_objectifs`, `lister_affaires`, `lister_factures`, `voir_chiffre_affaires`.
  - Écriture, **jamais exécutée pendant la conversation** : `creer_tache`, `modifier_tache`, `creer_rendez_vous`, `capturer`, `proposer_mission`. Quand le modèle en appelle une, le serveur lui répond `en_attente_de_confirmation` et renvoie une *action* au panneau. Le panneau l'affiche comme une carte « À confirmer ». L'outil ne tourne qu'au clic sur « Confirmer » (requête `{ confirm }`).
  - Aucun outil de suppression, d'envoi ni de démarrage de mission n'est exposé à l'assistant.
- **Cartes** : construites par `cardsFromTool()` (`src/lib/assistant.js`) à partir des **résultats réels** des outils, jamais du texte du modèle. Un chiffre affiché dans une carte vient toujours des données. Le modèle donne l'analyse et le prochain pas.
- **Historique** : le navigateur renvoie les 12 derniers échanges en texte seul. Les tours d'outils ne sont gardés que pendant la requête en cours. C'est ce que demande Gemini : les signatures de pensée ne sont validées que pour le tour courant.

### Délégation aux agents

L'assistant ne fait que **proposer** : `taches_delegables`, puis `proposer_mission`, qui passe elle aussi par une carte de confirmation. Après confirmation, la mission est créée au statut `proposee`, au nom de l'agent choisi (le modèle choisit parmi les libellés des jetons MCP actifs de profil `executant` ou `complet`, et le serveur revérifie). Sinon, elle est créée au nom de « Assistant IA ». Elle suit ensuite le circuit existant (`src/lib/missions.js`, page Agents) : rien ne démarre sans ton accord dans le Cockpit, et l'agent livre toujours en brouillon.

## Modèle : `gemini-3.8-flash`

Vérifié le 19/12/2026 sur la documentation officielle (aistudio.google.com/docs/models, /docs/pricing, /docs/function-calling, /docs/thought-signatures) :

- statut **Stable** (pas une préversion qui peut disparaître) ;
- **gratuit sur le palier gratuit**, puis 0,75 $ / 1,50 $ par million de jetons (entrée/sortie) jusqu'au 31/12/2026. Le crédit de 300 $ couvre très largement un usage personnel ;
- function calling pris en charge, y compris appels parallèles et en chaîne ;
- rapide, ce qui convient à un panneau de chat. Les modèles « 4 » les plus puissants (`gemini-4-carbon`, `gemini-4-neon`) n'ont pas de palier gratuit, et aucun modèle Pro n'est marqué stable.

On peut en changer sans toucher au code avec `GEMINI_MODEL` (par exemple `gemini-3.5-flash-lite` pour encore moins cher).

Format utilisé : REST `POST https://generativelanguage.googleapis.com/v1beta/models/{modèle}:generateContent`, avec l'en-tête `x-goog-api-key`. La requête contient `systemInstruction`, `tools: [{ functionDeclarations }]` et `toolConfig.functionCallingConfig.mode = AUTO`. La réponse du modèle est renvoyée **inchangée** au tour suivant (parts et `thoughtSignature` comprises), sinon Gemini 3+ répond en 4xx. Les `functionResponse` repartent ensemble dans un message `role: "user"`, avec le même `id`. Google présente désormais l'API « Interactions » comme l'API par défaut et `generateContent` comme « legacy ». `generateContent` reste supporté et bien documenté pour le function calling sans état. On pourra migrer plus tard sans toucher au panneau : seul `server/assistant/gemini.js` changerait.

## Vertex AI (fournisseur utilisé)

Vertex AI est le fournisseur prioritaire : s'il est configuré, c'est lui qui répond. Il utilise le **mode express**, avec une clé API liée à un compte de service, sur le point d'accès global sans projet. Ces informations viennent de docs.cloud.google.com/vertex-ai/generative-ai/docs/start/express-mode/overview, page lue le 19/12/2026.

- Adresse : `POST https://aiplatform.googleapis.com/v1/publishers/google/models/{modèle}:generateContent`, avec la clé dans l'en-tête `x-goog-api-key`. Le corps de requête et le function calling sont les mêmes que pour Gemini (`server/assistant/gemini.js`, `api: 'vertex'`).
- Variables : `VERTEX_API_KEY` (obligatoire) et `VERTEX_MODEL` (facultative).
- Modèle par défaut : **`gemini-2.5-flash`**. Le mode express n'accepte que les modèles de sa liste (`gemini-2.5-flash`, `gemini-2.5-flash-lite`, `gemini-2.5-pro`, `gemini-3-flash-preview`, `gemini-3.1-pro-preview`…). `gemini-2.5-flash` en fait partie, n'est pas marqué en préversion et sait appeler des outils. Si ton projet est facturé et que tu veux un modèle plus récent, essaie par exemple `VERTEX_MODEL=gemini-3-flash-preview`.
- Le mode express est « en préversion » chez Google. Sans facturation activée, il s'arrête au bout de 90 jours. Avec un compte facturé, les clés continuent de fonctionner. La doc ne dit pas si le crédit d'essai de 300 $ s'applique au mode express : vérifie-le dans la console de facturation.
- Si la clé est refusée, le panneau affiche « Clé Vertex AI refusée… ». Vérifie alors que l'API Vertex AI est activée dans le projet et que la clé y a accès.

## Autres fournisseurs (clés ou abonnements)

`server/assistant/providers.js` choisit le fournisseur **côté serveur**, par variables d'environnement. Le navigateur ne reçoit que l'identifiant, le nom et le modèle, jamais une clé. Si plusieurs fournisseurs sont configurés, un sélecteur apparaît dans l'en-tête du panneau. Le choix est gardé dans `localStorage` (`cockpit:assistant-provider`).

| Variable | Rôle |
|---|---|
| `VERTEX_API_KEY` | Clé Vertex AI, mode express (fournisseur `vertex`, prioritaire). |
| `VERTEX_MODEL` | Facultatif, `gemini-2.5-flash` par défaut. |
| `GEMINI_API_KEY` | Clé Google AI Studio (fournisseur `gemini`). |
| `GEMINI_MODEL` | Facultatif, `gemini-3.8-flash` par défaut. |
| `ASSISTANT_COMPAT_URL` | Adresse de base d'une API **compatible OpenAI** ; le serveur appelle `{URL}/chat/completions` avec `tools`. |
| `ASSISTANT_COMPAT_KEY` | Clé de cette API (en-tête `Authorization: Bearer`). |
| `ASSISTANT_COMPAT_MODEL` | Identifiant du modèle chez ce fournisseur. |
| `ASSISTANT_COMPAT_LABEL` | Nom affiché (ex. « OpenCode Go », « OpenRouter »). |
| `ASSISTANT_PROVIDER` | `vertex`, `gemini` ou `compat` : fournisseur par défaut quand plusieurs sont configurés. |

Le connecteur compatible OpenAI couvre OpenRouter, Groq, Mistral, OpenAI, et en principe OpenCode Go. Le modèle choisi doit savoir appeler des outils.

### OpenCode Go : à vérifier avant de l'activer

D'après opencode.ai/docs/go (lu le 19/12/2026) :

- l'abonnement (10 $/mois) donne une clé utilisable par API, à l'adresse `https://opencode.ai/inference/go`, avec `Authorization: Bearer` ;
- la doc dit que les modèles texte sont accessibles par les différentes API, mais **le chemin exact `/chat/completions` et la prise en charge des outils ne sont pas écrits** sur les pages lues. Les identifiants des modèles sont sur opencode.ai/console/go (ex. `kimi-k3`, `glm-5.4`) ;
- **conditions** : Go est « conçu pour OpenCode et les agents de code ». Pour les modèles de chat, le client doit envoyer son propre user agent et un identifiant de session stable dans `x-opencode-session`. Le connecteur le fait (`le-cockpit-assistant/1.0`, un identifiant par conversation du panneau, renouvelé par « Nouvelle conversation »). Un assistant de tableau de bord n'est pas un agent de code : c'est à toi de juger si cet usage entre dans leurs conditions. En cas de doute, OpenRouter ou une clé Gemini payante sont des alternatives sans ambiguïté.

Exemple (à mettre dans Vercel, pas dans le code) : `ASSISTANT_COMPAT_URL=https://opencode.ai/inference/go/v1`, `ASSISTANT_COMPAT_MODEL=<id lu dans la console>`, `ASSISTANT_COMPAT_LABEL=OpenCode Go`.

## Mode local (`user.local`)

Choix : **pas d'IA en mode local**. Les raccourcis marchent quand même : ils sont calculés dans le navigateur par `localAnswer()` (`src/lib/assistant.js`), avec la même forme de cartes. Ils sont marqués « Mode local · calculé sur ton appareil, sans IA ». Une question libre explique qu'il faut se connecter.

Pourquoi : le mode local promet que les données restent dans ce navigateur. Envoyer un résumé de l'état à Google romprait cette promesse sans que l'utilisateur l'ait choisi. De plus, l'API ne pourrait ni exécuter les outils ni confirmer des écritures, puisque `user_state` n'existe pas pour ce mode. Un mode « envoyer un résumé » pourrait s'ajouter plus tard, derrière un choix explicite.

## Tester en local

- `npm run dev` : `/api/*` n'existe pas dans Vite. Le panneau détecte une réponse non JSON ou une erreur réseau et passe en **« Aperçu hors ligne »**, marqué comme tel sur chaque réponse. Les raccourcis sont calculés sur l'appareil, sans IA. Rien n'est jamais présenté comme une réponse de Gemini.
- `vercel dev` (avec `.env.local`) : vraie API, vrai Gemini, avec un compte Supabase connecté.
- Sans clé : l'API répond `503 { code: 'no_key' }`. Le panneau l'affiche (« Clé API à configurer ») et reste utilisable en aperçu.

## Où mettre la clé (à faire par toi)

1. Vercel → projet du Cockpit → **Settings → Environment Variables** → ajoute `VERTEX_API_KEY` avec ta clé Vertex AI (Production, et Preview si tu veux).
2. **Deployments** → menu « … » du dernier déploiement → **Redeploy** (les variables ne s'appliquent qu'aux nouveaux déploiements).
3. Pour tester avec `vercel dev` : ajoute `VERTEX_API_KEY=…` dans `.env.local` (fichier ignoré par git).

(Ou `GEMINI_API_KEY` pour une clé Google AI Studio.)

Ne la mets jamais dans une variable `VITE_…` : elle serait copiée dans le JavaScript envoyé au navigateur.

## Fichiers

- `src/lib/assistant.js` : raccourcis, outils à confirmer, cartes (`cardsFromTool`, `localAnswer`), pastille (`pendingDecisions`). Logique pure, partagée navigateur et serveur.
- `src/components/assistant/AssistantDock.jsx` : bouton, panneau, appels API, repli local ou hors ligne.
- `src/components/assistant/AssistantCards.jsx` : rendu des cartes et de la carte de confirmation.
- `src/components/assistant/assistant.css` : styles (orbe, pilules, tiroir, cartes).
- `server/assistant/handler.js` : authentification, boucle d'outils, confirmation.
- `server/assistant/gemini.js`, `server/assistant/compat.js`, `server/assistant/providers.js` : fournisseurs.
- `api/mcp.js` (aiguillage `?assistant`), `vercel.json` (réécriture), `.env.example` (`GEMINI_API_KEY=`).

## Limites connues

- Pas de streaming : la réponse arrive d'un bloc, en 2 à 10 s selon le nombre d'outils.
- L'historique n'est gardé que tant que l'onglet est ouvert (pas de persistance).
- La durée maximale de la fonction `api/mcp.js` est celle par défaut de Vercel. Avec 6 tours au plus, on reste sous la minute.
