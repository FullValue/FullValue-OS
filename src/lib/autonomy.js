// Règles d'autonomie : ce qu'un agent peut lancer seul, type de mission par type de mission. Logique pure, partagée app + serveur.
// Les règles vivent dans state.agentRules, une fiche par type ({ id: 'seo', mode: 'auto' }) plus la fiche « global »
// (pause générale, plafond quotidien). Seule l'app les écrit : aucun outil MCP ne peut les modifier.
// Quelle que soit la règle, un agent ne remet que des brouillons : envoyer, publier, payer et déployer restent à l'humain.
import { applyTransition, MISSION_TYPES } from './missions.js'
import { parisDate } from './brief.js'

export const RULE_MODES = {
  jamais: { label: 'Jamais', hint: 'Les agents ne proposent pas ce type de travail.' },
  proposer: { label: 'Proposer', hint: 'Ils proposent, tu décides.' },
  auto: { label: 'Lancer seul', hint: 'Ils démarrent sans attendre, tu relis le brouillon.' },
}
export const DEFAULT_MODE = 'proposer'
export const GLOBAL_RULE = 'global'
export const DEFAULT_AUTO_MAX = 3
export const RULE_ACTOR = 'regle'

const find = (rules, id) => (rules || []).find(r => r.id === id)

export function modeOf(rules, type) {
  const mode = find(rules, type)?.mode
  return RULE_MODES[mode] ? mode : DEFAULT_MODE
}

export function globalRule(rules) {
  const g = find(rules, GLOBAL_RULE) || {}
  return { paused: !!g.paused, autoMax: Number.isInteger(g.autoMax) && g.autoMax >= 0 ? g.autoMax : DEFAULT_AUTO_MAX }
}

export function rulesView(rules) {
  return Object.fromEntries(Object.keys(MISSION_TYPES).map(t => [t, modeOf(rules, t)]))
}

// Missions lancées sans accord humain aujourd'hui (heure de Paris).
export function autoStartsToday(missions, now = new Date().toISOString()) {
  const day = parisDate(new Date(now))
  return (missions || []).filter(m => m.decision?.by === RULE_ACTOR && parisDate(new Date(m.decision.at)) === day).length
}

// Une mission part seule si son type l'autorise, qu'elle porte sur une tâche que l'humain a déjà notée,
// que rien n'est en pause et que le plafond du jour n'est pas atteint. Sinon elle attend un accord.
export function canAutoStart(state, mission, now = new Date().toISOString()) {
  const { paused, autoMax } = globalRule(state.agentRules)
  if (paused || modeOf(state.agentRules, mission.type) !== 'auto' || !mission.taskId) return false
  return autoStartsToday(state.agentMissions, now) < autoMax
}

export function applyAutonomy(state, mission, now = new Date().toISOString()) {
  if (mission.status !== 'proposee' || !canAutoStart(state, mission, now)) return mission
  return applyTransition(mission, 'approuver', { actor: RULE_ACTOR, text: `Règle « ${MISSION_TYPES[mission.type]} : lancer seul »`, now })
}
