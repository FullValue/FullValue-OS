// Chiffres suivis d'un projet (abonnés, revenu mensuel, trafic…), saisis à la main ou relevés par un agent avec sa source.
import { useState } from 'react'
import { Plus } from 'lucide-react'
import { useStore } from '@/store/useStore'
import { latestMetrics } from '@/lib/qg'
import { localDateStr } from '@/lib/backup'
import { toastUndo } from '@/lib/toast'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export default function ChiffresSuivis({ projectId }) {
  const { state, dispatch } = useStore()
  const metrics = latestMetrics((state.businessMetrics || []).filter(m => m.projectId === projectId))
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState({ name: '', value: '', unit: '' })
  const set = patch => setForm(f => ({ ...f, ...patch }))
  function add(e) {
    e.preventDefault()
    const value = Number(String(form.value).replace(/\s/g, '').replace(',', '.'))
    if (!form.name.trim() || form.value === '' || !Number.isFinite(value)) return
    dispatch({ type: 'ADD_ENTITY', payload: { collection: 'businessMetrics', item: { projectId, name: form.name.trim(), value, unit: form.unit.trim(), date: localDateStr(), source: 'Saisi à la main' } } })
    setForm({ name: '', value: '', unit: '' })
    setAdding(false)
  }
  function removePoint(m) {
    dispatch({ type: 'DELETE_ENTITY', payload: { collection: 'businessMetrics', id: m.last.id } })
    toastUndo('Dernier relevé retiré', () => dispatch({ type: 'RESTORE_ITEMS', payload: { businessMetrics: [m.last] } }))
  }
  return (
    <Card className="space-y-3 p-5">
      <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-semibold text-[var(--text-primary)]">Chiffres suivis</h3>{!adding && <Button size="xs" variant="ghost" onClick={() => setAdding(true)}><Plus size={12} /> Relevé</Button>}</div>
      {!metrics.length && !adding && <p className="text-sm text-[var(--text-secondary)]">Abonnés, revenu mensuel, trafic… Note un relevé, ou laisse un agent le faire avec sa source.</p>}
      <ul className="space-y-2">
        {metrics.map(m => {
          const delta = m.previous ? m.last.value - m.previous.value : null
          return (
            <li key={m.name} className="group flex items-baseline gap-2 text-sm">
              <span className="min-w-0 flex-1 truncate text-[var(--text-secondary)]" title={m.last.source || ''}>{m.name}</span>
              {delta !== null && delta !== 0 && <span className="text-xs text-[var(--text-tertiary)]">{delta > 0 ? '+' : ''}{delta.toLocaleString('fr-FR')}</span>}
              <span className="font-semibold text-[var(--text-primary)]">{m.last.value.toLocaleString('fr-FR')}{m.last.unit ? ` ${m.last.unit}` : ''}</span>
              <button type="button" onClick={() => removePoint(m)} className="text-xs text-[var(--text-tertiary)] underline opacity-0 focus-visible:opacity-100 group-hover:opacity-100">retirer</button>
            </li>
          )
        })}
      </ul>
      {adding && (
        <form onSubmit={add} className="flex flex-wrap gap-2">
          <Input autoFocus value={form.name} onChange={e => set({ name: e.target.value })} placeholder="Abonnés payants" aria-label="Nom du chiffre" className="h-9 min-w-[140px] flex-1" list={`noms-${projectId}`} />
          <datalist id={`noms-${projectId}`}>{metrics.map(m => <option key={m.name} value={m.name} />)}</datalist>
          <Input value={form.value} onChange={e => set({ value: e.target.value })} placeholder="42" inputMode="decimal" aria-label="Valeur" className="h-9 w-24" />
          <Input value={form.unit} onChange={e => set({ unit: e.target.value })} placeholder="€" aria-label="Unité" className="h-9 w-16" />
          <Button type="submit" size="sm" className="h-9">Noter</Button>
          <Button type="button" size="sm" variant="ghost" className="h-9" onClick={() => setAdding(false)}>Annuler</Button>
        </form>
      )}
    </Card>
  )
}
