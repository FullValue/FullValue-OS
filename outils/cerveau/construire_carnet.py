"""Construit le carnet Colab proposé dans le Studio, à partir de analyser.py (un test vérifie qu'ils sont identiques).

Usage : python3 -I outils/cerveau/construire_carnet.py
"""
import json
import re
from pathlib import Path

ICI = Path(__file__).resolve().parent
SCRIPT = (ICI / "analyser.py").read_text()
CODE = re.search(r'^CODE = "(\w+)"', SCRIPT, re.M).group(1)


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
    ("code", f'!uv pip install -q "tribev2 @ git+https://github.com/facebookresearch/tribev2.git@{CODE}"'),
    ("markdown", """
## 2. Donner accès aux paroles (une seule fois)
Pour comprendre les paroles, le modèle utilise **Llama 3.2-3B**, dont l'accès se demande :
1. sur [la page du modèle](https://huggingface.co/meta-llama/Llama-3.2-3B), connecte-toi et demande l'accès ;
2. crée un jeton de **lecture** dans [tes réglages Hugging Face](https://huggingface.co/settings/tokens) ;
3. dans Colab, ouvre l'icône **clé** à gauche et ajoute un secret nommé `HF_TOKEN`.

Pas encore d'accès ? Décoche `AVEC_PAROLES` à l'étape 4 : l'image et le son seront analysés, sans le langage.
"""),
    ("markdown", "## 3. Préparer le script du Cockpit"),
    ("code", "%%writefile analyser.py\n" + SCRIPT),
    ("markdown", "## 4. Analyser\nChoisis ta vidéo (3 minutes maximum). Le premier passage télécharge les modèles, compte plus longtemps."),
    ("code", """
LANGUE = "fr"  #@param ["fr", "en", "es", "nl", "zh"]
AVEC_PAROLES = True  #@param {type:"boolean"}

import os, subprocess, sys
from pathlib import Path
from google.colab import files, userdata

if AVEC_PAROLES:
    try:
        os.environ["HF_TOKEN"] = userdata.get("HF_TOKEN")
    except Exception:
        raise SystemExit("Secret HF_TOKEN introuvable : fais l'étape 2, ou décoche AVEC_PAROLES.")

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


if __name__ == "__main__":
    cible = ICI.parents[1] / "public" / "cerveau" / "TRIBE_v2_vers_Cockpit.ipynb"
    cible.write_text(json.dumps(carnet(), ensure_ascii=False, indent=1) + "\n")
    print(cible.name, len(CELLULES), "cellules")
