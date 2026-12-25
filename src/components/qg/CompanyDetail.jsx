// Une entreprise dans le QG : argent, clients et avancement, objectifs, agents au travail, chiffres suivis.
import { useState } from 'react'
import { ArrowUpRight, Bot, Plus } from 'lucide-react'
import { useStore } from '@/store/useStore'
import { eur } from '@/lib/billing'
import { GAP_LABELS, memoryGaps } from '@/lib/clientMemory'
import { MISSION_STATUS, agentName } from '@/lib/missions'
import { localDateStr } from '@/lib/backup'
import { toastUndo } from '@/lib/toast'
import RevenueBars from '@/components/qg/RevenueBars'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'

const LABEL = 'text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-tertiary)]'
const EMPTY = 'text-sm text-[var(--text-tertiary)]'

function Panel({ title, action, children, className = '' }) {
  return (
    <Card className={`space-y-3 p-5 ${className}`}>
      <div className="flex items-center justify-between gap-2"><h3 className={LABEL}>{title}</h3>{action}</div>
      {children}
    </Card>
  )
}

function Metrics({ metrics, projectId }) {
  const { dispatch } = useStore()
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
    <Panel title="Chiffres suivis" action={!adding && <Button size="xs" variant="ghost" onClick={() => setAdding(true)}><Plus size={12} /> Relevé</Button>}>
      {!metrics.length && !adding && <p className={EMPTY}>Abonnés, revenu mensuel, trafic… Note un relevé, ou laisse un agent le faire avec sa source.</p>}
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
    </Panel>
  )
}

export default function CompanyDetail({ data, onNavigate }) {
  const { state } = useStore()
  const { project, revenue, months, pipeline, clients, goals, missions, contents, tasks } = data
  const money = [['Ce mois', revenue.paidMonth], ['Cette année', revenue.paidYear], ['À encaisser', revenue.pending], ['Pipeline HT', pipeline.value]]
  const live = [...missions.working, ...missions.toDecide, ...missions.waiting]
  function openClient(id) {
    sessionStorage.setItem('cockpit:open-client', id)
    onNavigate('ulycom_clients')
  }
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Argent" action={revenue.overdue.length > 0 && <button type="button" onClick={() => onNavigate('facturation')} className="text-xs font-semibold text-[var(--red-deep)] hover:underline">{revenue.overdue.length} facture{revenue.overdue.length > 1 ? 's' : ''} en retard</button>}>
        <dl className="grid grid-cols-2 gap-3">
          {money.map(([k, v]) => <div key={k}><dt className="text-xs text-[var(--text-tertiary)]">{k}</dt><dd className="text-lg font-semibold text-[var(--text-primary)]">{eur(v)}</dd></div>)}
        </dl>
        <RevenueBars months={months} showLabels />
      </Panel>

      <Panel title="Missions des agents" action={<Button size="xs" variant="ghost" onClick={() => onNavigate('agents')}>Ouvrir <ArrowUpRight size={12} /></Button>}>
        {!live.length && <p className={EMPTY}>Aucune mission en cours ici.</p>}
        <ul className="space-y-2.5">
          {live.slice(0, 6).map(m => (
            <li key={m.id} className="flex items-start gap-2.5 text-sm">
              <Bot size={15} className="mt-0.5 shrink-0 text-[var(--accent)]" />
              <span className="min-w-0"><span className="block truncate font-medium text-[var(--text-primary)]">{m.title}</span><span className="text-xs text-[var(--text-tertiary)]">{MISSION_STATUS[m.status]} · {agentName(m)}</span></span>
            </li>
          ))}
        </ul>
        <p className="border-t border-[var(--border-soft)] pt-3 text-xs text-[var(--text-secondary)]">
          {tasks.open} tâche{tasks.open > 1 ? 's' : ''} ouverte{tasks.open > 1 ? 's' : ''}{tasks.late ? <span className="font-semibold text-[var(--red-deep)]">, dont {tasks.late} en retard</span> : ''} · {contents.live} contenu{contents.live > 1 ? 's' : ''} en préparation{contents.toReview ? `, ${contents.toReview} à valider` : ''}
        </p>
      </Panel>

      <Panel title="Clients et avancement" className="lg:col-span-2">
        {!clients.length && <p className={EMPTY}>Aucun client rattaché à cette entreprise.</p>}
        <ul className="divide-y divide-[var(--border-soft)]">
          {clients.map(({ client, open, late, pct }) => {
            const gaps = memoryGaps(state, client)
            return (
              <li key={client.id}>
                <button type="button" onClick={() => openClient(client.id)} className="grid w-full grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 py-3 text-left hover:opacity-80 sm:grid-cols-[1.2fr_1fr_auto]">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-[var(--text-primary)]">{client.name}</span>
                    <span className="block truncate text-xs text-[var(--text-tertiary)]">{gaps.length ? `Il manque ${gaps.map(g => GAP_LABELS[g]).join(', ')}` : 'Dossier complet pour les agents'}</span>
                  </span>
                  <span className="col-span-2 row-start-2 flex items-center gap-2 sm:col-span-1 sm:row-start-auto">
                    {pct === null ? <span className="text-xs text-[var(--text-tertiary)]">Aucune tâche</span> : <><Progress value={pct} aria-label={`Avancement ${pct} %`} /><span className="w-9 text-right text-xs tabular-nums text-[var(--text-secondary)]">{pct} %</span></>}
                  </span>
                  <span className="whitespace-nowrap text-right text-xs text-[var(--text-secondary)]">{open} ouverte{open > 1 ? 's' : ''}{late ? <span className="font-semibold text-[var(--red-deep)]"> · {late} en retard</span> : ''}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </Panel>

      {project && (
        <Panel title="Objectifs du trimestre" action={<Button size="xs" variant="ghost" onClick={() => onNavigate('objectifs')}>Ouvrir <ArrowUpRight size={12} /></Button>}>
          {!goals.length && <p className={EMPTY}>Pas encore d’objectif ce trimestre.</p>}
          <ul className="space-y-3">
            {goals.map(g => (
              <li key={g.goal.id} className="space-y-1.5">
                <div className="flex justify-between gap-3 text-sm"><span className="min-w-0 truncate text-[var(--text-primary)]">{g.goal.title}</span><span className="tabular-nums text-[var(--text-secondary)]">{g.pct} %</span></div>
                <Progress value={g.pct} aria-label={`${g.goal.title} : ${g.pct} %`} />
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {project && <Metrics metrics={data.metrics} projectId={project.id} />}
    </div>
  )
}
