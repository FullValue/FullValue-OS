// Dit ce qu'une recette vient de créer, au moment où elle part (ici ou depuis un agent connecté).
import { useEffect, useRef } from 'react'
import { useStore } from '@/store/useStore'
import { toast } from '@/lib/toast'

const FRESH_MS = 60000

export default function RecipeNotifications({ onNavigate }) {
  const { state } = useStore()
  const runs = state.recipeRuns
  const seen = useRef(null)
  const go = useRef(onNavigate)
  useEffect(() => { go.current = onNavigate })
  useEffect(() => {
    const first = seen.current === null
    const known = seen.current || new Set()
    const fresh = (runs || []).filter(r => !known.has(r.id))
    seen.current = new Set((runs || []).map(r => r.id))
    if (first) return
    for (const r of fresh.filter(x => Date.now() - Date.parse(x.createdAt) < FRESH_MS)) {
      const n = r.taskIds.length, m = r.missionIds.length
      toast(`${r.emoji} ${r.name}${r.subjectName ? ` · ${r.subjectName}` : ''}`, {
        description: `${n} tâche${n > 1 ? 's créées' : ' créée'}${m ? `, ${m} mission${m > 1 ? 's' : ''} pour les agents` : ''}.`, duration: 10000,
        action: { label: 'Voir', onClick: () => go.current(m ? 'agents' : 'taches') },
      })
    }
  }, [runs])
  return null
}
