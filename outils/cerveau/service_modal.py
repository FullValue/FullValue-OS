"""Secours de Kaggle : le même calcul sur Modal, plus rapide mais avec une carte bancaire.

Mise en route : outils/cerveau/activer-modal.sh. Le Cockpit l'appelle par api/cerveau.js, avec un secret partagé.
"""
from pathlib import Path

import modal

ICI = Path(__file__).resolve().parent
NOM = "cockpit-cerveau"
GPU = "L4"  # 24 Go : assez pour garder Llama dans sa précision d'origine

app = modal.App(NOM)
modeles = modal.Volume.from_name(f"{NOM}-modeles", create_if_missing=True)  # évite de retélécharger 17 Go à chaque fois
etapes = modal.Dict.from_name(f"{NOM}-etapes", create_if_missing=True)
secret = modal.Secret.from_name(NOM, required_keys=["CERVEAU_SECRET"])

image_gpu = (
    modal.Image.debian_slim(python_version="3.12")
    .apt_install("ffmpeg", "git")
    .add_local_file(ICI / "exigences.txt", "/exigences.txt", copy=True)
    .run_commands(
        "pip install uv && uv pip install --system -r /exigences.txt",
        "uvx --python 3.12 whisperx@3.8.6 --version",
        "python -c \"from neuralset.utils import get_spacy_model as g; [g(language=l) for l in ('french', 'english', 'spanish', 'dutch', 'chinese')]\"",
    )
    .env({"HF_HOME": "/modeles/hf", "TORCH_HOME": "/modeles/torch"})
    .add_local_file(ICI / "analyser.py", "/root/analyser.py")
    .add_local_file(ICI / "travail.py", "/root/travail.py")
)
image_web = modal.Image.debian_slim(python_version="3.12").uv_pip_install("fastapi[standard]")


# Une seule machine à la fois et aucun nouvel essai automatique : une erreur ne peut pas faire grimper la facture.
REGLAGES = dict(image=image_gpu, gpu=GPU, cpu=4, memory=24576, volumes={"/modeles": modeles}, timeout=1800, scaledown_window=60, max_containers=1, retries=0)


@app.function(**REGLAGES)
def calculer(demande):
    import analyser
    import travail

    appel = modal.current_function_call_id()
    try:
        return travail.traiter(demande, analyser.analyser, lambda m: etapes.put(appel, m))
    except SystemExit as e:  # vidéo trop longue : message destiné à l'utilisateur
        raise ValueError(str(e)) from None
    finally:
        etapes.pop(appel, None)
        modeles.commit()


@app.function(image=image_web, secrets=[secret], max_containers=2)
@modal.asgi_app()
def web():
    import hmac
    import os
    import re

    from fastapi import FastAPI, HTTPException, Request

    api = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)

    def verifier(requete):
        if not hmac.compare_digest(requete.headers.get("authorization", "").encode(), f"Bearer {os.environ['CERVEAU_SECRET']}".encode()):
            raise HTTPException(401, "Accès refusé.")

    @api.post("/lancer")
    async def lancer(requete: Request):
        verifier(requete)
        d = await requete.json()
        if not all(str(d.get(k, "")).startswith("https://") for k in ("video", "depot")):
            raise HTTPException(400, "Demande incomplète.")
        appel = await calculer.spawn.aio({k: d.get(k) for k in ("video", "depot", "nom", "langue")})
        return {"appel": appel.object_id}

    @api.get("/etat")
    async def etat(requete: Request, appel: str = ""):
        verifier(requete)
        if not re.fullmatch(r"fc-\w{4,60}", appel):
            raise HTTPException(400, "Appel inconnu.")
        try:
            return {"etat": "termine", **await modal.FunctionCall.from_id(appel).get.aio(timeout=0)}
        except modal.exception.OutputExpiredError:
            return {"etat": "expire"}
        except (TimeoutError, modal.exception.TimeoutError) as e:
            if isinstance(e, modal.exception.FunctionTimeoutError):
                return {"etat": "echec", "message": "Le calcul a dépassé 30 minutes."}
            return {"etat": "en_cours", "etape": await etapes.get.aio(appel, None)}
        except Exception as e:
            return {"etat": "echec", "message": str(e)[:300] or type(e).__name__}

    return api


@app.function(**REGLAGES)
def calculer_fichier(contenu, nom, langue):
    import gzip
    import json
    import tempfile

    import analyser
    import travail

    try:
        with tempfile.TemporaryDirectory() as d:
            video = Path(d) / travail.nom_sur(nom)
            video.write_bytes(contenu)
            return gzip.compress(json.dumps(analyser.analyser(video, langue or "fr", bool(langue), print), ensure_ascii=False).encode())
    finally:
        modeles.commit()


@app.local_entrypoint()
def essai(video: str, langue: str = "fr"):
    """Vérifier le vrai modèle sans passer par le Cockpit : uvx modal run outils/cerveau/service_modal.py --video ma.mp4"""
    source = Path(video)
    sortie = source.with_name(f"{source.stem}.cerveau.gz")
    sortie.write_bytes(calculer_fichier.remote(source.read_bytes(), source.name, langue))
    print(f"✅ {sortie}")
