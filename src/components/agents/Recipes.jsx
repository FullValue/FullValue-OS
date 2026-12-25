// Recettes : ce qui se crée tout seul quand un événement arrive, et ce que les agents en prennent.
import { useState } from 'react'
import { Bot, Pencil, Play, Plus, Trash2, X } from 'lucide-react'
import { useStore } from '@/store/useStore'
import { TRIGGERS, subjectFrom } from '@/lib/recipes'
import { MISSION_TYPES } from '@/lib/missions'
import { modeOf } from '@/lib/autonomy'
import { timeAgo } from '@/lib/priorities'
import { toast, toastUndo } from '@/lib/toast'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'

const newId = () => Math.random().toString(36).slice(2, 10)
const when = d => (!d ? 'le jour même' : `à J+${d}`)
const blank = () => ({ name: '', emoji: '⚙️', trigger: 'manuel', enabled: true, steps: [{ id: newId(), title: '', offsetDays: 0, impact: 'medium', notes: '', mission: null }] })

function Editor({ recipe, onSave, onCancel }) {
  const [form, setForm] = useState(() => structuredClone(recipe))
  const set = patch => setForm(f => ({ ...f, ...patch }))
  const step = (id, patch) => set({ steps: form.steps.map(s => (s.id === id ? { ...s, ...patch } : s)) })
  const valid = form.name.trim() && form.steps.some(s => s.title.trim())
  const t = TRIGGERS[form.trigger]
  return (
    <form className="space-y-4" onSubmit={e => { e.preventDefault(); if (valid) onSave({ ...form, name: form.name.trim(), steps: form.steps.filter(s => s.title.trim()) }) }}>
      <div className="flex flex-wrap gap-2">
        <Input value={form.emoji} onChange={e => set({ emoji: e.target.value })} aria-label="Emoji" className="h-10 w-14 text-center" maxLength={4} />
        <Input autoFocus value={form.name} onChange={e => set({ name: e.target.value })} placeholder="Nom de la recette" aria-label="Nom" className="h-10 min-w-[180px] flex-1" />
        <NativeSelect value={form.trigger} onChange={e => set({ trigger: e.target.value })} aria-label="Déclencheur" className="h-10 w-52">
          {Object.entries(TRIGGERS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </NativeSelect>
      </div>
      <p className="text-xs text-[var(--text-tertiary)]">{t.hint} Écris {t.variable} dans une étape pour y mettre le nom.</p>
      <ol className="space-y-2">
        {form.steps.map(s => (
          <li key={s.id} className="flex flex-wrap items-center gap-2 rounded-2xl bg-[rgba(var(--ink),0.03)] p-2">
            <Input value={s.title} onChange={e => step(s.id, { title: e.target.value })} placeholder={`Tâche à créer pour ${t.variable}`} aria-label="Tâche" className="h-9 min-w-[200px] flex-1" />
            <label className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">J+<Input type="number" min="0" max="365" value={s.offsetDays} onChange={e => step(s.id, { offsetDays: Math.max(0, Math.min(365, Number(e.target.value) || 0)) })} aria-label="Jours après le déclenchement" className="h-9 w-16" /></label>
            <NativeSelect value={s.mission?.type || ''} onChange={e => step(s.id, { mission: e.target.value ? { deliverable: '', ...s.mission, type: e.target.value } : null })} aria-label="Confier aux agents" className="h-9 w-44">
              <option value="">Pour moi</option>
              {Object.entries(MISSION_TYPES).map(([k, v]) => <option key={k} value={k}>Agents · {v}</option>)}
            </NativeSelect>
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Retirer l’étape" onClick={() => set({ steps: form.steps.filter(x => x.id !== s.id) })}><X size={13} /></Button>
            {s.mission && <Input value={s.mission.deliverable} onChange={e => step(s.id, { mission: { ...s.mission, deliverable: e.target.value } })} placeholder="Ce que l’agent doit te remettre" aria-label="Livrable attendu" className="h-9 w-full" />}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={() => set({ steps: [...form.steps, blank().steps[0]] })}><Plus size={13} /> Étape</Button>
        <span className="flex-1" />
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>Annuler</Button>
        <Button type="submit" size="sm" disabled={!valid}>Enregistrer</Button>
      </div>
    </form>
  )
}

function Launch({ recipe, onDone }) {
  const { state, dispatch } = useStore()
  const [clientId, setClientId] = useState('')
  const needsClient = recipe.steps.some(s => /\{\w+\}/.test(s.title))
  const clients = state.clients.filter(c => c.status !== 'archived')
  function go() {
    const client = clients.find(c => c.id === clientId)
    if (needsClient && !client) return
    dispatch({ type: 'RUN_RECIPE', payload: { recipeId: recipe.id, runId: `manuel-${newId()}`, subject: subjectFrom('client', client) } })
    onDone()
  }
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-[rgba(var(--ink),0.03)] p-3">
      <NativeSelect value={clientId} onChange={e => setClientId(e.target.value)} aria-label="Client" className="h-9 min-w-[180px] flex-1">
        <option value="">{needsClient ? (clients.length ? 'Pour quel client ?' : 'Aucun client enregistré') : 'Sans client'}</option>
        {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
      </NativeSelect>
      <Button size="sm" className="h-9" disabled={needsClient && !clientId} onClick={go}><Play size={13} /> Créer {recipe.steps.length} tâche{recipe.steps.length > 1 ? 's' : ''}</Button>
      <Button size="sm" variant="ghost" className="h-9" onClick={onDone}>Annuler</Button>
    </div>
  )
}

export default function Recipes() {
  const { state, dispatch } = useStore()
  const [editing, setEditing] = useState(null)
  const [launching, setLaunching] = useState(null)
  const recipes = state.recipes || []
  const runs = state.recipeRuns || []
  const update = (id, patch) => dispatch({ type: 'UPDATE_ENTITY', payload: { collection: 'recipes', id, patch } })

  function save(r) {
    if (r.id) update(r.id, r)
    else dispatch({ type: 'ADD_ENTITY', payload: { collection: 'recipes', item: r } })
    setEditing(null)
    toast.success('Recette enregistrée')
  }
  function remove(r) {
    dispatch({ type: 'DELETE_ENTITY', payload: { collection: 'recipes', id: r.id } })
    toastUndo('Recette supprimée', () => dispatch({ type: 'RESTORE_ITEMS', payload: { recipes: [r] } }))
  }

  return (
    <div className="space-y-4">
      {recipes.map(r => {
        const mine = runs.filter(x => x.recipeId === r.id)
        const last = mine.at(-1)
        if (editing === r.id) return <Card key={r.id} className="p-5"><Editor recipe={r} onSave={save} onCancel={() => setEditing(null)} /></Card>
        return (
          <Card key={r.id} className="space-y-4 p-5">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-2xl" aria-hidden="true">{r.emoji}</span>
              <div className="min-w-[140px] flex-1">
                <h2 className="font-semibold text-[var(--text-primary)]">{r.name}</h2>
                <p className="text-xs text-[var(--text-tertiary)]">{r.trigger === 'manuel' ? 'À la demande' : r.enabled ? `Part seule : ${TRIGGERS[r.trigger]?.label.toLowerCase()}` : 'Désactivée'} · {last ? `lancée ${mine.length} fois, dernière ${timeAgo(new Date(last.createdAt).getTime())}${last.subjectName ? ` pour ${last.subjectName}` : ''}` : 'jamais lancée'}</p>
              </div>
              <div className="ml-auto flex items-center gap-1.5">
              {r.trigger === 'manuel'
                ? <Button size="sm" variant="outline" onClick={() => setLaunching(launching === r.id ? null : r.id)}><Play size={13} /> Lancer</Button>
                : <Switch checked={!!r.enabled} onCheckedChange={v => update(r.id, { enabled: v })} aria-label={`Activer « ${r.name} »`} />}
              <Button size="icon-sm" variant="ghost" aria-label={`Modifier « ${r.name} »`} onClick={() => setEditing(r.id)}><Pencil size={13} /></Button>
              <Button size="icon-sm" variant="ghost" aria-label={`Supprimer « ${r.name} »`} onClick={() => remove(r)}><Trash2 size={13} /></Button>
              </div>
            </div>
            {launching === r.id && <Launch recipe={r} onDone={() => setLaunching(null)} />}
            <ol className="space-y-1.5">
              {r.steps.map(s => {
                const off = s.mission && modeOf(state.agentRules, s.mission.type) === 'jamais'
                return (
                  <li key={s.id} className="flex flex-wrap items-baseline gap-x-2 text-sm">
                    <span className="w-20 shrink-0 text-xs text-[var(--text-tertiary)]">{when(s.offsetDays)}</span>
                    <span className="min-w-0 flex-1 text-[var(--text-primary)]">{s.title}</span>
                    {s.mission && <span className="inline-flex w-full items-center gap-1 pl-[5.5rem] text-xs font-medium sm:w-auto sm:pl-0" style={{ color: off ? 'var(--text-tertiary)' : 'var(--accent)' }}><Bot size={12} /> {off ? 'agents non autorisés' : MISSION_TYPES[s.mission.type]}</span>}
                  </li>
                )
              })}
            </ol>
          </Card>
        )
      })}
      {editing === 'new'
        ? <Card className="p-5"><Editor recipe={blank()} onSave={save} onCancel={() => setEditing(null)} /></Card>
        : <Button variant="outline" onClick={() => setEditing('new')}><Plus size={14} /> Nouvelle recette</Button>}
    </div>
  )
}
