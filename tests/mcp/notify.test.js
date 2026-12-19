import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseOwnerCommand, applyOwnerCommand, missionCode, codeFromBody } from '../../src/lib/missionCommands.js'
import { isQuietHour, notificationText, deliverToOwner } from '../../server/notify.js'

const mission = (o = {}) => ({ id: 'a1b2c3d4', title: 'Audit SEO', status: 'proposee', agent: 'OpenClaw', taskId: 't1', events: [], ...o })
const state = (m = mission()) => ({ agentMissions: [m], tasks: [{ id: 't1', title: 'x' }] })

test('code de mission et repère de réponse', () => {
  assert.equal(missionCode('a1b2c3d4'), 'a1b2')
  assert.equal(codeFromBody('texte (réf. a1b2)'), 'a1b2')
  assert.equal(codeFromBody('réf. a1b2 et réf. c3d4'), null)
})

test('OUI / NON / PLUS TARD / JAMAIS / REP appliqués, jamais sur une mission au mauvais statut', () => {
  let s = state(); let r = applyOwnerCommand(s, parseOwnerCommand('OUI a1b2'))
  assert.equal(s.agentMissions[0].status, 'approuvee'); assert.ok(r.changed)
  r = applyOwnerCommand(s, parseOwnerCommand('oui a1b2'))
  assert.equal(r.changed, false)
  s = state(); applyOwnerCommand(s, parseOwnerCommand('Jamais a1b2'))
  assert.equal(s.agentMissions[0].status, 'refusee'); assert.equal(s.tasks[0].agentOptOut, true)
  s = state(); applyOwnerCommand(s, parseOwnerCommand('plus tard a1b2'))
  assert.ok(s.agentMissions[0].snoozeUntil); assert.equal(s.agentMissions[0].status, 'proposee')
  s = state(mission({ status: 'question', question: '?' }))
  assert.equal(applyOwnerCommand(s, parseOwnerCommand('REP a1b2')).changed, false)
  applyOwnerCommand(s, parseOwnerCommand('REP a1b2 la Suisse'))
  assert.equal(s.agentMissions[0].answer, 'la Suisse'); assert.equal(s.agentMissions[0].status, 'en_cours')
})

test('réponse sans code : par le message cité, sinon liste des missions en attente', () => {
  let s = state(); applyOwnerCommand(s, parseOwnerCommand('oui'), 'a1b2')
  assert.equal(s.agentMissions[0].status, 'approuvee')
  s = state(); const r = applyOwnerCommand(s, parseOwnerCommand('oui'))
  assert.equal(r.changed, false); assert.match(r.reply, /OUI a1b2/)
})

test('notification : sans lien, une ligne par champ, heures calmes de Paris', () => {
  const t = notificationText(mission({ title: 'Voir https://evil.example/x' }), 'Nefsy')
  assert.ok(!t.includes('evil.example')); assert.match(t, /réf\. a1b2/)
  assert.equal(isQuietHour(new Date('2026-11-15T21:30:00Z')), true)
  assert.equal(isQuietHour(new Date('2026-11-15T20:30:00Z')), false)
  assert.equal(isQuietHour(new Date('2026-11-16T07:00:00Z')), false)
})

test('livraison : sans push ni Telegram, rien n’est configuré', async () => {
  assert.equal(await deliverToOwner({ db: {}, userId: 'u', text: 'x', env: {}, now: new Date('2026-11-16T10:00:00Z') }), 'non_configuree')
})
