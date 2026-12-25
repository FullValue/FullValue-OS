"""Construit, à partir des fichiers de ce dossier (un test vérifie qu'ils sont identiques) :
  - server/cerveau/scriptKaggle.js, le calcul que le Cockpit envoie à Kaggle ;
  - le carnet Colab de secours.

Usage : python3 -I outils/cerveau/construire_carnet.py
"""
import base64
import json
from pathlib import Path

ICI = Path(__file__).resolve().parent
SCRIPT = (ICI / "analyser.py").read_text()
EXIGENCES = (ICI / "exigences.txt").read_text()


def cellule(genre, texte):
    c = {"cell_type": genre, "metadata": {}, "source": texte.strip("\n").splitlines(keepends=True)}
    return c if genre == "markdown" else {**c, "execution_count": None, "outputs": []}


CELLULES = [
    ("markdown", """
# Analyse cérébrale → Cockpit
Ce carnet fait tourner **TRIBE v2**, le modèle publié par Meta FAIR, sur ta vidéo. Il te rend un fichier `.cerveau.gz` à déposer dans **Cockpit › Studio créatif › Cerveau**.

**Avant de commencer :** menu *Exécution › Modifier le type d'exécution* › **GPU**.

Licence du modèle : CC BY-NC 4.0, **usage non commercial**. Pas de vidéo de client ni de publicité payante.
"""),
    ("markdown", "## 1. Installer\nÀ la fin, si Colab le propose, clique sur **Redémarrer la session**, puis passe à l'étape 2."),
    ("code", "%%writefile exigences.txt\n" + EXIGENCES),
    ("code", "!uv pip install -q -r exigences.txt"),
    ("markdown", "## 2. Préparer le script du Cockpit"),
    ("code", "%%writefile analyser.py\n" + SCRIPT),
    ("markdown", "## 3. Analyser\nChoisis ta vidéo (3 minutes maximum). Le premier passage télécharge les modèles, compte plus longtemps."),
    ("code", """
LANGUE = "fr"  #@param ["fr", "en", "es", "nl", "zh"]
AVEC_PAROLES = True  #@param {type:"boolean"}

import subprocess, sys
from pathlib import Path
from google.colab import files

for nom in files.upload():
    sortie = Path(nom).stem + ".cerveau.gz"
    options = [] if AVEC_PAROLES else ["--sans-texte"]
    r = subprocess.run([sys.executable, "analyser.py", nom, "--langue", LANGUE, "-o", sortie, *options])
    if r.returncode == 0:
        files.download(sortie)
"""),
]


def carnet():
    return {
        "cells": [cellule(g, t) for g, t in CELLULES],
        "metadata": {"accelerator": "GPU", "colab": {"provenance": [], "gpuType": "T4"}, "kernelspec": {"display_name": "Python 3", "name": "python3"}, "language_info": {"name": "python"}},
        "nbformat": 4, "nbformat_minor": 0,
    }


def script_kaggle():
    fichiers = {n: (ICI / n).read_text() for n in ("analyser.py", "travail.py", "exigences.txt")}
    code = base64.b64encode(json.dumps(fichiers, ensure_ascii=False).encode()).decode()
    return (ICI / "lanceur_kaggle.py").read_text().replace("__FICHIERS__", code)


if __name__ == "__main__":
    module = ICI.parents[1] / "server" / "cerveau" / "scriptKaggle.js"
    module.parent.mkdir(exist_ok=True)
    module.write_text("// Produit par outils/cerveau/construire_carnet.py : ne pas modifier à la main.\nexport const SCRIPT_KAGGLE = " + json.dumps(script_kaggle(), ensure_ascii=False) + "\n")
    cible = ICI.parents[1] / "public" / "cerveau" / "TRIBE_v2_vers_Cockpit.ipynb"
    cible.write_text(json.dumps(carnet(), ensure_ascii=False, indent=1) + "\n")
    print(cible.name, len(CELLULES), "cellules")
