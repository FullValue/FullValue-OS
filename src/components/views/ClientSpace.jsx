import { localDateStr } from '@/lib/backup'
import { accentText } from '@/lib/colors'
import { useState, useRef, useEffect } from 'react'
import {
  Plus, Kanban, FileText, Paperclip,
  Receipt, Trash2, Archive, Check, X, ExternalLink,
  Zap, Play, CalendarDays, MessagesSquare, Pencil, ArchiveRestore, Brain,
} from 'lucide-react'
import ClientLinks from '@/components/clients/ClientLinks'
import ClientMemory from '@/components/clients/ClientMemory'
import { FilTab, ContactsEditor, NextActionCard } from '@/components/clients/ClientCrm'
import { cleanContacts, lastContactAt, CLIENT_COLORS } from '@/lib/crm'
import ColorPicker from '@/components/clients/ColorPicker'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'
import { displayStatus, eur, kindOf, totals } from '@/lib/billing'
import Facturation from '@/components/views/Facturation'
import { useStore } from '@/store/useStore'
import ViewContainer from '@/views/ViewContainer'
import Drawer from '@/components/ui/Drawer'
import FileUploader from '@/components/files/FileUploader'
import FilePreview from '@/components/files/FilePreview'
import YouTubeThumbnail from '@/components/youtube/YouTubeThumbnail'
import YouTubeEmbed from '@/components/youtube/YouTubeEmbed'
import AddYouTubeForm from '@/components/youtube/AddYouTubeForm'
import BulkImportInterface from '@/components/import/BulkImportInterface'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/select'
import { Card } from '@/components/ui/card'
import { UIBadge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/empty-state'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody } from '@/components/ui/dialog'
import { toast, toastUndo } from '@/lib/toast'

// ─── Constants ────────────────────────────────────────────────────────────────

const STATUS_LABELS = {
  prospect: { label: 'Prospect', color: '#A8D4F0' },
  onboarding: { label: 'Onboarding', color: '#FFD66B' },
  active: { label: 'Actif', color: 'var(--green-deep)' },
  paused: { label: 'Pause', color: '#FFB088' },
  completed: { label: 'Terminé', color: '#8B7CFF' },
  archived: { label: 'Archivé', color: '#5C5A58' },
}

const ACTIVITY_TYPES = ['E-commerce', 'Service B2B', 'Santé', 'Restauration', 'Retail', 'Tech', 'Immobilier', 'Autre']

const CLIENT_TABS = [
  { id: 'fil', label: 'Fil', Icon: MessagesSquare },
  { id: 'memoire', label: 'Mémoire', Icon: Brain },
  { id: 'taches', label: 'Tâches', Icon: Kanban },
  { id: 'docs', label: 'Docs et notes', Icon: Paperclip },
  { id: 'factures', label: 'Factures', Icon: Receipt },
]

const DOC_TYPES = ['doc', 'pdf', 'lien', 'spreadsheet', 'design']
const DOC_ICONS = { doc: '📝', pdf: '📕', lien: '🔗', spreadsheet: '📊', design: '🎨' }

// Mapping statut → variante sémantique de <UIBadge> (le sens dicte la couleur)
const STATUS_BADGE_VARIANT = {
  prospect: 'violet',
  onboarding: 'yellow',
  active: 'green',
  paused: 'orange',
  completed: 'blue',
  archived: 'default',
}

function formatDuration(s) {
  if (!s) return '0m'
  const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60)
  return h > 0 ? `${h}h${m > 0 ? m + 'm' : ''}` : `${m}m`
}

function getWeekStart() {
  const d = new Date(); d.setHours(0,0,0,0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d
}

// ─── Inline date editor ───────────────────────────────────────────────────────

function InlineDateEditor({ value, onSave, placeholder, color }) {
  const [editing, setEditing] = useState(false)
  const inputRef = useRef(null)

  useEffect(() => { if (editing) inputRef.current?.focus() }, [editing])

  if (editing) {
    return (
      <Input
        ref={inputRef}
        type="date"
        defaultValue={value || ''}
        onBlur={e => { onSave(e.target.value || null); setEditing(false) }}
        onKeyDown={e => { if (e.key === 'Escape') setEditing(false) }}
        className="h-7 w-auto rounded-lg bg-transparent px-2 font-mono text-xs shadow-none focus:bg-transparent focus:ring-0"
        style={{ color: 'var(--text-secondary)' }}
      />
    )
  }

  if (!value) {
    return (
      <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(true)} className="h-auto p-0 text-[11px] text-[var(--text-tertiary)] hover:bg-transparent hover:opacity-70"
        style={{ color: 'var(--text-tertiary)' }}>
        {placeholder}
      </Button>
    )
  }

  return (
    <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(true)} className="h-auto p-0 text-[11px] font-mono hover:bg-transparent hover:opacity-70"
      style={{ color: color || 'var(--text-secondary)' }}>
      {new Date(value).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}
    </Button>
  )
}

// ─── Session task picker ──────────────────────────────────────────────────────

function ClientSessionPicker({ client, tasks, onStart, onClose }) {
  const active = tasks.filter(t => t.clientId === client.id && t.status !== 'done')
  const URGENCY_ORDER = { critical: 0, 'very-urgent': 1, urgent: 2 }
  const sorted = [...active].sort((a, b) => (URGENCY_ORDER[a.urgency] ?? 9) - (URGENCY_ORDER[b.urgency] ?? 9))

  return (
    <>
      <div className="fixed inset-0 z-10" onClick={onClose} />
      <div className="absolute top-full left-0 mt-2 z-20 w-72 rounded-2xl overflow-hidden shadow-2xl"
        style={{ background: 'var(--bg-surface)', border: '1px solid var(--c-border)' }}>
        <div className="px-4 py-2.5" style={{ borderBottom: '1px solid var(--c-border)' }}>
          <p className="text-[10px] uppercase tracking-wider font-medium" style={{ color: 'var(--text-tertiary)' }}>
            Choisir une tâche
          </p>
        </div>
        <div className="max-h-56 overflow-y-auto">
          <Button type="button" variant="ghost" onClick={() => onStart(null, null)}
            className="h-auto w-full justify-start rounded-none px-4 py-2.5 text-left text-xs transition-colors hover:bg-[rgba(var(--ink),0.05)]"
            style={{ color: 'var(--text-tertiary)' }}>
            — Sans tâche spécifique
          </Button>
          {sorted.map(task => {
            const icon = task.urgency === 'critical' ? '🚨' : task.urgency === 'very-urgent' ? '🔥' : task.urgency === 'urgent' ? '⚡' : null
            return (
              <Button key={task.id} type="button" variant="ghost" onClick={() => onStart(null, task.id)}
                className="h-auto w-full justify-start gap-2 rounded-none px-4 py-2.5 text-left text-xs transition-colors hover:bg-[rgba(var(--ink),0.05)]"
                style={{ borderTop: '1px solid var(--c-border)', color: 'var(--text-secondary)' }}>
                {icon && <span className="flex-shrink-0">{icon}</span>}
                <span className="truncate flex-1">{task.title}</span>
                {task.status === 'inprogress' && (
                  <UIBadge variant="yellow" className="flex-shrink-0 rounded-full">En cours</UIBadge>
                )}
              </Button>
            )
          })}
          {sorted.length === 0 && (
            <p className="px-4 py-4 text-xs text-center" style={{ color: 'var(--text-tertiary)' }}>
              Aucune tâche active
            </p>
          )}
        </div>
      </div>
    </>
  )
}

// ─── Résumé de la fiche (au-dessus des onglets) ───────────────────────────────

function Stat({ label, main, sub, tone, onClick }) {
  return (
    <button type="button" onClick={onClick} disabled={!onClick}
      className="min-w-0 rounded-xl border border-[var(--border-medium)] bg-[var(--bg-card)] px-3 py-2.5 text-left transition-colors enabled:hover:border-[var(--border-strong)]">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">{label}</p>
      <p className="truncate font-mono text-lg font-semibold leading-tight text-[var(--text-primary)]">{main}</p>
      <p className="truncate text-[11px]" style={{ color: tone || 'var(--text-tertiary)' }}>{sub}</p>
    </button>
  )
}

function since(at) {
  const days = Math.floor((Date.now() - new Date(at).getTime()) / 86400000)
  return days <= 0 ? "aujourd'hui" : days === 1 ? 'hier' : `il y a ${days} j`
}

function ClientSummary({ client, accent, onTabChange, onStartTask }) {
  const { state, dispatch } = useStore()
  const [showPicker, setShowPicker] = useState(false)
  const today = localDateStr()
  const open = state.tasks.filter(t => t.clientId === client.id && t.status !== 'done')
  const late = open.filter(t => t.dueDate && t.dueDate < today).length
  const due = (state.clientInvoices || []).filter(d => d.clientId === client.id && kindOf(d) === 'invoice' && ['sent', 'overdue'].includes(displayStatus(d, today)))
  const overdue = due.filter(d => displayStatus(d, today) === 'overdue').length
  const last = lastContactAt(state.clientInteractions, client.id)
  const weekStart = getWeekStart()
  const weekTime = state.sessions.filter(s => s.clientId === client.id && new Date(s.date) >= weekStart).reduce((a, s) => a + s.duration, 0)
  const daysLeft = client.deadline ? Math.ceil((new Date(client.deadline) - new Date()) / 86400000) : null
  const deadlineColor = daysLeft == null ? accent : daysLeft < 0 ? 'var(--red-deep)' : daysLeft <= 7 ? 'var(--yellow-deep)' : accentText(accent)

  return (
    <div className="mb-4 space-y-3">
      <NextActionCard key={`${client.id}:${client.nextAction}:${client.nextActionDate}`} client={client} accent={accent} />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Tâches ouvertes" main={open.length} sub={late ? `${late} en retard` : 'aucune en retard'} tone={late ? 'var(--red-deep)' : null} onClick={() => onTabChange('taches')} />
        <Stat label="À encaisser" main={eur(due.reduce((a, d) => a + totals(d).ttc, 0))} sub={overdue ? `${overdue} facture${overdue > 1 ? 's' : ''} en retard` : `${due.length} facture${due.length > 1 ? 's' : ''} envoyée${due.length > 1 ? 's' : ''}`} tone={overdue ? 'var(--red-deep)' : null} onClick={() => onTabChange('factures')} />
        <Stat label="Dernier échange" main={last ? since(last) : '—'} sub={last ? new Date(last).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : 'rien de noté'} onClick={() => onTabChange('fil')} />
        <Stat label="Temps" main={formatDuration(weekTime)} sub="cette semaine" />
      </div>
      <ClientLinks client={client} />
      <div className="relative flex flex-wrap items-center gap-2">
        <Button onClick={() => setShowPicker(v => !v)} className="gap-2 font-semibold hover:opacity-90" style={{ background: accent, color: '#0a0a0a' }}>
          <Play size={13} strokeWidth={2.5} /> Lancer session
        </Button>
        {showPicker && (
          <ClientSessionPicker client={client} tasks={state.tasks} accent={accent}
            onStart={(_, taskId) => { setShowPicker(false); onStartTask?.(null, taskId) }} onClose={() => setShowPicker(false)} />
        )}
        <span className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-[var(--border-medium)] px-3 py-1.5 text-xs text-[var(--text-tertiary)]">
          <CalendarDays size={12} />
          {daysLeft !== null && <span className="font-mono font-semibold" style={{ color: deadlineColor }}>{daysLeft < 0 ? `+${Math.abs(daysLeft)}j` : `J-${daysLeft}`}</span>}
          <InlineDateEditor value={client.deadline} onSave={v => dispatch({ type: 'UPDATE_CLIENT', payload: { id: client.id, deadline: v } })} placeholder="Deadline remise" color={deadlineColor} />
        </span>
      </div>
    </div>
  )
}

// ─── Notes Tab ────────────────────────────────────────────────────────────────

function NotesTab({ client, accent }) {
  const { state, dispatch } = useStore()
  const [editing, setEditing] = useState(null)
  const [draft, setDraft] = useState('')
  const [showNew, setShowNew] = useState(false)
  const [newTitle, setNewTitle] = useState('')

  const notes = state.clientNotes.filter(n => n.clientId === client.id).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))

  function addNote() {
    if (!newTitle.trim()) return
    dispatch({ type: 'ADD_CLIENT_NOTE', payload: { clientId: client.id, title: newTitle.trim(), content: '' } })
    setNewTitle(''); setShowNew(false)
    toast.success('Note créée')
  }

  function saveNote(id) {
    dispatch({ type: 'UPDATE_CLIENT_NOTE', payload: { id, content: draft } })
    setEditing(null)
    toast.success('Note enregistrée')
  }

  function deleteNote(id) {
    const snap = state.clientNotes.find(n => n.id === id)
    dispatch({ type: 'DELETE_CLIENT_NOTE', payload: id })
    toastUndo('Note supprimée', () => dispatch({ type: 'RESTORE_ITEMS', payload: { clientNotes: [snap] } }))
  }

  return (
    <div className="p-4 space-y-3">
      <div className="flex items-center justify-between mb-1">
        <p className="text-[10px] text-[var(--text-tertiary)] uppercase tracking-wider">{notes.length} note{notes.length > 1 ? 's' : ''}</p>
        <Button size="sm" onClick={() => setShowNew(true)} style={{ background: accent + '18', color: accentText(accent) }}>
          <Plus size={12} /> Nouvelle note
        </Button>
      </div>

      {showNew && (
        <Card className="rounded-xl p-3">
          <Input autoFocus value={newTitle} onChange={e => setNewTitle(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addNote(); if (e.key === 'Escape') setShowNew(false) }} placeholder="Titre de la note..." />
          <div className="flex gap-2 mt-2">
            <Button size="sm" onClick={addNote} >Créer</Button>
            <Button variant="ghost" size="sm" onClick={() => setShowNew(false)}>Annuler</Button>
          </div>
        </Card>
      )}

      {notes.length === 0 && !showNew && (
        <EmptyState icon={FileText} title="Aucune note pour ce client" />
      )}

      {notes.map(note => (
        <div key={note.id} className="rounded-xl overflow-hidden group" style={{ background: 'var(--c-card)', border: '1px solid var(--c-border)' }}>
          <div className="flex items-center gap-2 px-4 py-3" style={{ borderBottom: editing === note.id ? '1px solid var(--c-border)' : 'none' }}>
            <span className="flex-1 text-sm font-medium text-[var(--text-primary)]">{note.title}</span>
            <span className="font-mono text-[10px] text-[var(--text-tertiary)]">{new Date(note.updatedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</span>
            <Button variant="subtle" size="xs" onClick={() => { setEditing(editing === note.id ? null : note.id); setDraft(note.content) }}>{editing === note.id ? 'Fermer' : 'Éditer'}</Button>
            <Button variant="ghost" size="icon-sm" onClick={() => deleteNote(note.id)} className="opacity-0 group-hover:opacity-100 text-[var(--text-tertiary)] hover:text-[var(--red-deep)]"><Trash2 size={12} /></Button>
          </div>
          {editing === note.id ? (
            <div className="p-4">
              <Textarea autoFocus value={draft} onChange={e => setDraft(e.target.value)} rows={8} placeholder="Markdown..." className="font-mono leading-relaxed" />
              <Button size="sm" onClick={() => saveNote(note.id)} className="mt-2">Enregistrer</Button>
            </div>
          ) : note.content ? (
            <div className="px-4 py-3"><p className="text-[var(--text-secondary)] text-xs leading-relaxed whitespace-pre-wrap line-clamp-3">{note.content}</p></div>
          ) : null}
        </div>
      ))}
    </div>
  )
}

// ─── Hub Docs Tab ─────────────────────────────────────────────────────────────

function HubTab({ client, accent }) {
  const { state, dispatch } = useStore()
  const [showForm, setShowForm] = useState(false)
  const [mode, setMode] = useState('lien') // 'lien' | 'upload' | 'youtube'
  const [name, setName] = useState('')
  const [type, setType] = useState('lien')
  const [url, setUrl] = useState('')
  const [desc, setDesc] = useState('')
  const [uploadedFile, setUploadedFile] = useState(null)
  const [uploadError, setUploadError] = useState('')
  const [playingId, setPlayingId] = useState(null)

  const docs = state.clientDocuments.filter(d => d.clientId === client.id)

  function addDoc() {
    if (!name.trim()) return
    const payload = { clientId: client.id, name: name.trim(), type: mode === 'upload' ? 'upload' : type, url: mode === 'upload' ? '' : url.trim(), description: desc.trim() }
    if (uploadedFile) Object.assign(payload, uploadedFile)
    dispatch({ type: 'ADD_CLIENT_DOCUMENT', payload })
    setName(''); setUrl(''); setDesc(''); setUploadedFile(null); setShowForm(false)
    toast.success('Document ajouté')
  }

  function handleYouTubeSubmit(data) {
    dispatch({ type: 'ADD_CLIENT_DOCUMENT', payload: { clientId: client.id, name: data.title, description: desc.trim(), ...data } })
    setDesc(''); setShowForm(false)
    toast.success('Vidéo ajoutée')
  }

  function deleteDoc(id) {
    const snap = state.clientDocuments.find(d => d.id === id)
    dispatch({ type: 'DELETE_CLIENT_DOCUMENT', payload: id })
    toastUndo('Document supprimé', () => dispatch({ type: 'RESTORE_ITEMS', payload: { clientDocuments: [snap] } }))
  }

  function resetForm() { setName(''); setUrl(''); setDesc(''); setUploadedFile(null); setMode('lien'); setShowForm(false) }

  return (
    <div className="p-4 space-y-3">
      <div className="flex items-center justify-between mb-1">
        <p className="text-[10px] text-[var(--text-tertiary)] uppercase tracking-wider">{docs.length} document{docs.length > 1 ? 's' : ''}</p>
        <Button size="sm" onClick={() => setShowForm(true)} style={{ background: accent + '18', color: accentText(accent) }}>
          <Plus size={12} /> Ajouter
        </Button>
      </div>

      {showForm && (
        <Card className="rounded-xl p-4 space-y-3">
          {/* Mode switch */}
          <div className="flex gap-2">
            {[['lien', '🔗 Lien'], ['upload', '📎 Fichier'], ['youtube', '▶ YouTube']].map(([m, label]) => (
              <Button key={m} type="button" variant="ghost" onClick={() => setMode(m)}
                className="flex-1 text-xs font-medium"
                style={mode === m ? { background: accent + '20', color: accentText(accent), border: `1px solid ${accent}40` } : { background: 'rgba(var(--ink),0.05)', color: 'var(--text-tertiary)' }}>
                {label}
              </Button>
            ))}
          </div>

          {mode === 'youtube' ? (
            <AddYouTubeForm
              onSubmit={handleYouTubeSubmit}
              onCancel={resetForm}
              extraFields={
                <div>
                  <Label>Description (optionnel)</Label>
                  <Input value={desc} onChange={e => setDesc(e.target.value)} placeholder="Contexte, notes..." />
                </div>
              }
            />
          ) : (
            <>
              {mode === 'upload' ? (
                uploadedFile ? (
                  <div className="rounded-xl px-4 py-3 flex items-center gap-3" style={{ background: 'rgba(168,230,189,0.1)', border: '1px solid rgba(168,230,189,0.2)' }}>
                    <span className="text-lg">✓</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-[var(--text-primary)] truncate">{uploadedFile.fileName}</p>
                      <p className="text-xs text-[var(--text-tertiary)]">Fichier prêt</p>
                    </div>
                    <Button type="button" variant="ghost" size="icon-sm" onClick={() => setUploadedFile(null)} className="text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]"><X size={14} /></Button>
                  </div>
                ) : (
                  <div>
                    <FileUploader
                      bucket="client-documents"
                      subPath={client.id}
                      onSuccess={r => { setUploadedFile(r); setUploadError(''); if (!name) setName(r.fileName) }}
                      onError={msg => setUploadError(msg)}
                    />
                    {uploadError && <p className="text-xs text-red mt-2">{uploadError}</p>}
                  </div>
                )
              ) : (
                <div className="flex gap-2 flex-wrap">
                  {DOC_TYPES.map(t => (
                    <Button key={t} type="button" variant="ghost" size="sm" onClick={() => setType(t)} className="px-2.5"
                      style={type === t ? { background: accent + '20', color: accentText(accent), border: `1px solid ${accent}40` } : { background: 'rgba(var(--ink),0.05)', color: 'var(--text-tertiary)' }}>
                      {DOC_ICONS[t]} {t}
                    </Button>
                  ))}
                </div>
              )}

              <Input value={name} onChange={e => setName(e.target.value)} placeholder="Nom du document *" />
              {mode === 'lien' && (
                <Input value={url} onChange={e => setUrl(e.target.value)} placeholder="URL (optionnel)" className="font-mono" />
              )}
              <Input value={desc} onChange={e => setDesc(e.target.value)} placeholder="Description (optionnel)" />
              <div className="flex gap-2">
                <Button onClick={addDoc} disabled={mode === 'upload' && !uploadedFile}
                  className="flex-1">
                  Ajouter
                </Button>
                <Button variant="ghost" onClick={resetForm} className="flex-1">Annuler</Button>
              </div>
            </>
          )}
        </Card>
      )}

      {docs.length === 0 && !showForm ? (
        <EmptyState icon={Paperclip} title="Aucun document" />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {docs.map(doc => (
            <div key={doc.id} className="rounded-xl group" style={{ background: 'var(--c-card)', border: '1px solid var(--c-border)' }}>
              {doc.type === 'youtube' && doc.youtubeId ? (
                <div className="p-3 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-[var(--text-primary)] truncate font-medium">{doc.name}</p>
                      {doc.youtubeChannel && <p className="text-[10px] text-[var(--text-tertiary)]">{doc.youtubeChannel}</p>}
                    </div>
                    <Button variant="ghost" size="icon-sm" onClick={() => deleteDoc(doc.id)} className="opacity-0 group-hover:opacity-100 flex-shrink-0 text-[var(--text-tertiary)] hover:text-[var(--red-deep)]">
                      <Trash2 size={12} />
                    </Button>
                  </div>
                  {playingId === doc.id ? (
                    <YouTubeEmbed youtubeId={doc.youtubeId} title={doc.name} />
                  ) : (
                    <YouTubeThumbnail youtubeId={doc.youtubeId} title={doc.name} onClick={() => setPlayingId(doc.id)} />
                  )}
                </div>
              ) : doc.filePath ? (
                <div className="p-3">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex-1 min-w-0 mr-2">
                      <p className="text-sm text-[var(--text-primary)] truncate font-medium">{doc.name}</p>
                      {doc.description && <p className="text-[10px] text-[var(--text-tertiary)] truncate">{doc.description}</p>}
                    </div>
                    <Button variant="ghost" size="icon-sm" onClick={() => deleteDoc(doc.id)} className="opacity-0 group-hover:opacity-100 flex-shrink-0 text-[var(--text-tertiary)] hover:text-[var(--red-deep)]">
                      <Trash2 size={12} />
                    </Button>
                  </div>
                  <FilePreview
                    bucket="client-documents"
                    filePath={doc.filePath}
                    fileName={doc.fileName}
                    fileSizeBytes={doc.fileSizeBytes}
                    fileMimeType={doc.fileMimeType}
                    onDelete={() => deleteDoc(doc.id)}
                  />
                </div>
              ) : (
                <div className="flex items-center gap-3 px-4 py-3">
                  <span className="text-lg flex-shrink-0">{DOC_ICONS[doc.type] || '📄'}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-[var(--text-primary)] truncate">{doc.name}</p>
                    {doc.description && <p className="text-[10px] text-[var(--text-tertiary)] truncate">{doc.description}</p>}
                  </div>
                  {doc.url && <a href={doc.url} target="_blank" rel="noopener noreferrer" className="p-1.5 text-[var(--text-tertiary)] hover:text-[var(--text-secondary)] transition-colors"><ExternalLink size={12} /></a>}
                  <Button variant="ghost" size="icon-sm" onClick={() => deleteDoc(doc.id)} className="opacity-0 group-hover:opacity-100 text-[var(--text-tertiary)] hover:text-[var(--red-deep)]"><Trash2 size={12} /></Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── Client Form ──────────────────────────────────────────────────────────────

function ClientForm({ initial = {}, onSubmit, onClose }) {
  const { state } = useStore()
  const [projectId, setProjectId] = useState(initial.projectId || (initial.id ? '' : state.projects[0]?.id || ''))
  const [name, setName] = useState(initial.name || '')
  const [shortName, setShortName] = useState(initial.shortName || '')
  const [city, setCity] = useState(initial.city || '')
  const [activityType, setActivityType] = useState(initial.activityType || '')
  const [status, setStatus] = useState(initial.status || 'active')
  const [startDate, setStartDate] = useState(initial.startDate || '')
  const [accentColor, setAccentColor] = useState(initial.accentColor || CLIENT_COLORS[0])
  const [contacts, setContacts] = useState(initial.contacts || [])

  function handleSubmit(e) {
    e.preventDefault()
    if (!name.trim()) return
    onSubmit({ name: name.trim(), shortName: shortName.trim(), city: city.trim(), activityType, status, projectId: projectId || null, startDate: startDate || localDateStr(), accentColor, contacts: cleanContacts(contacts) })
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div>
        <Label>Nom du client *</Label>
        <Input autoFocus value={name} onChange={e => setName(e.target.value)} placeholder="Cabinet médical Dr. Dupont" className="h-10" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>Nom court (switcher)</Label>
          <Input value={shortName} onChange={e => setShortName(e.target.value)} placeholder="Dr. Dupont" />
        </div>
        <div>
          <Label>Ville</Label>
          <Input value={city} onChange={e => setCity(e.target.value)} placeholder="Paris" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>Type d'activité</Label>
          <NativeSelect value={activityType} onChange={e => setActivityType(e.target.value)}>
            <option value="">— Sélectionner —</option>
            {ACTIVITY_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
          </NativeSelect>
        </div>
        <div>
          <Label>Statut</Label>
          <NativeSelect value={status} onChange={e => setStatus(e.target.value)}>
            {Object.entries(STATUS_LABELS).filter(([k]) => k !== 'archived' && (k !== 'prospect' || initial.status === 'prospect')).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </NativeSelect>
          <p className="mt-1 text-[11px] text-[var(--text-tertiary)]">Un prospect se suit dans Pipeline : la fiche se crée quand l'affaire est gagnée.</p>
        </div>
      </div>
      <div>
        <Label>Entreprise</Label>
        <NativeSelect value={projectId} onChange={e => setProjectId(e.target.value)}>
          <option value="">— Aucune —</option>
          {state.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </NativeSelect>
      </div>
      <div>
        <Label className="mb-2">Interlocuteurs</Label>
        <ContactsEditor value={contacts} onChange={setContacts} />
      </div>
      <div>
        <Label>Date de démarrage</Label>
        <Input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} />
      </div>
      <div>
        <Label className="mb-2">Couleur</Label>
        <ColorPicker value={accentColor} onChange={setAccentColor} />
      </div>
      <div className="flex gap-3 pt-2">
        <Button type="submit" className="flex-1 h-11">
          {initial.id ? 'Mettre à jour' : 'Créer le client'}
        </Button>
        <Button type="button" variant="ghost" onClick={onClose} className="flex-1 h-11">Annuler</Button>
      </div>
    </form>
  )
}

// ─── Settings Panel ───────────────────────────────────────────────────────────

function ClientSettingsDrawer({ client, onClose }) {
  const { state, dispatch } = useStore()
  const [confirmDelete, setConfirmDelete] = useState(false)

  const linked = ['clientNotes', 'clientDocuments', 'clientInvoices', 'appointments', 'clientInteractions', 'clientMemories']
    .reduce((n, k) => n + (state[k] || []).filter(x => x.clientId === client.id).length, 0)

  function restoreClient() {
    dispatch({ type: 'UPDATE_CLIENT', payload: { id: client.id, status: 'active' } })
    onClose()
    toast.success('Client désarchivé')
  }

  function archiveClient() {
    dispatch({ type: 'ARCHIVE_CLIENT', payload: client.id })
    onClose()
    toast.success('Client archivé')
  }

  function deleteClient() {
    const cascade = {
      clients: [client],
      clientNotes: state.clientNotes.filter(n => n.clientId === client.id),
      clientDocuments: state.clientDocuments.filter(d => d.clientId === client.id),
      clientInvoices: state.clientInvoices.filter(i => i.clientId === client.id),
      appointments: state.appointments.filter(a => a.clientId === client.id),
      clientInteractions: (state.clientInteractions || []).filter(i => i.clientId === client.id),
      clientMemories: (state.clientMemories || []).filter(m => m.clientId === client.id),
    }
    dispatch({ type: 'DELETE_CLIENT', payload: client.id })
    onClose()
    toastUndo('Client supprimé', () => dispatch({ type: 'RESTORE_ITEMS', payload: cascade }))
  }

  return (
    <div className="flex flex-col gap-4">
      <ClientForm
        initial={client}
        onClose={onClose}
        onSubmit={data => { dispatch({ type: 'UPDATE_CLIENT', payload: { id: client.id, ...data } }); onClose(); toast.success('Client mis à jour') }}
      />
      <div className="pt-4 flex flex-col gap-2" style={{ borderTop: '1px solid var(--c-border)' }}>
        {client.status === 'archived' ? (
          <Button variant="subtle" onClick={restoreClient} className="w-full justify-start px-4 h-10">
            <ArchiveRestore size={14} /> Désarchiver ce client
          </Button>
        ) : (
          <Button variant="subtle" onClick={archiveClient} className="w-full justify-start px-4 h-10">
            <Archive size={14} /> Archiver ce client
          </Button>
        )}
        {confirmDelete ? (
          <div className="space-y-2 rounded-xl p-3" style={{ background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.25)' }}>
            <p className="text-xs text-[var(--text-secondary)]">
              Supprimer « {client.name} » avec {linked} élément{linked > 1 ? 's' : ''} lié{linked > 1 ? 's' : ''} (notes, documents, factures, rendez-vous, échanges, mémoire) ? Ses tâches restent, sans client. Tu pourras annuler quelques secondes.
            </p>
            <div className="flex gap-2">
              <Button variant="danger" size="sm" onClick={deleteClient}>Supprimer</Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>Annuler</Button>
            </div>
          </div>
        ) : (
          <Button variant="danger" onClick={() => setConfirmDelete(true)} className="w-full justify-start px-4 h-10">
            <Trash2 size={14} /> Supprimer ce client
          </Button>
        )}
      </div>
    </div>
  )
}

// ─── Client Dashboard Shell ───────────────────────────────────────────────────

function ClientDashboard({ client, onStartTask }) {
  const { state, dispatch } = useStore()
  const [activeTab, setActiveTab] = useState('fil')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [importSuccess, setImportSuccess] = useState(null)

  const accent = client.accentColor || '#8B7CFF'
  const statusInfo = STATUS_LABELS[client.status] || STATUS_LABELS.prospect
  const clientTasks = state.tasks.filter(t => t.clientId === client.id)

  function handleTaskUpdate(id, updates) {
    dispatch({ type: 'UPDATE_TASK', payload: { id, ...updates } })
  }

  function handleTaskCreate(data) {
    dispatch({ type: 'ADD_TASK', payload: { ...data, clientId: client.id } })
  }

  function handleTaskDelete(id) {
    dispatch({ type: 'DELETE_TASK', payload: id })
  }

  return (
    <div className="flex flex-col flex-1">
      {/* Client header */}
      <div className="px-4 pt-4 pb-0 max-w-5xl mx-auto w-full">
        <div className="rounded-2xl p-4 mb-4 flex flex-wrap items-start gap-4" style={{ background: accent + '0D', border: `1px solid ${accent}20` }}>
          <Popover>
            <PopoverTrigger asChild>
              <button type="button" title="Changer la couleur" aria-label={`Changer la couleur de ${client.name}`}
                className="w-10 h-10 rounded-xl flex items-center justify-center text-lg font-bold flex-shrink-0 transition-transform hover:scale-105"
                style={{ background: accent + '25', color: accentText(accent) }}>
                {(client.shortName || client.name).charAt(0).toUpperCase()}
              </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-auto max-w-[260px] space-y-2 bg-[var(--bg-card)]">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-tertiary)]">Couleur du client</p>
              <ColorPicker value={accent} onChange={c => dispatch({ type: 'UPDATE_CLIENT', payload: { id: client.id, accentColor: c } })} />
            </PopoverContent>
          </Popover>
          <div className="min-w-[60%] flex-1 sm:min-w-0">
            <h2 className="text-lg font-semibold leading-tight" style={{ color: accentText(accent) }}>{client.name}</h2>
            <div className="flex items-center gap-2 mt-0.5 flex-wrap">
              <UIBadge variant={STATUS_BADGE_VARIANT[client.status] || 'default'} className="rounded-full">{statusInfo.label}</UIBadge>
              {client.startDate && <span className="text-[10px] text-[var(--text-tertiary)]">Démarré le {new Date(client.startDate).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</span>}
              {client.activityType && <span className="text-[10px] text-[var(--text-tertiary)]">{client.activityType}</span>}
            </div>
          </div>
          <div className="ml-auto flex flex-shrink-0 items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => { setImportSuccess(null); setImportOpen(true) }}
              className="rounded-xl px-2.5"
              style={{ color: accentText(accent), background: accent + '15' }}
            >
              <Zap size={12} strokeWidth={2} />
              Import
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setSettingsOpen(true)} className="rounded-xl px-2.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]" aria-label="Modifier ou supprimer le client">
              <Pencil size={12} /> <span className="hidden sm:inline">Modifier</span>
            </Button>
          </div>
        </div>

        <ClientSummary client={client} accent={accent} onTabChange={setActiveTab} onStartTask={onStartTask} />

        {/* Tabs */}
        <div className="flex items-center gap-0.5 overflow-x-auto" style={{ borderBottom: '1px solid var(--c-border)' }}>
          {CLIENT_TABS.map(tab => (
            <Button
              type="button"
              variant="ghost"
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`h-auto flex-shrink-0 gap-1.5 rounded-t-lg px-3 py-2 text-xs font-medium transition-all whitespace-nowrap ${activeTab === tab.id ? '' : 'text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]'}`}
              style={activeTab === tab.id ? { borderBottom: `2px solid ${accent}`, marginBottom: '-1px', color: accentText(accent) } : {}}
            >
              <tab.Icon size={12} />
              {tab.label}
            </Button>
          ))}
        </div>
      </div>

      {/* Tab content */}
      <div className="flex-1 max-w-5xl mx-auto w-full">
        {activeTab === 'fil' && <FilTab client={client} accent={accent} />}
        {activeTab === 'memoire' && <ClientMemory client={client} />}
        {activeTab === 'taches' && (
          <div className="p-4">
            <ViewContainer
              contextId={`client:${client.id}`}
              tasks={clientTasks}
              projects={state.projects}
              onTaskUpdate={handleTaskUpdate}
              onTaskCreate={handleTaskCreate}
              onTaskDelete={handleTaskDelete}
            />
          </div>
        )}
        {activeTab === 'docs' && (<><HubTab client={client} accent={accent} /><NotesTab client={client} accent={accent} /></>)}
        {activeTab === 'factures' && <Facturation clientId={client.id} />}
      </div>

      <Drawer isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} title="Modifier le client">
        <ClientSettingsDrawer client={client} onClose={() => setSettingsOpen(false)} />
      </Drawer>

      {/* Import bulk modal */}
      <Dialog open={importOpen} onOpenChange={open => { if (!open) setImportOpen(false) }}>
        <DialogContent hideClose className="flex max-h-[90dvh] max-w-3xl flex-col overflow-hidden p-0">
          <DialogHeader>
            <DialogTitle>Import bulk · {client.name}</DialogTitle>
            <DialogDescription>Les éléments importés seront automatiquement liés à ce client.</DialogDescription>
          </DialogHeader>
            {/* Success banner */}
            {importSuccess !== null && (
              <div className="mx-6 mt-4 px-4 py-2 rounded-xl text-xs flex items-center gap-2"
                style={{ background: 'rgba(168,230,189,0.1)', border: '1px solid rgba(168,230,189,0.25)', color: 'var(--green-deep)' }}>
                <Check size={13} />
                {importSuccess} élément{importSuccess > 1 ? 's' : ''} importé{importSuccess > 1 ? 's' : ''} pour <strong>{client.name}</strong>
              </div>
            )}
            {/* Content */}
            <DialogBody className="flex-1 overflow-y-auto p-4 sm:p-6">
              <BulkImportInterface
                defaultProjectSlug="ulycom_clients"
                defaultClientId={client.id}
                contextLabel={`Client : ${client.name}`}
                onImportSuccess={n => setImportSuccess(n)}
                onCancel={() => setImportOpen(false)}
              />
            </DialogBody>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ─── Main ClientSpace ─────────────────────────────────────────────────────────

export default function ClientSpace({ onStartTask }) {
  const { state, dispatch } = useStore()
  // Ouverture d'une fiche précise depuis le bandeau « À traiter » (relance client)
  const [selectedClientId, setSelectedClientId] = useState(() => {
    const id = sessionStorage.getItem('cockpit:open-client')
    sessionStorage.removeItem('cockpit:open-client')
    return id
  })
  useEffect(() => {
    const open = e => setSelectedClientId(e.detail)
    window.addEventListener('cockpit:open-client', open)
    return () => window.removeEventListener('cockpit:open-client', open)
  }, [])
  const [addDrawer, setAddDrawer] = useState(false)
  const [showArchived, setShowArchived] = useState(false)

  const activeClients = state.clients.filter(c => c.status !== 'archived')
  const archivedClients = state.clients.filter(c => c.status === 'archived')

  const selectedClient = state.clients.find(c => c.id === selectedClientId) || activeClients[0] || null

  function addClient(data) {
    dispatch({ type: 'ADD_CLIENT', payload: data })
    setAddDrawer(false)
    toast.success('Client créé')
  }

  if (activeClients.length === 0 && !addDrawer) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16">
        <EmptyState
          icon={Plus}
          title="Aucun client Ulycom"
          description="Crée ton premier espace client pour centraliser tâches, notes, sessions et facturation."
          action={
            <Button onClick={() => setAddDrawer(true)}>
              <Plus size={16} /> Créer mon premier client
            </Button>
          }
        />

        <Drawer isOpen={addDrawer} onClose={() => setAddDrawer(false)} title="Nouveau client">
          <ClientForm onSubmit={addClient} onClose={() => setAddDrawer(false)} />
        </Drawer>
      </div>
    )
  }

  return (
    <div className="flex flex-col min-h-screen">
      {/* Switcher horizontal */}
      <div className="w-full">
        <div className="mb-5">
          <h1 className="text-[34px] font-semibold leading-tight tracking-tight text-[var(--text-primary)]">Clients</h1>
          <p className="text-sm text-[var(--text-tertiary)]">Notes, documents, factures, sessions et tâches de chaque client.</p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-full overflow-x-auto" style={{ background: 'var(--bg-sidebar)' }}>
          {activeClients.map(c => (
            <Button
              type="button"
              variant="ghost"
              key={c.id}
              onClick={() => setSelectedClientId(c.id)}
              className="h-auto flex-shrink-0 gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-all whitespace-nowrap"
              style={
                (selectedClient?.id === c.id)
                  ? { background: 'var(--c-card)', color: accentText(c.accentColor), boxShadow: '0 1px 4px rgba(0,0,0,0.2)' }
                  : { color: 'var(--text-tertiary)' }
              }
            >
              <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: c.accentColor || '#8B7CFF' }} />
              {c.shortName || c.name}
            </Button>
          ))}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setAddDrawer(true)}
            className="rounded-lg text-sm text-[var(--text-tertiary)] hover:text-[var(--text-secondary)] whitespace-nowrap flex-shrink-0"
          >
            <Plus size={13} /> Ajouter
          </Button>
          {archivedClients.length > 0 && (
            <Button variant="ghost" size="xs" onClick={() => setShowArchived(!showArchived)} className="ml-auto text-[10px] text-[var(--text-tertiary)] hover:text-[var(--text-tertiary)] flex-shrink-0">
              {showArchived ? 'Masquer archivés' : `Archivés (${archivedClients.length})`}
            </Button>
          )}
        </div>

        {showArchived && archivedClients.length > 0 && (
          <div className="flex gap-2 mt-2 flex-wrap">
            {archivedClients.map(c => (
              <Button key={c.id} variant="ghost" size="xs" onClick={() => setSelectedClientId(c.id)} className="text-[11px] px-2.5 rounded-lg text-[var(--text-tertiary)] bg-[rgba(var(--ink),0.05)] hover:bg-[rgba(var(--ink),0.08)]">{c.shortName || c.name}</Button>
            ))}
          </div>
        )}
      </div>

      {selectedClient ? (
        <ClientDashboard key={selectedClient.id} client={selectedClient} onStartTask={onStartTask} />
      ) : null}

      <Drawer isOpen={addDrawer} onClose={() => setAddDrawer(false)} title="Nouveau client">
        <ClientForm onSubmit={addClient} onClose={() => setAddDrawer(false)} />
      </Drawer>
    </div>
  )
}
