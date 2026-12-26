// Remise en ordre : chaque suggestion s'applique d'un clic et s'annule. Rien n'est modifié sans ce clic.
import { useMemo } from 'react'
import { Link2, Trash2 } from 'lucide-react'
import { useStore } from '@/store/useStore'
import { triage } from '@/lib/triage'
import { toast, toastUndo } from '@/lib/toast'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody } from '@/components/ui/dialog'

function Group({ title, hint, count, children }) {
  if (!count) return null
  return (
    <section className="space-y-2">
      <div>
        <h3 className="text-sm font-semibold text-[var(--text-primary)]">{title} <span className="text-[var(--text-tertiary)]">{count}</span></h3>
        {hint && <p className="text-xs text-[var(--text-tertiary)]">{hint}</p>}
      </div>
      {children}
    </section>
  )
}

function Row({ children, action }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-[var(--border-medium)] bg-[var(--bg-card)] px-3 py-2">
      <div className="min-w-0 flex-1 text-sm text-[var(--text-primary)]">{children}</div>
      {action}
    </div>
  )
}

export default function Triage({ open, onClose }) {
  const { state, dispatch } = useStore()
  const t = useMemo(() => triage(state), [state])

  function remove(task) {
    dispatch({ type: 'DELETE_TASK', payload: task.id })
    toastUndo('Tâche supprimée', () => dispatch({ type: 'RESTORE_ITEMS', payload: { tasks: [task] } }))
  }
  function rangerClients(clients, projectId) {
    if (!projectId) return
    const avant = clients.map(c => ({ id: c.id, projectId: c.projectId || null }))
    clients.forEach(c => dispatch({ type: 'UPDATE_CLIENT', payload: { id: c.id, projectId } }))
    const nom = state.projects.find(p => p.id === projectId)?.name
    toastUndo(clients.length > 1 ? `${clients.length} clients rangés dans ${nom}` : `${clients[0].name} rangé dans ${nom}`, () => avant.forEach(payload => dispatch({ type: 'UPDATE_CLIENT', payload })))
  }
  const trash = task => (
    <Button variant="ghost" size="sm" onClick={() => remove(task)} aria-label={`Supprimer « ${task.title} »`} className="text-[var(--red-deep)]"><Trash2 size={13} /> Supprimer</Button>
  )

  return (
    <Dialog open={open} onOpenChange={v => { if (!v) onClose() }}>
      <DialogContent className="flex max-h-[88dvh] max-w-2xl flex-col overflow-hidden p-0">
        <DialogHeader>
          <DialogTitle>Remettre en ordre</DialogTitle>
          <DialogDescription>Des agents ne travaillent bien que sur des tâches claires et rattachées. Chaque suppression peut être annulée.</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex-1 space-y-6 overflow-y-auto p-4 sm:p-6">
          {t.total === 0 && <p className="py-8 text-center text-sm text-[var(--text-secondary)]">Tout est en ordre.</p>}

          <Group title="Clients sans projet" count={t.orphans.length} hint="Choisis leur projet : leurs tâches et leurs factures le rejoignent.">
            {t.orphans.length > 1 && (
              <NativeSelect value="" aria-label="Ranger tous les clients dans un projet" className="h-9 w-full sm:w-64" onChange={e => rangerClients(t.orphans, e.target.value)}>
                <option value="">Tous les ranger dans…</option>
                {state.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </NativeSelect>
            )}
            {t.orphans.map(c => (
              <Row key={c.id} action={
                <NativeSelect value="" aria-label={`Projet de ${c.name}`} className="h-8 w-40"
                  onChange={e => rangerClients([c], e.target.value)}>
                  <option value="">Ranger dans…</option>
                  {state.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </NativeSelect>
              }>{c.name}</Row>
            ))}
          </Group>

          <Group title="Tâches sans projet" count={t.loose.length}>
            {t.loose.map(x => (
              <Row key={x.id} action={
                <NativeSelect value="" aria-label={`Projet de « ${x.title} »`} className="h-8 w-40"
                  onChange={e => { dispatch({ type: 'UPDATE_TASK', payload: { id: x.id, projectId: e.target.value } }); toast.success('Tâche rangée') }}>
                  <option value="">Ranger dans…</option>
                  {state.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </NativeSelect>
              }>{x.title}</Row>
            ))}
          </Group>

          <Group title="Tâches en double" count={t.duplicates.length} hint="La plus complète est proposée comme celle à garder.">
            {t.duplicates.map(g => (
              <div key={g.keep.id} className="space-y-1.5 rounded-2xl bg-[rgba(var(--ink),0.03)] p-2">
                <p className="px-2 pt-1 text-sm"><span className="font-semibold text-[var(--green-deep)]">À garder</span> · {g.keep.title}</p>
                {g.extra.map(x => <Row key={x.id} action={trash(x)}>{x.title}</Row>)}
              </div>
            ))}
          </Group>

          <Group title="Tâches qui citent un client" count={t.toLink.length} hint="Une fois rattachées, les agents reçoivent le dossier du client.">
            {t.toLink.length > 1 && (
              <Button size="sm" variant="outline" onClick={() => {
                t.toLink.forEach(x => dispatch({ type: 'UPDATE_TASK', payload: { id: x.task.id, clientId: x.client.id } }))
                toastUndo(`${t.toLink.length} tâches rattachées`, () => t.toLink.forEach(x => dispatch({ type: 'UPDATE_TASK', payload: { id: x.task.id, clientId: null } })))
              }}><Link2 size={13} /> Tout rattacher</Button>
            )}
            {t.toLink.map(x => (
              <Row key={x.task.id} action={
                <Button size="sm" variant="outline" onClick={() => { dispatch({ type: 'UPDATE_TASK', payload: { id: x.task.id, clientId: x.client.id } }); toast.success(`Rattachée à ${x.client.name}`) }}>
                  <Link2 size={13} /> {x.client.shortName || x.client.name}
                </Button>
              }>{x.task.title}</Row>
            ))}
          </Group>

          <Group title="Restes de démonstration" count={t.demo.length}>{t.demo.map(x => <Row key={x.id} action={trash(x)}>{x.title}</Row>)}</Group>
          <Group title="Titres illisibles" count={t.unreadable.length}>{t.unreadable.map(x => <Row key={x.id} action={trash(x)}>{x.title}</Row>)}</Group>
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}
