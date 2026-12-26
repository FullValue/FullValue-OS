import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TOOLS } from '../../server/mcp/tools.js'
import { notificationText } from '../../server/notify.js'
import { applyOwnerCommand, parseOwnerCommand } from '../../src/lib/missionCommands.js'
import { enReponse, enTexte, lireReponse, nettoyerQuestions } from '../../src/lib/questions.js'
import { memDb } from '../helpers.js'

const BRUT = [
  { question: 'Quel but pour ce rapport ?', options: ['Fixer nos prix', 'Copier leurs contenus'], conseil: 'Fixer nos prix', pourquoi: 'Change la partie approfondie.' },
  { question: 'Quel marché ?', options: ['France', 'Europe', 'Monde'], conseil: 'France' },
]
const Q = nettoyerQuestions(BRUT)

test('questions : nettoyées, bornées, un conseil inconnu est retiré', () => {
  assert.equal(nettoyerQuestions([{ question: 'Q', options: ['a', 'b'], conseil: 'zzz' }])[0].conseil, null)
  assert.deepEqual(nettoyerQuestions([{ question: 'Q', options: ['seule'] }])[0].options, [], 'un seul choix n’en est pas un')
  assert.equal(nettoyerQuestions(Array(9).fill({ question: 'Q' })).length, 5)
  assert.deepEqual(nettoyerQuestions([{ options: ['a', 'b'] }, null, 'x']), [])
  assert.match(enTexte(Q), /1\. Quel but[\s\S]*a\) Fixer nos prix \(conseillé\)[\s\S]*2\. Quel marché/)
})

test('réponse par message : lettres, conseils, ou texte libre laissé tel quel', () => {
  assert.equal(lireReponse(Q, '1b 2c'), enReponse(Q, ['Copier leurs contenus', 'Monde']))
  assert.equal(lireReponse(Q, 'conseil'), enReponse(Q, ['Fixer nos prix', 'France']))
  assert.match(lireReponse(Q, '2a'), /Sans avis[\s\S]*→ France/)
  assert.equal(lireReponse([Q[1]], 'b'), enReponse([Q[1]], ['Europe']))
  for (const t of ['plutôt la Suisse', '1z', '3a', '1a et le reste']) assert.equal(lireReponse(Q, t), null, t)
})

test('de Muse à Uly : notes complètes, deux séries de questions, aucune réponse perdue', async () => {
  const db = memDb({ projects: [{ id: 'p2', name: 'Yoovi', northStar: '1er abonné' }], tasks: [], clients: [], goals: [], agentMissions: [], agentRules: [], settings: {} })
  const s = () => db.tables.user_state[0].state
  const appel = qui => (name, args) => TOOLS.find(t => t.name === name).run(args, { db, userId: 'u', actorLabel: qui })
  const [muse, uly] = [appel('MUSE'), appel('Uly')]
  const notes = `Concurrent vu sur Instagram : https://instagram.com/exemple\n${'Détail relevé. '.repeat(900)}FIN`
  const t = await muse('creer_tache', { title: 'Analyser ce concurrent', project_id: 'p2', notes, tags: ['concurrent'], checklist: [{ label: 'Prix' }] })
  const vu = (await uly('taches_delegables', {})).taches[0]
  assert.ok(vu.notes.endsWith('FIN'), 'les notes longues arrivent entières')
  const m = await uly('proposer_mission', { title: 'Rapport concurrent', type: 'etude', task_id: t.id, plan: 'Lire, chercher, rédiger', livrable: 'Rapport' })
  assert.equal(m.contexte_tache.notes, notes)
  assert.deepEqual([m.contexte_tache.creee_par, m.contexte_tache.tags, m.contexte_tache.sous_taches[0].label, m.projet.nom], ['MUSE', ['concurrent'], 'Prix', 'Yoovi'])

  applyOwnerCommand(s(), parseOwnerCommand(`oui ${m.id.slice(0, 4)}`), m.id.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 4))
  s().agentMissions[0].status = 'approuvee'
  await uly('demarrer_mission', { id: m.id })
  await uly('questionner_mission', { id: m.id, questions: BRUT })
  const enPause = s().agentMissions[0]
  assert.equal(enPause.questions.length, 2)
  assert.match(notificationText(enPause), /2 questions[\s\S]*a\) Fixer nos prix[\s\S]*conseil/)
  const code = enPause.id.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 4)
  applyOwnerCommand(s(), parseOwnerCommand('REP 1a 2b'), code)
  await uly('questionner_mission', { id: m.id, question: 'Quel budget ?' })
  applyOwnerCommand(s(), parseOwnerCommand('REP aucun'), code)
  const lue = await uly('lire_mission', { id: m.id })
  assert.equal(lue.echanges.length, 2)
  assert.match(lue.echanges[0].reponse, /Fixer nos prix[\s\S]*Europe/)
  assert.equal(lue.reponse_humaine, 'aucun')
  assert.equal(s().agentMissions[0].questions, null)
})
