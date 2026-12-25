"""Construit public/cerveau/fsaverage5.{bin,json} : la surface sur laquelle TRIBE v2 rend ses prédictions.

Usage : python3 -I outils/cerveau/construire_maillage.py <dossier_sources>
Sources (vérifiées par empreinte) :
  - surface et sillons fsaverage5 : FreeSurfer, distribués par nilearn (nilearn/datasets/data/fsaverage5) ;
  - régions : Schaefer 2018, 400 parcelles, 17 réseaux de Kong 2022, sur fsaverage5 (CBIG, licence MIT).
Ordre des points identique à celui du modèle : 10 242 à gauche, puis 10 242 à droite.
Bibliothèque standard uniquement.
"""
import base64
import gzip
import hashlib
import json
import struct
import sys
import xml.etree.ElementTree as ET
import zlib
from array import array
from pathlib import Path

N = 10242
SHA256 = {
    "pial_left.gii.gz": "1e76fe43ac194c15fd272643f7ae7995621e2a496b3102b2d6175f0f8e6d7fc8",
    "pial_right.gii.gz": "fdfae008bc10acf7cba82737ea5db9a7298948c41884a2d3330a785783a60a91",
    "sulc_left.gii.gz": "bd0f87e0cba153e9d5c5281edc7267f631b1967e5883d4027924766c8430eb62",
    "sulc_right.gii.gz": "97afe76225903205a16b88f88cd796945f2a27011328e98decaa9128ff063afb",
    "lh.annot": "0742478bcaddc763ae01ab05890cb1da9af886dc0fbc9938ddee0c18035eb9ac",
    "rh.annot": "f41e29769c4f5b460c1e7a9b393b7304a2d3ad972d096f4ee6809162c45006a8",
}
CODES = {"NIFTI_TYPE_FLOAT32": "f", "NIFTI_TYPE_INT32": "i"}


def lire(dossier, nom):
    data = (dossier / nom).read_bytes()
    if hashlib.sha256(data).hexdigest() != SHA256[nom]:
        raise SystemExit(f"{nom} : empreinte différente de celle attendue, fichier refusé.")
    return data


def gifti(data):
    """Tableaux d'un fichier GIFTI (.gii.gz)."""
    out = []
    for da in ET.fromstring(gzip.decompress(data)).iter("DataArray"):
        a = array(CODES[da.get("DataType")])
        brut = base64.b64decode(da.find("Data").text)
        a.frombytes(zlib.decompress(brut) if da.get("Encoding") == "GZipBase64Binary" else brut)
        if (da.get("Endian") == "LittleEndian") != (sys.byteorder == "little"):
            a.byteswap()
        out.append(a)
    return out


def annot(data):
    """Étiquette de chaque point d'un fichier .annot FreeSurfer : (indices, noms)."""
    pos = 0

    def entier():
        nonlocal pos
        pos += 4
        return struct.unpack_from(">i", data, pos - 4)[0]

    def texte():
        nonlocal pos
        n = entier()
        pos += n
        return data[pos - n:pos].split(b"\0")[0].decode()

    n = entier()
    codes = [0] * n
    for _ in range(n):
        v = entier()
        codes[v] = entier()
    assert entier() == 1, "table de couleurs absente"
    assert entier() == -2, "version de table inattendue"
    entier()
    texte()
    noms, par_code = {}, {}
    for _ in range(entier()):
        i, nom = entier(), texte()
        r, g, b, _a = entier(), entier(), entier(), entier()
        noms[i], par_code[r + g * 256 + b * 65536] = nom, i
    return [par_code.get(c, 0) for c in codes], noms


def main(dossier):
    pos, faces, sulc, regions, noms = array("f"), array("H"), array("f"), array("H"), ["—"]
    for cote, hemi in (("left", "lh"), ("right", "rh")):
        xyz, tri = gifti(lire(dossier, f"pial_{cote}.gii.gz"))
        s = gifti(lire(dossier, f"sulc_{cote}.gii.gz"))[0]
        etiquettes, table = annot(lire(dossier, f"{hemi}.annot"))
        assert len(xyz) == N * 3 and len(s) == N and len(etiquettes) == N and max(tri) == N - 1
        pos.extend(xyz)
        faces.extend(array("H", tri))
        sulc.extend(s)
        # 0 = paroi médiane (pas de cortex), puis une entrée par parcelle, gauche puis droite.
        base = {}
        for i, nom in sorted(table.items()):
            if nom == "Background":
                base[i] = 0
            else:
                base[i] = len(noms)
                noms.append(nom.replace("17networks_", ""))
        regions.extend(base[e] for e in etiquettes)

    reseau = lambda r: noms[r].split("_")[1] if r else ""
    moyenne = lambda test, axe: (lambda v: sum(v) / len(v))([pos[i * 3 + axe] for i in range(2 * N) if test(i)])
    # Contrôle anatomique : si l'atlas et la surface étaient décalés, ces lignes échoueraient.
    assert moyenne(lambda i: reseau(regions[i]).startswith("Vis"), 1) < -60, "la vision devrait être à l'arrière"
    assert moyenne(lambda i: reseau(regions[i]) == "Aud" and i < N, 0) < -45, "l'audition gauche devrait être à gauche"
    assert moyenne(lambda i: reseau(regions[i]) == "Aud" and i >= N, 0) > 45, "l'audition droite devrait être à droite"

    maxi = max(abs(v) for v in pos)
    lo, hi = min(sulc), max(sulc)
    blocs = [
        ("positions", array("h", [round(v / maxi * 32767) for v in pos])),
        ("faces", faces),
        ("regions", regions),
        ("sillons", array("B", [round((v - lo) / (hi - lo) * 255) for v in sulc])),
    ]
    sortie, plan = b"", {}
    for nom, a in blocs:
        if sys.byteorder != "little":
            a.byteswap()
        plan[nom] = {"debut": len(sortie), "nombre": len(a), "type": {"h": "int16", "H": "uint16", "B": "uint8"}[a.typecode]}
        sortie += a.tobytes()
    cible = Path(__file__).resolve().parents[2] / "public" / "cerveau"
    cible.mkdir(parents=True, exist_ok=True)
    (cible / "fsaverage5.bin").write_bytes(sortie)
    meta = {
        "maillage": "fsaverage5", "points_par_hemisphere": N, "ordre": ["gauche", "droite"], "echelle_mm": round(maxi, 4),
        "sha256": hashlib.sha256(sortie).hexdigest(), "blocs": plan, "regions": noms,
        "sources": {"surface": "FreeSurfer fsaverage5, distribuée par nilearn", "regions": "Schaefer 2018 (400), réseaux Kong 2022, CBIG, licence MIT"},
    }
    (cible / "fsaverage5.json").write_text(json.dumps(meta, ensure_ascii=False, separators=(",", ":")))
    print(f"{len(sortie)} octets, {len(noms) - 1} régions ; réseaux : {sorted({reseau(i) for i in range(1, len(noms))})}")
    vides = sum(1 for r in regions if r == 0)
    print(f"points hors cortex : {vides}")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
