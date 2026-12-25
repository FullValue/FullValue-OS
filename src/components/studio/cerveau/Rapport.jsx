// Rapport d'une vidéo : lecteur, cerveau et signaux synchronisés, passages à revoir, comparaison et résultats réels.
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Copy, Download, Pause, Play, Trash2 } from 'lucide-react'
import { useStore } from '@/store/useStore'
import { adresseFichier, lireFichier, supprimerFichiers } from '@/lib/cerveau/fichiers'
import { lireResultat } from '@/lib/cerveau/format'
import { SIGNAUX } from '@/lib/cerveau/regions'
import { DEGRADE } from '@/lib/cerveau/couleurs'
import { bornes, momentsForts, niveaux, passagesCreux, placeParmi } from '@/lib/cerveau/signaux'
import { FIELD, LABEL } from '@/lib/studio'
import { formatTime } from '@/lib/video'
import { toast } from '@/lib/toast'
import { Button } from '@/components/ui/button'
import { CarteSignal, Comparatif } from './Courbes'
import { positionDans, useLecteur } from './lecteur'

const BrainScene = lazy(() => import('./BrainScene'))
const COLLECTION = 'brainReports'
const CARTE = 'rounded-[20px] bg-[var(--bg-card)] p-5 shadow-[var(--shadow-card)]'
const NOMS = { image: 'image', son: 'son', texte: 'paroles' }

function useFichiers(rapport) {
  const [etat, setEtat] = useState({ id: null })
  useEffect(() => {
    let actif = true
    let url = null
    const pose = p => actif && setEtat(e => ({ ...(e.id === rapport.id ? e : {}), id: rapport.id, ...p }))
    adresseFichier(rapport.videoPath).then(u => { url = u; pose({ video: u }) }, () => pose({ video: null }))
    lireFichier(rapport.resultPath).then(lireResultat).then(r => pose({ donnees: { valeurs: r.valeurs, secondes: r.secondes, bornes: bornes(r.valeurs) } })).catch(err => pose({ erreur: err.message }))
    return () => { actif = false; if (url?.startsWith('blob:')) URL.revokeObjectURL(url) }
  }, [rapport.id, rapport.videoPath, rapport.resultPath])
  return etat.id === rapport.id ? etat : {}
}

function Moment({ m, onAller, children }) {
  return (
    <li className="flex gap-3 py-2.5">
      <button type="button" onClick={() => onAller(m.debut)} className="h-fit shrink-0 rounded-full bg-[var(--bg-card-soft)] px-2.5 py-1 text-[12px] font-semibold tabular-nums text-[var(--text-primary)] hover:bg-[var(--brand-100)]">{formatTime(m.debut)}{m.fin ? ` à ${formatTime(m.fin)}` : ''}</button>
      <div className="min-w-0 text-[13px] leading-relaxed text-[var(--text-secondary)]">{children}</div>
    </li>
  )
}

function Moments({ titre, liste, vide, onAller }) {
  return (
    <section className={CARTE}>
      <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">{titre}</h3>
      {liste.length ? (
        <ul className="mt-1 divide-y divide-[var(--border-soft)]">
          {liste.map(m => (
            <Moment key={m.debut} m={m} onAller={onAller}>
              <p>{m.signaux.map(s => SIGNAUX[s].label).join(', ')}</p>
              {m.paroles && <p className="text-[var(--text-tertiary)]">« {m.paroles} »</p>}
            </Moment>
          ))}
        </ul>
      ) : <p className="mt-2 text-[13px] text-[var(--text-tertiary)]">{vide}</p>}
    </section>
  )
}

function Conseils({ rapport, onAller }) {
  const demande = `Dans mon Cockpit, ouvre l’analyse cérébrale « ${rapport.title} » (id ${rapport.id}) avec voir_analyse_cerveau, puis enregistre tes conseils de montage avec enregistrer_conseils_cerveau.`
  const copier = () => navigator.clipboard.writeText(demande).then(() => toast.success('Demande copiée : colle-la à Claude'), () => toast.error('Copie impossible sur ce navigateur'))
  return (
    <section className={CARTE}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">Conseils de montage</h3>
        <Button variant="outline" size="sm" onClick={copier}><Copy size={14} /> Demander à Claude</Button>
      </div>
      {rapport.conseils?.length ? (
        <ul className="mt-1 divide-y divide-[var(--border-soft)]">
          {rapport.conseils.map(c => (
            <Moment key={c.id} m={{ debut: c.seconde }} onAller={onAller}>
              <p className="font-medium text-[var(--text-primary)]">{c.action}</p>
              <p>{c.constat}</p>
              <p className="text-[12px] text-[var(--text-tertiary)]">Proposé par {c.par}</p>
            </Moment>
          ))}
        </ul>
      ) : <p className="mt-2 text-[13px] text-[var(--text-tertiary)]">Claude ou un de tes agents connectés au Cockpit lit les courbes et les paroles, puis propose des modifications datées.</p>}
    </section>
  )
}

function Resultats({ rapport, onPatch }) {
  const lire = v => { const n = Number(String(v).replace(',', '.').replace(/\s/g, '')); return v === '' || !Number.isFinite(n) || n < 0 ? null : n }
  const champ = (cle, label, max) => (
    <label className="block">
      <span className={LABEL}>{label}</span>
      <input key={rapport.id} className={FIELD} inputMode="decimal" defaultValue={rapport.resultats?.[cle] ?? ''} onBlur={e => {
        const n = lire(e.target.value)
        if (e.target.value && (n === null || (max && n > max))) { toast.error('Valeur invalide'); e.target.value = rapport.resultats?.[cle] ?? ''; return }
        if (n !== (rapport.resultats?.[cle] ?? null)) onPatch({ resultats: { ...rapport.resultats, [cle]: n } })
      }} />
    </label>
  )
  return (
    <section className={CARTE}>
      <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">Résultats réels</h3>
      <p className="mt-1 text-[13px] text-[var(--text-tertiary)]">Relève-les après publication. À partir de 8 vidéos, le Cockpit te dira si ces signaux ont un lien avec ta rétention.</p>
      <div className="mt-3 grid grid-cols-2 gap-3">{champ('vues', 'Vues')}{champ('retention', 'Rétention moyenne (%)', 100)}</div>
    </section>
  )
}

function Chiffres({ rapport, lignes }) {
  const ids = Object.keys(rapport.courbes)
  function exporter() {
    const csv = [['seconde', ...ids.flatMap(id => [`${SIGNAUX[id].label} (0-100)`, `${SIGNAUX[id].label} (valeur du modèle)`])], ...rapport.temps.map((t, i) => [t, ...ids.flatMap(id => [lignes[id]?.[i] ?? '', rapport.courbes[id][i]])])].map(l => l.map(v => (typeof v === 'number' ? String(v).replace('.', ',') : v)).join(';')).join('\n')
    const url = URL.createObjectURL(new Blob([`\ufeff${csv}`], { type: 'text/csv' }))
    Object.assign(document.createElement('a'), { href: url, download: `${rapport.title}.csv` }).click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return (
    <details className={CARTE}>
      <summary className="cursor-pointer text-[15px] font-semibold text-[var(--text-primary)]">Tous les chiffres et l’origine des données</summary>
      <dl className="mt-3 grid gap-x-6 gap-y-1 text-[13px] text-[var(--text-secondary)] sm:grid-cols-2">
        {[...(rapport.secondesGpu ? [['Temps de GPU', `${formatTime(rapport.secondesGpu)} min`]] : []), ['Modèle', `${rapport.modele.nom}, version ${rapport.modele.revision?.slice(0, 7)}`], ['Calculé le', new Date(rapport.calculeLe).toLocaleString('fr-FR')], ['A analysé', (rapport.reglages.modalites || []).map(m => NOMS[m] || m).join(', ')], ['Retard du sang', `${rapport.reglages.decalage_s} s, déjà retiré par le modèle`]].map(([k, v]) => <div key={k}><dt className="inline text-[var(--text-tertiary)]">{k} : </dt><dd className="inline">{v}</dd></div>)}
      </dl>
      <p className="mt-2 text-[13px] text-[var(--text-secondary)]">Un niveau de 0 à 100 situe chaque seconde entre le moment le plus bas et le plus haut de cette vidéo, après lissage sur 3 secondes. Il ne se compare pas d’une vidéo à l’autre.</p>
      <Button variant="outline" size="sm" className="mt-3" onClick={exporter}><Download size={14} /> Exporter en CSV</Button>
      <div className="mt-3 max-h-72 overflow-auto">
        <table className="w-full text-right text-[12px] tabular-nums text-[var(--text-secondary)]">
          <thead className="sticky top-0 bg-[var(--bg-card)] text-[var(--text-tertiary)]"><tr><th className="py-1 text-left font-medium">Seconde</th>{ids.map(id => <th key={id} className="px-2 font-medium">{SIGNAUX[id].label}</th>)}</tr></thead>
          <tbody>{rapport.temps.map((t, i) => <tr key={t} className="border-t border-[var(--border-soft)]"><td className="py-1 text-left">{formatTime(t)}</td>{ids.map(id => <td key={id} className="px-2">{lignes[id]?.[i] ?? 'stable'}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </details>
  )
}

export default function Rapport({ rapport, maillage, onClose }) {
  const { state, dispatch } = useStore()
  const tous = useMemo(() => state.brainReports || [], [state.brainReports])
  const { video, donnees, erreur } = useFichiers(rapport)
  const { video: refVideo, t, lecture, basculer, aller } = useLecteur(rapport.duree)
  const [versus, setVersus] = useState('')
  const lignes = useMemo(() => Object.fromEntries(Object.entries(rapport.courbes).map(([id, c]) => [id, niveaux(c, rapport.ecart)])), [rapport])
  const creux = useMemo(() => passagesCreux(rapport), [rapport])
  const forts = useMemo(() => momentsForts(rapport), [rapport])
  const place = useMemo(() => placeParmi(rapport, tous), [rapport, tous])
  const position = positionDans(rapport.temps, t)
  const index = Math.floor(position)
  const autre = tous.find(r => r.id === versus)
  const patch = p => dispatch({ type: 'UPDATE_ENTITY', payload: { collection: COLLECTION, id: rapport.id, patch: p } })

  function supprimer() {
    if (!window.confirm('Supprimer définitivement cette analyse, sa vidéo et ses prédictions ?')) return
    dispatch({ type: 'DELETE_ENTITY', payload: { collection: COLLECTION, id: rapport.id } })
    supprimerFichiers([rapport.videoPath, rapport.resultPath]).catch(() => toast.error('L’analyse est supprimée, mais ses fichiers sont restés dans le stockage.'))
    onClose()
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="ghost" size="sm" onClick={onClose}><ArrowLeft size={15} /> Analyses</Button>
        <input key={rapport.id} aria-label="Titre de l’analyse" className="min-w-0 flex-1 bg-transparent text-[20px] font-semibold text-[var(--text-primary)] outline-none" defaultValue={rapport.title} onBlur={e => { const v = e.target.value.trim(); if (v && v !== rapport.title) patch({ title: v }); else e.target.value = rapport.title }} />
        <Button variant="ghost" size="sm" onClick={supprimer}><Trash2 size={14} /> Supprimer</Button>
      </div>

      <div className="grid items-start gap-4 md:grid-cols-[180px_minmax(0,1fr)] xl:grid-cols-[240px_minmax(0,1fr)_270px]">
        <div className="flex h-[220px] items-center justify-center overflow-hidden rounded-[20px] bg-black md:aspect-[9/16] md:h-auto">
          {video ? <video ref={refVideo} src={video} playsInline preload="auto" className="h-full w-full object-contain" onClick={basculer} /> : <p className="px-4 text-center text-[12px] text-white/70">{video === null ? 'Vidéo non jointe à cette analyse' : 'Chargement…'}</p>}
        </div>
        <div className="space-y-3">
          {maillage ? <Suspense fallback={<div className="h-[380px] rounded-[20px] bg-[#12151d]" />}><BrainScene maillage={maillage} donnees={donnees} position={position} temps={t} className="h-[320px] sm:h-[380px] xl:h-[590px]" /></Suspense> : <div className="h-[380px] rounded-[20px] bg-[#12151d]" />}
          {erreur && <p className="text-[13px]" style={{ color: 'var(--red-deep)' }}>{erreur}</p>}
          <div className="flex items-center gap-3">
            <Button size="icon" onClick={basculer} aria-label={lecture ? 'Pause' : 'Lire'}>{lecture ? <Pause size={16} /> : <Play size={16} />}</Button>
            <input type="range" min="0" max={rapport.duree} step="0.1" value={t} onChange={e => aller(Number(e.target.value))} aria-label="Position dans la vidéo" className="min-w-0 flex-1 accent-[var(--accent)]" />
            <span className="shrink-0 text-[12px] tabular-nums text-[var(--text-secondary)]">{formatTime(t)} / {formatTime(rapport.duree)}</span>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-[var(--text-tertiary)]"><span>Plus bas de la vidéo</span><span className="h-1.5 flex-1 rounded-full" style={{ background: DEGRADE }} /><span>Plus haut</span></div>
        </div>
        <div className="grid grid-cols-2 gap-3 md:col-span-2 md:grid-cols-3 lg:grid-cols-5 xl:col-span-1 xl:grid-cols-1">
          {Object.keys(rapport.courbes).map(id => <CarteSignal key={id} id={id} niveaux={lignes[id]} temps={rapport.temps} index={index} rang={place.signaux?.[id]} onAller={aller} />)}
        </div>
      </div>

      <p className="rounded-[16px] bg-[var(--bg-sidebar)] px-4 py-2.5 text-[12px] leading-relaxed text-[var(--text-secondary)]">
        {(rapport.alertes || []).map(a => <strong key={a} className="mr-1 font-semibold text-[var(--text-primary)]">{a}</strong>)}
        Estimation exploratoire pour un cerveau « moyen », à partir de films et de podcasts. Ce n’est ni une mesure de l’attention, ni une prédiction de vues ou de ventes.
        {rapport.reglages.langue && rapport.reglages.langue !== 'en' ? ' Le modèle a surtout appris sur de l’anglais : le signal Langage est moins sûr ici.' : ''}
      </p>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Moments titre="Passages à revoir" liste={creux} onAller={aller} vide="Aucun passage où plusieurs signaux chutent ensemble." />
        <Moments titre="Moments forts" liste={forts} onAller={aller} vide="Aucun passage où plusieurs signaux montent ensemble." />
        <Conseils rapport={rapport} onAller={aller} />
        <Resultats rapport={rapport} onPatch={patch} />
      </div>

      {tous.length > 1 && (
        <section className={`${CARTE} space-y-4`}>
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">Comparer deux versions</h3>
            <select aria-label="Version B" className={`${FIELD} max-w-xs`} value={versus} onChange={e => setVersus(e.target.value)}>
              <option value="">Choisir la version B</option>
              {tous.filter(r => r.id !== rapport.id).map(r => <option key={r.id} value={r.id}>{r.title}</option>)}
            </select>
          </div>
          {autre && <Comparatif a={rapport} b={autre} />}
        </section>
      )}
      <Chiffres rapport={rapport} lignes={lignes} />
    </div>
  )
}
