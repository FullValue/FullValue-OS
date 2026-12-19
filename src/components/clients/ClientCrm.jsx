// CRM d'une fiche client : interlocuteurs, prochaine action et fil d'échanges.
// Le fil se remplit à la main ou par Muse / Haiku via l'outil MCP « enregistrer_echange ».
import { useState } from 'react'
import { Plus, X, Phone, Mail, MessageCircle, Trash2, ListPlus, Bot, Check, CalendarClock } from 'lucide-react'
import { useStore } from '@/store/useStore'
import { localDateStr } from '@/lib/backup'
import { INTERACTION_KINDS, interactionsOf, normalizePhone } from '@/lib/crm'
import { toast, toastUndo } from '@/lib/toast'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/select'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'

const newContact = () => ({ id: Math.random().toString(36).slice(2, 10), name: '', role: '', phone: '', email: '' })

// ─── Éditeur d'interlocuteurs (formulaire de la fiche) ───────────────────────

export function ContactsEditor({ value, onChange }) {
  const set = (i, patch) => onChange(value.map((k, j) => (j === i ? { ...k, ...patch } : k)))
  return (
    <div className="space-y-2">
      {value.map((k, i) => (
        <div key={k.id} className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--border-medium)] p-2.5">
          <Input value={k.name} onChange={e => set(i, { name: e.target.value })} placeholder="Nom" aria-label="Nom de l'interlocuteur" />
          <div className="flex gap-2">
            <Input value={k.role} onChange={e => set(i, { role: e.target.value })} placeholder="Rôle" aria-label="Rôle" className="min-w-0" />
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Retirer l'interlocuteur" onClick={() => onChange(value.filter((_, j) => j !== i))}
              className="shrink-0 text-[var(--text-tertiary)] hover:text-[var(--red-deep)]"><X size={14} /></Button>
          </div>
          <Input type="tel" value={k.phone} onChange={e => set(i, { phone: e.target.value })} placeholder="Téléphone / WhatsApp" aria-label="Téléphone" />
          <Input type="email" value={k.email} onChange={e => set(i, { email: e.target.value })} placeholder="Email" aria-label="Email" />
        </div>
      ))}
      <Button type="button" variant="ghost" size="sm" onClick={() => onChange([...value, newContact()])}
        className="h-8 gap-1 rounded-full border border-dashed border-[var(--border-strong)] px-3 text-xs text-[var(--text-secondary)]">
        <Plus size={12} /> Interlocuteur
      </Button>
    </div>
  )
}

// ─── Pastilles d'interlocuteurs (appel, WhatsApp, mail) ──────────────────────

export function ContactChips({ client }) {
  const contacts = (client.contacts || []).filter(k => k.name || k.phone || k.email)
  if (!contacts.length) return null
  return (
    <div className="flex flex-wrap items-center gap-2">
      {contacts.map(k => (
        <span key={k.id} className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-medium)] bg-[var(--bg-card)] py-1 pl-2.5 pr-1.5 text-xs">
          <span className="font-medium text-[var(--text-primary)]">{k.name || k.phone || k.email}</span>
          {k.role && <span className="text-[var(--text-tertiary)]">· {k.role}</span>}
          {k.phone && <a href={`tel:${k.phone.replace(/\s/g, '')}`} aria-label={`Appeler ${k.name || k.phone}`} title={k.phone} className="rounded-full p-1 text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"><Phone size={11} /></a>}
          {k.phone && <a href={`https://wa.me/${normalizePhone(k.phone)}`} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${k.name || k.phone}`} className="rounded-full p-1 text-[var(--text-tertiary)] hover:text-[var(--green-deep)]"><MessageCircle size={11} /></a>}
          {k.email && <a href={`mailto:${k.email}`} aria-label={`Écrire à ${k.email}`} title={k.email} className="rounded-full p-1 text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"><Mail size={11} /></a>}
        </span>
      ))}
    </div>
  )
}

// ─── Prochaine action ────────────────────────────────────────────────────────

export function NextActionCard({ client, accent }) {
  const { dispatch } = useStore()
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(client.nextAction || '')
  const [date, setDate] = useState(client.nextActionDate || '')
  const today = localDateStr()
  const late = client.nextActionDate && client.nextActionDate < today
  const due = client.nextActionDate && client.nextActionDate <= today

  const save = patch => dispatch({ type: 'UPDATE_CLIENT', payload: { id: client.id, ...patch } })

  function submit(e) {
    e.preventDefault()
    save({ nextAction: text.trim() || null, nextActionDate: date || null })
    setEditing(false)
  }

  function done() {
    dispatch({ type: 'ADD_ENTITY', payload: { collection: 'clientInteractions', item: { clientId: client.id, kind: 'decision', summary: `Fait : ${client.nextAction || 'relance'}`, at: new Date().toISOString(), createdBy: 'moi' } } })
    save({ nextAction: null, nextActionDate: null })
    setText(''); setDate('')
    toast.success('Action notée dans le fil')
  }

  if (editing) {
    return (
      <form onSubmit={submit} className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border-medium)] bg-[var(--bg-card)] p-2.5">
        <Input autoFocus value={text} onChange={e => setText(e.target.value)} placeholder="Ex. : relancer pour le devis" className="h-9 min-w-0 flex-1" aria-label="Prochaine action" />
        <Input type="date" value={date} onChange={e => setDate(e.target.value)} className="h-9 w-40" aria-label="Date de relance" />
        <Button type="submit" size="sm" className="h-9">Enregistrer</Button>
        <Button type="button" variant="ghost" size="sm" className="h-9" onClick={() => setEditing(false)}>Annuler</Button>
      </form>
    )
  }

  return (
    <div className="flex items-center gap-3 rounded-xl border px-3 py-2.5" style={{ background: due ? 'rgba(255,176,136,0.08)' : 'var(--bg-card)', borderColor: due ? 'var(--orange-deep)' : 'var(--border-medium)' }}>
      <CalendarClock size={15} style={{ color: due ? 'var(--orange-deep)' : accent }} className="shrink-0" />
      <button type="button" onClick={() => setEditing(true)} className="min-w-0 flex-1 text-left">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">Prochaine action</p>
        <p className="truncate text-sm text-[var(--text-primary)]">
          {client.nextAction || <span className="text-[var(--text-tertiary)]">Aucune : clique pour en fixer une</span>}
          {client.nextActionDate && (
            <span className="ml-2 text-xs" style={{ color: due ? 'var(--orange-deep)' : 'var(--text-tertiary)' }}>
              {late ? 'en retard · ' : ''}{new Date(client.nextActionDate + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}
            </span>
          )}
        </p>
      </button>
      {client.nextAction && <Button size="sm" variant="outline" onClick={done} className="shrink-0"><Check size={12} /> Fait</Button>}
    </div>
  )
}

// ─── Onglet Fil ──────────────────────────────────────────────────────────────

function fmt(at) {
  const d = new Date(at)
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: d.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined })
    + (at.length > 10 ? ` · ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : '')
}

export function FilTab({ client, accent }) {
  const { state, dispatch } = useStore()
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState('message')
  const [day, setDay] = useState(localDateStr())
  const [summary, setSummary] = useState('')
  const [request, setRequest] = useState('')
  const [todo, setTodo] = useState('')
  const items = interactionsOf(state.clientInteractions, client.id)

  function add(e) {
    e.preventDefault()
    if (!summary.trim()) return toast.error('Résume l’échange en une phrase.')
    const at = day === localDateStr() ? new Date().toISOString() : day
    dispatch({ type: 'ADD_ENTITY', payload: { collection: 'clientInteractions', item: {
      clientId: client.id, kind, at, summary: summary.trim(), request: request.trim() || null, action: todo.trim() || null, createdBy: 'moi',
    } } })
    setSummary(''); setRequest(''); setTodo(''); setOpen(false)
    toast.success('Ajouté au fil')
  }

  function remove(item) {
    dispatch({ type: 'DELETE_ENTITY', payload: { collection: 'clientInteractions', id: item.id } })
    toastUndo('Échange supprimé', () => dispatch({ type: 'RESTORE_ITEMS', payload: { clientInteractions: [item] } }))
  }

  function toTask(item) {
    dispatch({ type: 'ADD_TASK', payload: { title: item.action, status: 'todo', clientId: client.id, projectId: client.projectId || null, impact: 'medium' } })
    dispatch({ type: 'UPDATE_ENTITY', payload: { collection: 'clientInteractions', id: item.id, patch: { taskCreated: true } } })
    toast.success('Tâche créée')
  }

  return (
    <div className="space-y-3 p-4">
      <NextActionCard key={`${client.id}:${client.nextAction}:${client.nextActionDate}`} client={client} accent={accent} />
      <ContactChips client={client} />

      <div className="flex items-center justify-between pt-1">
        <p className="text-[10px] uppercase tracking-wider text-[var(--text-tertiary)]">{items.length} échange{items.length > 1 ? 's' : ''}</p>
        {!open && <Button size="sm" onClick={() => setOpen(true)}><Plus size={12} /> Noter un échange</Button>}
      </div>

      {open && (
        <Card className="space-y-2.5 rounded-xl p-3">
          <form onSubmit={add} className="space-y-2.5">
            <div className="flex gap-2">
              <NativeSelect value={kind} onChange={e => setKind(e.target.value)} className="h-9 w-40" aria-label="Type d'échange">
                {Object.entries(INTERACTION_KINDS).map(([k, v]) => <option key={k} value={k}>{v.emoji} {v.label}</option>)}
              </NativeSelect>
              <Input type="date" value={day} onChange={e => setDay(e.target.value)} className="h-9 w-40" aria-label="Date" />
            </div>
            <Textarea autoFocus value={summary} onChange={e => setSummary(e.target.value)} rows={2} placeholder="Ce qui s'est dit, en une ou deux phrases" aria-label="Résumé" />
            <div className="grid gap-2 sm:grid-cols-2">
              <div><Label>Ce que le client demande</Label><Input value={request} onChange={e => setRequest(e.target.value)} placeholder="Optionnel" /></div>
              <div><Label>Action à faire</Label><Input value={todo} onChange={e => setTodo(e.target.value)} placeholder="Optionnel" /></div>
            </div>
            <div className="flex gap-2">
              <Button type="submit" size="sm">Ajouter au fil</Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>Annuler</Button>
            </div>
          </form>
        </Card>
      )}

      {items.length === 0 && !open && (
        <EmptyState icon={MessageCircle} title="Aucun échange pour l'instant" description="Note un appel ou un message, ou laisse Muse le faire après chaque conversation." />
      )}

      <ol className="relative space-y-2 border-l border-[var(--border-medium)] pl-4">
        {items.map(item => {
          const k = INTERACTION_KINDS[item.kind] || INTERACTION_KINDS.note
          return (
            <li key={item.id} className="group relative rounded-xl border border-[var(--border-medium)] bg-[var(--bg-card)] px-3 py-2.5">
              <span className="absolute -left-[25px] top-3 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--bg-sidebar)] text-[9px]">{k.emoji}</span>
              <div className="flex items-center gap-2 text-[11px] text-[var(--text-tertiary)]">
                <span className="font-semibold text-[var(--text-secondary)]">{k.label}</span>
                {item.contact && <span>· {item.contact}</span>}
                <span>· {fmt(item.at)}</span>
                {item.createdBy && item.createdBy !== 'moi' && <span className="inline-flex items-center gap-1"><Bot size={10} /> {item.createdBy}</span>}
                <Button variant="ghost" size="icon-sm" onClick={() => remove(item)} aria-label="Supprimer l'échange"
                  className="ml-auto h-6 w-6 opacity-0 text-[var(--text-tertiary)] hover:text-[var(--red-deep)] group-hover:opacity-100"><Trash2 size={11} /></Button>
              </div>
              <p className="mt-0.5 whitespace-pre-wrap text-sm text-[var(--text-primary)]">{item.summary}</p>
              {item.request && <p className="mt-1 text-xs text-[var(--text-secondary)]"><span className="font-medium">Demande :</span> {item.request}</p>}
              {item.action && (
                <div className="mt-1 flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <span><span className="font-medium">À faire :</span> {item.action}</span>
                  {item.taskCreated
                    ? <span className="text-[var(--text-tertiary)]">· tâche créée</span>
                    : <Button variant="ghost" size="sm" onClick={() => toTask(item)} className="h-6 gap-1 px-2 text-[11px]"><ListPlus size={11} /> En tâche</Button>}
                </div>
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}
