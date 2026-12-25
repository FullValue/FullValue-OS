// Mémoire d'un client : ce que les agents lisent avant de travailler. Leurs propres ajouts attendent ta relecture.
import { useState } from 'react'
import { Bot, Check, ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react'
import { useStore } from '@/store/useStore'
import { GAP_LABELS, MEMORY_KINDS, SECRET_MESSAGE, looksLikeSecret, memoriesOf, memoryGaps } from '@/lib/clientMemory'
import { interactionsOf } from '@/lib/crm'
import { cleanUrl } from '@/lib/missions'
import { toast, toastUndo } from '@/lib/toast'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'

const COLLECTION = 'clientMemories'

function Form({ initial, kind, onSave, onCancel }) {
  const [title, setTitle] = useState(initial?.title || '')
  const [content, setContent] = useState(initial?.content || '')
  const [url, setUrl] = useState(initial?.url || '')
  const secret = looksLikeSecret(title, content, url)
  function submit(e) {
    e.preventDefault()
    if (!title.trim() || secret) return
    const raw = url.trim()
    const clean = raw ? cleanUrl(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`) : null
    if (raw && !clean) return toast.error('Lien invalide : colle une adresse complète (https://…).')
    onSave({ title: title.trim(), content: content.trim(), url: clean })
  }
  return (
    <form onSubmit={submit} className="space-y-2">
      <Input autoFocus value={title} onChange={e => setTitle(e.target.value)} placeholder={kind === 'acces' ? 'Shopify : accès collaborateur' : 'Titre'} aria-label="Titre" />
      <Textarea value={content} onChange={e => setContent(e.target.value)} rows={3} placeholder={MEMORY_KINDS[kind].hint} aria-label="Détail" />
      <Input value={url} onChange={e => setUrl(e.target.value)} placeholder="Lien (facultatif)" aria-label="Lien" />
      {secret && <p role="alert" className="text-xs font-medium text-[var(--red-deep)]">{SECRET_MESSAGE}</p>}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={!title.trim() || secret}>Enregistrer</Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>Annuler</Button>
      </div>
    </form>
  )
}

export default function ClientMemory({ client }) {
  const { state, dispatch } = useStore()
  const [adding, setAdding] = useState(null)
  const [editing, setEditing] = useState(null)
  const all = memoriesOf(state.clientMemories, client.id)
  const toConfirm = all.filter(m => m.confirmed === false)
  const gaps = memoryGaps(state, client)
  const decisions = interactionsOf(state.clientInteractions, client.id).filter(i => i.kind === 'decision').slice(0, 5)
  const update = (id, patch) => dispatch({ type: 'UPDATE_ENTITY', payload: { collection: COLLECTION, id, patch } })

  function add(kind, data) {
    dispatch({ type: 'ADD_ENTITY', payload: { collection: COLLECTION, item: { clientId: client.id, kind, ...data, confirmed: true, updatedAt: new Date().toISOString() } } })
    setAdding(null)
  }
  function remove(m) {
    dispatch({ type: 'DELETE_ENTITY', payload: { collection: COLLECTION, id: m.id } })
    toastUndo('Retiré de la mémoire', () => dispatch({ type: 'RESTORE_ITEMS', payload: { [COLLECTION]: [m] } }))
  }

  const row = m => editing === m.id ? (
    <Form key={m.id} initial={m} kind={m.kind} onCancel={() => setEditing(null)} onSave={d => { update(m.id, { ...d, confirmed: true }); setEditing(null) }} />
  ) : (
    <div key={m.id} className="flex items-start gap-2">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-[var(--text-primary)]">{m.title}</p>
        {m.content && <p className="whitespace-pre-wrap text-sm text-[var(--text-secondary)]">{m.content}</p>}
        {m.url && <a href={m.url} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"><ExternalLink size={11} className="shrink-0" /><span className="truncate">{m.url}</span></a>}
        {m.createdBy && <p className="mt-0.5 flex items-center gap-1 text-xs text-[var(--text-tertiary)]"><Bot size={11} /> {m.createdBy}{m.source ? ` · ${m.source}` : ''}</p>}
      </div>
      {m.confirmed === false && <Button size="sm" variant="outline" onClick={() => update(m.id, { confirmed: true })}><Check size={13} /> C’est juste</Button>}
      <Button size="icon-sm" variant="ghost" aria-label={`Modifier « ${m.title} »`} onClick={() => setEditing(m.id)}><Pencil size={12} /></Button>
      <Button size="icon-sm" variant="ghost" aria-label={`Retirer « ${m.title} »`} onClick={() => remove(m)}><Trash2 size={12} /></Button>
    </div>
  )

  return (
    <div className="space-y-4 p-4">
      <p className="text-sm text-[var(--text-secondary)]">
        Chaque agent lit cette page avant de travailler pour {client.shortName || client.name}.{gaps.length > 0 && <> Il manque encore <span className="font-medium text-[var(--text-primary)]">{gaps.map(g => GAP_LABELS[g]).join(', ')}</span>.</>}
      </p>

      {toConfirm.length > 0 && (
        <Card className="space-y-3 p-5" style={{ background: 'var(--yellow-bg)' }}>
          <h3 className="text-sm font-semibold text-[var(--yellow-deep)]">Noté par un agent, à relire</h3>
          {toConfirm.map(row)}
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {Object.entries(MEMORY_KINDS).map(([kind, k]) => {
          const items = all.filter(m => m.kind === kind && m.confirmed !== false)
          return (
            <Card key={kind} className="space-y-3 p-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]"><span aria-hidden="true">{k.emoji}</span> {k.label}</h3>
                {adding !== kind && <Button size="xs" variant="ghost" onClick={() => setAdding(kind)}><Plus size={12} /> Ajouter</Button>}
              </div>
              {kind === 'contexte' && client.brief && <p className="line-clamp-6 whitespace-pre-wrap text-sm text-[var(--text-secondary)]">{client.brief}</p>}
              {items.map(row)}
              {kind === 'decision' && decisions.map(d => (
                <p key={d.id} className="text-sm text-[var(--text-secondary)]">{d.summary} <span className="text-xs text-[var(--text-tertiary)]">(fil, {new Date(d.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })})</span></p>
              ))}
              {!items.length && adding !== kind && !(kind === 'contexte' && client.brief) && !(kind === 'decision' && decisions.length) && <p className="text-sm text-[var(--text-tertiary)]">{k.hint}</p>}
              {adding === kind && <Form kind={kind} onSave={d => add(kind, d)} onCancel={() => setAdding(null)} />}
            </Card>
          )
        })}
      </div>
    </div>
  )
}
