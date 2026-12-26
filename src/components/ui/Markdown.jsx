import { blocs, morceaux } from '@/lib/documents'

const Ligne = ({ texte }) => morceaux(texte).map((m, i) => (
  m.lien ? <a key={i} href={m.lien} target="_blank" rel="noopener noreferrer" className="break-words text-[var(--accent)] underline underline-offset-2">{m.t}</a>
    : m.gras ? <strong key={i} className="font-semibold text-[var(--text-primary)]">{m.t}</strong>
      : m.code ? <code key={i} className="rounded bg-[rgba(var(--ink),0.08)] px-1 font-code text-[0.9em]">{m.t}</code>
        : m.italique ? <em key={i}>{m.t}</em> : <span key={i}>{m.t}</span>
))
const TITRES = { 1: 'mt-8 text-[24px] font-bold tracking-tight', 2: 'mt-7 text-[20px] font-bold tracking-tight', 3: 'mt-5 text-[17px] font-semibold' }

export default function Markdown({ children }) {
  return (
    <div className="space-y-3 text-[15px] leading-relaxed text-[var(--text-secondary)] [&>*:first-child]:mt-0">
      {blocs(children).map((b, i) => {
        if (b.type === 'titre') { const T = `h${Math.min(6, b.niveau + 1)}`; return <T key={i} className={`${TITRES[b.niveau] || 'mt-4 text-[15px] font-semibold'} leading-snug text-[var(--text-primary)]`}><Ligne texte={b.texte} /></T> }
        if (b.type === 'trait') return <hr key={i} className="border-[var(--border-medium)]" />
        if (b.type === 'code') return <pre key={i} className="overflow-x-auto rounded-xl bg-[rgba(var(--ink),0.07)] p-3 font-code text-[13px]">{b.texte}</pre>
        if (b.type === 'citation') return <blockquote key={i} className="border-l-2 border-[var(--border-strong)] pl-4"><Ligne texte={b.texte} /></blockquote>
        if (b.type === 'liste') { const L = b.numerote ? 'ol' : 'ul'; return <L key={i} className={`${b.numerote ? 'list-decimal' : 'list-disc'} space-y-1.5 pl-5`}>{b.items.map((x, j) => <li key={j} className={x.retrait ? 'ml-5' : ''}><Ligne texte={x.texte} /></li>)}</L> }
        if (b.type === 'tableau') return (
          <div key={i} className="overflow-x-auto rounded-xl border border-[var(--border-medium)]" tabIndex={0} role="region" aria-label="Tableau">
            <table className="w-full min-w-max border-collapse text-left text-[13px]">
              <thead><tr>{b.tete.map((c, j) => <th key={j} scope="col" className="border-b border-[var(--border-medium)] px-3 py-2 font-semibold text-[var(--text-primary)]"><Ligne texte={c} /></th>)}</tr></thead>
              <tbody>{b.corps.map((r, j) => <tr key={j} className="border-b border-[var(--border-soft)] last:border-0">{b.tete.map((_, k) => <td key={k} className="max-w-[260px] px-3 py-2 align-top"><Ligne texte={r[k] || ''} /></td>)}</tr>)}</tbody>
            </table>
          </div>
        )
        return <p key={i}><Ligne texte={b.texte} /></p>
      })}
    </div>
  )
}
