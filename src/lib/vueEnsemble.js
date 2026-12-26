// Vue d'ensemble : où en est chaque projet, et lequel a besoin de Marwann. Logique pure.
// Un état se justifie toujours par un fait lisible (« 3 tâches en retard ») ; sans date connue, on ne conclut rien.
import { parisDate } from './brief.js'
import { clientFollowUps } from './crm.js'
import { northStarOf } from './goals.js'
import { activeMissionForTask, withEvent } from './missions.js'
import { urgency } from './priorities.js'
import { companyOf, companyOverview } from './qg.js'

export const ETATS = {
  besoin: { label: 'A besoin de toi', rang: 0 },
  surveiller: { label: 'À surveiller', rang: 1 },
  avance: { label: 'Ça avance', rang: 2 },
  calme: { label: 'Rien de prévu', rang: 3 },
}
export const RETARDS_CRITIQUES = 3
export const SILENCE_JOURS = 7
const JOUR = 86400000
const URGENCES = { overdue: 0, today: 1, inprogress: 2, priority: 3, high: 4 }
const s = (n, un, plusieurs = `${un}s`) => `${n} ${n > 1 ? plusieurs : un}`

// Dernier mouvement réel : tâche créée, modifiée ou finie, session, mission, échange client, document.
export function dernierMouvement(state, projectId) {
  const mien = x => companyOf(state, x) === projectId
  const dates = [
    ...(state.tasks || []).filter(mien).flatMap(t => [t.completedAt, t.updatedAt, t.createdAt]),
    ...(state.sessions || []).filter(mien).map(x => x.date),
    ...(state.agentMissions || []).filter(mien).map(m => m.updatedAt || m.createdAt),
    ...(state.clientInteractions || []).filter(mien).map(i => i.at),
    ...(state.projectDocs || []).filter(mien).map(d => d.updatedAt || d.createdAt),
  ].filter(d => typeof d === 'string' && !Number.isNaN(Date.parse(d)))
  return dates.length ? dates.reduce((a, b) => (Date.parse(a) > Date.parse(b) ? a : b)) : null
}

// La tâche à faire ensuite. Celles déjà confiées à un agent n'attendent pas Marwann.
export function prochaineTache(state, taches, today) {
  const rang = t => URGENCES[urgency(t, today)] ?? 9
  return taches.filter(t => !activeMissionForTask(state.agentMissions, t.id))
    .sort((a, b) => rang(a) - rang(b) || (a.dueDate || '9999').localeCompare(b.dueDate || '9999') || String(a.createdAt || '').localeCompare(String(b.createdAt || '')))[0] || null
}

export function etatProjet(state, project, now = new Date()) {
  const today = parisDate(now)
  const base = companyOverview(state, project, now)
  const { tasks, missions, revenue, clients } = base
  const relances = clientFollowUps(clients.map(c => c.client), state.clientInteractions, today)
  const mouvement = dernierMouvement(state, project.id)
  const silence = mouvement ? Math.floor((now.getTime() - Date.parse(mouvement)) / JOUR) : null
  const semaine = now.getTime() - 7 * JOUR
  const finies = (state.tasks || []).filter(t => companyOf(state, t) === project.id && t.status === 'done' && Date.parse(t.completedAt) >= semaine).length
  const nb = statut => missions.toDecide.filter(m => m.status === statut).length

  const besoin = [], surveiller = []
  if (nb('question')) besoin.push(`${s(nb('question'), 'question')} d’agent sans réponse`)
  if (nb('a_valider')) besoin.push(`${s(nb('a_valider'), 'livraison')} à valider`)
  if (nb('proposee')) besoin.push(`${s(nb('proposee'), 'proposition')} à accepter ou refuser`)
  if (revenue.overdue.length) besoin.push(s(revenue.overdue.length, 'facture en retard', 'factures en retard'))
  if (tasks.late) (tasks.late >= RETARDS_CRITIQUES ? besoin : surveiller).push(s(tasks.late, 'tâche en retard', 'tâches en retard'))
  if (relances.length) surveiller.push(s(relances.length, 'client à relancer', 'clients à relancer'))
  if (silence !== null && silence >= SILENCE_JOURS && tasks.open) surveiller.push(`rien n’a bougé depuis ${silence} jours`)

  const enCours = missions.working.length + missions.waiting.length
  const etat = besoin.length ? 'besoin' : surveiller.length ? 'surveiller' : tasks.open || enCours ? 'avance' : 'calme'
  const raisons = [...besoin, ...surveiller]
  if (!raisons.length) raisons.push(finies ? s(finies, 'tâche finie cette semaine', 'tâches finies cette semaine') : tasks.open ? 'aucun retard' : 'aucune tâche ouverte')
  return {
    ...base, etat, raisons, silence, finies, relances, cap: { texte: project.northStar || '', ...northStarOf(project, { ...state, tasks: state.tasks || [] }) },
    prochaine: prochaineTache(state, tasks.list, today),
    documents: (state.projectDocs || []).filter(d => d.projectId === project.id).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))),
  }
}

// Le projet qui a le plus besoin de Marwann d'abord ; à égalité, le plus en retard, puis le plus prioritaire.
export function vueEnsemble(state, now = new Date()) {
  const projets = (state.projects || []).map(p => etatProjet(state, p, now))
    .sort((a, b) => ETATS[a.etat].rang - ETATS[b.etat].rang || b.tasks.late - a.tasks.late || (a.project.tier || 9) - (b.project.tier || 9))
  const ranges = new Set((state.projects || []).map(p => p.id))
  return {
    projets,
    clientsSansProjet: (state.clients || []).filter(c => !['archived', 'completed'].includes(c.status) && !ranges.has(c.projectId)),
    tachesSansProjet: (state.tasks || []).filter(t => t.status !== 'done' && !ranges.has(companyOf(state, t))).length,
  }
}

const TYPES = [
  ['etude', /concurren|etude|benchmark|marche\b|analyse|veille/],
  ['seo', /\bseo\b|referencement|mots? cles?/],
  ['marketing', /\bposts?\b|contenu|instagram|tiktok|linkedin|newsletter|publicite|\bads?\b|campagne|\bscripts?\b|legende/],
  ['code', /\bbug|corriger le site|\bcode|deploy|\bapi\b|\bapp\b|landing|site web|integration/],
]
export function devinerType(task) {
  const lire = t => String(t || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const titre = lire(task.title), tout = `${titre} ${lire((task.tags || []).join(' '))}`
  return TYPES.find(([, re]) => re.test(tout))?.[0] || (task.clientId ? 'dossier' : 'autre')
}

// « Confier à Uly » : Marwann choisit lui-même la tâche, son clic vaut accord. Le premier agent libre la prend.
export function missionConfiee(state, task, now = new Date().toISOString()) {
  if (activeMissionForTask(state.agentMissions, task.id)) return null
  return withEvent({
    title: task.title, type: devinerType(task), status: 'approuvee', agent: null, taskId: task.id, clientId: task.clientId || null, projectId: companyOf(state, task),
    plan: 'Lire la tâche et ses notes, poser les questions utiles, faire le travail, remettre un brouillon.', deliverable: 'Un brouillon à relire.',
    missing: [], limits: 'Brouillon seulement : aucun envoi, aucune publication, aucun déploiement.', result: null, question: null, answer: null, feedback: null,
    decision: { by: 'me', at: now, note: '' }, snoozeUntil: null, events: [], createdAt: now,
  }, 'approuver', 'me', 'Confiée depuis la vue d’ensemble', now)
}
