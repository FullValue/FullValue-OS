// Studio › Cerveau : activité cérébrale prédite par TRIBE v2 (Meta) pour tes vidéos. Le calcul se fait sur un GPU externe,
// le Cockpit vérifie le fichier obtenu puis l'affiche. Aucune valeur n'est simulée.
import { lazy, Suspense, useEffect, useState } from 'react'
import { Download, ExternalLink, FileCheck2, Upload } from 'lucide-react'
import { useStore } from '@/store/useStore'
import { useAuth } from '@/contexts/AuthContext'
import { chargerMaillage, empreinte, lireResultat } from '@/lib/cerveau/format'
import { garderFichier } from '@/lib/cerveau/fichiers'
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
const signature = r => `${r.video?.sha256}:${[...(r.reglages?.modalites || [])].sort()}`

function Etapes() {
  const etapes = [
    ['Télécharge le carnet', 'Il fait tourner le modèle publié par Meta, tel quel.'],
    ['Lance-le sur un GPU', 'Dans Google Colab : Fichier › Importer le notebook, puis suis ses 4 étapes.'],
    ['Dépose le résultat ici', 'Avec ta vidéo, via « Nouvelle analyse ».'],
  ]
  return (
    <div className="space-y-4">
      <ol className="space-y-3">
        {etapes.map(([t, d], i) => (
          <li key={t} className="flex gap-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--brand-100)] text-[12px] font-semibold text-[var(--accent)]">{i + 1}</span>
            <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]"><strong className="font-semibold text-[var(--text-primary)]">{t}.</strong> {d}</p>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline" size="sm"><a href={CARNET} download><Download size={14} /> Carnet</a></Button>
        <Button asChild variant="outline" size="sm"><a href="https://colab.research.google.com/" target="_blank" rel="noreferrer"><ExternalLink size={14} /> Ouvrir Colab</a></Button>
      </div>
      <p className="text-[12px] text-[var(--text-tertiary)]">Modèle sous licence non commerciale : pour tes propres essais, pas pour une vidéo de client ni une publicité payante.</p>
    </div>
  )
}

function NouvelleAnalyse({ onClose, onCreated }) {
  const { state, dispatch } = useStore()
  const { user } = useAuth()
  const [fichiers, setFichiers] = useState({ video: null, resultat: null })
  const [form, setForm] = useState({ title: '', projectId: '' })
  const [survol, setSurvol] = useState(false)
  const [travail, setTravail] = useState('')
  const [erreur, setErreur] = useState('')

  function recevoir(liste) {
    setErreur('')
    for (const f of liste) {
      if (estResultat(f)) setFichiers(x => ({ ...x, resultat: f }))
      else if (f.type.startsWith('video/')) { setFichiers(x => ({ ...x, video: f })); setForm(x => ({ ...x, title: x.title || f.name.replace(/\.\w+$/, '') })) }
      else setErreur(`« ${f.name} » n’est ni une vidéo, ni un fichier « .cerveau.gz ».`)
    }
  }

  async function submit(e) {
    e.preventDefault()
    setErreur('')
    try {
      setTravail('Vérification du fichier…')
      const resultat = await lireResultat(await fichiers.resultat.arrayBuffer())
      if (fichiers.video && await empreinte(await fichiers.video.arrayBuffer()) !== resultat.meta.video.sha256) throw new Error(`Ces prédictions ont été calculées pour une autre vidéo (« ${resultat.meta.video.nom} »).`)
      const video = { nom: resultat.meta.video.nom, sha256: resultat.meta.video.sha256 }
      const rapport = { ...creerRapport(resultat, await chargerMaillage()), video }
      if ((state.brainReports || []).some(r => signature(r) === signature(rapport))) throw new Error('Cette vidéo a déjà été analysée avec les mêmes réglages.')
      setTravail('Enregistrement…')
      const uid = user && !user.local ? user.id : null
      const resultPath = await garderFichier(fichiers.resultat, uid)
      const videoPath = fichiers.video ? await garderFichier(fichiers.video, uid) : null
      const id = crypto.randomUUID()
      dispatch({ type: 'ADD_ENTITY', payload: { collection: 'brainReports', item: { id, ...rapport, title: form.title.trim() || video.nom, projectId: form.projectId || null, videoPath, resultPath } } })
      onCreated(id)
    } catch (err) { setErreur(err.message); setTravail('') }
  }

  return (
    <Modal title="Nouvelle analyse" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <label className="block cursor-pointer rounded-2xl p-6 text-center transition-colors" style={{ border: `1.5px dashed ${survol ? 'var(--accent)' : 'var(--border-medium)'}`, background: survol ? 'var(--brand-100)' : 'rgba(var(--ink),0.02)' }}
          onDragOver={e => { e.preventDefault(); setSurvol(true) }} onDragLeave={() => setSurvol(false)} onDrop={e => { e.preventDefault(); setSurvol(false); recevoir(e.dataTransfer.files) }}>
          <input type="file" multiple accept="video/*,.gz,.cerveau" className="sr-only" onChange={e => { recevoir(e.target.files); e.target.value = '' }} />
          <Upload size={20} className="mx-auto text-[var(--text-tertiary)]" />
          <span className="mt-2 block text-[14px] font-medium text-[var(--text-primary)]">Dépose ta vidéo et son fichier .cerveau.gz</span>
          <span className="mt-1 block text-[12px] text-[var(--text-tertiary)]">Le Cockpit vérifie qu’ils vont bien ensemble.</span>
        </label>
        {[['resultat', 'Prédictions'], ['video', 'Vidéo']].map(([k, l]) => fichiers[k] && <p key={k} className="flex items-center gap-2 text-[13px] text-[var(--text-secondary)]"><FileCheck2 size={15} className="shrink-0 text-[var(--accent)]" /><span className="truncate">{l} : {fichiers[k].name}</span></p>)}
        {fichiers.resultat && !fichiers.video && <p className="text-[12px] text-[var(--text-tertiary)]">Sans la vidéo, tu verras le cerveau et les courbes, mais pas l’image.</p>}
        {fichiers.video && !fichiers.resultat && <div className="rounded-2xl bg-[var(--bg-card-soft)] p-4"><p className="mb-3 text-[13px] font-semibold text-[var(--text-primary)]">Il manque les prédictions</p><Etapes /></div>}
        <div className="grid grid-cols-2 gap-3">
          <label><span className={LABEL}>Titre</span><input className={FIELD} value={form.title} onChange={e => setForm(x => ({ ...x, title: e.target.value }))} placeholder="Ex. Accroche version 2" /></label>
          <label><span className={LABEL}>Entreprise</span><select className={FIELD} value={form.projectId} onChange={e => setForm(x => ({ ...x, projectId: e.target.value }))}><option value="">— Aucune —</option>{state.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        </div>
        {erreur && <p role="alert" className="text-[13px]" style={{ color: 'var(--red-deep)' }}>{erreur}</p>}
        <Button type="submit" className="w-full" disabled={!fichiers.resultat || !!travail}>{travail || 'Créer le rapport'}</Button>
      </form>
    </Modal>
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
  const [maillage, setMaillage] = useState(null)
  const rapports = [...(state.brainReports || [])].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
  const rapport = rapports.find(r => r.id === ouvert)
  useEffect(() => { let actif = true; chargerMaillage().then(m => actif && setMaillage(m), err => toast.error(err.message)); return () => { actif = false } }, [])

  return (
    <div className="space-y-5">
      {adding && <NouvelleAnalyse onClose={() => setAdding(false)} onCreated={id => { setAdding(false); setOuvert(id) }} />}
      {rapport ? <Rapport key={rapport.id} rapport={rapport} maillage={maillage} onClose={() => setOuvert(null)} /> : (
        <>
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
              <Etapes />
            </div>
          </section>
        </>
      )}
    </div>
  )
}
