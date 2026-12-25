// QG : toutes les entreprises au même endroit. Argent, clients, agents au travail, et ce qui attend une décision.
import { useMemo, useState } from 'react'
import { ArrowUpRight, Sparkles } from 'lucide-react'
import { useStore } from '@/store/useStore'
import { allCompanies } from '@/lib/qg'
import { contentStats } from '@/lib/content'
import { needsHuman } from '@/lib/missions'
import { globalRule } from '@/lib/autonomy'
import { triage } from '@/lib/triage'
import { eur, revenue } from '@/lib/billing'
import { localDateStr } from '@/lib/backup'
import CompanyDetail from '@/components/qg/CompanyDetail'
import RevenueBars from '@/components/qg/RevenueBars'
import Triage from '@/components/qg/Triage'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

const plural = (n, one, many = `${one}s`) => `${n} ${n > 1 ? many : one}`

function Tile({ label, value, sub, alert, onClick, className = '' }) {
  return (
    <button type="button" onClick={onClick} className={`min-w-0 rounded-[20px] border border-[var(--border-soft)] bg-[var(--bg-card)] px-4 py-3 text-left shadow-[var(--shadow-card)] transition-shadow hover:shadow-[var(--shadow-card-hover)] ${className}`}>
      <span className="block text-xs text-[var(--text-tertiary)]">{label}</span>
      <span className="block truncate text-[22px] font-semibold leading-tight text-[var(--text-primary)]">{value}</span>
      <span className="block truncate text-xs" style={{ color: alert ? 'var(--red-deep)' : 'var(--text-tertiary)' }}>{sub}</span>
    </button>
  )
}

function CompanyCard({ data, onOpen }) {
  const { project, revenue: r, months, clients, tasks, missions, contents } = data
  const working = missions.working.length
  return (
    <Card hover role="button" tabIndex={0} onClick={onOpen} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen() } }}
      className="cursor-pointer space-y-4 p-5 outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-lg font-semibold text-[var(--text-primary)]">{project ? `${project.emoji || ''} ${project.name}`.trim() : 'Sans entreprise'}</h2>
          <p className="truncate text-xs text-[var(--text-tertiary)]">{project ? project.northStar || 'Pas encore de cap défini' : 'Éléments à rattacher à une entreprise'}</p>
        </div>
        <span className="shrink-0 text-right"><span className="block text-lg font-semibold text-[var(--text-primary)]">{eur(r.paidMonth)}</span><span className="text-xs text-[var(--text-tertiary)]">encaissé ce mois</span></span>
      </div>
      <RevenueBars months={months} height={40} />
      <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
        {plural(clients.length, 'client')} · {plural(tasks.open, 'tâche')}{tasks.late ? <span className="font-semibold text-[var(--red-deep)]"> dont {tasks.late} en retard</span> : ''} · {working ? `${plural(working, 'mission')} en cours` : 'aucune mission en cours'}
        {missions.toDecide.length ? ` · ${plural(missions.toDecide.length, 'décision')}` : ''}{contents.toReview ? ` · ${plural(contents.toReview, 'contenu')} à valider` : ''}
      </p>
    </Card>
  )
}

export default function QG({ onNavigate }) {
  const { state } = useStore()
  const [selected, setSelected] = useState('all')
  const [tidying, setTidying] = useState(false)
  const { companies, orphan } = useMemo(() => allCompanies(state), [state])
  const issues = useMemo(() => triage(state), [state])
  const total = useMemo(() => revenue(state.clientInvoices || []), [state.clientInvoices])
  const content = contentStats(state.contents, localDateStr())
  const decisions = needsHuman(state.agentMissions).length
  const working = (state.agentMissions || []).filter(m => m.status === 'en_cours').length
  const waiting = (state.agentMissions || []).filter(m => m.status === 'approuvee').length
  const { paused } = globalRule(state.agentRules)
  const list = [...companies, ...(orphan ? [orphan] : [])]
  const current = list.find(c => (c.id ?? 'none') === selected)

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[34px] font-semibold leading-tight tracking-tight text-[var(--text-primary)]">QG</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">Tes entreprises, leur argent, leurs clients et les agents qui y travaillent.</p>
        </div>
        {issues.total > 0 && <Button variant="outline" size="sm" onClick={() => setTidying(true)}><Sparkles size={13} /> Remettre en ordre ({issues.total})</Button>}
      </header>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Tile label="Encaissé ce mois" value={eur(total.paidMonth)} sub={`${eur(total.paidYear)} cette année`} onClick={() => onNavigate('facturation')} />
        <Tile label="À encaisser" value={eur(total.pending)} sub={total.overdue.length ? plural(total.overdue.length, 'facture en retard', 'factures en retard') : 'rien en retard'} alert={total.overdue.length > 0} onClick={() => onNavigate('facturation')} />
        <Tile label="Décisions à prendre" value={decisions} sub={decisions ? 'les agents t’attendent' : 'rien en attente'} onClick={() => onNavigate('agents')} />
        <Tile label="Missions en cours" value={working} sub={paused ? 'tout est en pause' : waiting ? `${waiting} à démarrer` : 'rien en file'} alert={paused} onClick={() => onNavigate('agents')} />
        <Tile className="col-span-2 lg:col-span-1" label="Contenus à valider" value={content.toReview} sub={content.ready ? `${content.ready} prêt${content.ready > 1 ? 's' : ''} à publier` : 'rien à publier'} onClick={() => onNavigate('studio')} />
      </div>

      <div className="flex items-center gap-2">
        <div className="flex min-w-0 gap-1 overflow-x-auto rounded-full bg-[var(--bg-sidebar)] p-1" role="tablist" aria-label="Entreprise">
          {[{ key: 'all', label: 'Toutes' }, ...list.map(c => ({ key: c.id ?? 'none', label: c.project ? c.project.name : 'Sans entreprise' }))].map(t => (
            <button key={t.key} type="button" role="tab" aria-selected={selected === t.key} onClick={() => setSelected(t.key)}
              className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition-colors ${selected === t.key ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-[var(--shadow-card)]' : 'text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]'}`}>{t.label}</button>
          ))}
        </div>
        {current?.project && <Button variant="ghost" size="sm" className="ml-auto" onClick={() => onNavigate(`projet_${current.id}`)}><span className="hidden sm:inline">Ouvrir l’espace</span> <ArrowUpRight size={13} /></Button>}
      </div>

      {current ? <CompanyDetail key={selected} data={current} onNavigate={onNavigate} /> : (
        <div className="grid gap-4 sm:grid-cols-2">{list.map(c => <CompanyCard key={c.id ?? 'none'} data={c} onOpen={() => setSelected(c.id ?? 'none')} />)}</div>
      )}
      <Triage open={tidying} onClose={() => setTidying(false)} />
    </div>
  )
}
