// CRM : contacts des fiches clients, fil d'échanges et relances. Logique pure, partagée entre l'app
// (fiche client, bandeau « À traiter ») et le serveur MCP (trouver_client, enregistrer_echange, brief).

// Palette proposée pour les fiches clients (une couleur libre reste possible).
export const CLIENT_COLORS = [
  '#8B7CFF', '#3B6FF0', '#A8D4F0', '#7DD3D8', '#A8E6BD', '#34C77B',
  '#FFD66B', '#FFB088', '#F87171', '#FFC1E0', '#C084FC', '#94A3B8',
]

export const INTERACTION_KINDS = {
  message: { label: 'Message', emoji: '💬' },
  appel: { label: 'Appel', emoji: '📞' },
  mail: { label: 'Mail', emoji: '✉️' },
  rdv: { label: 'Rendez-vous', emoji: '🤝' },
  decision: { label: 'Décision', emoji: '✅' },
  note: { label: 'Note', emoji: '📝' },
}

// Statuts de fiche pour lesquels un silence prolongé mérite une relance.
const FOLLOWED = new Set(['active', 'onboarding'])
export const STALE_DAYS = 14

const DAY = 86400000

// Numéro comparable : chiffres seuls, indicatif français ajouté aux numéros nationaux (06… → 336…).
export function normalizePhone(p) {
  let d = String(p || '').replace(/\D/g, '')
  if (d.startsWith('00')) d = d.slice(2)
  if (d.length === 10 && d.startsWith('0')) d = '33' + d.slice(1)
  return d
}

export function normalizeEmail(e) {
  return String(e || '').trim().toLowerCase()
}

const fold = s => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

function samePhone(a, b) {
  const x = normalizePhone(a), y = normalizePhone(b)
  if (x.length < 8 || y.length < 8) return false
  return x === y || x.slice(-9) === y.slice(-9)
}

// Fiches qui correspondent à un téléphone, un email ou un nom (client ou interlocuteur), meilleure d'abord.
export function findClients(clients, { phone, email, name } = {}) {
  const mail = normalizeEmail(email)
  const domain = mail.includes('@') ? mail.split('@')[1] : ''
  const q = fold(name)
  const out = []
  for (const c of clients || []) {
    const contacts = c.contacts || []
    let score = 0, via = null, contact = null
    for (const k of contacts) {
      if (phone && k.phone && samePhone(phone, k.phone)) { score = 3; via = 'telephone'; contact = k; break }
      if (mail && k.email && normalizeEmail(k.email) === mail) { score = 3; via = 'email'; contact = k; break }
    }
    if (!score && domain && !/^(gmail|hotmail|outlook|yahoo|icloud|live|orange|free|sfr|laposte|wanadoo)\./.test(domain)
      && contacts.some(k => normalizeEmail(k.email).endsWith('@' + domain))) { score = 2; via = 'domaine' }
    if (!score && q) {
      const k = contacts.find(x => x.name && fold(x.name).includes(q))
      if (k) { score = 2; via = 'interlocuteur'; contact = k }
      else if (fold(c.name).includes(q) || (c.shortName && fold(c.shortName).includes(q))) { score = 1; via = 'nom' }
    }
    if (score) out.push({ client: c, contact, via, score })
  }
  return out.sort((a, b) => b.score - a.score)
}

export function interactionsOf(interactions, clientId) {
  return (interactions || []).filter(i => i.clientId === clientId).sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')))
}

export function lastContactAt(interactions, clientId) {
  return interactionsOf(interactions, clientId)[0]?.at || null
}

// Relances : prochaine action arrivée à échéance, ou client suivi sans nouvelles depuis STALE_DAYS jours.
// Un client sans aucun échange enregistré n'est pas signalé comme « sans nouvelles » (fiches encore vides).
export function clientFollowUps(clients, interactions, today, staleDays = STALE_DAYS) {
  const out = []
  const todayMs = Date.parse(today + 'T12:00:00Z')
  for (const c of clients || []) {
    if (c.status === 'archived' || c.status === 'completed') continue
    if (c.nextActionDate && c.nextActionDate <= today) {
      out.push({ client: c, kind: 'relance', date: c.nextActionDate, overdue: c.nextActionDate < today, text: c.nextAction || 'Relance prévue' })
      continue
    }
    if (!FOLLOWED.has(c.status) || c.nextActionDate) continue
    const last = lastContactAt(interactions, c.id)
    if (!last) continue
    const days = Math.floor((todayMs - Date.parse(last.slice(0, 10) + 'T12:00:00Z')) / DAY)
    if (days >= staleDays) out.push({ client: c, kind: 'silence', date: last.slice(0, 10), days, text: `Sans nouvelles depuis ${days} jours` })
  }
  return out.sort((a, b) => (a.kind === b.kind ? a.date.localeCompare(b.date) : a.kind === 'relance' ? -1 : 1))
}

export function cleanContacts(list) {
  if (!Array.isArray(list)) return []
  const s = (v, n) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : '')
  return list
    .map(k => ({ id: s(k?.id, 40) || Math.random().toString(36).slice(2, 10), name: s(k?.name, 120), role: s(k?.role, 80), phone: s(k?.phone, 40), email: s(k?.email, 160) }))
    .filter(k => k.name || k.phone || k.email)
    .slice(0, 20)
}
