// Calcul gratuit chez Kaggle : un notebook privé par vidéo, sur leur GPU, supprimé dès que le résultat est reçu
// (gardé en cas d'échec : son journal explique l'erreur).
// Mêmes messages que leur client officiel (kagglesdk 0.1.40). Le jeton KAGGLE_API_TOKEN reste côté serveur.
import { randomBytes } from 'node:crypto'
import { SCRIPT_KAGGLE } from './scriptKaggle.js'

const API = 'https://api.kaggle.com/v1'
const DUREE_MAX_S = 2 * 3600 - 300 // les adresses signées expirent après 2 h
export const RESERVE_H = 0.75 // en dessous, une vidéo risque de ne pas aller au bout
const slugDe = id => `cockpit-cerveau-${id}`
const erreur = (message, status = 502) => Object.assign(new Error(message), { status })

export function clientKaggle(jeton, fetcher = (...a) => fetch(...a)) {
  let compte = null
  async function appeler(service, methode, corps) {
    let res
    try {
      res = await fetcher(`${API}/${service}/${methode}`, { method: 'POST', headers: { Authorization: `Bearer ${jeton}`, 'Content-Type': 'application/json' }, body: JSON.stringify(corps), signal: AbortSignal.timeout(40000) })
    } catch { throw erreur('Kaggle ne répond pas.') }
    const body = await res.json().catch(() => ({}))
    if (res.status === 401) throw erreur('Kaggle refuse la clé API : recrée-la dans tes réglages Kaggle, puis relance activer.sh.')
    if (!res.ok) throw erreur(`Kaggle : ${String(body.message || body.error?.message || `erreur ${res.status}`).slice(0, 250)}`, res.status === 404 ? 404 : 502)
    return body
  }
  const noyau = (methode, corps) => appeler('kernels.KernelsApiService', methode, corps)
  const secondes = d => Number(String(d ?? '').replace(/s$/, '')) || 0

  async function nom() {
    if (!compte) {
      const r = await appeler('security.OAuthService', 'IntrospectToken', { token: jeton })
      if (!r.active || !r.username) throw erreur('Cette clé Kaggle n’est plus active.')
      compte = r.username
    }
    return compte
  }

  return {
    nom,
    // Heures de GPU restantes cette semaine. Null si Kaggle ne le dit pas : on n'invente pas de chiffre.
    async quota() {
      const { gpuQuota: g, quotaRefreshTime } = await noyau('GetAcceleratorQuotaStatistics', {})
      const total = secondes(g?.totalTimeAllowed)
      if (!total) return null
      return { reste: Math.max(0, Math.round((total - secondes(g.timeUsed)) / 360) / 10), total: Math.round(total / 360) / 10, retour: quotaRefreshTime || null }
    },
    async lancer(id, demande) {
      const text = SCRIPT_KAGGLE.replace('__DEMANDE__', Buffer.from(JSON.stringify(demande)).toString('base64'))
      const r = await noyau('SaveKernel', {
        slug: `${await nom()}/${slugDe(id)}`, newTitle: slugDe(id).replaceAll('-', ' '), text, language: 'python', kernelType: 'script',
        isPrivate: true, enableGpu: true, enableInternet: true, sessionTimeoutSeconds: DUREE_MAX_S, machineShape: 'NvidiaTeslaT4',
      })
      if (r.error) throw erreur(/session count|maximum/i.test(r.error) ? 'Kaggle calcule déjà le maximum de vidéos à la fois : réessaie dans quelques minutes.' : `Kaggle : ${String(r.error).slice(0, 250)}`)
      return r
    },
    async statut(id) {
      let r
      try { r = await noyau('GetKernelSessionStatus', { userName: await nom(), kernelSlug: slugDe(id) }) } catch (e) { if (e.status === 404) return { statut: 'INTROUVABLE', message: null }; throw e }
      return { statut: String(r.status || 'QUEUED').toUpperCase(), message: r.failureMessage || null } // une valeur absente vaut QUEUED (0) dans leur format
    },
    // Fichiers produits et journal, pour l'essai hors du Cockpit (outils/cerveau/essai.mjs).
    async sortie(id) { return noyau('ListKernelSessionOutput', { userName: await nom(), kernelSlug: slugDe(id) }) },
    async supprimer(id) { await noyau('DeleteKernel', { userName: await nom(), kernelSlug: slugDe(id) }) },
  }
}

export const nouvelId = () => randomBytes(6).toString('hex')

// Croise le suivi écrit par le calcul et le statut donné par Kaggle, pour ne jamais attendre un calcul mort.
export function conclure(suivi, kaggle) {
  if (suivi?.etat === 'termine' || suivi?.etat === 'echec') return suivi
  if (kaggle?.statut === 'INTROUVABLE') return { etat: 'en_cours', etape: suivi?.etape || null, introuvable: true }
  if (!kaggle) return { etat: 'en_cours', etape: suivi?.etape || null }
  if (['ERROR', 'CANCEL_REQUESTED', 'CANCEL_ACKNOWLEDGED'].includes(kaggle.statut)) {
    const detail = kaggle.message ? ` ${String(kaggle.message).slice(0, 200)}` : ''
    return { etat: 'echec', message: suivi ? `Kaggle a interrompu le calcul.${detail}` : `Kaggle n’a pas pu démarrer le calcul.${detail} Vérifie que ton numéro de téléphone est validé dans tes réglages Kaggle.` }
  }
  if (kaggle.statut === 'COMPLETE') return { etat: 'echec', message: 'Le calcul s’est terminé sans rendre de résultat.' }
  return { etat: 'en_cours', etape: suivi?.etape || (kaggle.statut === 'RUNNING' ? 'Démarrage chez Kaggle' : 'En attente d’un GPU chez Kaggle') }
}
