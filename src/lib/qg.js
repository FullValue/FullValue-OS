// QG : une vue par entreprise (pôle). Chiffre d'affaires, clients, projets, contenus et agents au travail. Logique pure.
import { kindOf, revenue, totals } from './billing.js'
import { goalProgress, quarterOf } from './goals.js'
import { ACTIVE_STATUS, needsHuman } from './missions.js'
import { parisDate } from './brief.js'

const LIVE_CLIENT = c => !['archived', 'completed'].includes(c.status)

// À quelle entreprise appartient un élément : son pôle, sinon celui de son client, sinon celui de sa tâche.
export function companyOf(state, item) {
  if (!item) return null
  if (item.projectId) return item.projectId
  const client = item.clientId && (state.clients || []).find(c => c.id === item.clientId)
  if (client?.projectId) return client.projectId
  const task = item.taskId && (state.tasks || []).find(t => t.id === item.taskId)
  return task ? companyOf(state, { projectId: task.projectId, clientId: task.clientId }) : null
}

export function monthlyRevenue(docs, now = new Date(), months = 6) {
  const [y, m] = parisDate(now).split('-').map(Number)
  return Array.from({ length: months }, (_, i) => {
    const d = new Date(Date.UTC(y, m - months + i, 1))
    const key = d.toISOString().slice(0, 7)
    const value = (docs || []).filter(x => kindOf(x) === 'invoice' && x.status === 'paid' && (x.paidAt || x.date || '').slice(0, 7) === key).reduce((n, x) => n + totals(x).ttc, 0)
    return { month: key, value }
  })
}

export function latestMetrics(metrics) {
  const byName = new Map()
  for (const m of [...(metrics || [])].sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))) {
    byName.set(m.name, [...(byName.get(m.name) || []), m])
  }
  return [...byName].map(([name, points]) => ({ name, points, last: points.at(-1), previous: points.at(-2) || null }))
}

export function companyOverview(state, project, now = new Date()) {
  const id = project?.id ?? null
  const date = parisDate(now)
  const mine = list => (list || []).filter(x => companyOf(state, x) === id)
  const invoices = mine(state.clientInvoices)
  const tasks = mine(state.tasks)
  const open = tasks.filter(t => t.status !== 'done')
  const missions = mine(state.agentMissions)
  const contents = mine(state.contents).filter(c => !c.publishedAt)
  const quarter = quarterOf(new Date(`${date}T12:00:00`))
  const clients = (state.clients || []).filter(c => (c.projectId || null) === id && LIVE_CLIENT(c)).map(c => {
    const own = (state.tasks || []).filter(t => t.clientId === c.id)
    const done = own.filter(t => t.status === 'done').length
    return { client: c, open: own.length - done, late: own.filter(t => t.status !== 'done' && t.dueDate && t.dueDate < date).length, pct: own.length ? Math.round((done / own.length) * 100) : null }
  })
  const deals = mine(state.deals).filter(d => !['won', 'lost'].includes(d.stage))
  return {
    project, id, revenue: revenue(invoices, new Date(`${date}T12:00:00`)), months: monthlyRevenue(invoices, now), invoiceCount: invoices.length,
    pipeline: { count: deals.length, value: deals.reduce((n, d) => n + (Number(d.value) || 0), 0) },
    clients, tasks: { open: open.length, late: open.filter(t => t.dueDate && t.dueDate < date).length, list: open },
    goals: (state.goals || []).filter(g => g.projectId === id && g.quarter === quarter).map(g => ({ goal: g, ...goalProgress(g, state.tasks || []) })),
    contents: { live: contents.length, toReview: contents.filter(c => c.stage === 'validation').length },
    missions: { working: missions.filter(m => m.status === 'en_cours'), waiting: missions.filter(m => m.status === 'approuvee'), toDecide: needsHuman(missions, now.toISOString()), active: missions.filter(m => ACTIVE_STATUS.includes(m.status)).length },
    metrics: latestMetrics((state.businessMetrics || []).filter(m => m.projectId === id)),
  }
}

// Toutes les entreprises, plus la ligne « sans entreprise » s'il reste des éléments non rattachés : aucun montant n'est caché.
export function allCompanies(state, now = new Date()) {
  const companies = (state.projects || []).map(p => companyOverview(state, p, now))
  const orphan = companyOverview(state, null, now)
  const hasOrphan = orphan.clients.length || orphan.invoiceCount || orphan.tasks.open || orphan.pipeline.count || orphan.missions.active || orphan.contents.live
  return { companies, orphan: hasOrphan ? orphan : null }
}
