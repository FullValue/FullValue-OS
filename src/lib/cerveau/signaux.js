// Des prédictions brutes aux courbes affichées. Calcul pur, le même dans l'app et pour les agents (serveur MCP).
//   1. courbe d'un signal = moyenne des points du cortex de ses réseaux, seconde par seconde ;
//   2. niveau 0-100 = place de cette seconde entre le plus bas et le plus haut de la MÊME vidéo, après lissage sur 3 s ;
//   3. passage creux = au moins 2 s où 3 signaux (ou tous, s'il y en a moins) sont ensemble dans leur quart le plus bas.
// Rien ici ne prédit des vues, une rétention ou des ventes.
import { SIGNAUX, reseauDe } from './regions.js'
import { POINTS } from './format.js'

export const MIN_COMPARAISON = 8 // en dessous, se comparer à ses propres vidéos n'a pas de sens
const SEUIL_BAS = 25
const SEUIL_HAUT = 75
const arrondi = (v, n = 4) => Number(v.toFixed(n))
const moyenne = l => l.reduce((a, b) => a + b, 0) / l.length

// Signaux que l'analyse peut vraiment porter : pas de langage sans paroles, pas de son sans piste audio.
export function signauxDisponibles(modalites = []) {
  return Object.keys(SIGNAUX).filter(id => !SIGNAUX[id].modalite || modalites.includes(SIGNAUX[id].modalite))
}

export function extraireCourbes({ valeurs, echelle, secondes, meta }, maillage) {
  const ids = signauxDisponibles(meta.reglages?.modalites)
  const points = Object.fromEntries(ids.map(id => [id, []]))
  const signalDe = maillage.noms.map(n => ids.find(id => SIGNAUX[id].reseaux.includes(reseauDe(n))))
  maillage.regions.forEach((r, i) => { if (signalDe[r]) points[signalDe[r]].push(i) })
  const courbes = {}
  for (const id of ids) {
    courbes[id] = Array.from({ length: secondes }, (_, t) => {
      let s = 0
      for (const i of points[id]) s += valeurs[t * POINTS + i]
      return arrondi((s / points[id].length) * echelle)
    })
  }
  // Écart-type de toute la prédiction : sert à reconnaître une courbe plate.
  let somme = 0
  let carre = 0
  for (const v of valeurs) { somme += v; carre += v * v }
  const ecart = Math.sqrt(carre / valeurs.length - (somme / valeurs.length) ** 2) * echelle
  return { courbes, ecart: arrondi(ecart) }
}

export function lisser(courbe) {
  return courbe.map((_, i) => moyenne(courbe.slice(Math.max(0, i - 1), i + 2)))
}

// Niveaux 0-100 dans la vidéo, ou null si la courbe est trop plate pour distinguer un haut d'un bas.
export function niveaux(courbe, ecart) {
  const l = lisser(courbe)
  const bas = Math.min(...l)
  const haut = Math.max(...l)
  if (!(haut - bas > ecart * 0.1)) return null
  return l.map(v => Math.round(((v - bas) / (haut - bas)) * 100))
}

export const mot = n => (n < 33 ? 'faible' : n < 67 ? 'moyenne' : 'forte')

function plages(test, n, min = 2) {
  const out = []
  for (let i = 0; i < n; i++) {
    if (!test(i)) continue
    const debut = i
    while (i + 1 < n && test(i + 1)) i++
    if (i - debut + 1 >= min) out.push([debut, i])
  }
  return out
}

export function parolesEntre(mots, debut, fin) {
  return (mots || []).filter(([d]) => d >= debut && d < fin).map(([, , t]) => t).join(' ').trim()
}

function moments(rapport, garde, tri) {
  const parSignal = Object.entries(rapport.courbes).map(([id, c]) => [id, niveaux(c, rapport.ecart)]).filter(([, n]) => n)
  if (!parSignal.length) return []
  const mini = Math.min(3, parSignal.length)
  const { temps } = rapport
  const total = i => moyenne(parSignal.map(([, n]) => n[i]))
  return plages(i => parSignal.filter(([, n]) => garde(n[i])).length >= mini, temps.length).map(([a, b]) => {
    const fin = b + 1 < temps.length ? temps[b + 1] : Math.min(rapport.duree || Infinity, temps[b] + 1)
    const niveau = Math.round(moyenne(Array.from({ length: b - a + 1 }, (_, k) => total(a + k))))
    return { debut: temps[a], fin, niveau, signaux: parSignal.filter(([, n]) => garde(moyenne(n.slice(a, b + 1)))).map(([id]) => id), paroles: parolesEntre(rapport.mots, temps[a], fin) }
  }).sort(tri).slice(0, 5)
}
export const passagesCreux = r => moments(r, n => n <= SEUIL_BAS, (a, b) => a.niveau - b.niveau)
export const momentsForts = r => moments(r, n => n >= SEUIL_HAUT, (a, b) => b.niveau - a.niveau)

const comparable = (a, b) => a.modele?.revision === b.modele?.revision && [...(a.reglages?.modalites || [])].sort().join() === [...(b.reglages?.modalites || [])].sort().join()

// Place de la vidéo parmi les tiennes (0-100, par signal), sur le niveau moyen prédit. Null tant qu'il y en a trop peu.
export function placeParmi(rapport, tous) {
  const autres = tous.filter(r => r.id !== rapport.id && comparable(r, rapport))
  if (autres.length + 1 < MIN_COMPARAISON) return { total: autres.length + 1, signaux: null }
  const signaux = Object.fromEntries(Object.keys(rapport.courbes).map(id => {
    const moi = moyenne(rapport.courbes[id])
    return [id, Math.round((autres.filter(r => moyenne(r.courbes[id]) < moi).length / autres.length) * 100)]
  }))
  return { total: autres.length + 1, signaux }
}

function rangs(l) {
  const ordre = l.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0])
  const out = []
  for (let i = 0; i < ordre.length; i++) {
    let j = i
    while (j + 1 < ordre.length && ordre[j + 1][0] === ordre[i][0]) j++
    for (let k = i; k <= j; k++) out[ordre[k][1]] = (i + j) / 2
    i = j
  }
  return out
}

export function correlation(x, y) {
  const [a, b] = [rangs(x), rangs(y)]
  const [ma, mb] = [moyenne(a), moyenne(b)]
  const cov = a.reduce((s, v, i) => s + (v - ma) * (b[i] - mb), 0)
  const n = Math.sqrt(a.reduce((s, v) => s + (v - ma) ** 2, 0) * b.reduce((s, v) => s + (v - mb) ** 2, 0))
  return n ? arrondi(cov / n, 2) : null
}

// Le modèle dit-il quelque chose de tes vrais résultats ? Corrélation de rang avec la rétention que tu as relevée.
export function verification(tous) {
  const avec = tous.filter(r => Number.isFinite(r.resultats?.retention) && comparable(r, tous[0]))
  if (avec.length < MIN_COMPARAISON) return { total: avec.length, signaux: null }
  const ids = Object.keys(avec[0].courbes)
  return { total: avec.length, signaux: Object.fromEntries(ids.map(id => [id, correlation(avec.map(r => moyenne(r.courbes[id])), avec.map(r => r.resultats.retention))])) }
}

// Compare deux versions sur les valeurs prédites, pas sur les niveaux 0-100 (chacun est propre à sa vidéo).
export function comparer(a, b) {
  if (!comparable(a, b)) return null
  return Object.keys(a.courbes).filter(id => b.courbes[id]).map(id => {
    const debut = r => moyenne(r.courbes[id].filter((_, i) => r.temps[i] < 3))
    const unite = (a.ecart + b.ecart) / 2 || 1
    return { signal: id, ensemble: arrondi((moyenne(b.courbes[id]) - moyenne(a.courbes[id])) / unite, 2), accroche: arrondi((debut(b) - debut(a)) / unite, 2) }
  })
}

// Bornes de couleur du cerveau : percentiles 1 et 99 de toute la vidéo, comme dans le code de Meta (robust_normalize).
export function bornes(valeurs) {
  const h = new Uint32Array(65536)
  for (const v of valeurs) h[v + 32768]++
  const place = p => { let n = 0; for (let i = 0; i < 65536; i++) { n += h[i]; if (n >= p * valeurs.length) return i - 32768 } return 32767 }
  return [place(0.01), place(0.99)]
}

export function creerRapport(resultat, maillage) {
  const { meta, temps, mots } = resultat
  return { ...extraireCourbes(resultat, maillage), temps, mots, duree: meta.video.duree, modele: meta.modele, reglages: meta.reglages, calculeLe: meta.cree_le, alertes: meta.alertes, conseils: [], resultats: {} }
}
