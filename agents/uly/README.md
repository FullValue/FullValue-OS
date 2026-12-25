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

## Arrêter

Cockpit › Agents › Salle de contrôle › **Tout mettre en pause**. Pour couper l'accès, révoque le jeton « Uly ».

## Pas encore possible

Démarrer un agent à la seconde où une tâche arrive : Uly n'écoute que ses propres sources d'événements. Il faut y ajouter le Cockpit, donc le code source d'Uly. En attendant, les agents prennent le travail au passage planifié suivant.
