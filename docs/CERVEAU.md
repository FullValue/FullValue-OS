# Studio › Cerveau

Activité cérébrale prédite, seconde par seconde, pour une vidéo courte. Le modèle est **TRIBE v2** de Meta FAIR ([code](https://github.com/facebookresearch/tribev2), [poids](https://huggingface.co/facebook/tribev2), [article](https://arxiv.org/abs/2605.04326)). Le Cockpit n'invente aucune valeur : sans fichier produit par le modèle, le cerveau reste gris.

## Le trajet des données

1. **Calcul, sur un GPU externe.** `outils/cerveau/analyser.py`, lancé par le carnet `public/cerveau/TRIBE_v2_vers_Cockpit.ipynb`. Code et poids de Meta à une version figée. Il enregistre les prédictions telles quelles (`.cerveau.gz`), avec l'empreinte de la vidéo et des poids.
2. **Vérification, dans le Cockpit.** `src/lib/cerveau/format.js` refuse un autre modèle, un autre maillage, un fichier incomplet, ou des prédictions calculées pour une autre vidéo.
3. **Regroupement par réseau.** `src/lib/cerveau/signaux.js` et `regions.js`, sur la surface `fsaverage5` (20 484 points).
4. **Affichage.** `src/components/studio/cerveau/`. Vidéo et prédictions vont dans le stockage du compte (ou dans le navigateur en mode local) ; seules les courbes sont dans l'état synchronisé. L'export JSON du Cockpit ne contient donc pas les prédictions complètes.
5. **Conseils.** Claude, ou un agent « Exécutant », lit l'analyse et propose des modifications datées par le serveur MCP (`server/mcp/cerveau.js`). Il ne peut pas toucher aux prédictions.

## Comment lire les chiffres

| Affiché | Calcul |
|---|---|
| Couleur du cerveau | Entre les percentiles 1 et 99 de toute la vidéo, comme dans le code de Meta |
| Niveau 0-100 | Place de la seconde entre le plus bas et le plus haut de cette vidéo, après lissage sur 3 s |
| « Trop stable » | Amplitude inférieure à 10 % de la variation totale du modèle |
| Passage à revoir | Au moins 2 s où 3 signaux sont ensemble dans leur quart le plus bas |
| Comparaison A/B | Écart des valeurs prédites, refusé si les réglages diffèrent |
| « Au-dessus de X % de tes vidéos » | À partir de 8 analyses faites avec les mêmes réglages |
| Lien avec la rétention | Corrélation de rang, à partir de 8 vidéos dont la rétention est relevée |

| Signal | Réseaux (Schaefer 2018, Kong 2022) |
|---|---|
| Vision | VisualA, VisualB, VisualC |
| Son | Aud |
| Langage | Language |
| Attention | DorsAttnA, DorsAttnB |
| Saillance | SalVenAttnA, SalVenAttnB |

Meta utilise l'atlas HCP-MMP1, dont les conditions doivent être acceptées par l'utilisateur. Le Cockpit utilise un atlas ouvert (licence MIT) sur la même surface : les prédictions sont identiques, seul le découpage en régions change.

## Limites

- **Licence CC BY-NC 4.0** : usage non commercial. Pas de vidéo de client, pas de publicité payante, pas de revente.
- Cerveau « moyen » : aucun ciblage par âge ou par audience.
- Entraîné sur 451,6 h d'IRMf de 25 personnes (films, séries, podcasts, clips), évalué sur 695 autres. Rien ne prouve qu'il soit juste sur des vidéos verticales courtes.
- Une activité dans un réseau ne prouve ni attention, ni émotion, ni intention d'achat.
- Les poids publics couvrent le cortex, pas les zones profondes (récompense, peur). Il n'y a donc pas de score d'émotion.
- Français : les auteurs ont traduit leurs phrases françaises en anglais avant de les donner au modèle. Le signal Langage est moins sûr sur une vidéo en français.

## Particularités du code de Meta prises en compte

- Le retard du sang (5 s) est déjà retiré : ne pas redécaler.
- La transcription est figée en anglais, et sa commande échoue dans une autre langue (`--align_model` sans valeur). Le script la remplace.
- Le son et le texte sont gardés sous le nom du fichier vidéo. Le script travaille dans un dossier neuf pour ne pas reprendre ceux d'une ancienne vidéo.
- Sous 20 Go de mémoire GPU, Llama 3.2 est chargé en 16 bits.

## Critères d'acceptation

- [x] Chaque région est au bon endroit et chaque courbe ne lit que ses régions. `tests/cerveau/calculs.test.js`
- [x] Un fichier étranger, abîmé ou d'une autre vidéo est refusé. Tests, et vérifié à l'écran.
- [x] Sans son ou sans paroles, aucun score n'est affiché pour ce signal. `tests/cerveau/calculs.test.js`
- [x] Un fichier écrit par le script Python se lit à l'identique. `tests/cerveau/agents.test.js`
- [x] Un agent ne peut pas modifier une prédiction. `tests/cerveau/agents.test.js`
- [x] La préparation d'une vidéo française et d'une vidéo muette passe dans le vrai code de Meta (transcription remplacée par un texte connu).
- [ ] Une vraie vidéo analysée de bout en bout sur un GPU. **Pas encore fait.**

## Reconstruire

- Maillage : `python3 -I outils/cerveau/construire_maillage.py <dossier des sources>`
- Carnet, après toute modification de `analyser.py` : `python3 -I outils/cerveau/construire_carnet.py`
