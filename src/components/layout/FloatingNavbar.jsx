import { useState } from 'react'
import { motion } from 'framer-motion'
import {
  Home, Inbox, Calendar, CalendarClock, CheckSquare, Timer,
  BookOpen, GraduationCap,
  Users, LayoutDashboard, ChevronDown, LogOut, HardDrive, Plug, Flame,
  Pencil, Trash2, Check, X, Plus, Menu, Building2, ClipboardCheck, MessageCircle, Repeat, Target, KanbanSquare, Receipt, Trophy, Mountain, Clapperboard, ShoppingBag,
  Bot } from 'lucide-react'
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors } from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy, arrayMove } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { needsHuman } from '@/lib/missions'
import { useStore } from '@/store/useStore'
import { useAuth } from '@/contexts/AuthContext'
import { useGame } from '@/hooks/useGame'
import { useWhatsApp } from '@/contexts/WhatsAppContext'
import { useCloudSync } from '@/contexts/CloudSyncContext'
import ProjectQuickAdd from '@/components/layout/ProjectQuickAdd'
import { toast, toastUndo } from '@/lib/toast'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'

export const SIDEBAR_WIDTH = 248
// Rail d'icônes (open space plein écran) : 60 px + marges.
export const RAIL_WIDTH = 84

// Navigation par moment d'usage : la journée d'abord, puis le pilotage de fond.
const NAV_GROUPS = [
  {
    label: "Aujourd'hui",
    items: [
      { id: 'journee',    label: 'Journée',     Icon: Home },
      { id: 'inbox',      label: 'Inbox',       Icon: Inbox,       badge: true },
      { id: 'messages',   label: 'Messages',    Icon: MessageCircle, waBadge: true },
      { id: 'agents',     label: 'Agents',      Icon: Bot,         agentBadge: true },
      { id: 'calendrier', label: 'Calendrier',  Icon: Calendar },
      { id: 'rendez-vous', label: 'Rendez-vous', Icon: CalendarClock },
      { id: 'sessions',   label: 'Sessions',    Icon: Timer,       timer: true },
      { id: 'habitudes',  label: 'Habitudes',   Icon: Repeat },
    ],
  },
  {
    label: 'Piloter',
    items: [
      { id: 'open-space', label: 'Open space',  Icon: Building2 },
      { id: 'ascension',  label: 'Ascension',   Icon: Mountain },
      { id: 'studio',     label: 'Studio Créatif', Icon: Clapperboard },
      { id: 'etsy',       label: 'Sourcing Etsy', Icon: ShoppingBag },
      { id: 'taches',     label: 'Tâches',      Icon: CheckSquare },
      { id: 'objectifs',  label: 'Objectifs',   Icon: Target },
      { id: 'pipeline',   label: 'Pipeline',    Icon: KanbanSquare },
      { id: 'facturation', label: 'Facturation', Icon: Receipt },
      { id: 'revue',      label: 'Revue hebdo', Icon: ClipboardCheck },
    ],
  },
]

const RESSOURCES = [
  { id: 'hub-ressources', label: 'Hub Ressources', Icon: BookOpen },
  { id: 'formation',      label: 'Formation',       Icon: GraduationCap },
]

const PROJECT_COLORS = ['#A8E6BD', '#8B7CFF', '#FFD66B', '#FFB088', '#A8D4F0', '#FFC1E0', '#98E2C6', '#FF9898']

function SortableProjectItem({ id, children }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id })
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1 }}
      {...attributes}
      {...listeners}
    >
      {children}
    </div>
  )
}

function SectionLabel({ children, className = '' }) {
  return (
    <p
      className={`px-3 pb-1.5 pt-4 text-[11px] font-medium uppercase tracking-[0.08em] ${className}`}
      style={{ color: 'var(--text-tertiary)' }}
    >
      {children}
    </p>
  )
}

// Carte vert foncé en bas de la barre latérale : niveau, XP et série en cours.
function LevelCard({ onOpen }) {
  const game = useGame()
  return (
    <button
      type="button"
      onClick={onOpen}
      className="relative mt-2 w-full overflow-hidden rounded-[20px] px-4 py-3 text-left text-white"
      style={{ background: 'var(--hero-gradient)' }}
    >
      <span className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full border-[14px] border-white/10" />
      <span className="flex items-center gap-1.5 text-[11px] font-medium text-white/70"><Flame size={12} /> {game.streak.current ? `${game.streak.current} jour${game.streak.current > 1 ? 's' : ''} d'affilée` : 'Lance ta série'}</span>
      <span className="mt-1 block text-lg font-semibold leading-tight">Niv. {game.level} · {game.title}</span>
      <span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-white/20">
        <span className="block h-full rounded-full bg-white" style={{ width: `${Math.round(game.progress * 100)}%` }} />
      </span>
      <span className="mt-1.5 flex justify-between text-[11px] text-white/70"><span>{game.current} / {game.need} XP</span><span>🪙 {game.coins.balance}</span></span>
    </button>
  )
}

// Navigation sélectionnée : barre verte à gauche, icône à la couleur d'accent.
function NavRow({ id, label, Icon, isActive, onClick, badgeCount = 0, timerActive = false }) {
  return (
    <Button
      type="button"
      variant="ghost"
      onClick={() => onClick(id)}
      aria-current={isActive ? 'page' : undefined}
      className="relative h-auto w-full justify-start gap-3 rounded-xl px-3 py-2 text-left transition-colors duration-100 hover:bg-[rgba(var(--ink),0.04)]"
    >
      {isActive && <span className="absolute -left-3 top-1/2 h-7 w-1.5 -translate-y-1/2 rounded-r-full bg-[var(--accent)]" />}
      <span className="relative flex h-5 w-5 flex-shrink-0 items-center justify-center">
        <Icon
          size={18}
          strokeWidth={isActive ? 2.2 : 1.7}
          style={{ color: isActive ? 'var(--accent)' : 'var(--text-tertiary)' }}
        />
        {badgeCount > 0 && (
          <span
            className="absolute -right-1.5 -top-1.5 flex h-3.5 min-w-[14px] items-center justify-center rounded-full px-0.5 text-[8px] font-bold"
            style={{ background: 'var(--brand-900)', color: '#fff' }}
          >
            {badgeCount > 9 ? '9+' : badgeCount}
          </span>
        )}
        {timerActive && (
          <span className="absolute -right-0.5 -top-0.5 h-2 w-2 animate-pulse rounded-full" style={{ background: 'var(--green-deep)' }} />
        )}
      </span>
      <span
        className="text-sm"
        style={{
          color: isActive ? 'var(--text-primary)' : 'var(--text-tertiary)',
          fontWeight: isActive ? 600 : 500,
        }}
      >
        {label}
      </span>
    </Button>
  )
}

// ─── Téléphone : barre d'onglets flottante en verre + bouton de capture ───────

const MOBILE_TABS = [
  { id: 'journee', label: 'Journée', Icon: Home },
  { id: 'taches',  label: 'Tâches',  Icon: CheckSquare },
  { id: 'inbox',   label: 'Inbox',   Icon: Inbox, badge: true },
]

function MobileNav({ activePage, setActivePage, timerRunning, inboxCount, menuBadge, onOpenMenu, onCapture }) {
  const inTabs = MOBILE_TABS.some(t => t.id === activePage)
  const tabs = [...MOBILE_TABS, { id: 'menu', label: 'Plus', Icon: Menu }]
  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex items-end justify-center gap-2.5 px-3 sm:hidden"
      style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}
    >
      <nav aria-label="Navigation" className="liquid-glass pointer-events-auto relative flex h-16 min-w-0 max-w-[340px] flex-1 items-stretch rounded-full p-1.5">
        {tabs.map(({ id, label, Icon, badge }) => {
          const isMenu = id === 'menu'
          const isActive = isMenu ? !inTabs : activePage === id
          const count = badge ? inboxCount : isMenu ? menuBadge : 0
          return (
            <button
              type="button" key={id} aria-current={isActive ? 'page' : undefined}
              onClick={() => (isMenu ? onOpenMenu() : setActivePage(id))}
              className="relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full transition-transform duration-150 active:scale-90"
              style={{ color: isActive ? 'var(--accent)' : 'var(--text-secondary)' }}
            >
              {isActive && (
                <motion.span layoutId="mobile-tab-pill" className="absolute inset-0 rounded-full" style={{ background: 'var(--glass-pill)' }}
                  transition={{ type: 'spring', stiffness: 460, damping: 36 }} />
              )}
              <span className="relative">
                <Icon size={21} strokeWidth={isActive ? 2.2 : 1.7} />
                {count > 0 && (
                  <span className="absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold text-white" style={{ background: 'var(--accent)' }}>
                    {count > 9 ? '9+' : count}
                  </span>
                )}
                {isMenu && timerRunning && !count && <span className="absolute -right-1 -top-0.5 h-2 w-2 animate-pulse rounded-full" style={{ background: 'var(--green-deep)' }} />}
              </span>
              <span className="relative text-[10px] font-semibold leading-none">{label}</span>
            </button>
          )
        })}
      </nav>
      <button
        type="button" onClick={onCapture} aria-label="Capturer une tâche ou une idée"
        className="liquid-glass pointer-events-auto relative flex h-16 w-16 shrink-0 items-center justify-center rounded-full text-white transition-transform duration-150 active:scale-90"
        style={{ background: 'var(--hero-gradient)' }}
      >
        <Plus size={26} strokeWidth={2.2} />
      </button>
    </div>
  )
}

// ─── Téléphone : toutes les pages dans une feuille qui monte du bas ───────────

// État de la synchro, visible sur téléphone (l'indicateur de la barre du haut y est masqué).
function MobileSyncStatus({ onClose }) {
  const { leaveLocalMode } = useAuth()
  const { status, lastSyncedAt, error, syncNow } = useCloudSync()
  if (status === 'local') {
    return (
      <div className="flex items-center gap-3 rounded-2xl px-4 py-3" style={{ background: 'var(--yellow-bg)', color: 'var(--yellow-deep)' }}>
        <p className="min-w-0 flex-1 text-xs font-medium leading-snug">Mode local : tes données restent sur cet appareil et ne sont pas synchronisées.</p>
        <button type="button" onClick={() => { onClose(); leaveLocalMode() }} className="shrink-0 rounded-full bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] active:scale-95">Se connecter</button>
      </div>
    )
  }
  const offline = status === 'offline'
  const text = offline ? `Synchro en attente : ${error || 'hors ligne'}. Tes modifs sont gardées ici.`
    : status === 'synced' ? `Synchronisé avec ton compte${lastSyncedAt ? ` à ${lastSyncedAt.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : ''}` : 'Synchronisation…'
  return (
    <button type="button" onClick={syncNow} className="flex w-full items-center gap-2 rounded-2xl px-4 py-3 text-left text-xs font-medium active:scale-[0.98]"
      style={{ background: offline ? 'var(--red-bg)' : 'rgba(var(--ink),0.05)', color: offline ? 'var(--red-deep)' : 'var(--text-secondary)' }}>
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: offline ? 'var(--red-deep)' : status === 'synced' ? 'var(--green-deep)' : 'var(--yellow-deep)' }} />
      <span className="min-w-0 flex-1">{text}</span>
    </button>
  )
}

function MobileMenuDrawer({ isOpen, onClose, activePage, setActivePage, projects, user, userInitials, onSignOut, badges }) {
  function handlePick(id) {
    setActivePage(id)
    onClose()
  }
  const inBar = new Set(MOBILE_TABS.map(t => t.id))
  const SECTIONS = [
    ...NAV_GROUPS.map(g => ({ label: g.label, items: g.items.filter(i => !inBar.has(i.id)) })),
    { label: 'Ressources & réglages', items: [...RESSOURCES,
      { id: 'trophees', label: 'Trophées', Icon: Trophy }, { id: 'integrations', label: 'Intégrations', Icon: Plug }, { id: 'donnees', label: 'Données', Icon: HardDrive }] },
  ]
  const label = 'mb-2 px-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-tertiary)]'

  return (
    <Sheet open={isOpen} onOpenChange={open => { if (!open) onClose() }}>
      <SheetContent hideClose side="bottom" className="max-h-[88dvh] rounded-t-[32px] border-0 p-0 sm:hidden">
        <SheetTitle className="sr-only">Menu principal</SheetTitle>
        <div className="sticky top-0 z-10 bg-[var(--bg-surface)] px-5 pb-3 pt-2.5">
          <span className="mx-auto mb-3 block h-1.5 w-10 rounded-full bg-[var(--border-strong)]" />
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: 'var(--hero-gradient)' }}>{userInitials}</span>
            <div className="min-w-0 flex-1">
              <p className="text-base font-semibold text-[var(--text-primary)]">Le Cockpit</p>
              <p className="truncate text-xs text-[var(--text-tertiary)]">{user?.local ? 'Accès local' : user?.email}</p>
            </div>
            <button type="button" onClick={onClose} aria-label="Fermer" className="flex h-9 w-9 items-center justify-center rounded-full bg-[rgba(var(--ink),0.07)] text-[var(--text-secondary)] active:scale-90"><X size={17} /></button>
          </div>
        </div>

        <div className="space-y-6 px-4 pt-2" style={{ paddingBottom: 'calc(24px + env(safe-area-inset-bottom))' }}>
          <MobileSyncStatus onClose={onClose} />
          <div>
            <p className={label}>Projets</p>
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
              {projects.map(p => {
                const isActive = activePage === `projet_${p.id}`
                return (
                  <button key={p.id} type="button" onClick={() => handlePick(`projet_${p.id}`)}
                    className="flex shrink-0 items-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium transition-transform active:scale-95"
                    style={{ background: isActive ? p.color + '33' : 'rgba(var(--ink),0.07)', color: 'var(--text-primary)' }}>
                    <span className="text-base leading-none">{p.emoji}</span>{p.name}
                  </button>
                )
              })}
              <button type="button" onClick={() => handlePick('ulycom_clients')}
                className="flex shrink-0 items-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium transition-transform active:scale-95"
                style={{ background: activePage === 'ulycom_clients' ? 'var(--bg-selection)' : 'rgba(var(--ink),0.07)', color: 'var(--text-primary)' }}>
                <Users size={15} /> Clients
              </button>
            </div>
          </div>

          {SECTIONS.map(section => (
            <div key={section.label}>
              <p className={label}>{section.label}</p>
              <div className="grid grid-cols-4 gap-x-1 gap-y-3">
                {section.items.map(item => {
                  const isActive = activePage === item.id
                  const count = item.waBadge ? badges.wa : item.agentBadge ? badges.agents : 0
                  return (
                    <button key={item.id} type="button" onClick={() => handlePick(item.id)} className="flex flex-col items-center gap-1.5 transition-transform active:scale-90">
                      <span className="relative flex h-14 w-14 items-center justify-center rounded-[18px]"
                        style={{ background: isActive ? 'var(--accent)' : 'rgba(var(--ink),0.07)', color: isActive ? '#fff' : 'var(--text-primary)' }}>
                        <item.Icon size={22} strokeWidth={1.8} />
                        {count > 0 && <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold text-white" style={{ background: 'var(--red-deep)' }}>{count > 9 ? '9+' : count}</span>}
                      </span>
                      <span className="w-full truncate text-center text-[11px] font-medium" style={{ color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)' }}>{item.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}

          <button type="button" onClick={onSignOut} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--bg-card-soft)] py-3.5 text-sm font-medium text-[var(--red-deep)] active:scale-[0.98]">
            <LogOut size={16} /> Déconnexion
          </button>
        </div>
      </SheetContent>
    </Sheet>
  )
}

// ─── Fixed full-height sidebar ────────────────────────────────────────────────

// Barre latérale repliée en rail d'icônes, pour les pages plein écran (open space).
function NavRail({ activePage, setActivePage, projects, inboxCount, waUnread, agentCount }) {
  const game = useGame()
  const Item = ({ id, label, Icon, emoji, badge }) => {
    const active = activePage === id
    return (
      <button
        type="button" title={label} aria-label={label} onClick={() => setActivePage(id)}
        className="relative flex h-10 w-10 items-center justify-center rounded-2xl transition-colors hover:bg-[rgba(var(--ink),0.06)]"
        style={{ background: active ? 'var(--bg-selection)' : undefined, color: active ? 'var(--accent)' : 'var(--text-tertiary)' }}
      >
        {emoji ? <span className="text-base leading-none">{emoji}</span> : <Icon size={18} strokeWidth={active ? 2.2 : 1.8} />}
        {badge > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold text-white" style={{ background: 'var(--brand-900)' }}>{badge > 9 ? '9+' : badge}</span>}
      </button>
    )
  }
  return (
    <aside className="fixed bottom-3 left-3 top-3 z-50 hidden w-[60px] flex-col items-center gap-1 rounded-[26px] bg-[var(--bg-sidebar)] py-4 sm:flex">
      <button type="button" onClick={() => setActivePage('journee')} title="Journée" className="mb-3 flex h-9 w-9 items-center justify-center rounded-full" style={{ border: '3px solid var(--accent)' }}>
        <span className="h-3.5 w-3.5 rounded-full" style={{ background: 'var(--accent)' }} />
      </button>
      <div className="flex min-h-0 flex-1 flex-col items-center gap-1 overflow-y-auto" style={{ scrollbarWidth: 'none' }}>
        {NAV_GROUPS.flatMap(g => g.items).map(it => (
          <Item key={it.id} {...it} badge={it.badge ? inboxCount : it.waBadge ? waUnread : it.agentBadge ? agentCount : 0} />
        ))}
        <span className="my-2 h-px w-6 bg-[var(--border-medium)]" />
        {projects.map(p => <Item key={p.id} id={`projet_${p.id}`} label={p.name} emoji={p.emoji} />)}
      </div>
      <button type="button" onClick={() => setActivePage('trophees')} title={`Niveau ${game.level} · ${game.title}`} className="mt-2 flex h-11 w-11 flex-col items-center justify-center rounded-2xl text-white" style={{ background: 'var(--hero-gradient)' }}>
        <span className="text-[8px] font-semibold uppercase leading-none opacity-80">Niv.</span>
        <span className="text-sm font-bold leading-tight">{game.level}</span>
      </button>
    </aside>
  )
}

export default function FloatingNavbar({ activePage, setActivePage, timerRunning, compact = false, onCapture }) {
  const { state, dispatch } = useStore()
  const { user, signOut } = useAuth()
  const [addingProject, setAddingProject] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const inboxCount = state.inbox.length
  const agentCount = needsHuman(state.agentMissions).length
  const wa = useWhatsApp()

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }))

  function handleProjectDragEnd({ active, over }) {
    if (!over || active.id === over.id) return
    const oldIdx = state.projects.findIndex(p => p.id === active.id)
    const newIdx = state.projects.findIndex(p => p.id === over.id)
    if (oldIdx < 0 || newIdx < 0) return
    dispatch({ type: 'REORDER_PROJECTS', payload: arrayMove(state.projects, oldIdx, newIdx) })
  }

  const [editingId, setEditingId] = useState(null)
  const [editName, setEditName] = useState('')
  const [editEmoji, setEditEmoji] = useState('')
  const [newName, setNewName] = useState('')
  const [newEmoji, setNewEmoji] = useState('📁')

  function startEdit(p) {
    setEditingId(p.id)
    setEditName(p.name)
    setEditEmoji(p.emoji)
  }

  function saveEdit(id) {
    if (!editName.trim()) return
    dispatch({ type: 'UPDATE_PROJECT', payload: { id, name: editName.trim(), emoji: editEmoji.trim() || '📁' } })
    setEditingId(null)
  }

  function handleDeleteProject(id) {
    const project = state.projects.find(p => p.id === id)
    const tasks = state.tasks.filter(t => t.projectId === id)
    const sessions = state.sessions.filter(s => s.projectId === id)
    dispatch({ type: 'DELETE_PROJECT', payload: id })
    if (activePage === `projet_${id}` || activePage === 'ulycom_clients') setActivePage('journee')
    toastUndo('Projet supprimé', () =>
      dispatch({ type: 'RESTORE_ITEMS', payload: { projects: [project], tasks, sessions } })
    )
  }

  function handleAddProject() {
    if (!newName.trim()) return
    const color = PROJECT_COLORS[state.projects.length % PROJECT_COLORS.length]
    dispatch({ type: 'ADD_PROJECT', payload: { name: newName.trim(), emoji: newEmoji.trim() || '📁', color } })
    toast.success('Projet créé')
    setNewName('')
    setNewEmoji('📁')
    setAddingProject(false)
  }

  const userInitials = (user?.user_metadata?.full_name || user?.email || '?')
    .split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()

  const ulycomExpanded = activePage === 'projet_p1' || activePage === 'ulycom_clients'

  return (
    <>
      {compact && <NavRail activePage={activePage} setActivePage={setActivePage} projects={state.projects} inboxCount={inboxCount} waUnread={wa.unread} agentCount={agentCount} />}

      {/* Desktop fixed sidebar */}
      <aside
        className={`fixed left-3 top-3 z-50 hidden flex-col overflow-hidden rounded-[26px] ${compact ? '' : 'sm:flex'}`}
        style={{
          width: SIDEBAR_WIDTH - 24,
          height: 'calc(100dvh - 24px)',
          background: 'var(--bg-sidebar)',
        }}
      >
        {/* Brand */}
        <div className="flex h-20 flex-shrink-0 items-center gap-2.5 px-6">
          <span className="flex h-9 w-9 items-center justify-center rounded-full" style={{ border: '3px solid var(--accent)' }}>
            <span className="h-3.5 w-3.5 rounded-full" style={{ background: 'var(--accent)' }} />
          </span>
          <span className="text-[19px] font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Cockpit
          </span>
        </div>

        {/* Scrollable nav */}
        <div className="flex-1 overflow-y-auto px-3 pb-4" style={{ scrollbarWidth: 'thin' }}>
          {NAV_GROUPS.map(group => (
            <div key={group.label}>
              <SectionLabel>{group.label}</SectionLabel>
              <div className="flex flex-col gap-0.5">
                {group.items.map(({ id, label, Icon, badge, waBadge, agentBadge, timer }) => (
                  <NavRow
                    key={id}
                    id={id}
                    label={label}
                    Icon={Icon}
                    isActive={activePage === id}
                    onClick={setActivePage}
                    badgeCount={badge ? inboxCount : waBadge ? wa.unread : agentBadge ? agentCount : 0}
                    timerActive={timer && timerRunning}
                  />
                ))}
              </div>
            </div>
          ))}

          {/* Projets header */}
          <div className="flex items-center justify-between px-3 pb-1 pt-4">
            <span className="text-[10px] font-semibold uppercase tracking-[0.09em]" style={{ color: 'var(--text-tertiary)' }}>
              Projets
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => { setAddingProject(true); setNewName(''); setNewEmoji('📁') }}
              className="h-5 w-5 rounded-md p-0 text-[var(--text-tertiary)] transition-colors hover:bg-[rgba(var(--ink),0.08)]"
              style={{ color: 'var(--text-tertiary)' }}
              title="Ajouter un projet"
            >
              <Plus size={13} />
            </Button>
          </div>

          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleProjectDragEnd}>
            <SortableContext items={state.projects.map(p => p.id)} strategy={verticalListSortingStrategy}>
              <div className="flex flex-col gap-0.5">
                {state.projects.map(p => {
                  const isActive = activePage === `projet_${p.id}`
                  const isUlycom = p.id === 'p1'
                  const showSub = isUlycom && ulycomExpanded
                  const isEditing = editingId === p.id
                  const rowActive = isActive || (isUlycom && activePage === 'ulycom_clients')

                  return (
                    <SortableProjectItem key={p.id} id={p.id}>
                      <div>
                        {isEditing ? (
                          <div className="flex items-center gap-1.5 rounded-xl px-2 py-1.5" style={{ background: 'var(--bg-card-soft)', border: '1px solid var(--border-soft)' }}>
                            <Input
                              value={editEmoji}
                              onChange={e => setEditEmoji(e.target.value)}
                              className="h-7 w-7 rounded-lg bg-transparent p-0 text-center text-base shadow-none focus:bg-transparent focus:ring-0"
                              maxLength={2}
                            />
                            <Input
                              autoFocus
                              value={editName}
                              onChange={e => setEditName(e.target.value)}
                              onKeyDown={e => {
                                if (e.key === 'Enter') saveEdit(p.id)
                                if (e.key === 'Escape') setEditingId(null)
                              }}
                              placeholder="Nom..."
                              className="h-7 min-w-0 flex-1 rounded-lg bg-transparent px-2 text-sm shadow-none focus:bg-transparent focus:ring-0"
                              style={{ color: 'var(--text-primary)' }}
                            />
                            <Button type="button" variant="ghost" size="icon-sm" onClick={() => saveEdit(p.id)} className="h-6 w-6 p-0 text-[var(--green-deep)]"><Check size={13} /></Button>
                            <Button type="button" variant="ghost" size="icon-sm" onClick={() => setEditingId(null)} className="h-6 w-6 p-0 text-[var(--text-tertiary)]"><X size={13} /></Button>
                          </div>
                        ) : (
                          <div className="group relative">
                            <Button
                              type="button"
                              variant="ghost"
                              onClick={() => setActivePage(`projet_${p.id}`)}
                              className="h-auto w-full justify-start gap-3 rounded-xl px-3 py-2 text-left transition-colors duration-100 hover:bg-[rgba(var(--ink),0.05)]"
                              style={{ background: rowActive ? 'var(--bg-selection)' : undefined }}
                            >
                              <span className="flex h-5 w-5 flex-shrink-0 items-center justify-center text-[15px] leading-none">{p.emoji}</span>
                              <span className="flex min-w-0 flex-1 items-center gap-1">
                                <span
                                  className="truncate text-sm"
                                  style={{ color: rowActive ? 'var(--text-selection)' : 'var(--text-secondary)', fontWeight: rowActive ? 600 : 500 }}
                                >
                                  {p.name}
                                </span>
                                <span className="ml-auto flex-shrink-0 text-[9px]" style={{ color: rowActive ? 'var(--text-selection)' : 'var(--text-tertiary)' }}>T{p.tier}</span>
                                {isUlycom && (
                                  <ChevronDown size={12} style={{ color: rowActive ? 'var(--text-selection)' : 'var(--text-tertiary)', flexShrink: 0, transform: ulycomExpanded ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
                                )}
                              </span>
                            </Button>

                            {/* Edit / delete on hover */}
                            <div className="pointer-events-none absolute right-1.5 top-1/2 flex -translate-y-1/2 items-center gap-0.5 opacity-0 transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 has-[[data-state=open]]:pointer-events-auto has-[[data-state=open]]:opacity-100">
                              <ProjectQuickAdd
                                project={p}
                                triggerClassName="h-6 w-6 rounded-md p-1"
                                triggerStyle={{ color: 'var(--on-accent)', background: 'var(--accent)' }}
                              />
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                onClick={e => { e.stopPropagation(); startEdit(p) }}
                                className="h-6 w-6 rounded-md p-1"
                                style={{ color: rowActive ? 'var(--text-selection)' : 'var(--text-tertiary)', background: rowActive ? 'rgba(var(--ink),0.15)' : 'var(--bg-card-soft)' }}
                                title="Renommer"
                              >
                                <Pencil size={10} />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                onClick={e => { e.stopPropagation(); handleDeleteProject(p.id) }}
                                className="h-6 w-6 rounded-md p-1"
                                style={{ color: 'var(--red-deep)', background: 'var(--red-bg)' }}
                                title="Supprimer"
                              >
                                <Trash2 size={10} />
                              </Button>
                            </div>
                          </div>
                        )}

                        {/* Ulycom sub-nav */}
                        {showSub && !isEditing && (
                          <div className="ml-8 mt-0.5 flex flex-col gap-0.5">
                            {[
                              { id: 'projet_p1', label: 'Dashboard', Icon: LayoutDashboard },
                              { id: 'ulycom_clients', label: 'Clients', Icon: Users },
                            ].map(sub => (
                              <Button
                                type="button"
                                variant="ghost"
                                key={sub.id}
                                onClick={() => setActivePage(sub.id)}
                                className="h-auto justify-start gap-2 rounded-lg px-2.5 py-1.5 text-xs transition-colors hover:bg-[rgba(var(--ink),0.05)]"
                                style={{
                                  color: activePage === sub.id ? 'var(--violet-deep)' : 'var(--text-tertiary)',
                                  background: activePage === sub.id ? 'var(--violet-bg)' : 'transparent',
                                  fontWeight: activePage === sub.id ? 600 : 500,
                                }}
                              >
                                <sub.Icon size={12} /> {sub.label}
                              </Button>
                            ))}
                          </div>
                        )}
                      </div>
                    </SortableProjectItem>
                  )
                })}
              </div>
            </SortableContext>
          </DndContext>

          {/* Add project form */}
          {addingProject && (
            <div className="mt-1 flex items-center gap-1.5 rounded-xl px-2 py-1.5" style={{ background: 'var(--bg-card-soft)', border: '1px solid var(--border-soft)' }}>
              <Input
                value={newEmoji}
                onChange={e => setNewEmoji(e.target.value)}
                className="h-7 w-7 rounded-lg bg-transparent p-0 text-center text-base shadow-none focus:bg-transparent focus:ring-0"
                maxLength={2}
              />
              <Input
                autoFocus
                value={newName}
                onChange={e => setNewName(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') handleAddProject()
                  if (e.key === 'Escape') setAddingProject(false)
                }}
                placeholder="Nom du projet..."
                className="h-7 min-w-0 flex-1 rounded-lg bg-transparent px-2 text-sm shadow-none focus:bg-transparent focus:ring-0"
                style={{ color: 'var(--text-primary)' }}
              />
              <Button type="button" variant="ghost" size="icon-sm" onClick={handleAddProject} className="h-6 w-6 p-0 text-[var(--green-deep)]"><Check size={13} /></Button>
              <Button type="button" variant="ghost" size="icon-sm" onClick={() => setAddingProject(false)} className="h-6 w-6 p-0 text-[var(--text-tertiary)]"><X size={13} /></Button>
            </div>
          )}

          <SectionLabel>Ressources</SectionLabel>
          <div className="flex flex-col gap-0.5">
            {RESSOURCES.map(({ id, label, Icon }) => (
              <NavRow key={id} id={id} label={label} Icon={Icon} isActive={activePage === id} onClick={setActivePage} />
            ))}
          </div>
          <SectionLabel>Général</SectionLabel>
          <div className="flex flex-col gap-0.5">
            <NavRow id="trophees" label="Trophées" Icon={Trophy} isActive={activePage === 'trophees'} onClick={setActivePage} />
            <NavRow id="integrations" label="Intégrations" Icon={Plug} isActive={activePage === 'integrations'} onClick={setActivePage} />
            <NavRow id="donnees" label="Données" Icon={HardDrive} isActive={['donnees', 'import', 'migrate'].includes(activePage)} onClick={setActivePage} />
            <NavRow id="logout" label="Déconnexion" Icon={LogOut} isActive={false} onClick={signOut} />
          </div>
        </div>

        {/* Bas : carte de progression (XP), toujours visible */}
        <div className="flex-shrink-0 px-3 pb-3">
          <LevelCard onOpen={() => setActivePage('trophees')} />
        </div>
      </aside>

      {/* Mobile */}
      <MobileNav
        activePage={activePage}
        setActivePage={setActivePage}
        timerRunning={timerRunning}
        inboxCount={inboxCount}
        menuBadge={agentCount + (wa?.unread || 0)}
        onOpenMenu={() => setMobileMenuOpen(true)}
        onCapture={onCapture}
      />
      <MobileMenuDrawer
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        activePage={activePage}
        setActivePage={setActivePage}
        projects={state.projects}
        user={user}
        userInitials={userInitials}
        onSignOut={() => { signOut(); setMobileMenuOpen(false) }}
        badges={{ wa: wa?.unread || 0, agents: agentCount }}
      />
    </>
  )
}
