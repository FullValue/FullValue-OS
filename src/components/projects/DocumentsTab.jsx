// Documents d'un projet : études et rapports envoyés depuis Uly (ou écrits ici), rangés par rubrique et lisibles sur téléphone.
import { useState } from 'react'
import { ChevronRight, Copy, FileText, Trash2 } from 'lucide-react'
import { useStore } from '@/store/useStore'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { NativeSelect } from '@/components/ui/select'
import Markdown from '@/components/ui/Markdown'
import { RUBRIQUES, documentsDe } from '@/lib/documents'
import { toast, toastUndo } from '@/lib/toast'

const jour = d => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
const nomRubrique = id => RUBRIQUES.find(r => r.id === id)?.label || 'Autres'

function Lecteur({ doc, onClose }) {
  const { state, dispatch } = useStore()
  const tache = doc.taskId && state.tasks.find(t => t.id === doc.taskId)
  const supprimer = () => {
    dispatch({ type: 'DELETE_ENTITY', payload: { collection: 'projectDocs', id: doc.id } })
    onClose()
    toastUndo('Document supprimé', () => dispatch({ type: 'RESTORE_ITEMS', payload: { projectDocs: [doc] } }))
  }
  return (
    <Dialog open onOpenChange={o => { if (!o) onClose() }}>
      <DialogContent onOpenAutoFocus={e => e.preventDefault()} className="flex h-[92dvh] max-h-none max-w-3xl flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle className="pr-10 text-[20px] leading-snug">{doc.title}</DialogTitle>
          <p className="mt-1 text-[13px] text-[var(--text-secondary)]">{[doc.createdBy, jour(doc.createdAt), tache && `Tâche : ${tache.title}`].filter(Boolean).join(', ')}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <div className="w-44"><NativeSelect aria-label="Rubrique" value={doc.folder} onChange={e => dispatch({ type: 'UPDATE_ENTITY', payload: { collection: 'projectDocs', id: doc.id, patch: { folder: e.target.value } } })}>{RUBRIQUES.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}</NativeSelect></div>
            <Button size="sm" variant="subtle" onClick={() => navigator.clipboard.writeText(doc.content).then(() => toast.success('Document copié'), () => toast.error('Copie impossible : sélectionne le texte.'))}><Copy size={13} /> Copier</Button>
            <Button size="icon-sm" variant="ghost" onClick={supprimer} aria-label="Supprimer le document" title="Supprimer" className="text-[var(--red-deep)]"><Trash2 size={14} /></Button>
          </div>
        </DialogHeader>
        <DialogBody className="flex-1 overflow-y-auto"><Markdown>{doc.content}</Markdown></DialogBody>
      </DialogContent>
    </Dialog>
  )
}

export default function DocumentsTab({ project }) {
  const { state } = useStore()
  const [rubrique, setRubrique] = useState('toutes')
  const [ouvert, setOuvert] = useState(null)
  const docs = documentsDe(state, project.id)
  const vus = docs.filter(d => rubrique === 'toutes' || d.folder === rubrique)
  const doc = docs.find(d => d.id === ouvert)
  return (
    <div className="space-y-4 p-4">
      <div className="flex gap-1.5 overflow-x-auto pb-1" role="group" aria-label="Rubriques">
        {[{ id: 'toutes', label: 'Tous' }, ...RUBRIQUES].map(r => (
          <button key={r.id} type="button" aria-pressed={rubrique === r.id} onClick={() => setRubrique(r.id)} className="apple-choix shrink-0 !min-h-9 !rounded-full !px-4 !text-[13px]">
            {r.label} <span className="opacity-70">{r.id === 'toutes' ? docs.length : docs.filter(d => d.folder === r.id).length}</span>
          </button>
        ))}
      </div>
      {vus.length ? (
        <ul className="grid gap-2">
          {vus.map(d => (
            <li key={d.id}>
              <Card hover className="p-0">
                <button type="button" onClick={() => setOuvert(d.id)} className="flex w-full items-center gap-3 p-4 text-left">
                  <FileText size={20} strokeWidth={1.6} className="shrink-0 text-[var(--text-secondary)]" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold leading-snug text-[var(--text-primary)]">{d.title}</span>
                    <span className="block text-[13px] text-[var(--text-secondary)]">{nomRubrique(d.folder)}, {jour(d.createdAt)}{d.createdBy ? `, ${d.createdBy}` : ''}</span>
                  </span>
                  <ChevronRight size={16} className="shrink-0 text-[var(--text-tertiary)]" aria-hidden="true" />
                </button>
              </Card>
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-10 text-center text-sm text-[var(--text-secondary)]">{docs.length ? 'Rien dans cette rubrique.' : 'Aucun document. Dans Uly, choisis « Envoyer au Cockpit » sur un rapport pour le ranger ici.'}</p>
      )}
      {doc && <Lecteur doc={doc} onClose={() => setOuvert(null)} />}
    </div>
  )
}
