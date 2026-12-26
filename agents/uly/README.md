# Uly et le Cockpit

- `cockpit/` : le plugin. Connexion au Cockpit et deux compétences, « veille-cockpit » et « execution-cockpit ».
- `atelier/` : le projet Work, avec deux agents. **Veilleur** propose, **Exécutant** réalise.

## Installer (une seule fois)

1. Cockpit › Intégrations : crée un jeton nommé « Uly », profil **Exécutant de missions**. Il n'est affiché qu'une fois.
2. Uly › Plugins : ajoute le dossier `cockpit/`, ouvre sa page et colle le jeton dans « Jeton du Cockpit ». Jamais dans une conversation ni dans un fichier.
3. Uly › Work : ouvre le dossier `atelier/` comme projet.
4. Essaie : « Regarde mes tâches et propose ce que tu peux prendre ». La proposition doit apparaître dans Cockpit › Agents.

Les deux agents partagent ce jeton : le Cockpit reconnaît une mission à son nom, « Uly ».

## Planifier

Dans Uly, tâches planifiées, espace Work, projet « Atelier Cockpit ». Uly doit être ouvert et le Mac allumé.

| Tâche | Quand | Demande |
|---|---|---|
| Veille du matin | chaque jour, 8 h 30 | Applique la compétence veille-cockpit du plugin Cockpit. |
| Exécution du matin | chaque jour, 9 h 30 | Applique la compétence execution-cockpit du plugin Cockpit : une seule mission. |
| Exécution de l'après-midi | chaque jour, 14 h 30 | Applique la compétence execution-cockpit du plugin Cockpit : une seule mission. |

Active la veille seule la première semaine, puis l'exécution quand les propositions te conviennent.

## Déclencher tout de suite

Avec Uly compilé depuis la source « Cockpit » (`packages/uly-schema/src/trigger.ts` du dépôt Uly), Planifier › Nouvelle tâche › **Sur un évènement** › Cockpit :

| Évènement | Part quand | Compétence |
|---|---|---|
| Mission approuvée, corrigée ou réponse reçue | tu acceptes, corriges, relances ou réponds dans le Cockpit | execution-cockpit |
| Nouvelle tâche qu'un agent peut prendre | tu ajoutes une tâche | veille-cockpit |

Uly interroge `lister_signaux_agents` toutes les 30 secondes, sans modèle : rien n'est consommé tant que rien n'arrive. En pause générale, aucun signal ; ils reviennent à la reprise. Au plus 10 lancements par heure et par tâche. Les passages planifiés deviennent un simple filet de sécurité.

## De Muse au rapport

1. Muse crée la tâche dans le projet et écrit dans les notes **tout** ce qu'elle sait (20 000 caractères).
2. Uly la reçoit entière avec la mission (`contexte_tache`, projet, études déjà faites).
3. S'il hésite sur un point qui change le résultat, il pose une à quatre questions à choix : Cockpit › Agents, ou Telegram (`REP a1b2 1a 2c`, `REP a1b2 conseil`).
4. Un texte court arrive entier dans le Cockpit. Un rapport reste dans Uly : le Cockpit en reçoit la synthèse.
5. Uly › Créations › **Envoyer au Cockpit** range une copie dans le projet, onglet Documents. Projet et rubrique sont déjà remplis. Word et Markdown seulement.

## Depuis le téléphone

- **Cockpit** (application installée) : approuver, répondre, corriger, valider. Uly réagit dans la demi-minute.
- **Uly mobile**, même compte que l'ordinateur : suivre la discussion, créer, mettre en pause ou lancer ces tâches, activer le plugin. Le jeton, lui, se colle sur l'ordinateur.

Le travail se fait sur l'ordinateur. Mac fermé ou en veille : Uly s'arrête, rien n'est perdu, les missions approuvées partent au réveil.

## Arrêter

Cockpit › Agents › Salle de contrôle › **Tout mettre en pause**. Pour couper l'accès, révoque le jeton « Uly ».

## Pas encore possible

Travailler Mac éteint : Uly n'a pas d'exécution dans le cloud, le téléphone ne fait que piloter l'ordinateur.
