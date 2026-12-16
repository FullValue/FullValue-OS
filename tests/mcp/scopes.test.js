import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TOOLS } from '../../server/mcp/tools.js'
import { handleRpc } from '../../server/mcp/protocol.js'
import { resolveContext, hashToken } from '../../server/mcp/auth.js'
import { toolAllowed, SCOPES } from '../../src/lib/mcpScopes.js'
import { buildBrief, parisDate } from '../../src/lib/brief.js'
import { memDb } from '../helpers.js'

const list = async scope => (await handleRpc({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, { scope })).result.tools.map(t => t.name)
const call = (name, args, ctx) => handleRpc({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, ctx)

test('profil assistant : tâches et brief seulement, rien sur les clients, WhatsApp ou les missions', async () => {
  const names = await list('assistant')
  assert.deepEqual(names.sort(), ['brief_du_jour', 'capturer', 'cocher_habitude', 'creer_rendez_vous', 'creer_tache', 'lister_habitudes', 'lister_missions', 'lister_projets', 'lister_rendez_vous', 'lister_taches', 'modifier_rendez_vous', 'modifier_tache', 'tableau_de_bord'])
  for (const n of ['repondre_whatsapp', 'lire_conversation_whatsapp', 'lister_clients', 'modifier_client', 'demarrer_mission', 'proposer_mission']) {
    const r = await call(n, {}, { scope: 'assistant' })
    assert.match(r.error.message, /non autorisé/, n)
  }
})

test('profil lecture : aucune écriture ; profil exécutant : pas de WhatsApp ni de modification directe', async () => {
  const writes = new Set(TOOLS.filter(t => t.writes).map(t => t.name))
  const lecture = await list('lecture')
  assert.ok(lecture.length > 5)
  assert.ok(lecture.every(n => !writes.has(n)), 'un outil d’écriture est exposé en lecture seule')
  assert.ok(!lecture.includes('repondre_whatsapp') && !lecture.includes('envoyer_demande'))
  const exe = await list('executant')
  assert.ok(exe.includes('livrer_mission') && !exe.includes('modifier_tache') && !exe.includes('repondre_whatsapp'))
})

test('sans profil ou « complet » : tout ; profil inconnu : rien ; chaque profil autorisé existe vraiment', async () => {
  assert.equal((await list(undefined)).length, TOOLS.length)
  assert.equal((await list('complet')).length, TOOLS.length)
  assert.deepEqual(await list('nimporte'), [])
  assert.equal(toolAllowed('nimporte', 'tableau_de_bord', true), false)
  const names = new Set(TOOLS.map(t => t.name))
  for (const scope of Object.keys(SCOPES)) for (const n of await list(scope)) assert.ok(names.has(n))
  for (const n of ['brief_du_jour', 'lister_projets', 'creer_tache', 'modifier_tache', 'lister_missions', 'taches_delegables', 'signaler_echec_mission']) assert.ok(names.has(n), n)
})

test('resolveContext lit le profil du jeton, et reste « complet » si la colonne n’existe pas encore', async () => {
  const row = { id: 'k', user_id: 'u', label: 'Instinct', token_hash: hashToken('ckpt_x'), revoked_at: null, scope: 'assistant' }
  const db = memDb({})
  db.tables.mcp_tokens = [row]
  assert.equal((await resolveContext('Bearer ckpt_x', db)).scope, 'assistant')
  assert.equal(await resolveContext('Bearer ckpt_autre', db), null)
  // Avant la migration 010 : la sélection de « scope » échoue, on retombe sur l'ancien comportement.
  const old = { from: () => { let cols; const q = { select(c) { cols = c; return q }, update() { return q }, eq() { return q }, is() { return q }, then(r) { r({}) },
    async maybeSingle() { return cols.includes('scope') ? { data: null, error: { message: 'column scope does not exist' } } : { data: row } } }; return q } }
  assert.equal((await resolveContext('Bearer ckpt_x', old)).actorLabel, 'Instinct')
})

test('brief du jour : jour, retards sans doublon, rendez-vous, liens masqués', async () => {
  const now = new Date('2026-12-16T08:00:00Z')
  assert.equal(parisDate(new Date('2026-12-16T23:30:00Z')), '2026-12-17')
  const state = {
    projects: [{ id: 'p1', name: 'Ulycom' }],
    tasks: [
      { id: 'a', title: 'Petit', status: 'todo', impact: 'low', today: true },
      { id: 'b', title: 'Gros https://exemple.com/x', status: 'todo', impact: 'high', dueDate: '2026-12-16', projectId: 'p1' },
      { id: 'c', title: 'Vieux', status: 'todo', dueDate: '2026-12-01' },
      { id: 'd', title: 'Vieux mais du jour', status: 'todo', dueDate: '2026-12-02', today: true },
      { id: 'e', title: 'Fini', status: 'done', dueDate: '2026-12-01' },
    ],
    appointments: [{ id: 'r', title: 'Appel client', date: '2026-12-16', time: '14:00' }, { id: 'r2', title: 'Demain', date: '2026-12-17', time: '09:00' }],
    agentMissions: [{ id: 'm1', status: 'proposee', title: 'x' }],
  }
  const b = buildBrief(state, now)
  assert.deepEqual(b.today.map(t => t.id), ['b', 'd', 'a'])
  assert.deepEqual(b.overdue.map(t => t.id), ['c'])
  assert.equal(b.decisions, 1)
  assert.match(b.text, /mercredi 16 décembre/)
  assert.match(b.text, /\[Ulycom\] Gros \[lien\] ❗/)
  assert.match(b.text, /14:00 Appel client/)
  assert.ok(!b.text.includes('exemple.com') && !b.text.includes('Demain') && !b.text.includes('Fini'))
  const tool = TOOLS.find(t => t.name === 'brief_du_jour')
  const out = await tool.run({}, { db: memDb(state), userId: 'u' })
  assert.equal(typeof out.texte, 'string')
  assert.ok(Array.isArray(out.aujourd_hui) && Array.isArray(out.rendez_vous))
})

test('fait_par_moi : la tâche terminée reste celle de l’utilisateur', async () => {
  const db = memDb({ tasks: [{ id: 't1', title: 'A', status: 'todo' }, { id: 't2', title: 'B', status: 'todo' }] })
  const ctx = { db, userId: 'u', actorLabel: 'Instinct' }
  const tool = TOOLS.find(t => t.name === 'modifier_tache')
  assert.equal((await tool.run({ id: 't1', status: 'done' }, ctx)).completedBy, 'Instinct')
  const mine = await tool.run({ id: 't2', status: 'done', fait_par_moi: true }, ctx)
  assert.ok(mine.completedAt && !mine.completedBy)
})

test('rendez-vous, Inbox et habitudes : ce que l’assistant note arrive dans le store', async () => {
  const db = memDb({ projects: [], appointments: [{ id: 'old', title: 'Passé', date: '2020-01-01', time: '10:00' }], inbox: [], habits: [{ id: 'h1', name: 'Sport' }, { id: 'h2', name: 'Vieux', archived: true }], habitLogs: {} })
  const ctx = { db, userId: 'u', actorLabel: 'Instinct' }
  const run = (name, args = {}) => TOOLS.find(t => t.name === name).run(args, ctx)
  const rdv = await run('creer_rendez_vous', { title: 'Appel Nefsy', date: '2099-01-05', time: '14:30', duree_min: 30, lieu: 'Visio' })
  assert.equal(rdv.duree_min, 30)
  assert.equal(rdv.createdBy, 'Instinct')
  const state = () => db.tables.user_state[0].state
  assert.equal(state().appointments.at(-1).duration, 1800)
  assert.deepEqual((await run('lister_rendez_vous')).map(a => a.title), ['Appel Nefsy'])
  assert.equal((await run('modifier_rendez_vous', { id: rdv.id, time: '15:00' })).time, '15:00')
  await assert.rejects(run('modifier_rendez_vous', { id: 'inconnu' }), /introuvable/)
  assert.equal((await run('capturer', { text: 'Idée de vidéo' })).inbox_total, 1)
  assert.equal(state().inbox[0].type, 'task')
  assert.deepEqual((await run('lister_habitudes', { date: '2026-12-16' })).map(h => [h.id, h.fait]), [['h1', false]])
  await run('cocher_habitude', { id: 'h1', date: '2026-12-16' })
  await run('cocher_habitude', { id: 'h1', date: '2026-12-16' })
  assert.deepEqual(state().habitLogs['2026-12-16'], ['h1'])
  assert.equal((await run('cocher_habitude', { id: 'h1', date: '2026-12-16', fait: false })).fait, false)
  for (const n of ['creer_rendez_vous', 'modifier_rendez_vous', 'capturer', 'cocher_habitude']) assert.ok(TOOLS.find(t => t.name === n).writes, n)
})
