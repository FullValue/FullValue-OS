// Chaîne de contenu : cinq colonnes, de l'idée à la publication. Les agents remplissent, toi seul valides et publies.
import { useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight, Bot, CalendarDays, Check, ExternalLink, Send, Trash2 } from 'lucide-react'
import { useStore } from '@/store/useStore'
import { CONTENT_CHANNELS, CONTENT_FORMATS, STAGES, STAGE_IDS, contentStats, missingParts, moveContent, publishContent, publishTasks } from '@/lib/content'
import { FIELD, LABEL, isDirectMedia } from '@/lib/studio'
import { cleanUrl } from '@/lib/missions'
import { localDateStr } from '@/lib/backup'
import { toast, toastUndo } from '@/lib/toast'
import { Button } from '@/components/ui/button'
import { MediaThumb, Modal, SidePanel } from './StudioUI'

const COLLECTION = 'contents'
const ME = 'me'
const day = d => new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
const thumbOf = a => ({ filePath: a.filePath, url: isDirectMedia(a.url || '') ? a.url : null, fileType: a.fileType })
const toggle = (list, id) => (list.includes(id) ? list.filter(x => x !== id) : [...list, id])

function useContentActions() {
  const { state, dispatch } = useStore()
  const patch = (id, p) => dispatch({ type: 'UPDATE_ENTITY', payload: { collection: COLLECTION, id, patch: p } })
  const guard = fn => { try { fn(); return true } catch (err) { toast.error(err.message); return false } }
  return {
    patch,
    move: (c, stage, feedback) => guard(() => {
      patch(c.id, moveContent(c, stage, { actor: ME, feedback }))
      if (stage === 'publication') toast.success('Contenu validé')
    }),
    publish: (c, raw) => guard(() => {
      const url = raw.trim() ? cleanUrl(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`) : null
      if (raw.trim() && !url) throw new Error('Lien invalide : colle l’adresse complète de la publication.')
      patch(c.id, publishContent(c, { url }))
      publishTasks(state, c.id).forEach(t => dispatch({ type: 'UPDATE_TASK', payload: { id: t.id, status: 'done', completedAt: new Date().toISOString() } }))
      toast.success('Marqué comme publié')
    }),
  }
}

function NewContent({ onClose, onCreated }) {
  const { state, dispatch } = useStore()
  const [form, setForm] = useState({ title: '', projectId: '', clientId: '', format: 'post', channel: 'linkedin' })
  const set = p => setForm(f => ({ ...f, ...p }))
  function submit(e) {
    e.preventDefault()
    if (!form.title.trim()) return
    const id = Math.random().toString(36).slice(2, 10)
    const client = state.clients.find(c => c.id === form.clientId)
    dispatch({ type: 'ADD_ENTITY', payload: { collection: COLLECTION, item: { id, ...form, title: form.title.trim(), projectId: form.projectId || client?.projectId || null, clientId: form.clientId || null, stage: 'idee', hook: '', script: '', notes: '', assetIds: [], montageId: null, scheduledDate: null } } })
    onCreated(id)
  }
  const select = (label, key, options) => (
    <label><span className={LABEL}>{label}</span><select className={FIELD} value={form[key]} onChange={e => set({ [key]: e.target.value })}>{options}</select></label>
  )
  return (
    <Modal title="Nouvelle idée de contenu" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3.5">
        <label className="block"><span className={LABEL}>Sujet</span><input autoFocus className={FIELD} value={form.title} onChange={e => set({ title: e.target.value })} placeholder="Ex. Les 3 erreurs d’une première boutique" /></label>
        <div className="grid grid-cols-2 gap-3">
          {select('Entreprise', 'projectId', [<option key="" value="">— Aucune —</option>, ...state.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)])}
          {select('Client', 'clientId', [<option key="" value="">— Aucun —</option>, ...state.clients.filter(c => c.status !== 'archived').map(c => <option key={c.id} value={c.id}>{c.name}</option>)])}
          {select('Format', 'format', Object.entries(CONTENT_FORMATS).map(([k, v]) => <option key={k} value={k}>{v}</option>))}
          {select('Canal', 'channel', Object.entries(CONTENT_CHANNELS).map(([k, v]) => <option key={k} value={k}>{v}</option>))}
        </div>
        <Button type="submit" className="w-full" disabled={!form.title.trim()}>Ajouter l’idée</Button>
      </form>
    </Modal>
  )
}

function Editor({ content: c, onClose }) {
  const { state, dispatch } = useStore()
  const { patch, move, publish } = useContentActions()
  const [feedback, setFeedback] = useState('')
  const [link, setLink] = useState('')
  const idx = STAGE_IDS.indexOf(c.stage)
  const next = STAGE_IDS[idx + 1]
  const missing = missingParts(c)
  const assets = state.creativeAssets || []
  const montages = state.montages || []

  function remove() {
    dispatch({ type: 'DELETE_ENTITY', payload: { collection: COLLECTION, id: c.id } })
    onClose()
    toastUndo('Contenu supprimé', () => dispatch({ type: 'RESTORE_ITEMS', payload: { [COLLECTION]: [c] } }))
  }

  return (
    <SidePanel onClose={onClose}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className={LABEL}>{STAGES[c.stage].label} · {CONTENT_FORMATS[c.format]} · {CONTENT_CHANNELS[c.channel]}</p>
          <input aria-label="Sujet" className="w-full bg-transparent text-[20px] font-semibold text-[var(--text-primary)] outline-none" value={c.title} onChange={e => patch(c.id, { title: e.target.value })} />
        </div>
        <Button variant="ghost" size="sm" onClick={onClose}>Fermer</Button>
      </div>

      {c.feedback && <p className="rounded-xl p-3 text-sm" style={{ background: 'var(--yellow-bg)', color: 'var(--yellow-deep)' }}><span className="font-semibold">À corriger :</span> {c.feedback}</p>}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <label><span className={LABEL}>Format</span><select className={FIELD} value={c.format} onChange={e => patch(c.id, { format: e.target.value })}>{Object.entries(CONTENT_FORMATS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label><span className={LABEL}>Canal</span><select className={FIELD} value={c.channel} onChange={e => patch(c.id, { channel: e.target.value })}>{Object.entries(CONTENT_CHANNELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label><span className={LABEL}>Date prévue</span><input type="date" className={FIELD} value={c.scheduledDate || ''} onChange={e => patch(c.id, { scheduledDate: e.target.value || null })} /></label>
      </div>
      <label className="block"><span className={LABEL}>Accroche</span><input className={FIELD} value={c.hook || ''} onChange={e => patch(c.id, { hook: e.target.value })} placeholder="La première phrase, celle qui arrête le défilement" /></label>
      <label className="block"><span className={LABEL}>Script</span><textarea className={`${FIELD} min-h-[200px] leading-relaxed`} value={c.script || ''} onChange={e => patch(c.id, { script: e.target.value })} placeholder="Le texte complet" /></label>

      <section className="space-y-2">
        <span className={LABEL}>Visuel</span>
        {montages.length > 0 && (
          <select aria-label="Montage" className={FIELD} value={c.montageId || ''} onChange={e => patch(c.id, { montageId: e.target.value || null })}>
            <option value="">Aucun montage</option>{montages.map(m => <option key={m.id} value={m.id}>{m.title}</option>)}
          </select>
        )}
        {assets.length ? (
          <div className="grid max-h-56 grid-cols-4 gap-2 overflow-y-auto sm:grid-cols-6">
            {assets.map(a => {
              const on = (c.assetIds || []).includes(a.id)
              return (
                <button key={a.id} type="button" aria-pressed={on} aria-label={a.title} title={a.title} onClick={() => patch(c.id, { assetIds: toggle(c.assetIds || [], a.id) })}
                  className={`relative overflow-hidden rounded-xl ${on ? 'ring-2 ring-[var(--accent)]' : 'opacity-70 hover:opacity-100'}`}>
                  <MediaThumb item={thumbOf(a)} kind={a.kind} className="aspect-square" />
                  {on && <span className="absolute right-1 top-1 rounded-full bg-[var(--accent)] p-0.5 text-[var(--on-accent)]"><Check size={10} /></span>}
                </button>
              )
            })}
          </div>
        ) : <p className="text-sm text-[var(--text-tertiary)]">Aucun asset dans le Studio. Ajoute-les dans l’onglet Assets.</p>}
      </section>
      <label className="block"><span className={LABEL}>Notes</span><textarea className={`${FIELD} min-h-[60px]`} value={c.notes || ''} onChange={e => patch(c.id, { notes: e.target.value })} /></label>

      <div className="space-y-3 border-t border-[var(--border-soft)] pt-4">
        {c.stage === 'validation' && (
          <>
            {missing.length > 0 && <p className="text-sm text-[var(--yellow-deep)]">Il manque {missing.join(' et ')}.</p>}
            <textarea aria-label="Corrections" className={`${FIELD} min-h-[60px]`} value={feedback} onChange={e => setFeedback(e.target.value)} placeholder="Corrections à demander" />
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => move(c, 'publication')}><Check size={14} /> Valider</Button>
              <Button variant="outline" disabled={!feedback.trim()} onClick={() => { if (move(c, 'script', feedback.trim())) setFeedback('') }}>Renvoyer au script</Button>
            </div>
          </>
        )}
        {c.stage === 'publication' && !c.publishedAt && (
          <div className="flex flex-wrap gap-2">
            <input aria-label="Lien de la publication" className={`${FIELD} flex-1`} style={{ minWidth: 200 }} value={link} onChange={e => setLink(e.target.value)} placeholder="Lien de la publication (facultatif)" />
            <Button onClick={() => { if (publish(c, link)) onClose() }}><Send size={14} /> C’est publié</Button>
          </div>
        )}
        {c.publishedUrl && <a href={c.publishedUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--accent)] hover:underline"><ExternalLink size={13} /> Voir la publication</a>}
        <div className="flex flex-wrap items-center gap-2">
          {idx > 0 && !c.publishedAt && <Button variant="ghost" size="sm" onClick={() => move(c, STAGE_IDS[idx - 1])}><ArrowLeft size={13} /> {STAGES[STAGE_IDS[idx - 1]].label}</Button>}
          {next && next !== 'publication' && <Button size="sm" variant="outline" onClick={() => move(c, next)}>{STAGES[next].label} <ArrowRight size={13} /></Button>}
          <Button variant="ghost" size="sm" className="ml-auto text-[var(--red-deep)]" onClick={remove}><Trash2 size={13} /> Supprimer</Button>
        </div>
      </div>
    </SidePanel>
  )
}

function ContentCard({ content: c, onOpen }) {
  const { state } = useStore()
  const today = localDateStr()
  const where = state.clients.find(x => x.id === c.clientId)?.name || state.projects.find(p => p.id === c.projectId)?.name
  const late = c.scheduledDate && c.scheduledDate < today && !c.publishedAt
  const asset = (state.creativeAssets || []).find(a => a.id === c.assetIds?.[0])
  return (
    <button type="button" onClick={onOpen} className="w-full space-y-2 rounded-2xl bg-[var(--bg-card)] p-3 text-left shadow-[var(--shadow-card)] transition-shadow hover:shadow-[var(--shadow-card-hover)]">
      {asset && <MediaThumb item={thumbOf(asset)} kind={asset.kind} className="aspect-video rounded-xl" />}
      <span className="line-clamp-3 block text-sm font-semibold leading-snug text-[var(--text-primary)]">{c.title}</span>
      {c.hook && <span className="line-clamp-2 block text-xs text-[var(--text-secondary)]">{c.hook}</span>}
      <span className="block text-xs text-[var(--text-tertiary)]">{[CONTENT_FORMATS[c.format], CONTENT_CHANNELS[c.channel], where].filter(Boolean).join(' · ')}</span>
      {(c.scheduledDate || c.createdBy || c.feedback) && (
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          {c.scheduledDate && <span className="inline-flex items-center gap-1" style={{ color: late ? 'var(--red-deep)' : 'var(--text-secondary)' }}><CalendarDays size={11} /> {day(c.scheduledDate)}{late ? ', en retard' : ''}</span>}
          {c.createdBy && <span className="inline-flex items-center gap-1 text-[var(--text-tertiary)]"><Bot size={11} /> {c.createdBy}</span>}
          {c.feedback && <span className="font-medium text-[var(--yellow-deep)]">À corriger</span>}
        </span>
      )}
    </button>
  )
}

export default function Chaine({ adding, setAdding }) {
  const { state } = useStore()
  const [openId, setOpenId] = useState(null)
  const [project, setProject] = useState('')
  const list = useMemo(() => (state.contents || []).filter(c => !project || c.projectId === project), [state.contents, project])
  const stats = contentStats(list, localDateStr())
  const opened = (state.contents || []).find(c => c.id === openId)
  return (
    <div className="space-y-4">
      <select aria-label="Entreprise" className={`${FIELD} sm:w-56`} value={project} onChange={e => setProject(e.target.value)}>
        <option value="">Toutes les entreprises</option>{state.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <div className="-mx-3 flex snap-x gap-3 overflow-x-auto px-3 pb-2 sm:mx-0 sm:px-0">
        {STAGE_IDS.map(s => (
          <section key={s} aria-label={STAGES[s].label} className="w-[78vw] shrink-0 snap-center space-y-2 rounded-[20px] bg-[rgba(var(--ink),0.03)] p-2.5 sm:w-auto sm:min-w-[180px] sm:flex-1">
            <header className="px-1.5 pt-1">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">{STAGES[s].label} <span className="text-[var(--text-tertiary)]">{stats.byStage[s].length}</span></h2>
              <p className="text-xs text-[var(--text-tertiary)]">{STAGES[s].hint}</p>
            </header>
            {stats.byStage[s].map(c => <ContentCard key={c.id} content={c} onOpen={() => setOpenId(c.id)} />)}
            {s === 'idee' && <Button variant="ghost" size="sm" className="w-full" onClick={() => setAdding(true)}>+ Ajouter une idée</Button>}
          </section>
        ))}
      </div>
      {stats.published.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Publiés <span className="text-[var(--text-tertiary)]">{stats.published.length}</span></h2>
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">{stats.published.slice(0, 8).map(c => <ContentCard key={c.id} content={c} onOpen={() => setOpenId(c.id)} />)}</div>
        </section>
      )}
      {adding && <NewContent onClose={() => setAdding(false)} onCreated={id => { setAdding(false); setOpenId(id) }} />}
      {opened && <Editor key={opened.id} content={opened} onClose={() => setOpenId(null)} />}
    </div>
  )
}
