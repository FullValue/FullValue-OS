// Lecture du fichier produit par outils/cerveau/analyser.py (prédictions brutes de TRIBE v2) et du maillage du cerveau.
// Tout ce qui ne vient pas du modèle publié par Meta, ou qui ne correspond pas à la vidéo, est refusé.
export const FORMAT = 'cockpit-cerveau/1'
export const MODELE = 'facebook/tribev2'
export const POINTS = 20484 // fsaverage5 : 10 242 à gauche, puis 10 242 à droite
const TYPES = { int16: Int16Array, uint16: Uint16Array, uint8: Uint8Array }

async function decompresser(bytes) {
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes
  const flux = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Uint8Array(await new Response(flux).arrayBuffer())
}

function depuisBase64(texte) {
  const brut = atob(texte)
  const out = new Uint8Array(brut.length)
  for (let i = 0; i < brut.length; i++) out[i] = brut.charCodeAt(i)
  return out
}

export async function lireResultat(buffer) {
  let d
  try { d = JSON.parse(new TextDecoder().decode(await decompresser(new Uint8Array(buffer)))) } catch { throw new Error('Fichier illisible : dépose le fichier « .cerveau.gz » produit par le carnet.') }
  if (d?.format !== FORMAT) throw new Error('Ce fichier ne vient pas du carnet d’analyse du Cockpit.')
  if (d.modele?.nom !== MODELE) throw new Error('Ces prédictions ne viennent pas du modèle TRIBE v2 de Meta.')
  const p = d.predictions || {}
  if (p.maillage !== 'fsaverage5' || p.points !== POINTS || p.type !== 'int16' || p.ordre?.join() !== 'gauche,droite') throw new Error('Prédictions dans un format inattendu.')
  const octets = depuisBase64(p.donnees || '')
  if (!(p.secondes >= 2) || octets.length !== p.secondes * POINTS * 2 || d.temps?.length !== p.secondes || !(p.echelle > 0)) throw new Error('Fichier incomplet : relance le carnet.')
  if (d.temps.some((t, i) => !Number.isFinite(t) || (i > 0 && t <= d.temps[i - 1]))) throw new Error('Les instants du fichier sont incohérents.')
  const { temps, mots, video, modele, reglages, cree_le } = d
  if (!video?.sha256 || !(video.duree > 0) || !reglages?.modalites?.length) throw new Error('Fichier incomplet : relance le carnet.')
  return { meta: { video, modele, reglages, cree_le, alertes: d.alertes || [] }, temps, mots: mots || [], secondes: p.secondes, echelle: p.echelle, valeurs: new Int16Array(octets.buffer) }
}

export async function empreinte(buffer) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', buffer))].map(b => b.toString(16).padStart(2, '0')).join('')
}

export function decoderMaillage(meta, buffer) {
  const bloc = nom => {
    const { debut, nombre, type } = meta.blocs[nom]
    const T = TYPES[type]
    return new T(buffer.slice(debut, debut + nombre * T.BYTES_PER_ELEMENT))
  }
  const m = { positions: bloc('positions'), faces: bloc('faces'), regions: bloc('regions'), sillons: bloc('sillons'), noms: meta.regions, echelle: meta.echelle_mm }
  if (m.regions.length !== POINTS || m.positions.length !== POINTS * 3) throw new Error('Maillage du cerveau incomplet.')
  return m
}

let enCours = null
export function chargerMaillage() {
  enCours ||= (async () => {
    const [meta, buffer] = await Promise.all(['json', 'bin'].map(async ext => {
      const r = await fetch(`/cerveau/fsaverage5.${ext}`)
      if (!r.ok) throw new Error('Le modèle 3D du cerveau n’a pas pu être chargé.')
      return ext === 'json' ? r.json() : r.arrayBuffer()
    }))
    return decoderMaillage(meta, buffer)
  })().catch(err => { enCours = null; throw err })
  return enCours
}
