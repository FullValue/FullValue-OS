// Ce qui réveille Uly : lecture légère, jamais deux fois le même signal, rien pendant la pause.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TOOLS } from '../../server/mcp/tools.js'
import { annotationsOf } from '../../server/mcp/protocol.js'
import { toolAllowed } from '../../src/lib/mcpScopes.js'
import { applyTransition } from '../../src/lib/missions.js'
import { memDb } from '../helpers.js'

const T = n => new Date(Date.now() - n * 3600000).toISOString()
const mission = (id, extra) => ({ id, title: `Mission ${id}`, type: 'seo', status: 'approuvee', agent: 'Uly', events: [], createdAt: T(5), updatedAt: T(4), ...extra })
const setup = state => {
  const db = memDb({ tasks: [], agentMissions: [], agentRules: [], ...state })
  return { db, state: () => db.tables.user_state[0].state, uly: (name, args = {}) => TOOLS.find(t => t.name === name).run(args, { db, userId: 'u', actorLabel: 'Uly' }) }
}

test('ouvert au profil Exécutant, en lecture seule', () => {
  assert.ok(toolAllowed('executant', 'lister_signaux_agents'))
  assert.equal(toolAllowed('assistant', 'lister_signaux_agents'), false)
  assert.equal(annotationsOf('lister_signaux_agents').readOnlyHint, true)
})

test('signale les missions à démarrer pour cet agent, pas celles des autres ni celles qui attendent Marwann', async () => {
  const { uly } = setup({ agentMissions: [mission('a'), mission('b', { agent: null }), mission('c', { agent: 'OpenClaw' }), mission('d', { status: 'proposee' }), mission('e', { status: 'en_cours' })] })
  const { signaux } = await uly('lister_signaux_agents')
  assert.deepEqual(signaux.map(s => s.id), ['a', 'b'])
  assert.deepEqual((await uly('lister_signaux_agents')).signaux.map(s => s.cle), signaux.map(s => s.cle), 'clé stable tant que rien ne change')
})

test('une réponse puis une correction redonnent chacune un nouveau signal', async () => {
  const { uly, state } = setup({ agentMissions: [mission('a')] })
  const human = (action, text) => { const s = state(); s.agentMissions = s.agentMissions.map(m => applyTransition(m, action, { actor: 'me', text, now: new Date(Date.now() + 1000 * m.events.length + 1000).toISOString() })) }
  const first = (await uly('lister_signaux_agents')).signaux[0]
  await uly('demarrer_mission', { id: 'a' })
  assert.deepEqual((await uly('lister_signaux_agents')).signaux, [], 'démarrée : plus de signal')
  Object.assign(state().agentMissions[0], applyTransition(state().agentMissions[0], 'questionner', { actor: 'Uly', text: 'Quelle langue ?' }))
  assert.deepEqual((await uly('lister_signaux_agents')).signaux, [])
  human('repondre', 'Français')
  const answer = (await uly('lister_signaux_agents')).signaux[0]
  assert.equal(answer.raison, 'reponse')
  await uly('journaliser_mission', { id: 'a', message: 'Reprise en français' })
  assert.deepEqual((await uly('lister_signaux_agents')).signaux, [], 'reprise : plus de signal')
  Object.assign(state().agentMissions[0], applyTransition(state().agentMissions[0], 'livrer', { actor: 'Uly' }))
  human('corriger', 'Plus court')
  const fix = (await uly('lister_signaux_agents')).signaux[0]
  assert.equal(fix.raison, 'a_corriger')
  assert.equal(new Set([first.cle, answer.cle, fix.cle]).size, 3)
})

test('en pause : aucun signal, puis ils reviennent à la reprise', async () => {
  const { uly, state } = setup({ agentMissions: [mission('a')], agentRules: [{ id: 'global', paused: true }] })
  assert.deepEqual(await uly('lister_signaux_agents'), { agents_en_pause: true, signaux: [] })
  state().agentRules = []
  assert.equal((await uly('lister_signaux_agents')).signaux.length, 1)
})

test('tâches : récentes, ouvertes, non exclues, sans mission, jamais celles créées par Uly', async () => {
  const task = (id, extra) => ({ id, title: id, status: 'todo', createdAt: T(1), ...extra })
  const { uly } = setup({
    tasks: [task('ok'), task('vieille', { createdAt: T(24 * 8) }), task('faite', { status: 'done' }), task('exclue', { agentOptOut: true }), task('prise'), task('mienne', { createdBy: 'Uly' }), task('sansdate', { createdAt: undefined })],
    agentMissions: [mission('m', { taskId: 'prise' })],
  })
  assert.deepEqual((await uly('lister_signaux_agents', { type: 'taches' })).signaux.map(s => s.id), ['ok'])
})

test('livrer un document texte exige son contenu ; une image ou un lien, non', async () => {
  const { uly, state } = setup({ agentMissions: [mission('a', { status: 'en_cours' }), mission('b', { status: 'en_cours' })] })
  await assert.rejects(uly('livrer_mission', { id: 'a', resume: 'Prêt', fichiers: ['livrables/a/legendes.docx'] }), /« contenu »/)
  assert.equal(state().agentMissions[0].status, 'en_cours', 'refusée, la mission reste en cours')
  await uly('livrer_mission', { id: 'a', resume: 'Prêt', contenu: 'Légende 1', fichiers: ['livrables/a/legendes.docx'] })
  assert.equal(state().agentMissions[0].result.content, 'Légende 1')
  await uly('livrer_mission', { id: 'b', resume: 'Visuel prêt', fichiers: ['livrables/b/visuel.png'] })
  assert.equal(state().agentMissions[1].status, 'a_valider')
})
