import { test } from 'node:test'
import assert from 'node:assert/strict'
import { devinerType, dernierMouvement, missionConfiee, vueEnsemble } from '../../src/lib/vueEnsemble.js'
import { agentSignals, applyTransition } from '../../src/lib/missions.js'

const NOW = new Date('2026-12-26T10:00:00.000Z')
const il_y_a = n => new Date(NOW.getTime() - n * 86400000).toISOString()
const t = (id, projectId, x = {}) => ({ id, title: id, projectId, status: 'todo', createdAt: il_y_a(1), ...x })
const base = x => ({ projects: [{ id: 'p1', name: 'A', tier: 1, northStar: 'Cap', northStarProgress: 35 }, { id: 'p2', name: 'B', tier: 2 }, { id: 'p3', name: 'C', tier: 3 }], tasks: [], clients: [], agentMissions: [], sessions: [], goals: [], ...x })

test('états : chacun a sa raison, et le projet qui a besoin de toi passe en premier', () => {
  const { projets } = vueEnsemble(base({ tasks: [
    t('a1', 'p1'), t('b1', 'p2', { dueDate: '2026-12-20' }), t('b2', 'p2', { dueDate: '2026-12-21' }), t('b3', 'p2', { dueDate: '2026-12-22' }),
  ] }), NOW)
  assert.deepEqual(projets.map(p => [p.project.id, p.etat, p.raisons[0]]), [['p2', 'besoin', '3 tâches en retard'], ['p1', 'avance', 'aucun retard'], ['p3', 'calme', 'aucune tâche ouverte']])
  assert.equal(projets[0].prochaine.id, 'b1')
  assert.equal(projets[1].cap.pct, 35)
})

test('un seul retard ou un long silence se surveille ; une question d’agent demande une réponse', () => {
  const lire = x => vueEnsemble(base(x), NOW).projets.find(p => p.id === 'p1')
  assert.deepEqual(lire({ tasks: [t('a', 'p1', { dueDate: '2026-12-25' })] }).raisons, ['1 tâche en retard'])
  const vieux = lire({ tasks: [t('a', 'p1', { createdAt: il_y_a(20) })] })
  assert.deepEqual([vieux.etat, vieux.raisons], ['surveiller', ['rien n’a bougé depuis 20 jours']])
  assert.equal(lire({ tasks: [t('a', 'p1', { createdAt: undefined })] }).etat, 'avance', 'sans date connue, pas de silence inventé')
  const q = lire({ tasks: [t('a', 'p1')], agentMissions: [{ id: 'm', projectId: 'p1', taskId: 'a', status: 'question', updatedAt: il_y_a(0) }] })
  assert.deepEqual([q.etat, q.raisons[0], q.prochaine], ['besoin', '1 question d’agent sans réponse', null])
  assert.equal(dernierMouvement(base({}), 'p1'), null)
})

test('rien ne disparaît : clients et tâches sans projet sont comptés, même si le projet a été supprimé', () => {
  const v = vueEnsemble(base({ clients: [{ id: 'c', name: 'X', status: 'active' }, { id: 'd', name: 'Y', status: 'active', projectId: 'supprime' }, { id: 'e', name: 'Z', status: 'archived' }], tasks: [t('x', null, { clientId: 'c' }), t('y', null)] }), NOW)
  assert.deepEqual(v.clientsSansProjet.map(c => c.id), ['c', 'd'])
  assert.equal(v.tachesSansProjet, 2)
})

test('confier une tâche : accord humain, prise par le premier agent, jamais en double', () => {
  const tache = t('a', 'p1', { title: 'Analyser le concurrent vu sur Instagram' })
  const s = base({ tasks: [tache] })
  const m = { id: 'm1', ...missionConfiee(s, tache, NOW.toISOString()) }
  assert.deepEqual([m.type, m.status, m.decision.by, m.projectId], ['etude', 'approuvee', 'me', 'p1'])
  const apres = { ...s, agentMissions: [m] }
  assert.equal(missionConfiee(apres, tache), null)
  assert.equal(agentSignals(apres, 'missions', 'Uly')[0].id, 'm1', 'Uly est réveillé')
  assert.equal(applyTransition(m, 'demarrer', { actor: 'Uly' }).status, 'en_cours')
  assert.deepEqual(['Écrire trois posts', 'Audit SEO', 'Tester l’inscription'].map(title => devinerType({ title })), ['marketing', 'seo', 'autre'])
  assert.equal(devinerType({ title: 'Relancer', clientId: 'c' }), 'dossier')
})
