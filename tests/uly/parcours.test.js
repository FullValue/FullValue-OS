// Le parcours décrit dans les compétences Uly, joué sur les vrais outils avec le profil « Exécutant ».
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TOOLS } from '../../server/mcp/tools.js'
import { toolAllowed } from '../../src/lib/mcpScopes.js'
import { runTriggers, DEFAULT_RECIPES } from '../../src/lib/recipes.js'
import { controlRoom } from '../../src/lib/controlRoom.js'
import { applyTransition } from '../../src/lib/missions.js'
import { memDb } from '../helpers.js'

test('client signé → mission lancée par ta règle → livrée par Uly → validée par toi', async () => {
  const before = { projects: [{ id: 'p1', name: 'Ulycom' }], clients: [], tasks: [], agentMissions: [], recipeRuns: [], recipes: DEFAULT_RECIPES, clientMemories: [], agentRules: [{ id: 'etude', mode: 'auto' }] }
  const db = memDb(runTriggers(before, { ...before, clients: [{ id: 'c1', name: 'Atelier', status: 'active', projectId: 'p1' }] }, new Date().toISOString()))
  const state = () => db.tables.user_state[0].state
  const uly = (name, args = {}) => {
    assert.ok(toolAllowed('executant', name), `${name} refusé au profil Exécutant`)
    return TOOLS.find(t => t.name === name).run(args, { db, userId: 'u', actorLabel: 'Uly' })
  }

  const ready = state().agentMissions.filter(m => m.status === 'approuvee')
  assert.deepEqual(ready.map(m => m.type), ['etude'], 'seul le type autorisé part seul')
  assert.ok(JSON.stringify(await uly('lister_missions', { status: 'approuvee' })).includes(ready[0].id), 'Uly voit la mission à prendre')
  await uly('lire_mission', { id: ready[0].id })
  await uly('demarrer_mission', { id: ready[0].id })
  await uly('lire_dossier_client', { client_id: 'c1' })
  await uly('journaliser_mission', { id: ready[0].id, message: '2 concurrents sur 3 analysés' })
  await uly('memoriser_client', { client_id: 'c1', type: 'contexte', titre: 'Vend des bougies', source: 'site du client' })
  await assert.rejects(uly('memoriser_client', { client_id: 'c1', type: 'acces', titre: 'Admin', contenu: 'mot de passe : exemple-123' }), /mot de passe/)
  await uly('livrer_mission', { id: ready[0].id, resume: 'État des lieux prêt', contenu: '1. Trois concurrents\n2. Deux priorités', preuves: 'Relu', cout_eur: 0.3 })

  const delivered = state().agentMissions.find(m => m.id === ready[0].id)
  assert.equal(delivered.status, 'a_valider')
  assert.equal(delivered.agent, 'Uly')
  assert.match(delivered.result.content, /Deux priorités/, 'le texte complet arrive dans le Cockpit, pas seulement un chemin de fichier')
  assert.notEqual(state().tasks.find(t => t.id === delivered.taskId).status, 'done', 'livrer ne termine jamais la tâche')
  assert.equal(state().clientMemories[0].confirmed, false, 'ce que l’agent retient attend ta relecture')

  const done = { ...state(), agentMissions: state().agentMissions.map(m => (m.id === delivered.id ? { ...m, ...applyTransition(m, 'valider', { actor: 'me' }) } : m)) }
  const room = controlRoom(done)
  assert.equal(room.acceptance.pct, 100)
  assert.equal(room.monthCost.eur, 0.3)
})
