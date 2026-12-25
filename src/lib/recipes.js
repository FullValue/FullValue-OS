// Recettes : un événement (« client signé », « contenu validé »…) crée des tâches datées et, si une étape est confiée
// aux agents, la mission qui va avec. Logique pure, exécutée par le reducer de l'app et par les écritures MCP.
// Les identifiants créés sont calculés à partir de la recette et du sujet : deux appareils qui réagissent
// au même événement produisent les mêmes éléments, et la synchro n'en garde qu'un.
import { withEvent, MISSION_TYPES } from './missions.js'
import { applyAutonomy, modeOf } from './autonomy.js'
import { parisDate } from './brief.js'

export const TRIGGERS = {
  client_signe: { label: 'Nouveau client signé', hint: 'Une fiche client est créée, ou un prospect passe en client.', subject: 'client', variable: '{client}' },
  affaire_gagnee: { label: 'Affaire gagnée', hint: 'Une affaire du pipeline passe à « Gagné ».', subject: 'deal', variable: '{affaire}' },
  contenu_valide: { label: 'Contenu validé', hint: 'Tu valides un contenu de la chaîne.', subject: 'content', variable: '{contenu}' },
  manuel: { label: 'À la demande', hint: 'Tu la lances toi-même, sur un client si besoin.', subject: 'client', variable: '{client}' },
}

export const DEFAULT_RECIPES = [
  {
    id: 'recette-client-signe', name: 'Nouveau client signé', emoji: '🤝', trigger: 'client_signe', enabled: true,
    steps: [
      { id: 'e1', title: 'Compléter le dossier de {client}', offsetDays: 0, impact: 'high', notes: 'Accès, charte, interlocuteurs, liens du site et du dépôt.', mission: { type: 'dossier', deliverable: 'Une synthèse du dossier : ce qu’on sait, les accès à demander et les questions à poser au client.' } },
      { id: 'e2', title: 'Préparer la facture d’acompte de {client}', offsetDays: 1, impact: 'high', notes: '', mission: null },
      { id: 'e3', title: 'Caler l’appel de lancement avec {client}', offsetDays: 2, impact: 'high', notes: '', mission: null },
      { id: 'e4', title: 'Premier état des lieux pour {client}', offsetDays: 5, impact: 'medium', notes: 'Marché, concurrents, présence en ligne actuelle.', mission: { type: 'etude', deliverable: 'Un état des lieux d’une à deux pages avec sources, et trois priorités proposées.' } },
      { id: 'e5', title: 'Point d’avancement avec {client}', offsetDays: 14, impact: 'medium', notes: '', mission: null },
    ],
  },
  {
    id: 'recette-contenu-valide', name: 'Contenu validé', emoji: '📣', trigger: 'contenu_valide', enabled: true,
    steps: [{ id: 'e1', title: 'Publier « {contenu} »', offsetDays: 0, impact: 'high', notes: 'Puis coller le lien de la publication dans la chaîne de contenu.', mission: null }],
  },
  {
    id: 'recette-bilan-client', name: 'Bilan mensuel d’un client', emoji: '📊', trigger: 'manuel', enabled: true,
    steps: [
      { id: 'e1', title: 'Préparer le bilan du mois de {client}', offsetDays: 0, impact: 'medium', notes: 'Travail livré, temps passé, points ouverts, suite proposée.', mission: { type: 'dossier', deliverable: 'Un brouillon de bilan d’une page, à relire avant tout envoi.' } },
      { id: 'e2', title: 'Relire et envoyer le bilan à {client}', offsetDays: 2, impact: 'medium', notes: '', mission: null },
    ],
  },
]

const SIGNED = ['active', 'onboarding']

// Identifiant court et stable (FNV-1a). Ses 4 premiers caractères servent de code de réponse sur Telegram : ils doivent varier.
export function stableId(seed) {
  const hash = salt => {
    let h = 0x811c9dc5 ^ salt
    for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 0x01000193)
    return [...(h >>> 0).toString(36).padStart(7, '0')].reverse().join('')
  }
  return (hash(0) + hash(97)).slice(0, 10)
}

function addDays(date, days) {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + (Number(days) || 0))
  return d.toISOString().slice(0, 10)
}

const VOWEL = /^[aeiouyàâäéèêëîïôöùûü]/i
// « de {client} » devient « d’Atelier… » devant une voyelle.
const fill = (text, name) => String(text || '')
  .replace(/\bde (?=\{(?:client|affaire|contenu)\})/g, VOWEL.test(name || '') ? 'd’' : 'de ')
  .replace(/\{(client|affaire|contenu)\}/g, name || '').replace(/\s{2,}/g, ' ').trim()

export function subjectFrom(kind, item) {
  if (!item) return { id: null, name: '', projectId: null, clientId: null, date: null }
  if (kind === 'client') return { id: item.id, name: item.shortName || item.name || '', projectId: item.projectId || null, clientId: item.id, date: null }
  if (kind === 'deal') return { id: item.id, name: item.company || item.name || '', projectId: item.projectId || null, clientId: item.clientId || null, date: null }
  return { id: item.id, name: item.title || '', projectId: item.projectId || null, clientId: item.clientId || null, date: item.scheduledDate || null }
}

// Ce qui vient de se passer entre deux états. Un élément restauré depuis une suppression n'est pas un nouvel événement.
export function detectEvents(prev, next) {
  const events = []
  const scan = (key, kind, trigger, test) => {
    if (prev[key] === next[key]) return
    const before = new Map((prev[key] || []).map(x => [x.id, x]))
    for (const item of next[key] || []) {
      const old = before.get(item.id)
      if (old === item || (!old && prev._deleted?.[item.id])) continue
      if (test(old, item)) events.push({ trigger, subject: subjectFrom(kind, item) })
    }
  }
  scan('clients', 'client', 'client_signe', (old, c) => SIGNED.includes(c.status || 'active') && (!old || old.status === 'prospect'))
  scan('deals', 'deal', 'affaire_gagnee', (old, d) => d.stage === 'won' && old?.stage !== 'won')
  scan('contents', 'content', 'contenu_valide', (old, c) => c.stage === 'publication' && !!old && old.stage !== 'publication')
  return events
}

export function runRecipe(state, recipe, subject, { runId, now = new Date().toISOString() } = {}) {
  const today = parisDate(new Date(now))
  const start = subject.date && subject.date > today ? subject.date : today
  const tasks = []
  let work = state
  const missionIds = []
  for (const [i, step] of (recipe.steps || []).entries()) {
    const dueDate = addDays(start, step.offsetDays)
    const task = {
      id: stableId(`${runId}:${step.id}`), title: fill(step.title, subject.name), projectId: subject.projectId, clientId: subject.clientId, status: 'todo',
      impact: step.impact || 'medium', ship80: false, ship80Delivered: false, today: dueDate === today, dueDate, notes: fill(step.notes, subject.name),
      tags: [], checklist: [], orderIndex: Date.parse(now) + i, createdAt: now, updatedAt: now, completedAt: null, createdBy: 'Recette', recipeRunId: runId,
    }
    tasks.push(task)
    const type = step.mission?.type
    if (!MISSION_TYPES[type] || modeOf(state.agentRules, type) === 'jamais') continue
    const mission = applyAutonomy(work, withEvent({
      id: stableId(`${runId}:${step.id}:mission`), title: task.title, type, status: 'proposee', agent: null, taskId: task.id, clientId: task.clientId, projectId: task.projectId,
      plan: task.notes || 'Lire le dossier, faire le travail décrit, remettre un brouillon.', deliverable: fill(step.mission.deliverable, subject.name) || 'Un brouillon à relire.',
      missing: [], limits: 'Brouillon seulement : aucun envoi, aucune publication, aucun déploiement.', result: null, question: null, answer: null, feedback: null,
      decision: null, snoozeUntil: null, events: [], recipeRunId: runId, createdAt: now,
    }, 'proposer', `Recette « ${recipe.name} »`, '', now), now)
    missionIds.push(mission.id)
    work = { ...work, agentMissions: [...(work.agentMissions || []), mission] }
  }
  const run = {
    id: runId, recipeId: recipe.id, name: recipe.name, emoji: recipe.emoji || '⚙️', trigger: recipe.trigger, subjectName: subject.name,
    taskIds: tasks.map(t => t.id), missionIds, createdAt: now,
  }
  return { ...work, tasks: [...(state.tasks || []), ...tasks], recipeRuns: [...(state.recipeRuns || []), run] }
}

// Applique toutes les recettes actives que la modification `prev → next` déclenche. Une recette ne part qu'une fois par sujet.
export function runTriggers(prev, next, now = new Date().toISOString()) {
  const recipes = (next.recipes || []).filter(r => r.enabled && r.trigger !== 'manuel' && r.steps?.length)
  if (!recipes.length) return next
  let out = next
  for (const { trigger, subject } of detectEvents(prev, next)) {
    for (const r of recipes.filter(x => x.trigger === trigger)) {
      const runId = `auto-${r.id}-${subject.id}`
      if ((out.recipeRuns || []).some(x => x.id === runId)) continue
      out = runRecipe(out, r, subject, { runId, now })
    }
  }
  return out
}
