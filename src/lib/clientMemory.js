// Mémoire d'un client : ce qu'un agent doit savoir avant de travailler (accès, charte, décisions, préférences, contexte).
// Logique pure, partagée app + serveur MCP. Une entrée écrite par un agent reste « à confirmer » jusqu'à ta relecture.
// Les accès disent où les trouver et à qui les demander, jamais le mot de passe lui-même.
import { interactionsOf } from './crm.js'

export const MEMORY_KINDS = {
  acces: { label: 'Accès', emoji: '🔑', hint: 'Où se trouve l’accès, qui le donne. Jamais de mot de passe ici.' },
  charte: { label: 'Charte', emoji: '🎨', hint: 'Couleurs, polices, logo, ton de la marque.' },
  decision: { label: 'Décisions', emoji: '✅', hint: 'Ce qui est acté avec le client.' },
  preference: { label: 'Préférences', emoji: '💬', hint: 'Ce qu’il aime, ce qu’il refuse, comment lui parler.' },
  contexte: { label: 'Contexte', emoji: '📌', hint: 'Activité, objectifs, historique utile.' },
}

const SECRETS = [
  /(?:mot de passe|password|passwd|pwd|mdp|passphrase|code pin|cl[ée] (?:api|secr[èe]te)|api[ _-]?key|secret|token|jeton)\s*(?:[:=]|est|is)\s*\S{4,}/i,
  /\b(?:sk|pk|rk|ghp|gho|github_pat|glpat|shpat|shpss|xox[abprs]|AKIA|AIza|whsec)[-_]?[A-Za-z0-9_-]{12,}/,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){3,7}\b/,
  /:\/\/[^\s/:@]+:[^\s/@]+@/,
]
export function looksLikeSecret(...texts) {
  return texts.some(t => SECRETS.some(re => re.test(String(t || ''))))
}
export const SECRET_MESSAGE = 'Ça ressemble à un mot de passe, une clé ou un IBAN. Note plutôt où le trouver (« coffre 1Password, dossier client ») et qui peut le donner.'

export function memoriesOf(memories, clientId) {
  return (memories || []).filter(m => m.clientId === clientId).sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')))
}

// Repères absents d'un dossier, pour savoir quoi demander avant de lancer un agent dessus.
export function memoryGaps(state, client) {
  const list = memoriesOf(state.clientMemories, client.id)
  const gaps = []
  if (!client.brief && !list.some(m => m.kind === 'contexte')) gaps.push('contexte')
  if (!list.some(m => m.kind === 'acces')) gaps.push('acces')
  if (!list.some(m => m.kind === 'charte')) gaps.push('charte')
  if (!client.links?.length) gaps.push('liens')
  return gaps
}
export const GAP_LABELS = { contexte: 'le contexte', acces: 'les accès', charte: 'la charte', liens: 'le site ou le dépôt' }

const entry = m => ({ id: m.id, titre: m.title, contenu: m.content || '', lien: m.url || null, note_par: m.createdBy || 'Marwann', date: (m.updatedAt || m.createdAt || '').slice(0, 10) })

// Tout ce qu'un agent reçoit d'un coup au moment de travailler pour un client.
export function buildDossier(state, clientId) {
  const c = (state.clients || []).find(x => x.id === clientId)
  if (!c) throw new Error(`Client introuvable : ${clientId}`)
  const memories = memoriesOf(state.clientMemories, clientId)
  const confirmed = memories.filter(m => m.confirmed !== false)
  const fil = interactionsOf(state.clientInteractions, clientId)
  return {
    client: { id: c.id, nom: c.name, statut: c.status || 'active', activite: c.activityType || null, ville: c.city || null, projectId: c.projectId || null, liens: c.links || [], interlocuteurs: (c.contacts || []).map(k => ({ nom: k.name || null, role: k.role || null })) },
    contexte: c.brief || null,
    memoire: Object.fromEntries(Object.keys(MEMORY_KINDS).map(k => [k, confirmed.filter(m => m.kind === k).map(entry)])),
    a_confirmer: memories.filter(m => m.confirmed === false).map(m => ({ type: m.kind, ...entry(m) })),
    decisions_du_fil: fil.filter(i => i.kind === 'decision').slice(0, 10).map(i => ({ date: String(i.at || '').slice(0, 10), resume: i.summary })),
    derniers_echanges: fil.slice(0, 5).map(i => ({ date: String(i.at || '').slice(0, 10), type: i.kind, resume: i.summary, demande: i.request || null })),
    taches_ouvertes: (state.tasks || []).filter(t => t.clientId === clientId && t.status !== 'done').slice(0, 30).map(t => ({ id: t.id, titre: t.title, echeance: t.dueDate || null })),
    notes: (state.clientNotes || []).filter(n => n.clientId === clientId).slice(0, 20).map(n => ({ titre: n.title, contenu: String(n.content || '').slice(0, 1500) })),
    documents: (state.clientDocuments || []).filter(d => d.clientId === clientId && d.url).slice(0, 30).map(d => ({ nom: d.name, lien: d.url })),
    missions_passees: (state.agentMissions || []).filter(m => m.clientId === clientId && ['terminee', 'refusee', 'echec'].includes(m.status)).slice(-10).map(m => ({ titre: m.title, type: m.type, statut: m.status, resume: String(m.result?.summary || '').slice(0, 400), note: m.decision?.note || m.feedback || '' })),
    manque: memoryGaps(state, c).map(g => GAP_LABELS[g]),
  }
}
