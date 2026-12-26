// Documents d'un projet : rapports et études rangés par rubrique (state.projectDocs). Le texte est en Markdown.
export const RUBRIQUES = [
  { id: 'etude_marche', label: 'Étude de marché' },
  { id: 'concurrents', label: 'Concurrents' },
  { id: 'benchmark', label: 'Benchmark' },
  { id: 'autres', label: 'Autres' },
]
export const DOC_MAX = 60000
export const rubriqueValide = id => (RUBRIQUES.some(r => r.id === id) ? id : 'autres')
export const documentsDe = (state, projectId) => (state.projectDocs || []).filter(d => d.projectId === projectId).sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''))

const LIGNE_TABLEAU = /^\s*\|.*\|\s*$/
const SEPARATEUR = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/
const cellules = l => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => c.replace(/\\\|/g, '|').trim())

// Markdown courant → blocs. Volontairement sans HTML : un document vient d'un agent, rien n'y est interprété comme du code.
export function blocs(markdown) {
  const lignes = String(markdown || '').replace(/\r\n?/g, '\n').split('\n')
  const out = []
  for (let i = 0; i < lignes.length; i++) {
    const l = lignes[i]
    if (!l.trim()) continue
    let m
    if (/^\s*```/.test(l)) {
      const code = []
      while (++i < lignes.length && !/^\s*```/.test(lignes[i])) code.push(lignes[i])
      out.push({ type: 'code', texte: code.join('\n') })
    } else if ((m = /^\s*(#{1,6})\s+(.*?)\s*#*$/.exec(l))) out.push({ type: 'titre', niveau: m[1].length, texte: m[2] })
    else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) out.push({ type: 'trait' })
    else if (LIGNE_TABLEAU.test(l) && SEPARATEUR.test(lignes[i + 1] || '')) {
      const tete = cellules(l)
      const corps = []
      i++
      while (LIGNE_TABLEAU.test(lignes[i + 1] || '')) corps.push(cellules(lignes[++i]))
      out.push({ type: 'tableau', tete, corps })
    } else if ((m = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(l))) {
      const numerote = /\d/.test(m[2])
      const items = [{ texte: m[3], retrait: m[1].length > 1 ? 1 : 0 }]
      let n
      while ((n = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(lignes[i + 1] || ''))) { items.push({ texte: n[3], retrait: n[1].length > 1 ? 1 : 0 }); i++ }
      out.push({ type: 'liste', numerote, items })
    } else if ((m = /^\s*>\s?(.*)$/.exec(l))) {
      const q = [m[1]]
      while (/^\s*>/.test(lignes[i + 1] || '')) q.push(lignes[++i].replace(/^\s*>\s?/, ''))
      out.push({ type: 'citation', texte: q.join(' ') })
    } else {
      const p = [l.trim()]
      while (lignes[i + 1]?.trim() && !/^\s*(#{1,6}\s|[-*+]\s|\d+[.)]\s|>|```|\|)/.test(lignes[i + 1])) p.push(lignes[++i].trim())
      out.push({ type: 'paragraphe', texte: p.join(' ') })
    }
  }
  return out
}

// Gras, italique, code et liens http(s) ; tout le reste est du texte.
export function morceaux(texte) {
  const out = []
  const re = /\*\*(.+?)\*\*|__(.+?)__|`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>)\]]+)|(?<![\w*])\*(?=\S)([^*\n]+?)(?<=\S)\*(?![\w*])/g
  let fin = 0
  for (const m of String(texte).matchAll(re)) {
    if (m.index > fin) out.push({ t: texte.slice(fin, m.index) })
    if (m[1] || m[2]) out.push({ t: m[1] || m[2], gras: true })
    else if (m[3]) out.push({ t: m[3], code: true })
    else if (m[4]) out.push({ t: m[4], lien: m[5] })
    else if (m[6]) { const propre = m[6].replace(/[.,;:!?]+$/, ''); out.push({ t: propre.replace(/^https?:\/\/(www\.)?/, ''), lien: propre }); if (propre !== m[6]) out.push({ t: m[6].slice(propre.length) }) }
    else out.push({ t: m[7], italique: true })
    fin = m.index + m[0].length
  }
  if (fin < texte.length) out.push({ t: texte.slice(fin) })
  return out
}
