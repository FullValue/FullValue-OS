// Studio › Cerveau : activité cérébrale prédite par TRIBE v2 (Meta) pour tes vidéos. La vidéo part vers un GPU à la demande,
// puis le Cockpit vérifie le résultat et l'affiche. Aucune valeur n'est simulée.
import { lazy, Suspense, useEffect, useState } from 'react'
import { Download, ExternalLink, FileCheck2, Loader2, TriangleAlert, Upload } from 'lucide-react'
import { useStore } from '@/store/useStore'
import { useAuth } from '@/contexts/AuthContext'
import { chargerMaillage, empreinte, lireResultat } from '@/lib/cerveau/format'
import { DUREE_MAX, LANGUES, TAILLE_MAX, dureeVideo, etatService, fichierSuivi, lancerCalcul } from '@/lib/cerveau/calcul'
import { garderFichier, supprimerFichiers } from '@/lib/cerveau/fichiers'
import { prendreRapport, surDemande } from '@/lib/cerveau/ouvrir'
import { SIGNAUX } from '@/lib/cerveau/regions'
import { creerRapport, passagesCreux, verification } from '@/lib/cerveau/signaux'
import { FIELD, LABEL } from '@/lib/studio'
import { formatTime } from '@/lib/video'
import { toast } from '@/lib/toast'
import { Button } from '@/components/ui/button'
import { Modal } from './StudioUI'
import Rapport from './cerveau/Rapport'

const BrainScene = lazy(() => import('./cerveau/BrainScene'))
const CARNET = '/cerveau/TRIBE_v2_vers_Cockpit.ipynb'
const estResultat = f => /\.cerveau(\.gz)?$/i.test(f.name) || /\.gz$/i.test(f.name)
const sansExtension = f => (f?.name || '').replace(/\.\w+$/, '')
const signature = r => `${r.video?.sha256}:${[...(r.reglages?.modalites || [])].sort()}`

// Secours tant que le GPU n'est pas activé : le même calcul, lancé à la main dans Colab.
function CalculManuel() {
  return (
    <div className="space-y-3 text-[13px] leading-relaxed text-[var(--text-secondary)]">
      <p><strong className="font-semibold text-[var(--text-primary)]">Le calcul automatique n’est pas encore activé.</strong> En attendant, lance le carnet dans Google Colab, puis dépose ici la vidéo avec le fichier « .cerveau.gz » obtenu.</p>
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline" size="sm"><a href={CARNET} download><Download size={14} /> Carnet</a></Button>
        <Button asChild variant="outline" size="sm"><a href="https://colab.research.google.com/" target="_blank" rel="noreferrer"><ExternalLink size={14} /> Ouvrir Colab</a></Button>
      </div>
    </div>
  )
}

const LICENCE = 'Modèle sous licence non commerciale : pour tes propres essais, pas pour une vidéo de client ni une publicité payante.'

function NouvelleAnalyse({ service, onClose, onCreated }) {
  const { state, dispatch } = useStore()
  const { user } = useAuth()
  const [fichiers, setFichiers] = useState({ video: null, resultat: null })
  const [form, setForm] = useState({ title: '', projectId: '', langue: 'fr' })
  const [survol, setSurvol] = useState(false)
  const [travail, setTravail] = useState('')
  const [erreur, setErreur] = useState('')
  const uid = user && !user.local ? user.id : null
  const auto = !!service?.actif && !!uid
  const set = p => setForm(x => ({ ...x, ...p }))

  function recevoir(liste) {
    setErreur('')
    for (const f of liste) {
      if (estResultat(f)) setFichiers(x => ({ ...x, resultat: f }))
      else if (f.type.startsWith('video/')) { setFichiers(x => ({ ...x, video: f })); setForm(x => ({ ...x, title: !x.title || x.title === sansExtension(fichiers.video) ? sansExtension(f) : x.title })) }
      else setErreur(`« ${f.name} » n’est pas une vidéo.`)
    }
  }

  async function lancer() {
    const { video } = fichiers
    if (video.size > TAILLE_MAX) throw new Error('Vidéo trop lourde : 300 Mo maximum.')
    if ((await dureeVideo(video)) > DUREE_MAX) throw new Error('Vidéo trop longue : garde un extrait de 3 minutes maximum.')
    setTravail('Vérification de la vidéo…')
    const sha256 = await empreinte(await video.arrayBuffer())
    if ((state.brainJobs || []).some(j => j.etat === 'en_cours' && j.video.sha256 === sha256)) throw new Error('Cette vidéo est déjà en cours d’analyse.')
    if ((state.brainReports || []).some(r => r.video?.sha256 === sha256 && (r.reglages?.langue || '') === form.langue)) throw new Error('Cette vidéo a déjà été analysée avec cette langue.')
    setTravail('Envoi de la vidéo…')
    const videoPath = await garderFichier(video, uid)
    try {
      setTravail('Démarrage du GPU…')
      const { appel, resultPath } = await lancerCalcul({ videoPath, nom: video.name, langue: form.langue })
      dispatch({ type: 'ADD_ENTITY', payload: { collection: 'brainJobs', item: { id: crypto.randomUUID(), title: form.title.trim() || video.name, projectId: form.projectId || null, langue: form.langue, etat: 'en_cours', etape: null, appel, resultPath, videoPath, video: { nom: video.name, sha256 }, lanceLe: new Date().toISOString() } } })
    } catch (err) { supprimerFichiers([videoPath]).catch(() => {}); throw err }
    toast.success('Analyse lancée', { description: 'Tu peux continuer ailleurs : le Cockpit te prévient quand c’est prêt.' })
    onClose()
  }

  async function importer() {
    setTravail('Vérification du fichier…')
    const resultat = await lireResultat(await fichiers.resultat.arrayBuffer())
    if (fichiers.video && await empreinte(await fichiers.video.arrayBuffer()) !== resultat.meta.video.sha256) throw new Error(`Ces prédictions ont été calculées pour une autre vidéo (« ${resultat.meta.video.nom} »).`)
    const video = { nom: resultat.meta.video.nom, sha256: resultat.meta.video.sha256 }
    const rapport = { ...creerRapport(resultat, await chargerMaillage()), video }
    if ((state.brainReports || []).some(r => signature(r) === signature(rapport))) throw new Error('Cette vidéo a déjà été analysée avec les mêmes réglages.')
    setTravail('Enregistrement…')
    const resultPath = await garderFichier(fichiers.resultat, uid)
    const videoPath = fichiers.video ? await garderFichier(fichiers.video, uid) : null
    const id = crypto.randomUUID()
    dispatch({ type: 'ADD_ENTITY', payload: { collection: 'brainReports', item: { id, ...rapport, title: form.title.trim() || video.nom, projectId: form.projectId || null, videoPath, resultPath } } })
    onCreated(id)
  }

  async function submit(e) {
    e.preventDefault()
    setErreur('')
    try { await (fichiers.resultat ? importer() : lancer()) } catch (err) { setErreur(err.message); setTravail('') }
  }

  const pret = fichiers.resultat || (fichiers.video && auto)
  return (
    <Modal title="Nouvelle analyse" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <label className="block cursor-pointer rounded-2xl p-6 text-center transition-colors" style={{ border: `1.5px dashed ${survol ? 'var(--accent)' : 'var(--border-medium)'}`, background: survol ? 'var(--brand-100)' : 'rgba(var(--ink),0.02)' }}
          onDragOver={e => { e.preventDefault(); setSurvol(true) }} onDragLeave={() => setSurvol(false)} onDrop={e => { e.preventDefault(); setSurvol(false); recevoir(e.dataTransfer.files) }}>
          <input type="file" multiple accept="video/*,.gz,.cerveau" className="sr-only" onChange={e => { recevoir(e.target.files); e.target.value = '' }} />
          <Upload size={20} className="mx-auto text-[var(--text-tertiary)]" />
          <span className="mt-2 block text-[14px] font-medium text-[var(--text-primary)]">{fichiers.video ? fichiers.video.name : 'Dépose ta vidéo'}</span>
          <span className="mt-1 block text-[12px] text-[var(--text-tertiary)]">{fichiers.video ? `${(fichiers.video.size / 1048576).toFixed(1).replace('.', ',')} Mo. Clique pour en choisir une autre.` : '3 minutes et 300 Mo maximum.'}</span>
        </label>
        {fichiers.resultat && <p className="flex items-center gap-2 text-[13px] text-[var(--text-secondary)]"><FileCheck2 size={15} className="shrink-0 text-[var(--accent)]" /><span className="truncate">Prédictions déjà calculées : {fichiers.resultat.name}</span></p>}
        {!fichiers.resultat && !auto && service && (
          <div className="rounded-2xl bg-[var(--bg-card-soft)] p-4">{service.actif ? <p className="text-[13px] text-[var(--text-secondary)]">Connecte-toi à ton compte pour lancer le calcul automatique : le mode local ne peut pas envoyer de vidéo.</p> : <CalculManuel />}</div>
        )}
        <label className="block"><span className={LABEL}>Titre</span><input className={FIELD} value={form.title} onChange={e => set({ title: e.target.value })} placeholder="Ex. Accroche version 2" /></label>
        <div className="grid grid-cols-2 gap-3">
          <label><span className={LABEL}>Langue parlée</span><select className={FIELD} value={form.langue} onChange={e => set({ langue: e.target.value })}>{Object.entries(LANGUES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label><span className={LABEL}>Entreprise</span><select className={FIELD} value={form.projectId} onChange={e => set({ projectId: e.target.value })}><option value="">— Aucune —</option>{state.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        </div>
        {erreur && <p role="alert" className="text-[13px]" style={{ color: 'var(--red-deep)' }}>{erreur}</p>}
        <Button type="submit" className="w-full" disabled={!pret || !!travail}>{travail || (fichiers.resultat ? 'Créer le rapport' : 'Analyser la vidéo')}</Button>
        {auto && !fichiers.resultat && service.lent && <p className="text-[12px] text-[var(--text-secondary)]">GPU gratuit de Kaggle : compte environ 30 minutes de calcul par minute de vidéo. {service.quota ? `Il te reste ${String(service.quota.reste).replace('.', ',')} h de calcul cette semaine.` : ''}</p>}
        <p className="text-[12px] text-[var(--text-tertiary)]">{LICENCE}</p>
      </form>
    </Modal>
  )
}

function Travaux({ jobs }) {
  const { dispatch } = useStore()
  const [relance, setRelance] = useState(null)
  const patch = (id, p) => dispatch({ type: 'UPDATE_ENTITY', payload: { collection: 'brainJobs', id, patch: p } })
  async function relancer(j) {
    setRelance(j.id)
    try {
      const { appel, resultPath } = await lancerCalcul({ videoPath: j.videoPath, nom: j.video.nom, langue: j.langue })
      supprimerFichiers([fichierSuivi(j)]).catch(() => {})
      patch(j.id, { etat: 'en_cours', etape: null, message: null, appel, resultPath, lanceLe: new Date().toISOString() })
    } catch (err) { toast.error(err.message) }
    setRelance(null)
  }
  function retirer(j) {
    dispatch({ type: 'DELETE_ENTITY', payload: { collection: 'brainJobs', id: j.id } })
    supprimerFichiers([j.videoPath, fichierSuivi(j)]).catch(() => {})
  }
  return (
    <ul className="space-y-2" aria-live="polite">
      {jobs.map(j => (
        <li key={j.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[20px] bg-[var(--bg-card)] px-4 py-3 shadow-[var(--shadow-card)]">
          {j.etat === 'en_cours' ? <Loader2 size={18} className="shrink-0 animate-spin text-[var(--accent)]" /> : <TriangleAlert size={18} className="shrink-0" style={{ color: 'var(--red-deep)' }} />}
          <div className="min-w-[200px] flex-1">
            <p className="truncate text-[14px] font-semibold text-[var(--text-primary)]">{j.title}</p>
            <p className="text-[12px] text-[var(--text-secondary)]">{j.etat === 'en_cours' ? `${j.etape || 'Le GPU démarre'}. Lancée à ${new Date(j.lanceLe).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}, tu peux fermer cette page.` : j.message}</p>
          </div>
          {j.etat !== 'en_cours' && <div className="flex gap-2"><Button variant="outline" size="sm" disabled={relance === j.id} onClick={() => relancer(j)}>Relancer</Button><Button variant="ghost" size="sm" onClick={() => retirer(j)}>Retirer</Button></div>}
        </li>
      ))}
    </ul>
  )
}

function Verification({ rapports }) {
  const v = verification(rapports)
  if (!v.signaux) return <p className="text-[12px] text-[var(--text-tertiary)]">Rétention relevée sur {v.total} vidéo{v.total > 1 ? 's' : ''} : il en faut 8 pour savoir si ces signaux ont un lien avec tes résultats.</p>
  return <p className="text-[13px] text-[var(--text-secondary)]">Lien avec ta rétention, sur {v.total} vidéos (de −1 à 1, 0 = aucun) : {Object.entries(v.signaux).map(([id, r]) => `${SIGNAUX[id].label} ${r === null ? '?' : String(r).replace('.', ',')}`).join(' · ')}. Avec si peu de vidéos, prends-le comme un indice.</p>
}

export default function Cerveau({ adding, setAdding }) {
  const { state } = useStore()
  const [ouvert, setOuvert] = useState(null)
  useEffect(() => {
    const voir = () => { const id = prendreRapport(); if (id) setOuvert(id) }
    const t = setTimeout(voir) // demande faite avant que l'onglet soit affiché
    const fin = surDemande(voir)
    return () => { clearTimeout(t); fin() }
  }, [])
  const [maillage, setMaillage] = useState(null)
  const [service, setService] = useState(null)
  const jobs = state.brainJobs || []
  const rapports = [...(state.brainReports || [])].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
  const rapport = rapports.find(r => r.id === ouvert)
  useEffect(() => { let present = true; chargerMaillage().then(m => present && setMaillage(m), err => toast.error(err.message)); etatService().then(s => present && setService(s)); return () => { present = false } }, [])

  return (
    <div className="space-y-5">
      {adding && <NouvelleAnalyse service={service} onClose={() => setAdding(false)} onCreated={id => { setAdding(false); setOuvert(id) }} />}
      {rapport ? <Rapport key={rapport.id} rapport={rapport} maillage={maillage} onClose={() => setOuvert(null)} /> : (
        <>
          {jobs.length > 0 && <Travaux jobs={jobs} />}
          {rapports.length > 0 && (
            <section className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {rapports.map(r => {
                  const n = passagesCreux(r).length
                  return (
                    <button key={r.id} type="button" onClick={() => setOuvert(r.id)} className="rounded-[20px] bg-[var(--bg-card)] p-4 text-left shadow-[var(--shadow-card)] transition-shadow hover:shadow-[var(--shadow-card-hover)]">
                      <p className="truncate text-[15px] font-semibold text-[var(--text-primary)]">{r.title}</p>
                      <p className="mt-1 text-[12px] text-[var(--text-tertiary)]">{formatTime(r.duree)} · {n ? `${n} passage${n > 1 ? 's' : ''} à revoir` : 'aucun passage à revoir'}</p>
                    </button>
                  )
                })}
              </div>
              <Verification rapports={rapports} />
            </section>
          )}
          <section className="grid items-center gap-6 rounded-[24px] bg-[var(--bg-card)] p-5 shadow-[var(--shadow-card)] lg:grid-cols-[1.2fr_1fr]">
            {maillage ? <Suspense fallback={<div className="h-[340px] rounded-[20px] bg-[#12151d]" />}><BrainScene maillage={maillage} className="h-[300px] sm:h-[380px]" /></Suspense> : <div className="h-[340px] rounded-[20px] bg-[#12151d]" />}
            <div>
              <h2 className="text-[20px] font-semibold text-[var(--text-primary)]">{rapports.length ? 'Analyser une autre vidéo' : 'Vois comment le cerveau réagirait à ta vidéo'}</h2>
              <p className="mb-5 mt-1.5 text-[13px] leading-relaxed text-[var(--text-secondary)]">TRIBE v2, le modèle de Meta, prédit l’activité du cortex seconde par seconde. Survole le cerveau pour découvrir le rôle de chaque région.</p>
              {service?.actif === false ? <CalculManuel /> : <Button onClick={() => setAdding(true)}><Upload size={15} /> Déposer une vidéo</Button>}
              <p className="mt-4 text-[12px] text-[var(--text-tertiary)]">{LICENCE}</p>
            </div>
          </section>
        </>
      )}
    </div>
  )
}
