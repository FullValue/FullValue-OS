// Analyse automatique : la vidéo part vers le GPU, puis son résultat devient un rapport.
import { supabase } from '@/lib/supabase'
import { chargerMaillage, lireResultat } from './format'
import { lireFichier } from './fichiers'
import { creerRapport } from './signaux'

export const DUREE_MAX = 180
export const TAILLE_MAX = 300 * 1024 * 1024
export const DELAI_MAX = 150 * 60000 // le calcul s'arrête au bout de 2 h ; au-delà, l'attente ne sert plus à rien
export const LANGUES = { fr: 'Français', en: 'Anglais', es: 'Espagnol', nl: 'Néerlandais', zh: 'Chinois', '': 'Autre ou sans paroles' }

async function appeler(path = '', init = {}) {
  const { data } = await supabase.auth.getSession()
  const token = data?.session?.access_token
  const res = await fetch(`/api/cerveau${path}`, { ...init, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json' } })
  const type = res.headers.get('content-type') || ''
  if (!type.includes('json')) throw new Error('Le calcul automatique n’est disponible que sur le site en ligne.')
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || `Erreur ${res.status}`)
  return body
}

export const etatService = () => appeler().then(r => ({ actif: !!r.actif, quota: r.quota || null, lent: r.service === 'kaggle' }), () => ({ actif: false, quota: null }))
export const lancerCalcul = ({ videoPath, nom, langue }) => appeler('', { method: 'POST', body: JSON.stringify({ videoPath, nom, langue }) })
export const etatCalcul = appel => appeler(`?appel=${encodeURIComponent(appel)}`)

// Petit fichier d'avancement écrit par le calcul, à côté du résultat.
export const fichierSuivi = job => job.resultPath?.replace(/\.gz$/, '.json')

// Durée lue par le navigateur, avant tout envoi. Null si le format n'est pas lisible ici : le service tranchera.
export function dureeVideo(file) {
  return new Promise(ok => {
    const url = URL.createObjectURL(file)
    const v = document.createElement('video')
    const fin = d => { URL.revokeObjectURL(url); ok(Number.isFinite(d) ? d : null) }
    v.preload = 'metadata'
    v.onloadedmetadata = () => fin(v.duration)
    v.onerror = () => fin(null)
    v.src = url
  })
}

// Résultat déposé par le GPU → rapport. Le rapport garde l'identifiant du calcul : deux appareils ouverts n'en créent qu'un.
export async function terminer(job) {
  const resultat = await lireResultat(await lireFichier(job.resultPath))
  if (resultat.meta.video.sha256 !== job.video.sha256) throw new Error('Le résultat reçu ne correspond pas à cette vidéo.')
  const { sha256 } = resultat.meta.video
  return { ...creerRapport(resultat, await chargerMaillage()), id: job.id, title: job.title, projectId: job.projectId || null, video: { nom: job.video.nom, sha256 }, videoPath: job.videoPath, resultPath: job.resultPath }
}
