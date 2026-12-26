// Remise en ordre des tâches : doublons, restes de démo, titres illisibles, clients et entreprises à rattacher.
// Ne modifie rien : renvoie des suggestions que l'utilisateur applique une par une dans le QG.
const STOP = new Set(['le', 'la', 'les', 'de', 'des', 'du', 'un', 'une', 'et', 'a', 'au', 'aux', 'en', 'pour', 'sur', 'avec', 'the', 'd', 'l'])
const DEMO = { t1: 'Finaliser le deck commercial Ulycom', t2: 'Tester le flow onboarding Yoovi', t3: 'Sourcer 5 nouveaux produits e-com', t4: 'Rédiger la landing page SaaS' }

const fold = s => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const words = s => fold(s).split(/[^a-z0-9]+/).filter(w => w && !STOP.has(w))

export function similarity(a, b) {
  const x = new Set(words(a)), y = new Set(words(b))
  if (!x.size || !y.size) return 0
  const common = [...x].filter(w => y.has(w)).length
  return common / (x.size + y.size - common)
}

const richness = t => (t.notes || '').length + (t.dueDate ? 40 : 0) + (t.clientId ? 40 : 0) + (t.checklist?.length || 0) * 20 + (t.status === 'inprogress' ? 100 : 0)

export function duplicateGroups(tasks, threshold = 0.7) {
  const open = tasks.filter(t => t.status !== 'done')
  const used = new Set()
  const groups = []
  for (const t of open) {
    if (used.has(t.id)) continue
    const same = open.filter(o => !used.has(o.id) && (o.id === t.id || (similarity(t.title, o.title) >= threshold && (!t.clientId || !o.clientId || t.clientId === o.clientId))))
    if (same.length < 2) continue
    same.forEach(o => used.add(o.id))
    const [keep, ...extra] = same.sort((a, b) => richness(b) - richness(a))
    groups.push({ keep, extra })
  }
  return groups
}

// Titre d'un seul mot fait d'une même lettre répétée, ou trop court pour dire quoi que ce soit.
export function isUnreadable(title) {
  const t = fold(title).trim()
  return t.length < 3 || (/^\S+$/.test(t) && /([a-z])\1{2,}/.test(t))
}

export function guessClient(task, clients) {
  const text = ` ${fold(`${task.title} ${task.notes || ''}`).replace(/[^a-z0-9]+/g, ' ')} `
  const hits = clients.filter(c => [c.name, c.shortName].some(n => {
    const key = fold(n).replace(/[^a-z0-9]+/g, ' ').trim()
    return key.length >= 3 && text.includes(` ${key} `)
  }))
  return hits.length === 1 ? hits[0] : null
}

export function triage(state) {
  const open = (state.tasks || []).filter(t => t.status !== 'done')
  const clients = (state.clients || []).filter(c => c.status !== 'archived')
  const demo = open.filter(t => DEMO[t.id] === t.title)
  const unreadable = open.filter(t => isUnreadable(t.title))
  const duplicates = duplicateGroups(open)
  const toLink = open.filter(t => !t.clientId).map(t => ({ task: t, client: guessClient(t, clients) })).filter(x => x.client)
  const connus = new Set((state.projects || []).map(p => p.id))
  const orphans = clients.filter(c => !connus.has(c.projectId))
  // Une tâche liée à un client suivra son client : seules celles sans rien restent à ranger une par une.
  const loose = open.filter(t => !t.clientId && !connus.has(t.projectId))
  return { demo, unreadable, duplicates, toLink, orphans, loose, total: demo.length + unreadable.length + duplicates.length + toLink.length + orphans.length + loose.length }
}
