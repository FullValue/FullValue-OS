"""Fait tourner TRIBE v2 (Meta FAIR) sur une vidéo et produit un fichier à déposer dans le Cockpit.

    python analyser.py video.mp4 --langue fr

À lancer sur une machine avec GPU NVIDIA (Colab, Colab Enterprise sur Google Cloud…). Voir README.md.
Ce script n'interprète rien : il enregistre les prédictions du modèle telles quelles, avec de quoi vérifier
d'où elles viennent. Les regroupements par région et les courbes sont calculés dans le Cockpit.

Modèle : facebook/tribev2, licence CC BY-NC 4.0 (usage non commercial).
"""
import argparse
import base64
import datetime as dt
import gzip
import hashlib
import json
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

import numpy as np

FORMAT = "cockpit-cerveau/1"
MODELE = "facebook/tribev2"
REVISION = "f894e783020944dcd96e5568550afe2aa9743f9f"  # version des poids, figée
CODE = "af58661791a351a448a489042a28f6c37e1c14b7"  # version du code de Meta, figée
POINTS = 20484  # fsaverage5 : 10 242 à gauche, puis 10 242 à droite
DUREE_MAX = 180
LANGUES = {"fr": "french", "en": "english", "es": "spanish", "nl": "dutch", "zh": "chinese"}


def sha256(chemin):
    h = hashlib.sha256()
    with open(chemin, "rb") as f:
        while bloc := f.read(1 << 20):
            h.update(bloc)
    return h.hexdigest()


def empaqueter(preds, temps, mots, meta):
    """Prédictions du modèle → dictionnaire enregistrable. Une valeur = entier × échelle, sans écrêtage."""
    preds = np.asarray(preds, dtype=np.float32)
    if preds.ndim != 2 or preds.shape[1] != POINTS:
        raise ValueError(f"Forme inattendue {preds.shape} : TRIBE v2 doit rendre (secondes, {POINTS}).")
    if len(temps) != len(preds) or len(preds) < 2:
        raise ValueError(f"{len(temps)} instants pour {len(preds)} prédictions.")
    if not np.isfinite(preds).all():
        raise ValueError("Le modèle a rendu des valeurs invalides (NaN ou infini).")
    if any(b <= a for a, b in zip(temps, temps[1:])):
        raise ValueError("Les instants ne sont pas dans l'ordre.")
    echelle = float(np.abs(preds).max()) / 32767
    if echelle == 0:
        raise ValueError("Prédictions toutes nulles : le modèle n'a rien reçu.")
    entiers = np.round(preds / echelle).astype("<i2")
    return {
        "format": FORMAT,
        **meta,
        "mots": mots,
        "temps": [round(float(t), 3) for t in temps],
        "predictions": {
            "maillage": "fsaverage5", "ordre": ["gauche", "droite"], "points": POINTS, "secondes": len(preds),
            "type": "int16", "echelle": echelle, "donnees": base64.b64encode(entiers.tobytes()).decode(),
        },
    }


def commande_whisperx(wav, code, sortie, gpu):
    """Même commande que Meta. Leur version perd un argument hors anglais (« --align_model » sans valeur) et échoue."""
    cmd = ["uvx", "whisperx", str(wav), "--model", "large-v3", "--language", code, "--device", "cuda" if gpu else "cpu",
           "--compute_type", "float16" if gpu else "int8", "--batch_size", "16", "--output_dir", str(sortie), "--output_format", "json"]
    return cmd + (["--align_model", "WAV2VEC2_ASR_LARGE_LV60K_960H"] if code == "en" else [])


def lire_transcription(data):
    """Sortie de WhisperX → lignes attendues par TRIBE v2 (mêmes colonnes que leur code)."""
    lignes = []
    for i, seg in enumerate(data["segments"]):
        phrase = seg["text"].replace('"', "")
        for m in seg["words"]:
            if "start" in m:
                lignes.append({"text": m["word"].replace('"', ""), "start": m["start"], "duration": m["end"] - m["start"], "sequence_id": i, "sentence": phrase})
    return lignes


def brancher_langue(code):
    """Fait transcrire et découper le texte dans la bonne langue : chez Meta, l'anglais est écrit en dur."""
    import functools

    import pandas as pd
    import torch
    from tribev2 import demo_utils
    from tribev2.eventstransforms import ExtractWordsFromAudio

    def transcrire(wav, _langue):
        with tempfile.TemporaryDirectory() as d:
            env = {k: v for k, v in os.environ.items() if k != "MPLBACKEND"}
            r = subprocess.run(commande_whisperx(wav, code, d, torch.cuda.is_available()), capture_output=True, text=True, env=env)
            if r.returncode:
                raise RuntimeError(f"Transcription impossible :\n{r.stderr[-3000:]}")
            return pd.DataFrame(lire_transcription(json.loads((Path(d) / f"{Path(wav).stem}.json").read_text())))

    ExtractWordsFromAudio._get_transcript_from_audio = staticmethod(transcrire)
    demo_utils.ExtractWordsFromAudio = functools.partial(ExtractWordsFromAudio, language=LANGUES[code])


def evenements(video, texte):
    """Ce que le modèle va « voir », « entendre » et « lire »."""
    import pandas as pd
    from tribev2.demo_utils import get_audio_and_text_events

    base = pd.DataFrame([{"type": "Video", "filepath": str(video), "start": 0, "timeline": "default", "subject": "default"}])
    df = get_audio_and_text_events(base, audio_only=True)
    if texte and (df.type == "Audio").any():
        avec = get_audio_and_text_events(base, audio_only=False)
        if (avec.type == "Word").any():
            return avec
        print("Aucune parole détectée : analyse sur l'image et le son.")
    return df


def analyser(video, langue, texte):
    import torch
    from huggingface_hub import snapshot_download
    from tribev2.demo_utils import TribeModel

    gpu = torch.cuda.is_available()
    if not gpu:
        print("⚠️ Pas de GPU NVIDIA détecté : le calcul sera extrêmement lent.")
    empreinte = sha256(video)
    # Dossier neuf par vidéo : le code de Meta réutilise le son et le texte d'un ancien fichier du même nom.
    travail = Path(tempfile.mkdtemp(prefix="cerveau-"))
    copie = travail / f"{empreinte[:16]}{Path(video).suffix.lower()}"
    shutil.copy(video, copie)
    try:
        poids = Path(snapshot_download(MODELE, revision=REVISION, allow_patterns=["config.yaml", "best.ckpt"]))
        memoire = torch.cuda.get_device_properties(0).total_memory / 1e9 if gpu else 0
        leger = gpu and memoire < 20
        reglages = {"data.num_workers": 2}
        if leger:
            reglages["data.text_feature.device"] = "accelerate"  # Llama en 16 bits, sinon il ne tient pas
        if not gpu:
            for nom in ("text_feature", "audio_feature", "video_feature.image"):
                reglages[f"data.{nom}.device"] = "cpu"
        modele = TribeModel.from_pretrained(poids, cache_folder=travail / "cache", config_update=reglages)
        brancher_langue(langue)
        df = evenements(copie, texte)
        duree = float(df.loc[df.type == "Video", "stop"].max())
        if duree > DUREE_MAX:
            raise SystemExit(f"Vidéo de {duree:.0f} s : garde un extrait de {DUREE_MAX} s maximum.")
        preds, segments = modele.predict(events=df)
        # Une ligne = une seconde de vidéo. Le retard du sang (5 s) est déjà retiré par le modèle : ne pas redécaler.
        temps = [s.start for s in segments]
        garde = [i for i, t in enumerate(temps) if t < duree]
        presents = set(df.type)
        lignes = df[df.type == "Word"]
        mots = [[round(float(d), 2), round(float(l), 2), str(t)] for d, l, t in zip(lignes.start, lignes.duration, lignes.text)] if len(lignes) else []
        meta = {
            "cree_le": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
            "modele": {"nom": MODELE, "revision": REVISION, "code": CODE, "poids_sha256": sha256(poids / "best.ckpt"), "licence": "CC BY-NC 4.0", "sujet": "moyen"},
            "video": {"nom": Path(video).name, "sha256": empreinte, "duree": round(duree, 3)},
            "reglages": {
                "langue": langue if mots else None, "pas_s": float(modele.data.TR), "decalage_s": float(modele.data.neuro.offset),
                "modalites": [n for n, t in (("image", "Video"), ("son", "Audio"), ("texte", "Word")) if t in presents], "texte_16_bits": leger,
            },
        }
        return empaqueter(preds[garde], [temps[i] for i in garde], mots, meta)
    finally:
        shutil.rmtree(travail, ignore_errors=True)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("video", type=Path)
    p.add_argument("--langue", choices=sorted(LANGUES), default="fr", help="langue parlée dans la vidéo")
    p.add_argument("--sans-texte", action="store_true", help="ignorer les paroles (aucun accès à Llama 3.2 requis)")
    p.add_argument("-o", "--sortie", type=Path)
    a = p.parse_args()
    if not a.video.is_file():
        raise SystemExit(f"Fichier introuvable : {a.video}")
    resultat = analyser(a.video, a.langue, not a.sans_texte)
    sortie = a.sortie or a.video.with_name(f"{a.video.stem}.cerveau.gz")
    sortie.write_bytes(gzip.compress(json.dumps(resultat, ensure_ascii=False).encode(), 6))
    r = resultat["reglages"]
    print(f"✅ {sortie} · {resultat['predictions']['secondes']} secondes · {' + '.join(r['modalites'])}")


if __name__ == "__main__":
    main()
