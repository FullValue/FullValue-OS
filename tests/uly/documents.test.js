import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TOOLS } from '../../server/mcp/tools.js'
import { toolAllowed } from '../../src/lib/mcpScopes.js'
import { blocs, morceaux } from '../../src/lib/documents.js'
import { memDb } from '../helpers.js'

test('markdown : titres, listes, tableaux, liens ; aucun lien dangereux ni HTML interprété', () => {
  const b = blocs('# Titre\n\nUn **mot** fort.\n\n- a\n- b\n\n| Offre | Prix |\n|---|---:|\n| Pro | 29 € |\n| Max |\n\n> note\n\n<script>alert(1)</script>')
  assert.deepEqual(b.map(x => x.type), ['titre', 'paragraphe', 'liste', 'tableau', 'citation', 'paragraphe'])
  assert.deepEqual(b[3], { type: 'tableau', tete: ['Offre', 'Prix'], corps: [['Pro', '29 €'], ['Max']] })
  assert.equal(b[5].texte, '<script>alert(1)</script>', 'reste du texte')
  assert.deepEqual(morceaux('[x](javascript:alert(1))').some(m => m.lien), false)
  assert.deepEqual(morceaux('Voir https://ex.fr/a. Fin').find(m => m.lien).lien, 'https://ex.fr/a')
  assert.equal(morceaux('3 * 4 * 5').some(m => m.italique), false)
})

test('copie d’un rapport : rangée dans le projet, relue, jamais écrasée par un autre agent', async () => {
  const db = memDb({ projects: [{ id: 'p2', name: 'Yoovi' }], tasks: [], agentMissions: [] })
  const appel = qui => (name, args) => { assert.ok(toolAllowed('executant', name), name); return TOOLS.find(t => t.name === name).run(args, { db, userId: 'u', actorLabel: qui }) }
  const uly = appel('Uly')
  const d = await uly('enregistrer_document_projet', { project_id: 'p2', titre: 'Étude Exemple', rubrique: 'concurrents', contenu: '# Offre\nTrois prix.' })
  assert.equal(d.rubrique, 'concurrents')
  const [l] = await uly('lister_documents_projet', { project_id: 'p2' })
  assert.ok(l.caracteres > 10 && l.content === undefined, 'la liste reste légère')
  await uly('enregistrer_document_projet', { id: d.id, project_id: 'p2', titre: 'Étude Exemple', contenu: 'v2' })
  assert.equal((await uly('lire_document_projet', { id: d.id })).content, 'v2')
  assert.equal((await uly('lister_documents_projet', { project_id: 'p2' })).length, 1)
  await assert.rejects(appel('Autre')('enregistrer_document_projet', { id: d.id, project_id: 'p2', titre: 'x', contenu: 'y' }), /déposé par quelqu/)
  await assert.rejects(uly('enregistrer_document_projet', { project_id: 'absent', titre: 'x', contenu: 'y' }), /introuvable/)
})

test('une étude sans but connu : le Cockpit réclame les questions, et vérifie la phrase citée', async () => {
  const db = memDb({ projects: [], clients: [], tasks: [{ id: 't', title: 'Analyser ce rival', notes: 'Le but : fixer nos prix de janvier.' }], agentMissions: [{ id: 'a', title: 'Étude', type: 'etude', status: 'approuvee', agent: 'Uly', taskId: 't', events: [] }], agentRules: [], settings: {} })
  const uly = (name, args) => TOOLS.find(t => t.name === name).run({ id: 'a', ...args }, { db, userId: 'u', actorLabel: 'Uly' })
  const livraison = { rapport_dans_uly: true, fichiers: ['r.docx'], resume: 'Conclusion. '.repeat(30) }
  assert.match((await uly('demarrer_mission', {})).a_faire_d_abord, /questionner_mission/)
  await assert.rejects(uly('livrer_mission', livraison), /but de cette étude/)
  await assert.rejects(uly('livrer_mission', { ...livraison, but_cite: 'Décider du budget publicité' }), /but de cette étude/, 'une phrase inventée ne passe pas')
  const db2 = structuredClone(db.tables.user_state[0].state.agentMissions[0])
  await uly('livrer_mission', { ...livraison, but_cite: 'fixer nos  prix de janvier' })
  // Après un échange avec Marwann, plus rien à citer.
  db.tables.user_state[0].state.agentMissions[0] = { ...db2, exchanges: [{ question: 'q', answer: 'r', at: '' }] }
  assert.equal((await uly('lire_mission', {})).a_faire_d_abord, undefined)
  await uly('livrer_mission', livraison)
})

test('un rapport long reste dans Uly, avec une vraie synthèse', async () => {
  const db = memDb({ projects: [], tasks: [], clients: [], agentMissions: [{ id: 'a', title: 'Étude', type: 'contenu', status: 'en_cours', agent: 'Uly', events: [] }], agentRules: [], settings: {} })
  const livrer = args => TOOLS.find(t => t.name === 'livrer_mission').run({ id: 'a', rapport_dans_uly: true, fichiers: ['r.docx'], ...args }, { db, userId: 'u', actorLabel: 'Uly' })
  await assert.rejects(livrer({ resume: 'Prêt' }), /synthèse/)
  await livrer({ resume: 'Conclusion. '.repeat(30), fichiers: ['/private/var/T/uly-x/livrables/a/r.docx'] })
  assert.deepEqual(db.tables.user_state[0].state.agentMissions[0].result.files, ['livrables/a/r.docx'], 'pas de chemin temporaire du Mac')
  assert.equal(db.tables.user_state[0].state.agentMissions[0].result.inUly, true)
})
