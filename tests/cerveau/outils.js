// Fichiers d'essai au format du carnet. Valeurs fabriquées pour vérifier les calculs : ce ne sont pas des prédictions de TRIBE v2.
import { readFileSync } from 'node:fs'
import { Buffer } from 'node:buffer'
import { gzipSync } from 'node:zlib'
import { decoderMaillage, POINTS } from '../../src/lib/cerveau/format.js'
import { reseauDe } from '../../src/lib/cerveau/regions.js'

const lire = f => readFileSync(new URL(`../../public/cerveau/${f}`, import.meta.url))
export const metaMaillage = JSON.parse(lire('fsaverage5.json'))
export const binMaillage = lire('fsaverage5.bin')
export const maillage = decoderMaillage(metaMaillage, binMaillage.buffer.slice(binMaillage.byteOffset, binMaillage.byteOffset + binMaillage.length))

// valeur(reseau, seconde, point) → activité, en unités du modèle
export function fichier({ secondes = 12, valeur = () => 0, echelle = 0.001, ...plus } = {}) {
  const v = new Int16Array(secondes * POINTS)
  for (let t = 0; t < secondes; t++) for (let i = 0; i < POINTS; i++) v[t * POINTS + i] = Math.round(valeur(reseauDe(maillage.noms[maillage.regions[i]]), t, i) / echelle)
  return {
    format: 'cockpit-cerveau/1', cree_le: '2026-12-25T10:00:00+00:00',
    modele: { nom: 'facebook/tribev2', revision: 'r1', sujet: 'moyen' }, video: { nom: 'essai.mp4', sha256: 'abc', duree: secondes },
    reglages: { langue: 'fr', pas_s: 1, decalage_s: 5, modalites: ['image', 'son', 'texte'] },
    mots: [[0.2, 0.3, 'Bonjour'], [5.1, 0.3, 'moment'], [5.6, 0.3, 'creux']], temps: Array.from({ length: secondes }, (_, t) => t),
    predictions: { maillage: 'fsaverage5', ordre: ['gauche', 'droite'], points: POINTS, secondes, type: 'int16', echelle, donnees: Buffer.from(v.buffer).toString('base64') },
    ...plus,
  }
}
export const octets = (d, gz = true) => { const b = Buffer.from(JSON.stringify(d)); const o = gz ? gzipSync(b) : b; return o.buffer.slice(o.byteOffset, o.byteOffset + o.length) }
