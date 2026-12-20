// Disposition de la Journée : ordre, cartes masquées et largeur de chaque carte.
// Préférence propre à ce navigateur (localStorage « cockpit:journee-layout »), comme le thème.

export const DASHBOARD_CARDS = [
  { id: 'capture', label: 'Capture rapide', span: 12 },
  { id: 'next', label: 'Ta prochaine action', span: 12 },
  { id: 'stats', label: 'Chiffres clés', span: 12 },
  { id: 'focus', label: 'Focus de la semaine', span: 5 },
  { id: 'reminders', label: 'Rappels', span: 3 },
  { id: 'poles', label: 'Pôles', span: 4 },
  { id: 'clients', label: 'Clients', span: 5 },
  // Masquées par défaut : elles répètent « Chiffres clés » et le chrono de la barre du haut.
  { id: 'progress', label: 'Progression de la semaine', span: 3, hidden: true },
  { id: 'chrono', label: 'Chrono', span: 4, hidden: true },
  { id: 'game', label: 'Niveau et quêtes', span: 7 },
  { id: 'boss', label: 'Boss de la semaine', span: 5 },
  { id: 'habits', label: 'Routines du jour', span: 5 },
  { id: 'prayer', label: 'Prières', span: 7 },
  { id: 'priorities', label: 'Priorités', span: 12 },
]

// Largeur en colonnes d'une grille de 12 (écran large). Sur téléphone, les cartes s'empilent.
export const MIN_SPAN = 3
export const MAX_SPAN = 12
const validSpan = w => Number.isInteger(w) && w >= MIN_SPAN && w <= MAX_SPAN

export const LAYOUT_KEY = 'cockpit:journee-layout'
export const EMPTY_LAYOUT = { order: [], hidden: [], shown: [], widths: {} }

const KNOWN = new Set(DASHBOARD_CARDS.map(c => c.id))

// Cartes dans l'ordre choisi ; une carte ajoutée plus tard dans l'app se place à sa position par défaut.
export function resolveLayout(layout = EMPTY_LAYOUT) {
  const order = (layout.order || []).filter(id => KNOWN.has(id))
  DASHBOARD_CARDS.forEach((c, i) => {
    if (order.includes(c.id)) return
    const prev = DASHBOARD_CARDS.slice(0, i).reverse().find(p => order.includes(p.id))
    order.splice(prev ? order.indexOf(prev.id) + 1 : 0, 0, c.id)
  })
  const hidden = new Set(layout.hidden || [])
  const shown = new Set(layout.shown || [])
  return order.map(id => {
    const card = DASHBOARD_CARDS.find(c => c.id === id)
    const w = Number(layout.widths?.[id])
    return { ...card, span: validSpan(w) ? w : card.span, defaultSpan: card.span, hidden: hidden.has(id) || (!!card.hidden && !shown.has(id)) }
  })
}

// Range les cartes visibles en lignes dans l'ordre choisi ; la dernière carte de chaque ligne
// s'élargit pour occuper la place restante, sans trou. « fill » est la largeur affichée.
export function packRows(cards) {
  const out = []
  let row = []
  let used = 0
  const close = () => {
    if (row.length) row[row.length - 1].fill += MAX_SPAN - used
    row = []
    used = 0
  }
  for (const c of cards) {
    if (c.hidden) continue
    if (used + c.span > MAX_SPAN) close()
    const item = { ...c, fill: c.span }
    row.push(item)
    out.push(item)
    used += c.span
  }
  close()
  return out
}

// Déplace une carte à la place d'une autre (glisser-déposer).
export function placeCard(layout, id, overId) {
  const order = resolveLayout(layout).map(c => c.id)
  const from = order.indexOf(id)
  const to = order.indexOf(overId)
  if (from < 0 || to < 0 || from === to) return layout
  order.splice(to, 0, order.splice(from, 1)[0])
  return { ...layout, order }
}

export function moveCard(layout, id, delta) {
  const order = resolveLayout(layout).map(c => c.id)
  const i = order.indexOf(id)
  const j = i + delta
  if (i < 0 || j < 0 || j >= order.length) return layout
  ;[order[i], order[j]] = [order[j], order[i]]
  return { ...layout, order }
}

export function toggleCard(layout, id) {
  const hidden = new Set(layout.hidden || [])
  const shown = new Set(layout.shown || [])
  const isHidden = resolveLayout(layout).find(c => c.id === id)?.hidden
  if (isHidden) { hidden.delete(id); shown.add(id) } else { hidden.add(id); shown.delete(id) }
  return { ...layout, hidden: [...hidden], shown: [...shown] }
}

export function setWidth(layout, id, width) {
  const widths = { ...(layout.widths || {}) }
  const w = Number(width)
  if (width !== '' && width != null && validSpan(w)) widths[id] = w
  else delete widths[id]
  return { ...layout, widths }
}

export function readLayout() {
  try { return { ...EMPTY_LAYOUT, ...JSON.parse(localStorage.getItem(LAYOUT_KEY) || '{}') } } catch { return EMPTY_LAYOUT }
}
