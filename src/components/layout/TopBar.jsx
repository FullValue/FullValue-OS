import { Search, Mail, Bell, ExternalLink, RefreshCw, AlertTriangle, CalendarClock, CheckSquare, KanbanSquare, Receipt, Play, Pause, Square, Maximize2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useStore } from '@/store/useStore'
import { useAuth } from '@/contexts/AuthContext'
import { useGmail } from '@/contexts/GmailContext'
import { localDateStr } from '@/lib/backup'
import { initials, timeAgo } from '@/lib/priorities'
import { displayStatus, eur, totals } from '@/lib/billing'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'
import { Button } from '@/components/ui/button'
import { Module, Notification } from '@/components/ui/apple'
import CentreControle from './CentreControle'
import { useTimerElapsed } from '@/lib/timerClock'

// Boutons posés sur la barre en verre : fond translucide, sans ombre propre.
const ROUND = 'relative flex h-11 w-11 items-center justify-center rounded-full bg-[rgba(var(--ink),0.07)] text-[var(--text-secondary)] transition-[color,transform] hover:text-[var(--text-primary)] active:scale-90'

function CountBadge({ count, color = 'var(--red-deep)' }) {
  if (!count) return null
  return (
    <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold text-white" style={{ background: color }}>
      {count > 99 ? '99+' : count}
    </span>
  )
}

function MailMenu({ onNavigate }) {
  const gmail = useGmail()
  const connected = gmail.status === 'connected'
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className={ROUND} aria-label="Mails importants">
          <Mail size={18} />
          <CountBadge count={connected ? gmail.messages.length : 0} />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="apple-panneau">
        <div className="mb-2.5 flex min-h-8 items-center justify-between px-1">
          <p className="text-[15px] font-semibold text-[var(--text-primary)]">Mails importants</p>
          {connected && (
            <Button variant="subtle" size="icon-sm" onClick={gmail.refresh} aria-label="Actualiser" loading={gmail.loading}>
              {!gmail.loading && <RefreshCw size={13} />}
            </Button>
          )}
        </div>
        {connected ? (
          gmail.messages.length ? (
            <ul className="apple-pile">
              {gmail.messages.map(m => <Notification key={m.id} href={m.url} Icon={Mail} titre={m.from} texte={m.subject} quand={timeAgo(m.date)} />)}
            </ul>
          ) : <Module className="py-6 text-center text-[13px] text-[var(--text-secondary)]">Aucun mail important non lu</Module>
        ) : (
          <Module className="space-y-3">
            <p className="text-[13px] leading-snug text-[var(--text-secondary)]">
              {gmail.status === 'expired' ? 'La session Gmail a expiré (1 h).' : 'Connecte Gmail pour voir tes mails importants ici et dans le bandeau « À traiter ».'}
            </p>
            {gmail.status === 'unconfigured'
              ? <Button size="sm" className="w-full" onClick={() => onNavigate('integrations')}>Configurer l'intégration</Button>
              : <Button size="sm" className="w-full" onClick={gmail.connect}>{gmail.status === 'expired' ? 'Reconnecter Gmail' : 'Connecter Gmail'}</Button>}
          </Module>
        )}
        {gmail.error && <p className="px-2 pt-2 text-[12px] text-[var(--red-deep)]">{gmail.error}</p>}
        {connected && <a href="https://mail.google.com" target="_blank" rel="noreferrer" className="mt-2.5 flex min-h-8 items-center justify-center gap-1.5 text-[13px] font-medium text-[var(--accent)]">Ouvrir Gmail <ExternalLink size={12} aria-hidden="true" /></a>}
      </PopoverContent>
    </Popover>
  )
}

const jour = d => new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })

function NotificationsMenu({ onNavigate }) {
  const { state } = useStore()
  const [ouvert, setOuvert] = useState(false)
  const aller = page => { setOuvert(false); onNavigate(page) }
  const today = localDateStr()
  const open = state.tasks.filter(t => t.status !== 'done')
  const overdue = open.filter(t => t.dueDate && t.dueDate < today)
  const dueToday = open.filter(t => t.dueDate === today)
  const events = [
    ...state.calendarEvents.filter(e => e.date === today).map(e => ({ id: e.id, title: e.title, time: e.startTime })),
    ...state.appointments.filter(a => a.date === today).map(a => ({ id: a.id, title: a.title, time: a.time })),
  ].sort((a, b) => (a.time || '').localeCompare(b.time || ''))
  const lateInvoices = (state.clientInvoices || []).filter(i => i.kind !== 'quote' && displayStatus(i, today) === 'overdue')
  const dealActions = (state.deals || []).filter(d => !['won', 'lost'].includes(d.stage) && d.nextActionDate && d.nextActionDate <= today)
  const count = overdue.length + dueToday.length + events.length + lateInvoices.length + dealActions.length

  return (
    <Popover open={ouvert} onOpenChange={setOuvert}>
      <PopoverTrigger asChild>
        <button type="button" className={ROUND} aria-label="Notifications">
          <Bell size={18} />
          <CountBadge count={count} color={overdue.length ? 'var(--red-deep)' : 'var(--accent)'} />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="apple-panneau">
        <p className="mb-2.5 flex min-h-8 items-center px-1 text-[15px] font-semibold text-[var(--text-primary)]">Notifications</p>
        {count ? (
          <ul className="apple-pile">
            {events.map(e => <Notification key={e.id} Icon={CalendarClock} titre={e.title} texte="Calendrier" quand={e.time || 'Aujourd’hui'} onClick={() => aller('calendrier')} />)}
            {overdue.map(t => <Notification key={t.id} Icon={AlertTriangle} titre={t.title} texte="Tâche en retard" quand={`depuis le ${jour(t.dueDate)}`} onClick={() => aller('revue')} />)}
            {dueToday.map(t => <Notification key={t.id} Icon={CheckSquare} titre={t.title} texte="Échéance de la tâche" quand="Aujourd’hui" onClick={() => aller('taches')} />)}
            {lateInvoices.map(i => <Notification key={i.id} Icon={Receipt} titre={`Facture ${i.number || i.invoiceNumber} impayée`} texte={`${eur(totals(i).ttc)} à relancer`} quand={`depuis le ${jour(i.dueDate)}`} onClick={() => aller('facturation')} />)}
            {dealActions.map(d => <Notification key={d.id} Icon={KanbanSquare} titre={d.nextAction || `Relancer ${d.name}`} texte={`Pipeline, ${d.name}`} quand={jour(d.nextActionDate)} onClick={() => aller('pipeline')} />)}
          </ul>
        ) : <Module className="py-6 text-center text-[13px] text-[var(--text-secondary)]">Aucune notification</Module>}
      </PopoverContent>
    </Popover>
  )
}

function fmtClock(s) {
  const h = Math.floor(s / 3600)
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0')
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

// Chrono toujours visible en haut à droite : lancer, mettre en pause, enregistrer, plein écran.
function PomodoroToggle({ pomodoro, dark }) {
  return (
    <button
      type="button"
      onClick={pomodoro.toggle}
      aria-pressed={pomodoro.enabled}
      aria-label="Mode Pomodoro"
      title={pomodoro.enabled ? `Pomodoro activé (${pomodoro.workMin} min) : cliquer pour désactiver` : 'Activer le mode Pomodoro'}
      className={dark ? 'flex h-8 w-8 items-center justify-center rounded-full text-sm hover:bg-white/15' : `${ROUND} text-base`}
      style={{ opacity: pomodoro.enabled ? 1 : 0.45, filter: pomodoro.enabled ? 'none' : 'grayscale(1)' }}
    >🍅</button>
  )
}

// Pause Pomodoro en cours : compte à rebours et « passer ».
function BreakChip({ pomodoro }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  const left = Math.max(0, Math.round((pomodoro.breakEndsAt - now) / 1000))
  return (
    <div className="flex h-11 items-center gap-2 rounded-full bg-[var(--green-bg)] pl-4 pr-1 text-[var(--green-deep)] shadow-[var(--shadow-card)]">
      <span className="text-sm">☕</span>
      <span className="font-mono text-sm font-semibold tabular-nums">{fmtClock(left)}</span>
      <span className="hidden text-xs md:inline">Pause</span>
      <button type="button" onClick={pomodoro.skipBreak} className="rounded-full px-3 py-1.5 text-xs font-medium hover:bg-[rgba(var(--ink),0.06)]">Passer</button>
    </div>
  )
}

export function TimerChip({ timer }) {
  const { state } = useStore()
  const elapsed = useTimerElapsed()
  const active = timer.running || timer.paused
  const pomo = timer.pomodoro
  if (!active && pomo?.breakEndsAt) return <BreakChip pomodoro={pomo} />
  if (!active) {
    return (
      <div className="flex items-center gap-1">
        <button type="button" onClick={timer.toggle} className={ROUND} aria-label="Lancer le chrono sur la prochaine action (T)" title="Lancer le chrono sur la prochaine action (T)">
          <Play size={17} />
        </button>
        {pomo && <PomodoroToggle pomodoro={pomo} />}
      </div>
    )
  }
  const project = state.projects.find(p => p.id === timer.project)
  const task = state.tasks.find(t => t.id === timer.task)
  const icon = 'flex h-8 w-8 items-center justify-center rounded-full hover:bg-white/15'
  return (
    <div className="flex h-11 items-center gap-1 rounded-full pl-3 pr-1 text-white shadow-[var(--shadow-card)]" style={{ background: 'var(--hero-dark)' }}>
      <span className={`h-2 w-2 rounded-full ${timer.running ? 'animate-pulse bg-[#4ade80]' : 'bg-white/50'}`} />
      <span className="ml-1 font-mono text-sm font-semibold tabular-nums" title={pomo?.enabled ? 'Temps restant de la séance' : undefined}>
        {pomo?.enabled ? `🍅 ${fmtClock(Math.max(0, pomo.workMin * 60 - elapsed))}` : fmtClock(elapsed)}
      </span>
      <span className="ml-1 hidden max-w-[140px] truncate text-xs text-white/70 md:inline" title={task?.title}>{task?.title || project?.name || 'Focus'}</span>
      <button type="button" onClick={timer.running ? timer.pause : timer.resume} className={icon} aria-label={timer.running ? 'Pause (T)' : 'Reprendre (T)'}>
        {timer.running ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
      </button>
      <button type="button" onClick={timer.finish} className={icon} aria-label="Arrêter et enregistrer la session">
        <Square size={13} fill="currentColor" />
      </button>
      {pomo && <PomodoroToggle pomodoro={pomo} dark />}
      <button type="button" onClick={timer.openFocus} className={`${icon} hidden sm:flex`} aria-label="Mode focus plein écran">
        <Maximize2 size={13} />
      </button>
    </div>
  )
}

export default function TopBar({ onOpenPalette, onNavigate, timer }) {
  const { user } = useAuth()
  const gmail = useGmail()
  const name = user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Moi'
  return (
    <header className="liquid-glass sticky top-3 z-40 mb-4 flex items-center gap-2 rounded-[26px] px-3 py-2.5 sm:gap-3 sm:px-4">
      <button
        type="button"
        onClick={onOpenPalette}
        aria-label="Rechercher"
        className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-full bg-[rgba(var(--ink),0.07)] px-3.5 text-left text-sm sm:gap-2.5 sm:px-4 text-[var(--text-tertiary)] transition-colors hover:text-[var(--text-secondary)] sm:max-w-md"
      >
        <Search size={17} className="shrink-0" />
        <span className="flex-1 truncate max-[380px]:hidden">Rechercher</span>
        <kbd className="hidden sm:inline">⌘K</kbd>
      </button>
      <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
        {timer && <TimerChip timer={timer} />}
        <span className="hidden sm:contents"><MailMenu onNavigate={onNavigate} /></span>
        <NotificationsMenu onNavigate={onNavigate} />
        <CentreControle className={ROUND} />
        <div className="ml-1 hidden items-center gap-3 lg:flex">
          <span className="flex h-11 w-11 items-center justify-center rounded-full text-sm font-bold text-white" style={{ background: 'var(--hero-gradient)' }}>{initials(name)}</span>
          <span className="leading-tight">
            <span className="block text-sm font-semibold text-[var(--text-primary)]">{name}</span>
            <span className="block text-xs text-[var(--text-tertiary)]">{user?.local ? 'Accès local' : user?.email || gmail.account}</span>
          </span>
        </div>
      </div>
    </header>
  )
}
