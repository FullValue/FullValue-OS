// « Voir » depuis une notification : ouvre le rapport, que le Studio soit déjà affiché ou non.
const EVENEMENT = 'cockpit:rapport-cerveau'
let attendu = null

export function demanderRapport(id) {
  attendu = id
  window.dispatchEvent(new Event(EVENEMENT))
}
export const rapportAttendu = () => attendu
export function prendreRapport() {
  const id = attendu
  attendu = null
  return id
}
export function surDemande(fn) {
  window.addEventListener(EVENEMENT, fn)
  return () => window.removeEventListener(EVENEMENT, fn)
}
