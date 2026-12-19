// Brief du jour : ce que l'utilisateur doit savoir ce matin, en texte court. Logique pure, partagée
// entre l'outil MCP « brief_du_jour », l'URL /api/brief et le message du matin (notification push / Telegram).
import { needsHuman } from './missions.js'
import { clientFollowUps } from './crm.js'

const RANK = { high: 0, medium: 1, low: 2 }
const clip = (s, n) => String(s || '').replace(/https?:\/\/\S+/gi, '[lien]').replace(/\s+/g, ' ').trim().slice(0, n)

// Date du jour à Paris, 'AAAA-MM-JJ' (le serveur tourne en UTC).
export function parisDate(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(now)
}

export function buildBrief(state, now = new Date()) {
  const date = parisDate(now)
  const projects = Object.fromEntries((state.projects || []).map(p => [p.id, p.name]))
  const byImpact = (a, b) => (RANK[a.impact] ?? 1) - (RANK[b.impact] ?? 1) || String(a.dueDate || '9').localeCompare(String(b.dueDate || '9'))
  const open = (state.tasks || []).filter(t => t.status !== 'done')
  const today = open.filter(t => t.today || t.dueDate === date).sort(byImpact)
  const todayIds = new Set(today.map(t => t.id))
  const overdue = open.filter(t => t.dueDate && t.dueDate < date && !todayIds.has(t.id)).sort(byImpact)
  const appointments = (state.appointments || []).filter(a => a.date === date).sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')))
  const decisions = needsHuman(state.agentMissions, now.toISOString()).length
  const followUps = clientFollowUps(state.clients, state.clientInteractions, date)

  const line = t => `• ${projects[t.projectId] ? `[${projects[t.projectId]}] ` : ''}${clip(t.title, 90)}${t.impact === 'high' ? ' ❗' : ''}`
  const late = t => (t.dueDate && t.dueDate < date ? ` (en retard, ${t.dueDate.slice(8)}/${t.dueDate.slice(5, 7)})` : '')
  const more = (list, n) => (list.length > n ? [`…et ${list.length - n} autre(s).`] : [])
  const day = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long' }).format(now)
  const out = [`📅 ${day}`]
  if (appointments.length) out.push('', '🗓 Rendez-vous', ...appointments.map(a => `• ${a.time || '—'} ${clip(a.title, 80)}`))
  if (today.length) out.push('', `🎯 Aujourd'hui (${today.length})`, ...today.slice(0, 7).map(t => line(t) + late(t)), ...more(today, 7))
  else out.push('', "🎯 Rien de planifié aujourd'hui : choisis ta priorité.")
  if (overdue.length) out.push('', `⏰ En retard (${overdue.length})`, ...overdue.slice(0, 5).map(t => `${line(t)} (${t.dueDate.slice(8)}/${t.dueDate.slice(5, 7)})`), ...more(overdue, 5))
  if (followUps.length) out.push('', `👥 Clients à relancer (${followUps.length})`, ...followUps.slice(0, 5).map(f => `• ${clip(f.client.name, 40)} : ${clip(f.text, 80)}${f.overdue ? ' (en retard)' : ''}`), ...more(followUps, 5))
  if (decisions) out.push('', `🤖 ${decisions} décision${decisions > 1 ? 's' : ''} d'agents en attente (page Agents).`)
  return { date, text: out.join('\n'), today, overdue, appointments, decisions, followUps, openCount: open.length }
}
