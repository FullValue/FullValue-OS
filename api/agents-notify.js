// Notifications du Cockpit.
//  • Cron Vercel quotidien (GET, « Authorization: Bearer <CRON_SECRET> ») : brief du matin, récapitulatif des
//    décisions d'agents, rappels push à heure fixe.
//  • Même appel avec ?tick=1 : rappels push seulement, pour un planificateur plus fréquent (docs/NOTIFICATIONS.md).
//  • POST avec le jeton de session Supabase : notification de test vers les appareils de l'utilisateur connecté.
import { serviceClient } from '../server/mcp/auth.js'
import { resolveOwnerId } from '../server/whatsapp/core.js'
import { readState } from '../server/mcp/state.js'
import { sendDigest, sendBrief } from '../server/whatsapp/notify.js'
import { pushToOwner, sendReminders } from '../server/push/core.js'

export const config = { maxDuration: 60 }

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET
  const bearer = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization || '')?.[1]
  try {
    const db = serviceClient()
    if (secret && bearer === secret) {
      const ctx = { db, userId: await resolveOwnerId(db), actorLabel: 'Cron' }
      const { state } = await readState(ctx)
      const rappels = await sendReminders(ctx, state).catch(err => ({ error: err.message }))
      if (req.query?.tick !== undefined) return res.status(200).json({ rappels })
      // Un brief en échec ne doit pas empêcher le récapitulatif des décisions.
      const brief = await sendBrief(ctx, state).catch(err => ({ error: err.message }))
      return res.status(200).json({ rappels, brief, ...(await sendDigest(ctx, state)) })
    }
    if (req.method === 'POST' && bearer) {
      const { data: { user } = {}, error } = await db.auth.getUser(bearer)
      if (error || !user) return res.status(401).json({ error: 'Session invalide : reconnecte-toi.' })
      if (!process.env.VAPID_PRIVATE_KEY) return res.status(503).json({ error: 'VAPID_PRIVATE_KEY manque dans Vercel : les notifications ne peuvent pas partir.' })
      const ctx = { db, userId: user.id, actorLabel: 'Test' }
      const subs = (await readState(ctx)).state.settings?.pushSubscriptions || []
      if (!subs.length) return res.status(400).json({ error: 'Aucun appareil abonné : active d’abord les notifications (et attends la synchro).' })
      const sent = await pushToOwner(ctx, subs, { title: 'Le Cockpit', body: '✅ Les notifications fonctionnent sur cet appareil.', tag: 'test' })
      return res.status(sent ? 200 : 502).json({ sent, appareils: subs.length })
    }
    return res.status(401).json({ error: 'Non autorisé.' })
  } catch (err) {
    return res.status(500).json({ error: err.message })
  }
}
