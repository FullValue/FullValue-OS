// Salle de contrôle : qui travaille, sur quoi, à quel prix et avec quel taux de livrables acceptés. Logique pure.
import { ACTIVE_STATUS, isSilent, needsHuman } from './missions.js'
import { parisDate } from './brief.js'

const count = (m, type) => (m.events || []).filter(e => e.type === type).length
const revisionsOf = m => m.revisions ?? count(m, 'corriger')

// Chaque livraison relue compte : acceptée, ou renvoyée en correction.
export function acceptance(missions) {
  const accepted = missions.filter(m => m.status === 'terminee').length
  const sentBack = missions.reduce((n, m) => n + revisionsOf(m), 0)
  const reviewed = accepted + sentBack
  return { accepted, sentBack, reviewed, pct: reviewed ? Math.round((accepted / reviewed) * 100) : null }
}

// Coût déclaré par l'agent à la livraison. Une mission sans coût déclaré n'est jamais comptée à zéro.
export function costOf(missions) {
  const known = missions.filter(m => Number.isFinite(m.cost?.eur))
  return { eur: known.reduce((n, m) => n + m.cost.eur, 0), known: known.length, unknown: missions.filter(m => m.result && !Number.isFinite(m.cost?.eur)).length }
}

function minutesOf(m) {
  if (!m.startedAt || !m.result?.deliveredAt) return null
  const min = (Date.parse(m.result.deliveredAt) - Date.parse(m.startedAt)) / 60000
  return min >= 0 ? Math.max(1, Math.round(min)) : null
}
function median(list) {
  if (!list.length) return null
  const s = [...list].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2)
}

export function agentStats(missions, now = new Date().toISOString()) {
  const byAgent = new Map()
  for (const m of missions || []) if (m.agent) byAgent.set(m.agent, [...(byAgent.get(m.agent) || []), m])
  return [...byAgent].map(([name, list]) => {
    const current = list.filter(m => m.status === 'en_cours')
    const seen = list.flatMap(m => (m.events || []).filter(e => e.actor === name).map(e => e.at)).sort().at(-1) || null
    return {
      name, current, silent: current.filter(m => isSilent(m, now)), lastSeen: seen,
      state: current.some(m => !isSilent(m, now)) ? 'travaille' : current.length ? 'silencieux' : list.some(m => m.status === 'question') ? 'attend' : 'disponible',
      proposed: list.filter(m => m.status === 'proposee').length, failed: list.filter(m => m.status === 'echec').length,
      acceptance: acceptance(list), cost: costOf(list), medianMinutes: median(list.map(minutesOf).filter(Number.isFinite)),
    }
  }).sort((a, b) => b.current.length - a.current.length || String(b.lastSeen || '').localeCompare(String(a.lastSeen || '')))
}

export function controlRoom(state, now = new Date().toISOString()) {
  const missions = state.agentMissions || []
  const month = parisDate(new Date(now)).slice(0, 7)
  const ofMonth = missions.filter(m => (m.result?.deliveredAt || '').slice(0, 7) === month)
  return {
    agents: agentStats(missions, now),
    toDecide: needsHuman(missions, now).length,
    toTake: missions.filter(m => m.status === 'approuvee'),
    running: missions.filter(m => m.status === 'en_cours'),
    silent: missions.filter(m => isSilent(m, now)),
    active: missions.filter(m => ACTIVE_STATUS.includes(m.status)).length,
    acceptance: acceptance(missions),
    monthCost: costOf(ofMonth), monthDelivered: ofMonth.length,
  }
}

export function formatMinutes(min) {
  if (min === null || min === undefined) return '—'
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  return h < 48 ? `${h} h${min % 60 ? ` ${String(min % 60).padStart(2, '0')}` : ''}` : `${Math.round(h / 24)} j`
}
