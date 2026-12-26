// Les questions d'un agent, une par une : un choix à toucher, ou sa propre réponse. Pensé pour le pouce.
import { useState } from 'react'
import { Check, ChevronLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { enReponse } from '@/lib/questions'

export default function Entretien({ questions, onRepondre }) {
  const [rang, setRang] = useState(0)
  const [reponses, setReponses] = useState(() => questions.map(() => ''))
  const q = questions[rang]
  const dernier = rang === questions.length - 1
  const libre = q.options.includes(reponses[rang]) ? '' : reponses[rang]
  const noter = valeur => setReponses(r => r.map((x, i) => (i === rang ? valeur : x)))
  const suivant = () => (dernier ? onRepondre(enReponse(questions, reponses)) : setRang(rang + 1))
  const conseils = questions.every(x => x.conseil)

  return (
    <div className="space-y-3">
      {questions.length > 1 && (
        <div className="flex min-h-8 items-center gap-2">
          {rang > 0 && <Button size="icon-sm" variant="subtle" onClick={() => setRang(rang - 1)} aria-label="Question précédente"><ChevronLeft size={14} /></Button>}
          <div className="flex flex-1 gap-1" role="progressbar" aria-label="Questions" aria-valuemin={1} aria-valuemax={questions.length} aria-valuenow={rang + 1}>
            {questions.map((_, i) => <span key={i} className="h-1 flex-1 rounded-full" style={{ background: i <= rang ? 'var(--accent)' : 'rgba(var(--ink),0.14)' }} />)}
          </div>
          <span className="text-xs tabular-nums text-[var(--text-tertiary)]">{rang + 1} sur {questions.length}</span>
        </div>
      )}
      <div>
        <p className="text-[17px] font-semibold leading-snug text-[var(--text-primary)]">{q.question}</p>
        {q.pourquoi && <p className="mt-1 text-[13px] text-[var(--text-secondary)]">{q.pourquoi}</p>}
      </div>
      {q.options.length > 0 && (
        <div className="grid gap-2" role="radiogroup" aria-label={q.question}>
          {q.options.map(o => {
            const choisi = reponses[rang] === o
            return (
              <button key={o} type="button" role="radio" aria-checked={choisi} onClick={() => noter(choisi ? '' : o)}
                className={`flex min-h-12 w-full items-center gap-3 rounded-2xl border px-4 py-2.5 text-left text-[15px] transition-colors ${choisi ? 'border-[var(--accent)] bg-[var(--bg-selection)] text-[var(--text-primary)]' : 'border-[var(--border-medium)] bg-[rgba(var(--ink),0.04)] text-[var(--text-primary)] hover:bg-[rgba(var(--ink),0.08)]'}`}>
                <span className="min-w-0 flex-1">{o}</span>
                {o === q.conseil && <span className="shrink-0 text-xs text-[var(--text-secondary)]">Conseillé</span>}
                {choisi && <Check size={16} className="shrink-0 text-[var(--accent)]" aria-hidden="true" />}
              </button>
            )
          })}
        </div>
      )}
      <Textarea value={libre} onChange={e => noter(e.target.value)} rows={2} placeholder={q.options.length ? 'Ou ta propre réponse' : 'Ta réponse'} aria-label="Ta propre réponse" />
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={suivant}>{dernier ? 'Envoyer mes réponses' : reponses[rang] ? 'Suivant' : 'Passer'}</Button>
        {conseils && rang === 0 && <Button variant="ghost" onClick={() => onRepondre(enReponse(questions, questions.map(x => x.conseil)))}>Suivre tous les conseils</Button>}
      </div>
    </div>
  )
}
