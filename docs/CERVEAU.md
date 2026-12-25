# Studio › Cerveau

Activité cérébrale prédite, seconde par seconde, pour une vidéo courte. Le modèle est **TRIBE v2** de Meta FAIR ([code](https://github.com/facebookresearch/tribev2), [poids](https://huggingface.co/facebook/tribev2), [article](https://arxiv.org/abs/2605.04326)). Le Cockpit n'invente aucune valeur : sans fichier produit par le modèle, le cerveau reste gris.

## Le trajet des données

1. **Dépôt.** La vidéo va dans le stockage du compte. `api/cerveau.js` vérifie la session et l'e-mail autorisé, puis confie au calcul trois adresses signées qui expirent en 2 h : lire cette vidéo, écrire l'avancement, déposer le résultat. Il n'a accès à rien d'autre.
2. **Calcul, sur le GPU gratuit de Kaggle.** `server/cerveau/kaggle.js` crée un notebook privé par vidéo, qui installe les versions figées de `exigences.txt` et lance `analyser.py`. Il enregistre les prédictions telles quelles, avec l'empreinte de la vidéo et des poids. Le notebook est supprimé quand le résultat est reçu ; après un échec il reste dans le compte Kaggle, avec son journal.
3. **Suivi.** `src/components/CerveauSuivi.jsx` surveille l'avancement depuis n'importe quelle page. Page fermée : le calcul continue, le rapport se crée au retour.
4. **Vérification, dans le Cockpit.** `src/lib/cerveau/format.js` refuse un autre modèle, un autre maillage, un fichier incomplet, ou des prédictions calculées pour une autre vidéo.
5. **Regroupement par réseau.** `src/lib/cerveau/signaux.js` et `regions.js`, sur la surface `fsaverage5` (20 484 points).
6. **Affichage.** `src/components/studio/cerveau/`. Vidéo et prédictions vont dans le stockage du compte (ou dans le navigateur en mode local) ; seules les courbes sont dans l'état synchronisé. L'export JSON du Cockpit ne contient donc pas les prédictions complètes.
7. **Conseils.** Claude, ou un agent « Exécutant », lit l'analyse et propose des modifications datées par le serveur MCP (`server/mcp/cerveau.js`). Il ne peut pas toucher aux prédictions.

Secours si le GPU n'est pas activé : le carnet Colab `public/cerveau/TRIBE_v2_vers_Cockpit.ipynb`, puis dépôt du fichier `.cerveau.gz` avec la vidéo.

## Activer Kaggle (gratuit, sans carte bancaire)

1. Créer un compte sur [kaggle.com](https://www.kaggle.com), puis valider son numéro de téléphone dans *Settings* : sans lui, ni GPU ni internet.
2. Dans *Settings › API*, créer une clé (« Generate New Token »).
3. `bash outils/cerveau/activer.sh` : contrôle la clé et l'enregistre sans l'afficher, sur l'ordinateur et dans Vercel.
4. Vérifier le vrai modèle sur la vidéo de démonstration de Meta : `node outils/cerveau/essai.mjs lancer`, puis `etat <id>` et `recuperer <id> <dossier>`. Attendu, d'après leur carnet : 53 secondes, activité visuelle vers 4 s, langage vers 12 s.
5. Mettre en production : la clé ne s'applique qu'au déploiement suivant.

Kaggle donne environ 30 h de GPU par semaine (deux T4 de 16 Go), remises à zéro le samedi. Le Cockpit affiche ce qu'il reste et ne lance rien sous 45 minutes. Conditions relevées le 25 décembre 2026 : usage personnel et non commercial, pas de détournement des ressources. Rien n'y est dit d'un lancement depuis une application personnelle.

**Secours payant** : Modal, plus rapide, avec une carte bancaire et 30 $ offerts par mois. `outils/cerveau/activer-modal.sh`. Kaggle est prioritaire si les deux sont branchés.

## Versions figées

`transformers` est bloqué en 4.57.6. Après la 5.0, il rend la dernière couche de V-JEPA 2 (la partie qui regarde l'image) avant sa mise à l'échelle, sans aucune erreur, et TRIBE v2 l'utilise. Comparaison faite avec les mêmes entrées : 4.53, 4.57.6 et 5.0.0 identiques, 5.4.0 et suivantes différentes. Meta a publié le modèle avant la 5.4.0. Ne pas mettre à jour sans refaire cette comparaison.

## Pourquoi pas un autre modèle que Llama

TRIBE v2 ne lit pas une réponse de Llama : il lit ses calculs internes, à trois profondeurs précises, et il a été entraîné sur ceux de Llama 3.2-3B. Gemini, Claude ou un autre Llama ne donnent pas ces valeurs, et elles n'auraient aucun sens pour lui. Llama 3.2-3B est gratuit ; `analyser.py` prend une copie publique dont chaque fichier est comparé à l'original de Meta, donc sans demande d'accès. Sa licence (Llama 3.2) s'applique.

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
- [x] Un compte ne peut lancer un calcul que sur ses propres vidéos, et la clé Kaggle ne sort pas du serveur. `tests/cerveau/automatique.test.js`
- [x] Les messages envoyés à Kaggle sont ceux de leur client officiel ; quota épuisé, clé refusée et calcul interrompu sont signalés. `tests/cerveau/automatique.test.js`
- [x] Dépôt, calcul, page fermée, rapport, échec, relance, doublon. Vérifié à l'écran avec un faux compte et un faux Kaggle qui exécute le vrai script.
- [x] Une copie de Llama modifiée est refusée. `tests/cerveau/automatique.test.js`
- [x] Vrai modèle chez Kaggle, le 25 décembre 2026, sur la vidéo de démonstration de Meta (52 s) : 53 secondes de prédictions en 31 min, vision à l'arrière vers 4 s, son et langage sur le côté vers 12 s, comme dans la figure de leur carnet. Compter 15 s de calcul par demi-seconde de vidéo, plus 5 min.
- [ ] Une vidéo en français, lancée depuis le Cockpit en ligne.

## Reconstruire

- Maillage : `python3 -I outils/cerveau/construire_maillage.py <dossier des sources>`
- Carnet, après toute modification de `analyser.py` : `python3 -I outils/cerveau/construire_carnet.py`
