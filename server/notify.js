// Prévenir l'utilisateur (notification push + Telegram) quand une mission d'agent attend une décision de sa part,
// et envoyer le brief du matin.
// Ce sont ces fonctions du Cockpit qui écrivent, jamais les agents : ils n'ont aucun outil de messagerie.
// Le texte n'embarque que le titre, le dossier et le type (nettoyés, sans lien) : aucun contenu libre d'un agent.
import { mutateState } from './mcp/state.js'
import { sendMessage as sendTelegram, keyboardFor } from './telegram/core.js'
import { missionCode } from '../src/lib/missionCommands.js'
import { MISSION_TYPES, needsHuman } from '../src/lib/missions.js'
import { buildBrief } from '../src/lib/brief.js'
import { enTexte } from '../src/lib/questions.js'
import { pushReady, pushToOwner } from './push/core.js'

export const NOTIFY_STATUS = ['proposee', 'question', 'a_valider', 'echec']
const QUIET_FROM = 22
const QUIET_TO = 8

// Pas de message la nuit (heure de Paris) : l'élément attend le point du matin (/api/agents-notify).
export function isQuietHour(now = new Date()) {
  const h = parseInt(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Paris' }).format(now), 10)
  return h >= QUIET_FROM || h < QUIET_TO
}

const clip = (s, n) => String(s || '').replace(/https?:\/\/\S+/gi, '[lien]').replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim().slice(0, n)

export function notificationText(mission, clientName = null) {
  const code = missionCode(mission.id)
  const title = clip(mission.title, 120)
  const agent = clip(mission.agent, 30) || 'Une recette'
  const where = clientName ? `\nDossier : ${clip(clientName, 60)}` : ''
  switch (mission.status) {
    case 'proposee':
      return `🤖 ${agent} propose : ${title}${where}\nType : ${MISSION_TYPES[mission.type] || 'Autre'}\n\nRéponds OUI ${code}, NON ${code}, PLUS TARD ${code} ou JAMAIS ${code}.\nDétails dans la page Agents du Cockpit. (réf. ${code})`
    case 'question':
      if (mission.questions?.length) {
        const lignes = enTexte(mission.questions).split('\n').map(l => clip(l, 160)).join('\n').slice(0, 1400)
        const exemple = mission.questions.length > 1 ? '1a 2b' : 'a'
        return `❓ ${agent} a ${mission.questions.length > 1 ? `${mission.questions.length} questions` : 'une question'} sur « ${title} »${where}\n\n${lignes}\n\nRéponds : REP ${code} ${exemple}, REP ${code} conseil, ou ta réponse en toutes lettres. (réf. ${code})`
      }
      return `❓ ${agent} a une question sur « ${title} »${where}\n\n${clip(mission.question, 300)}\n\nRéponds : REP ${code} puis ta réponse. (réf. ${code})`
    case 'a_valider':
      return `📦 ${agent} a livré : ${title}${where}\n\nÀ relire et valider dans la page Agents du Cockpit. (réf. ${code})`
    default:
      return `⚠️ Mission en échec : ${title}${where}\n\n${clip(mission.events?.at(-1)?.text, 200)}\nDétails dans la page Agents du Cockpit. (réf. ${code})`
  }
}

// Envoie à l'utilisateur. Renvoie un statut : envoyee | heures_calmes | non_configuree | erreur.
// La notification push (appareils abonnés dans Intégrations) fait sonner le téléphone ; Telegram garde les boutons de décision.
export async function deliverToOwner({ db, userId, telegramChatId = null, pushSubscriptions = [], pushTitle = 'Le Cockpit', pushSend, buttons = null, text, ignoreQuiet = false, now = new Date(), env = process.env, fetchImpl = fetch }) {
  const pushOk = pushReady(pushSubscriptions, env)
  const telegramOk = !!(telegramChatId && env.TELEGRAM_BOT_TOKEN)
  if (!pushOk && !telegramOk) return 'non_configuree'
  if (!ignoreQuiet && isQuietHour(now)) return 'heures_calmes'
  const pushed = pushOk && (await pushToOwner({ db, userId }, pushSubscriptions, { title: pushTitle, body: text }, { env, ...(pushSend ? { send: pushSend } : {}) })) > 0
  if (!telegramOk) return pushed ? 'envoyee' : 'erreur'
  try {
    await sendTelegram(telegramChatId, text, buttons, { env, fetchImpl })
    return 'envoyee'
  } catch (err) {
    console.error('[telegram] notification impossible :', err.message)
    return pushed ? 'envoyee' : 'erreur'
  }
}

async function markNotified(ctx, items, status, now) {
  await mutateState(ctx, s => {
    for (const it of items) {
      const m = (s.agentMissions || []).find(x => x.id === it.id)
      if (m) m.notified = { status: it.status, at: now.toISOString(), via: status }
    }
  }).catch(err => console.error('[notify] suivi des notifications :', err.message))
}

// Appelé après chaque écriture d'un agent sur une mission. Ne lève jamais : le résultat est un simple statut.
export async function notifyMission(ctx, snap, opts = {}) {
  try {
    const m = snap?.mission
    if (!m || !NOTIFY_STATUS.includes(m.status)) return 'sans_objet'
    const now = opts.now || new Date()
    const status = await deliverToOwner({ db: ctx.db, userId: ctx.userId, telegramChatId: snap.telegramChatId, pushSubscriptions: snap.pushSubscriptions, pushTitle: 'Agents', buttons: keyboardFor(m), text: notificationText(m, snap.client), now, ...opts })
    if (status === 'envoyee') await markNotified(ctx, [m], status, now)
    return status
  } catch (err) {
    console.error('[notify] notifyMission :', err.message)
    return 'erreur'
  }
}

// Récapitulatif des décisions pas encore annoncées (point du matin, ou heures calmes terminées).
// all = true : tout ce qui attend (réponse à un « bonjour » de l'utilisateur), même déjà annoncé.
export async function sendDigest(ctx, state, { now = new Date(), all = false, ...opts } = {}) {
  const telegramChatId = state.settings?.telegramChatId || null
  const pushSubscriptions = state.settings?.pushSubscriptions || []
  if (!telegramChatId && !pushSubscriptions.length) return { skipped: 'aucun canal relié dans Intégrations' }
  const todo = needsHuman(state.agentMissions, now.toISOString()).filter(m => all || m.notified?.status !== m.status)
  if (!todo.length) {
    if (!all) return { skipped: 'rien de nouveau à signaler' }
    return { status: await deliverToOwner({ db: ctx.db, userId: ctx.userId, telegramChatId, pushSubscriptions, text: "✅ Le Cockpit est bien relié. Aucune décision d'agent n'attend ta réponse pour l'instant.", ignoreQuiet: true, now, ...opts }), decisions: 0 }
  }
  const label = { proposee: 'Proposition', question: 'Question', a_valider: 'À valider' }
  const items = todo.slice(0, 6).map(m => `• ${label[m.status]} : ${clip(m.title, 80)} (${missionCode(m.id)})`)
  const more = todo.length > items.length ? `\n…et ${todo.length - items.length} autre(s).` : ''
  const text = `🤖 ${todo.length} décision${todo.length > 1 ? 's' : ''} t'attend${todo.length > 1 ? 'ent' : ''} dans le Cockpit :\n${items.join('\n')}${more}\n\nRéponds OUI, NON, PLUS TARD ou JAMAIS suivi du code, ou ouvre la page Agents.`
  const status = await deliverToOwner({ db: ctx.db, userId: ctx.userId, telegramChatId, pushSubscriptions, pushTitle: 'Agents', text, ignoreQuiet: true, now, ...opts })
  if (status === 'envoyee') await markNotified(ctx, todo, status, now)
  return { status, decisions: todo.length }
}

// Brief du matin (cron /api/agents-notify) : rendez-vous, tâches du jour et retards, en notification et sur Telegram.
// Coupé par settings.dailyBrief = false. Rien n'est envoyé un jour sans rendez-vous, tâche ni retard.
export async function sendBrief(ctx, state, { now = new Date(), ...opts } = {}) {
  const st = state.settings || {}
  if (st.dailyBrief === false) return { skipped: 'brief du matin désactivé' }
  if (!st.telegramChatId && !st.pushSubscriptions?.length) return { skipped: 'aucun canal relié dans Intégrations' }
  const b = buildBrief(state, now)
  if (!b.today.length && !b.overdue.length && !b.appointments.length && !b.followUps?.length) return { skipped: 'rien à signaler' }
  return { status: await deliverToOwner({ db: ctx.db, userId: ctx.userId, telegramChatId: st.telegramChatId || null, pushSubscriptions: st.pushSubscriptions || [], pushTitle: 'Brief du jour', text: b.text, ignoreQuiet: true, now, ...opts }) }
}
