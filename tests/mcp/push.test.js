import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dueReminders, prunePushLog, parisMinutes } from '../../src/lib/reminders.js'
import { sendPush, pushToOwner, sendReminders } from '../../server/push/core.js'
import { deliverToOwner } from '../../server/whatsapp/notify.js'
import { memDb } from '../helpers.js'

// 16 décembre 2026, 14:00 à Paris (13:00 UTC, heure d'hiver).
const at = hhmm => new Date(`2026-12-16T${hhmm}:00+01:00`)
const base = () => ({
  appointments: [
    { id: 'a1', title: 'Appel Nefsy', date: '2026-12-16', time: '14:10', reminderMin: 15, location: 'Visio' },
    { id: 'a2', title: 'Sans rappel', date: '2026-12-16', time: '14:10', reminderMin: null },
    { id: 'a3', title: 'Demain matin', date: '2026-12-17', time: '09:00', reminderMin: 1440 },
    { id: 'a4', title: 'Plus tard', date: '2026-12-16', time: '18:00', reminderMin: 15 },
  ],
  settings: { prayerTimes: { fajr: '07:22', dhuhr: '13:20', asr: '14:38' }, pushSubscriptions: [{ endpoint: 'https://push.test/1', keys: { p256dh: 'k', auth: 'a' } }] },
  prayerLogs: { '2026-12-16': { fajr: 'ontime' } },
  habits: [{ id: 'h1', name: 'Lecture', time: '13:45' }, { id: 'h2', name: 'Sport', time: '13:50', days: [1] }, { id: 'h3', name: 'Fait', time: '13:55' }],
  habitLogs: { '2026-12-16': ['h3'] },
})
const env = { VAPID_PRIVATE_KEY: 'x' }

test('rappels dus : rendez-vous à l’heure du rappel, prière sans réponse, habitude du jour', () => {
  assert.equal(parisMinutes(at('14:00')), 840)
  const keys = dueReminders(base(), at('14:00')).map(r => r.key)
  assert.deepEqual(keys, ['2026-12-16:rdv:a1', '2026-12-16:priere:dhuhr', '2026-12-16:habitude:h1'])
  // La veille à 9 h pour un rendez-vous du lendemain 9 h (rappel 24 h).
  assert.deepEqual(dueReminders(base(), at('09:05')).map(r => r.key), ['2026-12-17:rdv:a3'])
  // Fenêtre dépassée ou trop tôt : rien.
  assert.deepEqual(dueReminders(base(), at('12:00')), [])
  const sent = { ...base(), pushLog: { '2026-12-16:rdv:a1': 'x', '2026-12-16:priere:dhuhr': 'x' } }
  assert.deepEqual(dueReminders(sent, at('14:00')).map(r => r.key), ['2026-12-16:habitude:h1'])
  assert.deepEqual(Object.keys(prunePushLog({ '2026-12-15:rdv:z': 'x', '2026-12-16:rdv:a1': 'x' }, at('14:00'))), ['2026-12-16:rdv:a1'])
})

test('envoi push : compte les réussites, retire les abonnements morts, ne plante pas sur une erreur', async () => {
  const subs = [{ endpoint: 'ok', keys: {} }, { endpoint: 'mort', keys: {} }, { endpoint: 'panne', keys: {} }]
  const send = async s => { if (s.endpoint === 'mort') throw Object.assign(new Error('gone'), { statusCode: 410 }); if (s.endpoint === 'panne') throw new Error('réseau') }
  assert.deepEqual(await sendPush(subs, { title: 't', body: 'b' }, { env, send }), { sent: 1, gone: ['mort'] })
  const db = memDb({ settings: { pushSubscriptions: subs } })
  assert.equal(await pushToOwner({ db, userId: 'u' }, subs, { body: 'b' }, { env, send }), 1)
  assert.deepEqual(db.tables.user_state[0].state.settings.pushSubscriptions.map(s => s.endpoint), ['ok', 'panne'])
  assert.equal(await pushToOwner({ db, userId: 'u' }, subs, { body: 'b' }, { env: {}, send }), 0)
})

test('sendReminders : envoie une fois, puis plus rien au passage suivant', async () => {
  const db = memDb(base())
  const ctx = { db, userId: 'u' }
  const got = []
  const send = async (_s, payload) => { got.push(JSON.parse(payload).title) }
  const first = await sendReminders(ctx, db.tables.user_state[0].state, { now: at('14:00'), env, send })
  assert.equal(first.sent, 3)
  assert.ok(got[0].includes('14:10'))
  const second = await sendReminders(ctx, db.tables.user_state[0].state, { now: at('14:05'), env, send })
  assert.equal(second.sent, 0)
  assert.equal(got.length, 3)
  assert.ok((await sendReminders(ctx, { settings: {} }, { now: at('14:00'), env, send })).skipped)
})

test('deliverToOwner : la notification push suffit comme canal, et respecte les heures calmes', async () => {
  const subs = base().settings.pushSubscriptions
  const sent = []
  const pushSend = async (_s, payload) => { sent.push(JSON.parse(payload)) }
  const args = { db: memDb({}), userId: 'u', pushSubscriptions: subs, pushTitle: 'Agents', pushSend, text: 'Bonjour', env }
  assert.equal(await deliverToOwner({ ...args, now: at('14:00') }), 'envoyee')
  assert.deepEqual([sent[0].title, sent[0].body], ['Agents', 'Bonjour'])
  assert.equal(await deliverToOwner({ ...args, now: at('23:30') }), 'heures_calmes')
  assert.equal(await deliverToOwner({ ...args, pushSubscriptions: [], now: at('14:00') }), 'non_configuree')
  assert.equal(await deliverToOwner({ ...args, env: {}, now: at('14:00') }), 'non_configuree')
})
