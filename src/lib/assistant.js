// Assistant IA du Cockpit : logique pure partagée par le panneau (navigateur) et l'API (/api/assistant).
// - Les raccourcis du panneau et leur question.
// - Les « cartes » de réponse structurées (chiffres, tâches, rendez-vous, clients, projets, missions).
//   Côté serveur, elles sont construites à partir des résultats réels des outils, jamais à partir
//   du texte du modèle : un chiffre affiché dans une carte vient toujours des données.
// - Les réponses locales (sans IA), calculées sur le store du navigateur : mode local et aperçu hors ligne.
// Pas d'import Node ici : ce fichier est aussi chargé dans le navigateur.
import { buildBrief, parisDate } from './brief.js'
import { needsHuman, delegableTasks, MISSION_STATUS } from './missions.js'

export const SHORTCUTS = [
  { id: 'journee', label: 'Résumé de ma journée', prompt: 'Fais-moi le résumé de ma journée : rendez-vous, priorités, retards et décisions en attente.' },
  { id: 'clients', label: 'État des clients', prompt: "Fais le point sur mes clients : qui est actif, qui a des tâches ouvertes, qui demande de l'attention." },
  { id: 'projets', label: 'Projets', prompt: "Fais le point sur mes projets (pôles) : où j'avance, où ça bloque." },
  { id: 'retard', label: 'Tâches en retard', prompt: 'Quelles tâches sont en retard ? Dis-moi par quoi commencer.' },
  { id: 'rdv', label: 'Rendez-vous', prompt: 'Quels sont mes prochains rendez-vous cette semaine ?' },
  { id: 'deleguer', label: 'Déléguer à un agent', prompt: "Quelles tâches pourrais-je déléguer à un agent ? Propose-moi les meilleures, sans rien lancer." },
]

// Outils d'écriture : jamais exécutés pendant la conversation, seulement après un clic sur la carte de confirmation.
export const CONFIRM_TOOLS = {
  creer_tache: { verb: 'Créer la tâche', label: 'Nouvelle tâche' },
  modifier_tache: { verb: 'Modifier la tâche', label: 'Modification de tâche' },
  creer_rendez_vous: { verb: 'Créer le rendez-vous', label: 'Nouveau rendez-vous' },
  capturer: { verb: "Ajouter à l'Inbox", label: 'Capture Inbox' },
  proposer_mission: { verb: 'Envoyer la proposition', label: "Mission d'agent (proposition)" },
}

const MAX_ITEMS = 8
const RANK = { high: 0, medium: 1, low: 2 }
const STATUS_FR = { todo: 'À faire', inprogress: 'En cours', done: 'Terminée' }
const CLIENT_STATUS_FR = { prospect: 'Prospect', onboarding: 'Onboarding', active: 'Actif', paused: 'En pause', completed: 'Terminé', archived: 'Archivé' }

const frDate = d => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : '')
function addDays(date, n) {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

// ── Formes de cartes ─────────────────────────────────────────
// { type: 'stats', title?, items: [{ label, value, tone? }] }
// { type: 'tasks', title, items: [{ id, title, project, due, late, impact, status }], more }
// { type: 'appointments', title, items: [{ id, title, date, time, location }], more }
// { type: 'clients', title, items: [{ id, name, status, open, city }], more }
// { type: 'projects', title, items: [{ id, name, emoji, open, late, northStar }], more }
// { type: 'missions', title, items: [{ id, title, status, agent }], more }

function taskItem(t, projects, today) {
  const due = t.dueDate || t.due_date || null
  return {
    id: t.id, title: t.title, project: projects[t.projectId] || null, due, late: !!(due && due < today && t.status !== 'done'),
    impact: t.impact || null, status: STATUS_FR[t.status] || null,
  }
}
const list = (type, title, items, map) => ({ type, title, items: items.slice(0, MAX_ITEMS).map(map), more: Math.max(0, items.length - MAX_ITEMS) })
const projectNames = state => Object.fromEntries((state?.projects || []).map(p => [p.id, `${p.emoji ? `${p.emoji} ` : ''}${p.name}`]))
const apptItem = a => ({ id: a.id, title: a.title, date: a.date, time: a.time || '', location: a.location || a.lieu || '' })

// ── Cartes à partir des résultats d'outils (serveur) ─────────
// `projects` : { id → nom } lu une fois dans le state, pour afficher le pôle de chaque tâche.
export function cardsFromTool(name, result, { projects = {}, today = parisDate() } = {}) {
  if (!result || typeof result !== 'object') return []
  const tasks = (title, arr) => (Array.isArray(arr) && arr.length ? [list('tasks', title, arr, t => taskItem(t, projects, today))] : [])
  switch (name) {
    case 'brief_du_jour':
      return [
        { type: 'stats', items: [
          { label: "Aujourd'hui", value: result.aujourd_hui?.length ?? 0 },
          { label: 'En retard', value: result.en_retard?.length ?? 0, tone: result.en_retard?.length ? 'warn' : undefined },
          { label: 'Rendez-vous', value: result.rendez_vous?.length ?? 0 },
          { label: 'Décisions agents', value: result.decisions_agents ?? 0, tone: result.decisions_agents ? 'brand' : undefined },
        ] },
        ...(result.rendez_vous?.length ? [list('appointments', "Rendez-vous du jour", result.rendez_vous, apptItem)] : []),
        ...tasks("Priorités du jour", result.aujourd_hui),
        ...tasks('En retard', result.en_retard),
      ]
    case 'tableau_de_bord':
      return [{ type: 'stats', items: [
        { label: 'Tâches ouvertes', value: result.taches_ouvertes ?? 0 },
        { label: "Aujourd'hui", value: result.taches_du_jour?.length ?? 0 },
        { label: 'En retard', value: result.taches_en_retard?.length ?? 0, tone: result.taches_en_retard?.length ? 'warn' : undefined },
        { label: 'Décisions agents', value: result.agents?.a_decider ?? 0, tone: result.agents?.a_decider ? 'brand' : undefined },
      ] }]
    case 'lister_taches':
      return tasks('Tâches', result)
    case 'taches_delegables':
      return tasks('Tâches délégables', result.taches)
    case 'lister_rendez_vous':
      return Array.isArray(result) && result.length ? [list('appointments', 'Rendez-vous', result, apptItem)] : []
    case 'lister_clients':
      return Array.isArray(result) && result.length
        ? [list('clients', 'Clients', result, c => ({ id: c.id, name: c.name, status: CLIENT_STATUS_FR[c.status] || c.status || '', open: c.taches_ouvertes ?? null, city: c.city || '' }))]
        : []
    case 'lister_projets':
      return Array.isArray(result) && result.length
        ? [list('projects', 'Projets', result, p => ({ id: p.id, name: p.name, emoji: p.emoji || '', open: null, late: null, northStar: p.northStar || '' }))]
        : []
    case 'lister_missions':
      return Array.isArray(result) && result.length
        ? [list('missions', "Missions d'agents", result, m => ({ id: m.id, title: m.title, status: m.statut_lisible || MISSION_STATUS[m.status] || m.status, agent: m.agent }))]
        : []
    default:
      return []
  }
}

// Résumé lisible d'une action à confirmer (carte « Confirmer »).
export function describeAction(tool, args = {}) {
  const meta = CONFIRM_TOOLS[tool] || { verb: 'Confirmer', label: tool }
  const lines = []
  const add = (k, v) => { if (v !== undefined && v !== null && v !== '') lines.push({ label: k, value: String(v) }) }
  add('Titre', args.title || args.texte || args.text)
  add('Date', args.date ? frDate(args.date) : args.due_date ? `échéance ${frDate(args.due_date)}` : null)
  add('Heure', args.time)
  add('Lieu', args.lieu)
  add('Statut', args.status ? STATUS_FR[args.status] || args.status : null)
  add('Impact', args.impact)
  add("Aujourd'hui", args.today ? 'oui' : null)
  add('Agent', args.agent)
  add('Plan', args.plan)
  add('Livrable', args.livrable)
  add('Notes', args.notes || args.note)
  return { title: meta.label, verb: meta.verb, lines }
}

// ── Réponses locales, sans IA (mode local et aperçu hors ligne) ──
export function localAnswer(shortcutId, state, now = new Date()) {
  const today = parisDate(now)
  const projects = projectNames(state)
  const open = (state.tasks || []).filter(t => t.status !== 'done')
  const byImpact = (a, b) => (RANK[a.impact] ?? 1) - (RANK[b.impact] ?? 1) || String(a.dueDate || '9').localeCompare(String(b.dueDate || '9'))
  const late = open.filter(t => t.dueDate && t.dueDate < today).sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  const tasks = (title, arr) => (arr.length ? [list('tasks', title, arr, t => taskItem(t, projects, today))] : [])

  switch (shortcutId) {
    case 'journee': {
      const b = buildBrief(state, now)
      const decisions = needsHuman(state.agentMissions, now.toISOString()).length
      return {
        text: b.today.length || b.appointments.length
          ? `Aujourd'hui : ${b.appointments.length} rendez-vous et ${b.today.length} tâche${b.today.length > 1 ? 's' : ''} prévue${b.today.length > 1 ? 's' : ''}.${b.overdue.length ? ` ${b.overdue.length} en retard à rattraper.` : ''}`
          : "Rien de planifié aujourd'hui. Choisis une priorité dans tes tâches ouvertes.",
        cards: [
          { type: 'stats', items: [
            { label: "Aujourd'hui", value: b.today.length },
            { label: 'En retard', value: b.overdue.length, tone: b.overdue.length ? 'warn' : undefined },
            { label: 'Rendez-vous', value: b.appointments.length },
            { label: 'Décisions agents', value: decisions, tone: decisions ? 'brand' : undefined },
          ] },
          ...(b.appointments.length ? [list('appointments', 'Rendez-vous du jour', b.appointments, apptItem)] : []),
          ...tasks('Priorités du jour', b.today),
          ...tasks('En retard', b.overdue),
        ],
      }
    }
    case 'clients': {
      const clients = (state.clients || []).filter(c => c.status !== 'archived')
      const openBy = c => open.filter(t => t.clientId === c.id).length
      const sorted = [...clients].sort((a, b) => openBy(b) - openBy(a))
      const count = s => clients.filter(c => c.status === s).length
      return {
        text: clients.length ? `${clients.length} client${clients.length > 1 ? 's' : ''} suivi${clients.length > 1 ? 's' : ''}, triés par tâches ouvertes.` : "Aucun client enregistré pour l'instant.",
        cards: clients.length ? [
          { type: 'stats', items: [
            { label: 'Actifs', value: count('active') }, { label: 'Onboarding', value: count('onboarding') },
            { label: 'Prospects', value: count('prospect') }, { label: 'En pause', value: count('paused') },
          ] },
          list('clients', 'Clients', sorted, c => ({ id: c.id, name: c.name, status: CLIENT_STATUS_FR[c.status] || c.status || 'Prospect', open: openBy(c), city: c.city || '' })),
        ] : [],
      }
    }
    case 'projets': {
      const ps = state.projects || []
      return {
        text: `${ps.length} pôle${ps.length > 1 ? 's' : ''}, avec les tâches ouvertes et en retard de chacun.`,
        cards: ps.length ? [list('projects', 'Projets', ps, p => ({
          id: p.id, name: p.name, emoji: p.emoji || '', open: open.filter(t => t.projectId === p.id).length,
          late: late.filter(t => t.projectId === p.id).length, northStar: p.northStar || '',
        }))] : [],
      }
    }
    case 'retard':
      return {
        text: late.length ? `${late.length} tâche${late.length > 1 ? 's' : ''} en retard. Commence par la plus ancienne à fort impact.` : 'Aucune tâche en retard. 👌',
        cards: tasks('En retard', [...late].sort(byImpact)),
      }
    case 'rdv': {
      const until = addDays(today, 7)
      const next = (state.appointments || []).filter(a => a.date && a.date >= today && a.date <= until)
        .sort((a, b) => `${a.date} ${a.time || ''}`.localeCompare(`${b.date} ${b.time || ''}`))
      return {
        text: next.length ? `${next.length} rendez-vous dans les 7 prochains jours.` : 'Aucun rendez-vous dans les 7 prochains jours.',
        cards: next.length ? [list('appointments', 'Cette semaine', next, apptItem)] : [],
      }
    }
    case 'deleguer': {
      const d = delegableTasks(state).sort(byImpact)
      return {
        text: d.length
          ? `${d.length} tâche${d.length > 1 ? 's' : ''} pourrai${d.length > 1 ? 'en' : ''}t être confiée${d.length > 1 ? 's' : ''} à un agent. Les propositions se valident dans la page Agents.`
          : 'Aucune tâche délégable pour le moment.',
        cards: tasks('Tâches délégables', d),
      }
    }
    default:
      return null
  }
}

// Nombre de décisions qui attendent l'utilisateur (pastille du bouton).
export function pendingDecisions(state, now = new Date().toISOString()) {
  return needsHuman(state?.agentMissions, now).length
}
