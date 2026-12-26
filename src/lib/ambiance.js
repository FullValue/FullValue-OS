// Ambiance du Cockpit : fond animé et transparence du verre. Préférences de cet appareil, comme le thème.
import { useSyncExternalStore } from 'react'

export const FOND_KEY = 'cockpit_fond'
export const VERRE_KEY = 'cockpit_verre'
export const FONDS = [
  { id: 'aucun', label: 'Aucun', hint: 'Dégradé discret et grain' },
  { id: 'soie', label: 'Soie', hint: 'Plis lents, bleu et ambre' },
  { id: 'aurore', label: 'Aurore', hint: 'Voiles verticaux, bleu et vert' },
  { id: 'braise', label: 'Braise', hint: 'Cobalt contre orange, contrasté' },
]
export const VERRES = [
  { id: 'leger', label: 'Léger' },
  { id: 'moyen', label: 'Moyen' },
  { id: 'dense', label: 'Dense' },
]
const DEFAUT = { fond: 'aucun', verre: 'moyen' }

const lire = (key, list, defaut) => {
  try {
    const v = localStorage.getItem(key)
    return list.some(x => x.id === v) ? v : defaut
  } catch { return defaut }
}

let etat = { fond: lire(FOND_KEY, FONDS, DEFAUT.fond), verre: lire(VERRE_KEY, VERRES, DEFAUT.verre) }
const abonnes = new Set()

function appliquer() {
  Object.assign(document.documentElement.dataset, { fond: etat.fond, verre: etat.verre })
}
appliquer()

export function reglerAmbiance(patch) {
  etat = { ...etat, ...patch }
  try {
    localStorage.setItem(FOND_KEY, etat.fond)
    localStorage.setItem(VERRE_KEY, etat.verre)
  } catch { /* Le choix vaut au moins pour cette session. */ }
  appliquer()
  abonnes.forEach(f => f())
}

const abonner = f => { abonnes.add(f); return () => abonnes.delete(f) }
export const useAmbiance = () => useSyncExternalStore(abonner, () => etat)
