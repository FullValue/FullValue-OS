// Analyse cérébrale automatique : confie une vidéo du Studio à un GPU, gratuit chez Kaggle (server/cerveau/kaggle.js),
// ou chez Modal en secours (outils/cerveau/service_modal.py).
//   GET  /api/cerveau                 → { actif, service, quota } (quota : heures de GPU restantes, si tu es connecté)
//   POST /api/cerveau                 { videoPath, nom, langue } → { appel, resultPath }
//   GET  /api/cerveau?appel=…         → { etat: en_cours | termine | echec | expire, etape, message }
// Le calcul reçoit des adresses signées qui expirent (lire la vidéo, écrire le suivi et le résultat), jamais un accès au compte.
import { createClient } from '@supabase/supabase-js'
import { clientKaggle, conclure, nouvelId, RESERVE_H } from '../server/cerveau/kaggle.js'

const BUCKET = 'creative-files'
const LANGUES = ['fr', 'en', 'es', 'nl', 'zh']
const DUREE_LIEN = 7200

function choisirService() {
  const jeton = (process.env.KAGGLE_API_TOKEN || '').trim()
  if (jeton) return { nom: 'kaggle', kaggle: clientKaggle(jeton) }
  const url = (process.env.CERVEAU_GPU_URL || '').trim().replace(/\/+$/, '')
  const secret = (process.env.CERVEAU_GPU_SECRET || '').trim()
  return /^https?:\/\//.test(url) && secret ? { nom: 'modal', url, secret } : null
}

// Même liste que le générateur Kie.ai : ce sont les comptes autorisés à utiliser tes services.
async function authorize(req) {
  const token = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization || '')?.[1]
  if (!token) return { status: 401, error: 'Connexion requise.' }
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const anon = process.env.VITE_SUPABASE_ANON_KEY
  if (!url || !anon) return { status: 500, error: 'Supabase non configuré sur le serveur.' }
  // Client au nom de l'utilisateur : les règles du stockage s'appliquent, il ne peut signer que ses propres fichiers.
  const db = createClient(url, anon, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } })
  const { data: { user } = {}, error } = await db.auth.getUser(token)
  if (error || !user) return { status: 401, error: 'Session invalide : reconnecte-toi.' }
  const allowed = (process.env.CERVEAU_ALLOWED_EMAILS || process.env.KIE_ALLOWED_EMAILS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
  if (!allowed.includes((user.email || '').toLowerCase())) return { status: 403, error: 'Ce compte n’est pas autorisé à lancer un calcul (CERVEAU_ALLOWED_EMAILS).' }
  return { user, fichiers: db.storage.from(BUCKET) }
}

async function modal(service, path, init = {}) {
  let res
  try {
    res = await fetch(`${service.url}${path}`, { ...init, headers: { Authorization: `Bearer ${service.secret}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(50000) })
  } catch { throw Object.assign(new Error('Le service GPU ne répond pas.'), { status: 502 }) }
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(res.status === 401 ? 'Le service GPU refuse le secret : relance activer-modal.sh.' : body.detail || `Erreur du service GPU (${res.status}).`), { status: 502 })
  return body
}

async function signer(fichiers, { videoPath, resultPath, suiviPath }) {
  const [lire, depot, suivi] = await Promise.all([
    fichiers.createSignedUrl(videoPath, DUREE_LIEN), fichiers.createSignedUploadUrl(resultPath, { upsert: true }), fichiers.createSignedUploadUrl(suiviPath, { upsert: true }),
  ])
  if (lire.error || depot.error || suivi.error) throw new Error('Le stockage refuse l’accès à cette vidéo.')
  return { video: lire.data.signedUrl, depot: depot.data.signedUrl, suivi: suivi.data.signedUrl }
}

async function lireSuivi(fichiers, chemin) {
  const { data } = await fichiers.createSignedUrl(chemin, 60)
  if (!data?.signedUrl) return null // pas encore écrit
  try {
    // Le fichier change toutes les minutes : le paramètre « n » évite d'en relire une copie gardée en mémoire par le réseau.
    const r = await fetch(`${data.signedUrl}&n=${Date.now()}`, { cache: 'no-store' })
    return r.ok ? await r.json() : null
  } catch { return null }
}

const chemins = (uid, id) => ({ resultPath: `${uid}/cerveau/${id}.gz`, suiviPath: `${uid}/cerveau/${id}.json` })

async function etatKaggle(kaggle, fichiers, uid, id) {
  const { suiviPath } = chemins(uid, id)
  let suivi = await lireSuivi(fichiers, suiviPath)
  let statut = null
  if (!['termine', 'echec'].includes(suivi?.etat)) {
    try { statut = await kaggle.statut(id) } catch { /* coupure passagère chez Kaggle : on garde le suivi */ }
    // Le calcul a pu se terminer entre les deux lectures.
    if (statut && !['QUEUED', 'RUNNING', 'INTROUVABLE'].includes(statut.statut)) suivi = await lireSuivi(fichiers, suiviPath) || suivi
  }
  const fin = conclure(suivi, statut)
  // Le suivi reste en place : si cette réponse se perd, la prochaine lecture dira la même chose.
  if (fin.etat === 'termine') await kaggle.supprimer(id).catch(() => {})
  return fin
}

export default async function handler(req, res) {
  const service = choisirService()
  const accueil = req.method === 'GET' && !req.query.appel
  if (accueil && (!service || !req.headers.authorization)) return res.status(200).json({ actif: !!service, service: service?.nom || null })
  if (!service) return res.status(503).json({ error: 'Le calcul automatique n’est pas encore activé.' })
  const auth = await authorize(req)
  if (accueil) return res.status(200).json({ actif: true, service: service.nom, quota: auth.error || !service.kaggle ? null : await service.kaggle.quota().catch(() => null) })
  if (auth.error) return res.status(auth.status).json({ error: auth.error })
  const { user, fichiers } = auth
  try {
    if (req.method === 'GET') {
      const appel = String(req.query.appel)
      const id = /^kg-([0-9a-f]{12})$/.exec(appel)?.[1]
      if (service.kaggle && id) return res.status(200).json(await etatKaggle(service.kaggle, fichiers, user.id, id))
      if (!service.kaggle && /^fc-\w{4,60}$/.test(appel)) return res.status(200).json(await modal(service, `/etat?appel=${appel}`))
      return res.status(400).json({ error: 'Appel inconnu.' })
    }
    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}
      const videoPath = String(body.videoPath || '')
      if (!videoPath.startsWith(`${user.id}/cerveau/`) || videoPath.includes('..')) return res.status(400).json({ error: 'Vidéo inconnue.' })
      if (body.langue && !LANGUES.includes(body.langue)) return res.status(400).json({ error: 'Langue non prise en charge.' })
      const id = nouvelId()
      const { resultPath, suiviPath } = chemins(user.id, id)
      if (service.kaggle) {
        const quota = await service.kaggle.quota().catch(() => null)
        if (quota && quota.reste < RESERVE_H) return res.status(429).json({ error: `Ton quota gratuit Kaggle est presque épuisé${quota.retour ? ` : il revient le ${new Date(quota.retour).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Paris' })}` : ''}.` })
      }
      const demande = { ...await signer(fichiers, { videoPath, resultPath, suiviPath }), nom: String(body.nom || '').slice(0, 200), langue: body.langue || null }
      if (service.kaggle) {
        await service.kaggle.lancer(id, demande)
        return res.status(200).json({ appel: `kg-${id}`, resultPath })
      }
      const { appel } = await modal(service, '/lancer', { method: 'POST', body: JSON.stringify(demande) })
      return res.status(200).json({ appel, resultPath })
    }
    return res.status(405).end()
  } catch (err) {
    return res.status(err.status || 400).json({ error: err.message })
  }
}
