// Règles d'autonomie : pour chaque type de travail, ce que les agents ont le droit de lancer sans toi.
import { ShieldCheck } from 'lucide-react'
import { useStore } from '@/store/useStore'
import { MISSION_TYPES } from '@/lib/missions'
import { GLOBAL_RULE, RULE_MODES, autoStartsToday, globalRule, modeOf } from '@/lib/autonomy'
import { Card } from '@/components/ui/card'
import { NativeSelect } from '@/components/ui/select'

export default function Autonomy() {
  const { state, dispatch } = useStore()
  const { autoMax } = globalRule(state.agentRules)
  const used = autoStartsToday(state.agentMissions)
  const set = (id, patch) => dispatch({ type: 'SET_AGENT_RULE', payload: { id, ...patch } })
  const anyAuto = Object.keys(MISSION_TYPES).some(t => modeOf(state.agentRules, t) === 'auto')

  return (
    <div className="space-y-4">
      <Card className="divide-y divide-[var(--border-soft)] px-5 py-2">
        {Object.entries(MISSION_TYPES).map(([type, label]) => {
          const mode = modeOf(state.agentRules, type)
          return (
            <div key={type} className="flex flex-wrap items-center gap-3 py-3">
              <div className="min-w-[160px] flex-1">
                <p className="text-sm font-semibold text-[var(--text-primary)]">{label}</p>
                <p className="text-xs text-[var(--text-tertiary)]">{RULE_MODES[mode].hint}</p>
              </div>
              <div className="flex rounded-full bg-[rgba(var(--ink),0.05)] p-1" role="radiogroup" aria-label={`Autonomie : ${label}`}>
                {Object.entries(RULE_MODES).map(([m, r]) => (
                  <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => set(type, { mode: m })}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${mode === m ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-[var(--shadow-card)]' : 'text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]'}`}>{r.label}</button>
                ))}
              </div>
            </div>
          )
        })}
        <div className="flex flex-wrap items-center gap-3 py-3">
          <div className="min-w-[160px] flex-1">
            <p className="text-sm font-semibold text-[var(--text-primary)]">Lancements sans accord, par jour</p>
            <p className="text-xs text-[var(--text-tertiary)]">{anyAuto ? `${used} aujourd’hui. Au-delà, les agents repassent par toi.` : 'Sert dès qu’un type est sur « Lancer seul ».'}</p>
          </div>
          <NativeSelect value={autoMax} onChange={e => set(GLOBAL_RULE, { autoMax: Number(e.target.value) })} className="h-9 w-24" aria-label="Maximum par jour">
            {[...new Set([0, 1, 2, 3, 5, 10, 20, autoMax])].sort((a, b) => a - b).map(n => <option key={n} value={n}>{n}</option>)}
          </NativeSelect>
        </div>
      </Card>
      <p className="flex items-start gap-2 text-sm text-[var(--text-secondary)]">
        <ShieldCheck size={16} className="mt-0.5 shrink-0 text-[var(--green-deep)]" />
        <span>Même sur « Lancer seul », un agent ne part que d’une tâche déjà notée dans le Cockpit et te remet un brouillon. Écrire à un client, publier, payer ou mettre en production passe toujours par toi. Aucun agent ne peut changer ces règles.</span>
      </p>
    </div>
  )
}
