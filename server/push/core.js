// Notifications push (Web Push, VAPID) vers les appareils abonnés dans Intégrations.
// Les abonnements vivent dans les réglages privés (settings.pushSubscriptions) : aucun outil MCP ne les expose.
import webpush from 'web-push'
import { VAPID_PUBLIC_KEY } from '../../src/lib/pushKey.js'
import { mutateState } from '../mcp/state.js'
import { dueReminders, prunePushLog } from '../../src/lib/reminders.js'

export const pushReady = (subs, env = process.env) => !!(env.VAPID_PRIVATE_KEY && subs?.length)

export async function sendPush(subs, { title, body, tag, url }, { env = process.env, send = webpush.sendNotification } = {}) {
  const options = { TTL: 3600, vapidDetails: { subject: env.VAPID_SUBJECT || 'https://full-value-os.vercel.app', publicKey: VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY } }
  const payload = JSON.stringify({ title: title || 'Le Cockpit', body: String(body || '').slice(0, 900), tag, url })
  const gone = []
  let sent = 0
  await Promise.all(subs.map(async s => {
    try { await send({ endpoint: s.endpoint, keys: s.keys }, payload, options); sent++ } catch (err) {
      // 404 / 410 : l'appareil s'est désabonné, on oublie cet abonnement.
      if (err.statusCode === 404 || err.statusCode === 410) gone.push(s.endpoint)
      else console.error('[push] envoi impossible :', err.statusCode || err.message)
    }
  }))
  return { sent, gone }
}

// Envoie à tous les appareils de l'utilisateur et retire les abonnements morts. Renvoie le nombre d'envois réussis.
export async function pushToOwner(ctx, subs, message, deps = {}) {
  if (!pushReady(subs, deps.env)) return 0
  const { sent, gone } = await sendPush(subs, message, deps)
  if (gone.length) {
    await mutateState(ctx, s => {
      if (s.settings?.pushSubscriptions) s.settings.pushSubscriptions = s.settings.pushSubscriptions.filter(x => !gone.includes(x.endpoint))
    }).catch(err => console.error('[push] nettoyage des abonnements :', err.message))
  }
  return sent
}

// Rappels à heure fixe (rendez-vous, prières, habitudes) : appelé à chaque passage du planificateur.
export async function sendReminders(ctx, state, { now = new Date(), ...deps } = {}) {
  const subs = state.settings?.pushSubscriptions || []
  if (!pushReady(subs, deps.env)) return { skipped: 'aucun appareil abonné aux notifications' }
  const due = dueReminders(state, now)
  if (!due.length) return { sent: 0 }
  let sent = 0
  for (const r of due) sent += (await pushToOwner(ctx, subs, { title: r.title, body: r.body, tag: r.key }, deps)) ? 1 : 0
  await mutateState(ctx, s => {
    s.pushLog = { ...prunePushLog(s.pushLog, now), ...Object.fromEntries(due.map(r => [r.key, now.toISOString()])) }
  }).catch(err => console.error('[push] suivi des rappels :', err.message))
  return { sent, rappels: due.map(r => r.key) }
}
