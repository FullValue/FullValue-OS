import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pushState } from '../../src/lib/cloudPush.js'

// Une ligne user_state avec mise à jour conditionnelle, comme Supabase.
function fakeDb(row) {
  let n = 0
  const db = {
    row, writes: 0, beforeWrite: null,
    from() {
      const f = {}
      let patch = null, ins = null
      const q = {
        select() { return q }, update(p) { patch = p; return q }, insert(r) { ins = r; return q }, eq(k, v) { f[k] = v; return q },
        async maybeSingle() { return { data: db.row && structuredClone(db.row), error: null } },
        then(resolve) {
          db.beforeWrite?.()
          if (ins) {
            if (db.row) return resolve({ data: null, error: { code: '23505', message: 'doublon' } })
            db.row = { ...ins, updated_at: `v${++n}` }; db.writes++
            return resolve({ data: [{ updated_at: db.row.updated_at }], error: null })
          }
          if (!db.row || (f.updated_at && f.updated_at !== db.row.updated_at)) return resolve({ data: [], error: null })
          db.row = { ...db.row, ...patch, updated_at: `v${++n}` }; db.writes++
          resolve({ data: [{ updated_at: db.row.updated_at }], error: null })
        },
      }
      return q
    },
  }
  return db
}
const at = h => `2026-12-25T${h}:00:00.000Z`
const st = tasks => ({ tasks, _deleted: {} })
const opts = (db, local, lastRemoteAt, extra = {}) => ({ db, userId: 'u', clientId: 'x', snapshot: local, lastRemoteAt, getLocal: () => local, onMerged: () => {}, ...extra })

test('sans conflit : la ligne est remplacée une fois', async () => {
  const db = fakeDb({ state: st([]), updated_at: 't0' })
  const r = await pushState(opts(db, st([{ id: 'a', updatedAt: at(10) }]), 't0'))
  assert.equal(r.updatedAt, db.row.updated_at)
  assert.equal(db.writes, 1)
})

test('un agent a écrit entre-temps : sa mission et la modification locale sont gardées', async () => {
  const db = fakeDb({ state: { ...st([{ id: 'a', title: 'vieux', updatedAt: at('08') }]), agentMissions: [{ id: 'm', status: 'proposee', updatedAt: at('09') }] }, updated_at: 't5' })
  let shown = null
  await pushState(opts(db, { ...st([{ id: 'a', title: 'neuf', updatedAt: at(10) }]), agentMissions: [] }, 't0', { onMerged: s => { shown = s } }))
  assert.equal(db.row.state.agentMissions.length, 1)
  assert.equal(db.row.state.tasks[0].title, 'neuf')
  assert.equal(shown.agentMissions.length, 1, 'l’app affiche la fusion')
})

test('première synchro : crée la ligne ; si un autre appareil l’a créée, fusionne', async () => {
  const empty = fakeDb(null)
  await pushState(opts(empty, st([{ id: 'a' }]), null))
  assert.equal(empty.row.state.tasks.length, 1)
  const raced = fakeDb(null)
  raced.beforeWrite = () => { if (!raced.row) raced.row = { state: st([{ id: 'b' }]), updated_at: 'autre' }; raced.beforeWrite = null }
  await pushState(opts(raced, st([{ id: 'a' }]), null))
  assert.deepEqual(raced.row.state.tasks.map(t => t.id).sort(), ['a', 'b'])
})

test('conflit permanent : erreur claire, jamais d’écrasement', async () => {
  const db = fakeDb({ state: st([{ id: 'agent' }]), updated_at: 't0' })
  let i = 0
  db.beforeWrite = () => { db.row.updated_at = `bouge${++i}` }
  await assert.rejects(pushState(opts(db, st([{ id: 'a' }]), 't0')), /modifié ailleurs/)
  assert.deepEqual(db.row.state.tasks.map(t => t.id), ['agent'])
})
