// Salle de contrôle : qui fait quoi, à quel coût, avec quel taux de livrables acceptés. Et le bouton pour tout arrêter.
import { useMemo } from 'react'
import { Bot, CirclePause, CirclePlay, RotateCcw, TriangleAlert } from 'lucide-react'
import { useStore } from '@/store/useStore'
import { controlRoom, formatMinutes } from '@/lib/controlRoom'
import { MISSION_TYPES, applyTransition, isSilent } from '@/lib/missions'
import { globalRule } from '@/lib/autonomy'
import { timeAgo } from '@/lib/priorities'
import { eur } from '@/lib/billing'
import { toast } from '@/lib/toast'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'

const LABEL = 'text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-tertiary)]'
const STATES = {
  travaille: { label: 'Au travail', bg: 'var(--green-bg)', color: 'var(--green-deep)' },
  silencieux: { label: 'Sans nouvelles', bg: 'var(--red-bg)', color: 'var(--red-deep)' },
  attend: { label: 'Attend ta réponse', bg: 'var(--yellow-bg)', color: 'var(--yellow-deep)' },
  disponible: { label: 'Disponible', bg: 'rgba(var(--ink),0.06)', color: 'var(--text-secondary)' },
}
const ago = at => (at ? timeAgo(new Date(at).getTime()) : 'jamais vu')
const costText = c => (c.known ? eur(c.eur) + (c.unknown ? ' +' : '') : '—')

function Figure({ label, value, sub }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-[var(--text-tertiary)]">{label}</p>
      <p className="truncate text-lg font-semibold text-[var(--text-primary)]">{value}</p>
      {sub && <p className="truncate text-xs text-[var(--text-tertiary)]" title={sub}>{sub}</p>}
    </div>
  )
}

export default function ControlRoom() {
  const { state, dispatch } = useStore()
  const room = useMemo(() => controlRoom(state), [state])
  const { paused } = globalRule(state.agentRules)

  function togglePause() {
    dispatch({ type: 'SET_AGENT_RULE', payload: { id: 'global', paused: !paused } })
    if (paused) toast.success('Les agents reprennent')
    else toast('Agents en pause', { description: 'Aucune mission ne peut être proposée ni démarrée. Une mission déjà commencée se termine et t’attend en validation.' })
  }
  function relaunch(m) {
    try {
      dispatch({ type: 'UPDATE_ENTITY', payload: { collection: 'agentMissions', id: m.id, patch: applyTransition(m, 'relancer', { actor: 'me', text: 'Sans nouvelles : à reprendre.' }) } })
      toast.success('Mission remise en file', { description: `${m.agent} la reprendra à son prochain passage.` })
    } catch (err) { toast.error(err.message) }
  }

  return (
    <div className="space-y-6">
      <Card className="flex flex-wrap items-center gap-4 p-5" style={paused ? { background: 'var(--red-bg)' } : undefined}>
        <div className="min-w-[220px] flex-1">
          <p className="font-semibold text-[var(--text-primary)]">{paused ? 'Tous les agents sont en pause' : 'Les agents peuvent travailler'}</p>
          <p className="text-sm text-[var(--text-secondary)]">{paused ? 'Le Cockpit refuse toute nouvelle proposition et tout démarrage.' : 'Ce bouton arrête tout d’un coup, quel que soit l’agent.'}</p>
        </div>
        <Button variant={paused ? 'default' : 'danger'} onClick={togglePause}>{paused ? <><CirclePlay size={15} /> Reprendre</> : <><CirclePause size={15} /> Tout mettre en pause</>}</Button>
      </Card>

      <Card className="grid grid-cols-2 gap-4 p-5 sm:grid-cols-4">
        <Figure label="En cours" value={room.running.length} sub={room.toTake.length ? `${room.toTake.length} en file` : 'rien en file'} />
        <Figure label="Livrés ce mois" value={room.monthDelivered} />
        <Figure label="Livrables acceptés" value={room.acceptance.pct === null ? '—' : `${room.acceptance.pct} %`} sub={room.acceptance.reviewed ? `${room.acceptance.accepted} sur ${room.acceptance.reviewed} relectures` : 'aucune relecture'} />
        <Figure label="Coût du mois" value={costText(room.monthCost)} sub={room.monthCost.unknown ? `${room.monthCost.unknown} sans coût déclaré` : room.monthCost.known ? 'déclaré par les agents' : 'aucun coût déclaré'} />
      </Card>

      {!room.agents.length && <EmptyState icon={Bot} title="Aucun agent pour l’instant" description="Dès qu’un agent connecté propose ou prend une mission, tu le vois ici : ce qu’il fait, ce qu’il coûte et ce que tu as accepté." />}

      {room.agents.map(a => {
        const s = STATES[a.state]
        return (
          <Card key={a.name} className="space-y-4 p-5">
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: 'var(--brand-100)', color: 'var(--accent)' }}><Bot size={18} /></span>
              <div className="min-w-0 flex-1">
                <h2 className="truncate font-semibold text-[var(--text-primary)]">{a.name}</h2>
                <p className="text-xs text-[var(--text-tertiary)]">Dernière activité : {ago(a.lastSeen)}</p>
              </div>
              <span className="rounded-full px-2.5 py-1 text-xs font-semibold" style={{ background: s.bg, color: s.color }}>{s.label}</span>
            </div>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Figure label="Acceptés" value={a.acceptance.pct === null ? '—' : `${a.acceptance.pct} %`} sub={`${a.acceptance.accepted} validé${a.acceptance.accepted > 1 ? 's' : ''}, ${a.acceptance.sentBack} à revoir`} />
              <Figure label="Échecs" value={a.failed} />
              <Figure label="Durée habituelle" value={formatMinutes(a.medianMinutes)} />
              <Figure label="Coût total" value={costText(a.cost)} sub={a.cost.unknown ? `${a.cost.unknown} non déclaré${a.cost.unknown > 1 ? 's' : ''}` : undefined} />
            </div>
            {a.current.length > 0 && (
              <div className="space-y-2 border-t border-[var(--border-soft)] pt-4">
                <p className={LABEL}>En ce moment</p>
                {a.current.map(m => {
                  const last = [...(m.events || [])].reverse().find(e => e.type === 'journal')
                  const silent = isSilent(m)
                  return (
                    <div key={m.id} className="flex flex-wrap items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-[var(--text-primary)]">{m.title}</p>
                        <p className="truncate text-xs text-[var(--text-tertiary)]">{MISSION_TYPES[m.type] || m.type} · {last?.text || `démarrée ${ago(m.startedAt)}`}</p>
                      </div>
                      {silent && (
                        <Button size="sm" variant="outline" onClick={() => relaunch(m)}><TriangleAlert size={13} className="text-[var(--red-deep)]" /> Sans nouvelles <RotateCcw size={13} /> Relancer</Button>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </Card>
        )
      })}
    </div>
  )
}
