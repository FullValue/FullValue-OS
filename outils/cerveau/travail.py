"""Une demande du Cockpit : télécharger la vidéo, lancer l'analyse, déposer le résultat. Bibliothèque standard uniquement.

Les adresses sont signées par le Cockpit et expirent : ce service n'a accès ni au compte, ni au reste du stockage.
"""
import gzip
import json
import re
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

TAILLE_MAX = 300 * 1024 * 1024


def telecharger(url, cible):
    with urllib.request.urlopen(url, timeout=60) as r, open(cible, "wb") as f:
        total = 0
        while bloc := r.read(1 << 20):
            total += len(bloc)
            if total > TAILLE_MAX:
                raise ValueError("Vidéo trop lourde : 300 Mo maximum.")
            f.write(bloc)


def deposer(url, data, genre="application/gzip"):
    entetes = {"Content-Type": genre, "x-upsert": "true", "Cache-Control": "no-cache"}
    req = urllib.request.Request(url, data=data, method="PUT", headers=entetes)
    with urllib.request.urlopen(req, timeout=120) as r:
        r.read()


class Suivi:
    """Écrit l'avancement dans un petit fichier que le Cockpit relit. Une coupure du suivi n'arrête pas le calcul."""

    def __init__(self, url):
        self.url = url

    def ecrire(self, etat, **plus):
        print(etat, plus, flush=True)
        if not self.url:
            return
        for essai in range(3 if etat != "en_cours" else 1):
            try:
                return deposer(self.url, json.dumps({"etat": etat, **plus}, ensure_ascii=False).encode(), "application/json")
            except OSError as e:
                print("suivi indisponible :", e, flush=True)
                time.sleep(2 * essai)

    def etape(self, message):
        self.ecrire("en_cours", etape=message)


def nom_sur(nom):
    nom = re.sub(r"[^\w .()-]", "_", Path(str(nom or "video.mp4")).name)[-120:]
    return nom if Path(nom).suffix.lower() in {".mp4", ".mov", ".webm", ".mkv", ".avi"} else f"{Path(nom).stem or 'video'}.mp4"


def traiter(demande, analyser, etape=lambda message: None):
    """demande : {video, depot, nom, langue}. langue vide = image et son seulement."""
    debut = time.monotonic()
    langue = demande.get("langue") or None
    with tempfile.TemporaryDirectory(prefix="demande-") as d:
        etape("Réception de la vidéo")
        video = Path(d) / nom_sur(demande.get("nom"))
        telecharger(demande["video"], video)
        resultat = analyser(video, langue or "fr", langue is not None, etape)
        etape("Envoi du résultat")
        paquet = gzip.compress(json.dumps(resultat, ensure_ascii=False).encode(), 6)
        if demande.get("depot"):
            deposer(demande["depot"], paquet)
        else:  # essai sans le Cockpit : le résultat reste dans le dossier de sortie
            Path(demande["sortie"]).write_bytes(paquet)
    return {"secondes_gpu": round(time.monotonic() - debut), "alertes": resultat.get("alertes", [])}


def main(fichier):
    import analyser

    demande = json.loads(Path(fichier).read_text())
    suivi = Suivi(demande.get("suivi"))
    try:
        suivi.ecrire("termine", **traiter(demande, analyser.analyser, suivi.etape))
    except (Exception, SystemExit) as e:
        suivi.ecrire("echec", message=str(e)[:300] or type(e).__name__)
        raise


if __name__ == "__main__":
    main(sys.argv[1])
