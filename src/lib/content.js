// Chaîne de contenu : idée → script → visuel → validation → publication. Logique pure, partagée app + serveur MCP.
// Les agents avancent un contenu jusqu'à « validation ». Valider et publier sont réservés à l'humain, depuis l'app.
export const STAGES = {
  idee: { label: 'Idée', hint: 'Un sujet, un angle' },
  script: { label: 'Script', hint: 'Accroche et texte' },
  visuel: { label: 'Visuel', hint: 'Image, vidéo, montage' },
  validation: { label: 'Validation', hint: 'À relire par toi' },
  publication: { label: 'Publication', hint: 'Validé, prêt à partir' },
}
export const STAGE_IDS = Object.keys(STAGES)
export const AGENT_STAGES = STAGE_IDS.filter(s => s !== 'publication')
export const CONTENT_FORMATS = { post: 'Post', carrousel: 'Carrousel', video: 'Vidéo courte', video_longue: 'Vidéo longue', story: 'Story', article: 'Article', newsletter: 'Newsletter', autre: 'Autre' }
export const CONTENT_CHANNELS = { linkedin: 'LinkedIn', instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube', facebook: 'Facebook', x: 'X', blog: 'Blog', email: 'E-mail', autre: 'Autre' }
const TEXT_ONLY = ['post', 'article', 'newsletter']
const HUMAN = 'me'

export function moveContent(content, stage, { actor, feedback = '', now = new Date().toISOString() } = {}) {
  if (!STAGES[stage]) throw new Error(`Étape inconnue : ${stage}`)
  if (actor !== HUMAN) {
    if (content.stage === 'publication') throw new Error('Ce contenu est déjà validé : un agent ne peut plus le modifier.')
    if (stage === 'publication') throw new Error('Seul Marwann valide un contenu, dans le Cockpit.')
  }
  const next = { ...content, stage, updatedAt: now }
  if (stage === 'publication') next.approvedAt = content.stage === 'publication' ? content.approvedAt || now : now
  else Object.assign(next, { approvedAt: null, publishedAt: null, publishedUrl: null })
  if (stage === 'validation' || stage === 'publication') next.feedback = null
  if (feedback) next.feedback = feedback
  return next
}

export function publishContent(content, { url = null, now = new Date().toISOString() } = {}) {
  if (content.stage !== 'publication') throw new Error('Valide le contenu avant de le marquer publié.')
  return { ...content, publishedAt: now, publishedUrl: url, updatedAt: now }
}

// Ce qu'il manque avant de pouvoir relire le contenu sérieusement.
export function missingParts(c) {
  const out = []
  if (!c.script?.trim()) out.push('le script')
  if (!TEXT_ONLY.includes(c.format) && !c.assetIds?.length && !c.montageId) out.push('un visuel')
  return out
}

export function contentStats(contents, today) {
  const list = contents || []
  const live = list.filter(c => !c.publishedAt)
  return {
    byStage: Object.fromEntries(STAGE_IDS.map(s => [s, live.filter(c => c.stage === s)])),
    toReview: live.filter(c => c.stage === 'validation').length,
    ready: live.filter(c => c.stage === 'publication').length,
    late: live.filter(c => c.scheduledDate && c.scheduledDate < today).length,
    published: list.filter(c => c.publishedAt).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)),
  }
}

// Tâches « Publier… » créées par une recette pour ce contenu : elles se terminent avec la publication.
export function publishTasks(state, contentId) {
  const ids = new Set((state.recipeRuns || []).filter(r => r.trigger === 'contenu_valide' && r.id.endsWith(`-${contentId}`)).flatMap(r => r.taskIds || []))
  return (state.tasks || []).filter(t => ids.has(t.id) && t.status !== 'done' && /^publier/i.test(t.title))
}
