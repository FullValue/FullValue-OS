// Rappels à heure fixe envoyés en notification push : rendez-vous, prières sans réponse, habitudes à heure.
// Logique pure (heure de Paris), partagée avec les tests. L'anti-doublon vit dans state.pushLog.
import { parisDate } from './brief.js'

const PRAYER_LABELS = { fajr: 'Fajr', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' }
const PRAYER_DELAY_MIN = 30
export const REMINDER_WINDOW_MIN = 30

const toMin = hhmm => { const [h, m] = String(hhmm || '').split(':').map(Number); return Number.isFinite(h) ? h * 60 + (m || 0) : null }
const clip = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n)

export function parisMinutes(now = new Date()) {
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now).split(':').map(Number)
  return h * 60 + m
}
const addDay = date => new Date(new Date(`${date}T12:00:00Z`).getTime() + 86400000).toISOString().slice(0, 10)
// 1 = lundi … 7 = dimanche, comme habit.days.
const weekday = date => ((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7) + 1

// Rappels dont l'heure vient de passer (depuis moins de REMINDER_WINDOW_MIN) et pas encore envoyés.
export function dueReminders(state, now = new Date()) {
  const date = parisDate(now)
  const nowMin = parisMinutes(now)
  const sent = state.pushLog || {}
  const inWindow = due => due !== null && nowMin >= due && nowMin - due < REMINDER_WINDOW_MIN
  const out = []
  const tomorrow = addDay(date)
  for (const a of state.appointments || []) {
    const start = toMin(a.time || '09:00')
    if (start === null || a.reminderMin === null || a.reminderMin === '' || a.reminderMin === undefined) continue
    const offset = a.date === date ? 0 : a.date === tomorrow ? 1440 : null
    if (offset === null || !inWindow(offset + start - Number(a.reminderMin))) continue
    out.push({ key: `${a.date}:rdv:${a.id}`, title: `🗓 ${offset ? 'Demain' : "Aujourd'hui"} à ${a.time || '09:00'}`, body: [clip(a.title, 100), clip(a.location, 60)].filter(Boolean).join(' · ') })
  }
  const times = state.settings?.prayerTimes || {}
  const logged = state.prayerLogs?.[date] || {}
  for (const [id, label] of Object.entries(PRAYER_LABELS)) {
    const t = toMin(times[id])
    if (t === null || logged[id] || !inWindow(t + PRAYER_DELAY_MIN)) continue
    out.push({ key: `${date}:priere:${id}`, title: `🕌 As-tu prié ${label} ?`, body: 'Ouvre le Cockpit pour le noter.' })
  }
  const done = new Set(state.habitLogs?.[date] || [])
  for (const h of state.habits || []) {
    if (!h.time || h.archived || done.has(h.id) || (h.days?.length && !h.days.includes(weekday(date))) || !inWindow(toMin(h.time))) continue
    out.push({ key: `${date}:habitude:${h.id}`, title: `${h.emoji || '⏰'} ${clip(h.name, 60)}`, body: `C'est l'heure (${h.time}).` })
  }
  return out.filter(r => !sent[r.key])
}

// Garde seulement les traces d'aujourd'hui et de demain.
export function prunePushLog(log, now = new Date()) {
  const date = parisDate(now)
  return Object.fromEntries(Object.entries(log || {}).filter(([key]) => key.slice(0, 10) >= date))
}
