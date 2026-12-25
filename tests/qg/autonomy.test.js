import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyAutonomy, canAutoStart, globalRule, modeOf, DEFAULT_AUTO_MAX } from '../../src/lib/autonomy.js'
import { applyTransition, isSilent } from '../../src/lib/missions.js'
import { TOOLS } from '../../server/mcp/tools.js'
import { toolAllowed } from '../../src/lib/mcpScopes.js'
import { memDb } from '../helpers.js'

const NOW = '2026-12-25T10:00:00.000Z'
const run = (db, name, args = {}, actorLabel = 'Uly') => TOOLS.find(t => t.name === name).run(args, { db, userId: 'u', actorLabel })
const state = extra => ({ projects: [{ id: 'p1', name: 'Ulycom' }], clients: [], tasks: [{ id: 't1', title: 'Audit SEO', status: 'todo', projectId: 'p1' }, { id: 't2', title: 'Article', status: 'todo' }], agentMissions: [], ...extra })
const get = db => db.tables.user_state[0].state
const proposal = { title: 'Audit', type: 'seo', plan: 'Lire', livrable: 'Rapport', task_id: 't1' }

test('sans réglage, tout reste soumis à un accord', () => {
  assert.equal(modeOf([], 'seo'), 'proposer')
  assert.equal(modeOf([{ id: 'seo', mode: 'nimporte' }], 'seo'), 'proposer')
  assert.deepEqual(globalRule([]), { paused: false, autoMax: DEFAULT_AUTO_MAX })
})

test('lancer seul : il faut la règle, une tâche notée par l’humain, pas de pause et du plafond', () => {
  const auto = [{ id: 'seo', mode: 'auto' }]
  const m = { type: 'seo', taskId: 't1', status: 'proposee', title: 'x' }
  assert.ok(canAutoStart(state({ agentRules: auto }), m, NOW))
  assert.ok(!canAutoStart(state({ agentRules: auto }), { ...m, taskId: null }, NOW), 'travail inventé par l’agent')
  assert.ok(!canAutoStart(state({ agentRules: auto }), { ...m, type: 'code' }, NOW))
  assert.ok(!canAutoStart(state({ agentRules: [...auto, { id: 'global', paused: true }] }), m, NOW))
  const done = [{ decision: { by: 'regle', at: NOW } }]
  assert.ok(!canAutoStart(state({ agentRules: [...auto, { id: 'global', autoMax: 1 }], agentMissions: done }), m, NOW))
  assert.ok(canAutoStart(state({ agentRules: [...auto, { id: 'global', autoMax: 1 }], agentMissions: done }), m, '2026-12-26T10:00:00.000Z'))
  assert.equal(applyAutonomy(state({ agentRules: auto }), m, NOW).decision.by, 'regle')
})

test('MCP : proposer respecte « jamais », « proposer », « auto » et la pause', async () => {
  const db = memDb(state())
  assert.equal((await run(db, 'proposer_mission', proposal)).status, 'proposee')
  const auto = memDb(state({ agentRules: [{ id: 'seo', mode: 'auto' }] }))
  const m = await run(auto, 'proposer_mission', proposal)
  assert.equal(m.status, 'approuvee')
  assert.equal((await run(auto, 'demarrer_mission', { id: m.id })).status, 'en_cours')
  await assert.rejects(run(memDb(state({ agentRules: [{ id: 'seo', mode: 'jamais' }] })), 'proposer_mission', proposal), /ne veut pas/)
  const paused = memDb(state({ agentRules: [{ id: 'global', paused: true }], agentMissions: [{ id: 'm1', title: 'x', type: 'seo', status: 'approuvee', agent: 'Uly' }] }))
  await assert.rejects(run(paused, 'proposer_mission', proposal), /en pause/)
  await assert.rejects(run(paused, 'demarrer_mission', { id: 'm1' }), /en pause/)
  assert.equal((await run(paused, 'taches_delegables')).peut_proposer, false)
})

test('aucun outil MCP n’écrit les règles d’autonomie, même avec un jeton complet', async () => {
  const db = memDb(state({ settings: {} }))
  await run(db, 'modifier_reglages', { agentRules: [{ id: 'code', mode: 'auto' }], sons: false }).catch(() => {})
  assert.equal(get(db).agentRules, undefined)
  assert.ok(!TOOLS.some(t => t.writes && /autonomie|regle_agent|agentRules/.test(t.name + JSON.stringify(t.inputSchema))))
})

test('une mission sans agent revient au premier qui la démarre, et à lui seul', async () => {
  const db = memDb(state({ agentMissions: [{ id: 'm1', title: 'x', type: 'seo', status: 'approuvee', agent: null, events: [] }] }))
  assert.equal((await run(db, 'lister_missions', { mes_missions: true }))[0].a_prendre, true)
  assert.equal((await run(db, 'demarrer_mission', { id: 'm1' })).agent, 'Uly')
  await assert.rejects(run(db, 'livrer_mission', { id: 'm1', resume: 'ok' }, 'OpenClaw'), /appartient à « Uly »/)
})

test('le coût déclaré s’ajoute après correction ; un coût absent reste inconnu', async () => {
  const db = memDb(state({ agentMissions: [{ id: 'm1', title: 'x', type: 'seo', status: 'en_cours', agent: 'Uly', events: [] }] }))
  await run(db, 'livrer_mission', { id: 'm1', resume: 'v1', cout_eur: 0.4, tokens: 1000 })
  let s = get(db)
  Object.assign(s.agentMissions[0], applyTransition(s.agentMissions[0], 'corriger', { actor: 'me', text: 'plus court' }))
  assert.equal(s.agentMissions[0].revisions, 1)
  await run(db, 'demarrer_mission', { id: 'm1' })
  await run(db, 'livrer_mission', { id: 'm1', resume: 'v2', cout_eur: 0.2 })
  assert.ok(Math.abs(get(db).agentMissions[0].cost.eur - 0.6) < 1e-9)
  assert.equal(get(db).agentMissions[0].cost.tokens, 1000)
  const none = memDb(state({ agentMissions: [{ id: 'm1', title: 'x', type: 'seo', status: 'en_cours', agent: 'Uly', events: [] }] }))
  await run(none, 'livrer_mission', { id: 'm1', resume: 'v1' })
  assert.equal(get(none).agentMissions[0].cost, undefined)
  await assert.rejects(run(memDb(state({ agentMissions: [{ id: 'm1', title: 'x', status: 'en_cours', agent: 'Uly' }] })), 'livrer_mission', { id: 'm1', resume: 'x', cout_eur: -3 }), /minimum/)
})

test('une mission muette depuis 24 h est signalée et peut être relancée', () => {
  const m = { id: 'm', title: 'x', status: 'en_cours', updatedAt: '2026-12-24T09:00:00.000Z', startedAt: '2026-12-24T09:00:00.000Z' }
  assert.ok(isSilent(m, NOW))
  assert.ok(!isSilent({ ...m, updatedAt: '2026-12-25T09:00:00.000Z' }, NOW))
  const again = applyTransition(m, 'relancer', { actor: 'me' })
  assert.equal(again.status, 'approuvee')
  assert.equal(again.startedAt, null)
})

test('profil exécutant : dossier client et contenus oui, recettes et réglages non', () => {
  for (const ok of ['lire_dossier_client', 'memoriser_client', 'lister_contenus', 'enregistrer_contenu']) assert.ok(toolAllowed('executant', ok), ok)
  for (const no of ['lancer_recette', 'modifier_reglages', 'supprimer', 'enregistrer_facture', 'enregistrer_chiffre']) assert.ok(!toolAllowed('executant', no), no)
})
