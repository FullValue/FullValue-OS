import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_RECIPES, detectEvents, runRecipe, runTriggers, stableId, subjectFrom } from '../../src/lib/recipes.js'
import { publishTasks } from '../../src/lib/content.js'
import { missionCode } from '../../src/lib/missionCommands.js'
import { mergeStates, trackChanges } from '../../src/lib/cloudSync.js'
import { TOOLS } from '../../server/mcp/tools.js'
import { memDb } from '../helpers.js'

const NOW = '2026-12-25T10:00:00.000Z'
const base = extra => ({ projects: [{ id: 'p1', name: 'Ulycom' }], clients: [], tasks: [], agentMissions: [], contents: [], deals: [], recipes: DEFAULT_RECIPES, recipeRuns: [], agentRules: [], _deleted: {}, ...extra })
const signed = { id: 'c1', name: 'Maison Test', projectId: 'p1', status: 'active' }

test('nouveau client signé : tâches datées, missions à décider, une seule fois', () => {
  const s0 = base()
  const s1 = runTriggers(s0, { ...s0, clients: [signed] }, NOW)
  assert.equal(s1.tasks.length, 5)
  assert.deepEqual(s1.tasks.map(t => t.dueDate), ['2026-12-25', '2026-12-26', '2026-12-27', '2026-12-30', '2027-01-08'])
  assert.ok(s1.tasks.every(t => t.clientId === 'c1' && t.projectId === 'p1' && !/[{}]/.test(t.title)))
  assert.equal(s1.agentMissions.length, 2)
  assert.ok(s1.agentMissions.every(m => m.status === 'proposee' && m.agent === null))
  const s2 = runTriggers(s1, { ...s1, clients: [{ ...signed, name: 'Autre nom' }] }, NOW)
  assert.equal(s2.tasks.length, 5)
})

test('les règles s’appliquent aux missions des recettes', () => {
  const auto = base({ agentRules: [{ id: 'dossier', mode: 'auto' }, { id: 'etude', mode: 'jamais' }] })
  const s = runTriggers(auto, { ...auto, clients: [signed] }, NOW)
  assert.equal(s.tasks.length, 5)
  assert.deepEqual(s.agentMissions.map(m => [m.type, m.status]), [['dossier', 'approuvee']])
})

test('ce qui n’est pas une signature ne déclenche rien', () => {
  const ev = (a, b) => detectEvents(base(a), base(b)).length
  assert.equal(ev({}, { clients: [{ ...signed, status: 'archived' }] }), 0)
  assert.equal(ev({ clients: [{ ...signed, status: 'paused' }] }, { clients: [signed] }), 0, 'reprise après pause')
  assert.equal(ev({ clients: [{ ...signed, status: 'prospect' }] }, { clients: [signed] }), 1)
  assert.equal(ev({ _deleted: { c1: NOW } }, { clients: [signed] }), 0, 'client restauré')
  assert.equal(ev({ contents: [{ id: 'k', stage: 'validation' }] }, { contents: [{ id: 'k', stage: 'publication' }] }), 1)
  const off = base({ recipes: DEFAULT_RECIPES.map(r => ({ ...r, enabled: false })) })
  assert.equal(runTriggers(off, { ...off, clients: [signed] }, NOW).tasks.length, 0)
})

test('contenu validé : la tâche de publication prend la date prévue', () => {
  const s0 = base({ contents: [{ id: 'k', title: 'Post', stage: 'validation', scheduledDate: '2026-12-29' }] })
  const s1 = runTriggers(s0, { ...s0, contents: [{ ...s0.contents[0], stage: 'publication' }] }, NOW)
  assert.deepEqual(s1.tasks.map(t => [t.title, t.dueDate, t.today]), [['Publier « Post »', '2026-12-29', false]])
})

test('deux appareils qui réagissent au même événement ne créent pas de doublon après synchro', () => {
  const s0 = base()
  const act = at => trackChanges(s0, runTriggers(s0, { ...s0, clients: [signed] }, at), at)
  const merged = mergeStates(act(NOW), act('2026-12-25T10:00:05.000Z'))
  assert.equal(merged.tasks.length, 5)
  assert.equal(merged.agentMissions.length, 2)
  assert.equal(merged.recipeRuns.length, 1)
})

test('les missions de recettes ont des codes de réponse distincts', () => {
  const codes = new Set(Array.from({ length: 300 }, (_, i) => missionCode(stableId(`auto-recette-client-signe-c${i}:e1:mission`))))
  assert.ok(codes.size >= 295, `${codes.size} codes distincts sur 300`)
})

test('MCP : créer un client déclenche la recette ; la lancer à la main demande un client', async () => {
  const db = memDb(base())
  const run = (name, args = {}) => TOOLS.find(t => t.name === name).run(args, { db, userId: 'u', actorLabel: 'Claude' })
  await run('creer_client', { name: 'Maison Test', project_id: 'p1' })
  const s = db.tables.user_state[0].state
  assert.equal(s.tasks.length, 5)
  await assert.rejects(run('lancer_recette', { recette_id: 'recette-bilan-client' }), /client_id/)
  const r = await run('lancer_recette', { recette_id: 'recette-bilan-client', client_id: s.clients[0].id })
  assert.equal(r.taches.length, 2)
  assert.equal(r.missions[0].statut, 'proposee')
})

test('élision devant une voyelle dans le titre des tâches', () => {
  const recipe = { id: 'r', name: 'R', trigger: 'manuel', steps: [{ id: 's', title: 'Dossier de {client}', offsetDays: 0, mission: null }] }
  const title = name => runRecipe({ tasks: [], agentMissions: [], recipeRuns: [] }, recipe, subjectFrom('client', { id: 'c', name }), { runId: `x-${name}` }).tasks[0].title
  assert.equal(title('Atelier Fictif'), 'Dossier d’Atelier Fictif')
  assert.equal(title('Boutique'), 'Dossier de Boutique')
})

test('publier un contenu retrouve sa tâche « Publier… », et seulement la sienne', () => {
  const base = { tasks: [], agentMissions: [], recipeRuns: [], recipes: DEFAULT_RECIPES, contents: [{ id: 'k1', title: 'Un', stage: 'validation' }, { id: 'k2', title: 'Deux', stage: 'validation' }] }
  const next = runTriggers(base, { ...base, contents: base.contents.map(c => ({ ...c, stage: 'publication', approvedAt: '2026-12-25T10:00:00Z' })) }, '2026-12-25T10:00:00Z')
  assert.deepEqual(publishTasks(next, 'k1').map(t => t.title), ['Publier « Un »'])
  assert.deepEqual(publishTasks({ ...next, tasks: next.tasks.map(t => ({ ...t, status: 'done' })) }, 'k1'), [])
})
