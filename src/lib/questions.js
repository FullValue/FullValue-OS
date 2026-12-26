// Questions d'un agent à Marwann, façon entretien : plusieurs à la fois, des choix à toucher et un conseil.
// Logique pure, partagée par l'app (boutons), Telegram (« REP a1b2 1a 2c ») et le serveur MCP.
export const MAX_QUESTIONS = 5
const LETTRES = 'abcde'
const texte = (v, n) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '')

export function nettoyerQuestions(brut) {
  return (Array.isArray(brut) ? brut : []).map(q => {
    const options = (Array.isArray(q?.options) ? q.options : []).map(o => texte(o, 160)).filter(Boolean).slice(0, LETTRES.length)
    const conseil = texte(q?.conseil, 160)
    return { question: texte(q?.question, 400), options: options.length > 1 ? options : [], conseil: options.includes(conseil) ? conseil : null, pourquoi: texte(q?.pourquoi, 240) || null }
  }).filter(q => q.question).slice(0, MAX_QUESTIONS)
}

// Version texte, pour Telegram et l'historique.
export function enTexte(questions) {
  return questions.map((q, i) => [
    `${questions.length > 1 ? `${i + 1}. ` : ''}${q.question}`,
    ...q.options.map((o, j) => `   ${LETTRES[j]}) ${o}${o === q.conseil ? ' (conseillé)' : ''}`),
  ].join('\n')).join('\n')
}

export function enReponse(questions, reponses) {
  return questions.map((q, i) => `${questions.length > 1 ? `${i + 1}. ` : ''}${q.question}\n→ ${reponses[i]?.trim() || 'Sans avis : choisis pour moi et dis ton hypothèse.'}`).join('\n')
}

// « conseil » accepte toutes les recommandations ; « 1a 2c » ou « b » choisit. Sinon null : la réponse reste du texte libre.
export function lireReponse(questions, message) {
  const t = texte(message, 2000).toLowerCase()
  if (!questions?.length || !t) return null
  if (/^(conseils?|recommand[ée]s?|comme conseill[ée])$/.test(t)) return questions.every(q => q.conseil) ? enReponse(questions, questions.map(q => q.conseil)) : null
  const reponses = questions.map(() => '')
  const jetons = t.split(/[\s,;]+/).filter(Boolean)
  for (const j of jetons) {
    const m = questions.length === 1 ? /^(?:1)?([a-e])\)?$/.exec(j)?.slice(0, 2) : /^([1-5])[.):-]?([a-e])\)?$/.exec(j)
    if (!m) return null
    const n = questions.length === 1 ? 0 : Number(m[1]) - 1
    const choix = questions[n]?.options[LETTRES.indexOf(m.at(-1))]
    if (!choix) return null
    reponses[n] = choix
  }
  return enReponse(questions, reponses)
}
