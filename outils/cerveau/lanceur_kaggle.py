"""Calcul lancé par le Cockpit dans un notebook Kaggle privé, supprimé une fois le résultat reçu.

Il installe le modèle de Meta à des versions figées dans un environnement à part, puis exécute travail.py.
"""
import base64
import json
import os
import subprocess
import sys
from pathlib import Path

DEMANDE = json.loads(base64.b64decode("__DEMANDE__"))
FICHIERS = json.loads(base64.b64decode("__FICHIERS__"))
BASE = Path("/tmp/cerveau")
BASE.mkdir(parents=True, exist_ok=True)
for nom, texte in FICHIERS.items():
    (BASE / nom).write_text(texte)
(BASE / "demande.json").write_text(json.dumps(DEMANDE))
sys.path.insert(0, str(BASE))
from travail import Suivi  # noqa: E402

suivi = Suivi(DEMANDE.get("suivi"))


def lancer(*cmd, **env):
    r = subprocess.run(cmd, env={**os.environ, **env}, cwd=BASE, stderr=subprocess.PIPE, text=True)
    print(r.stderr[-6000:], flush=True)
    if r.returncode:
        raise RuntimeError((r.stderr.strip().splitlines() or ["erreur inconnue"])[-1][:250])


try:
    if subprocess.run(["nvidia-smi"], capture_output=True).returncode:
        raise RuntimeError("Kaggle n'a pas fourni de GPU : vérifie ton quota de la semaine et ton numéro de téléphone.")
    suivi.etape("Installation du modèle")
    lancer(sys.executable, "-m", "pip", "install", "-q", "uv")
    lancer(sys.executable, "-m", "uv", "venv", "-q", "--python", "3.12", "env")
    python = str(BASE / "env/bin/python")
    lancer(sys.executable, "-m", "uv", "pip", "install", "-q", "--python", python, "-r", "exigences.txt", "uv")
except Exception as e:
    suivi.ecrire("echec", message=f"Installation impossible : {e}")
    raise
# À partir d'ici, travail.py annonce lui-même la fin ou l'échec. Son dossier passe en tête du PATH : TRIBE v2 appelle « uvx ».
lancer(python, "travail.py", "demande.json", PATH=f"{BASE}/env/bin:{os.environ['PATH']}", HF_HOME="/tmp/modeles", TORCH_HOME="/tmp/modeles/torch", MPLBACKEND="Agg")
