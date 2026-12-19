import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import {
  Home, Inbox, Calendar, CalendarClock, CheckSquare, Timer,
  BookOpen, GraduationCap,
  Users, LayoutDashboard, ChevronDown, LogOut, HardDrive, Plug, Flame,
  Pencil, Trash2, Check, X, Plus, Menu, Building2, ClipboardCheck, MessageCircle, Repeat, Target, KanbanSquare, Receipt, Trophy, Mountain, Clapperboard, ShoppingBag,
  Bot, ChevronLeft, Search, FolderPlus, Mic, Sparkles } from 'lucide-react'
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
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'

// Sidebar V11 : panneau de 276 px dépliée, rail de 64 px pliée (+ marges de 12 px).
const PANEL_W = 276
const RAIL_W = 64
const STRIP_W = 52
export const SIDEBAR_WIDTH = PANEL_W + 24
export const RAIL_WIDTH = RAIL_W + 24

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
      style={{ background: offline ? 'var(--red-bg)' : 'rgba(255,255,255,0.09)', boxShadow: offline ? undefined : 'var(--sb-highlight)', color: offline ? 'var(--red-deep)' : 'var(--sb-text-muted)' }}>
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
  const label = 'mb-2 px-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--sb-text-faint)]'

  return (
    <Sheet open={isOpen} onOpenChange={open => { if (!open) onClose() }}>
      <SheetContent hideClose side="bottom" className="sb11-sheet max-h-[88dvh] rounded-t-[32px] border-0 p-0 sm:hidden">
        <SheetTitle className="sr-only">Menu principal</SheetTitle>
        <div className="sb11-sheet-head sticky top-0 z-10 px-5 pb-3 pt-2.5">
          <span className="mx-auto mb-3 block h-1.5 w-10 rounded-full bg-white/35" />
          <div className="flex items-center gap-3">
            <span className="sb11-avatar">{userInitials}</span>
            <div className="min-w-0 flex-1">
              <p className="text-base font-semibold text-[var(--sb-text)]">Le Cockpit</p>
              <p className="truncate text-xs text-[var(--sb-text-muted)]">{user?.local ? 'Accès local' : user?.email}</p>
            </div>
            <button type="button" onClick={onClose} aria-label="Fermer" className="sb11-round h-9 w-9 active:scale-90"><X size={17} /></button>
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
                    data-active={isActive || undefined} className="sb11-chip transition-transform active:scale-95">
                    <span className="text-base leading-none">{p.emoji}</span>{p.name}
                  </button>
                )
              })}
              <button type="button" onClick={() => handlePick('ulycom_clients')}
                data-active={activePage === 'ulycom_clients' || undefined} className="sb11-chip transition-transform active:scale-95">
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
                      <span className="sb11-tile" data-active={isActive || undefined}>
                        <item.Icon size={22} strokeWidth={1.8} />
                        {count > 0 && <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold" style={{ background: 'var(--sb-badge)', color: 'var(--sb-badge-ink)' }}>{count > 9 ? '9+' : count}</span>}
                      </span>
                      <span className="w-full truncate text-center text-[11px] font-medium" style={{ color: isActive ? 'var(--sb-text)' : 'var(--sb-text-muted)', fontWeight: isActive ? 600 : 500 }}>{item.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}

          <button type="button" onClick={onSignOut} className="flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-medium text-[#ffc2d1] active:scale-[0.98]" style={{ background: 'var(--sb-glass)', boxShadow: 'var(--sb-highlight)' }}>
            <LogOut size={16} /> Déconnexion
          </button>
        </div>
      </SheetContent>
    </Sheet>
  )
}

// ─── Sidebar V11 : panneau bleu qui se plie en rail d'icônes ──────────────

const TAB_SPRING = { type: 'spring', stiffness: 420, damping: 38, mass: 0.9 }

// Ligne de navigation : pilule de verre ; l'élément actif porte l'onglet blanc
// qui glisse d'une ligne à l'autre et se raccorde au panneau clair de droite.
function SbRow({ label, Icon, emoji, active, collapsed, onClick, badge = 0, live = false, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={collapsed ? label : undefined}
      aria-label={collapsed ? label : undefined}
      aria-current={active ? 'page' : undefined}
      data-active={active || undefined}
      className="sb11-row"
    >
      {active && (
        <motion.span
          layoutId="sb11-tab"
          className="sb11-tab"
          transition={TAB_SPRING}
          style={{ borderRadius: collapsed ? 20 : '20px 0 0 20px' }}
        />
      )}
      <span className="sb11-ico">
        {emoji ? <span className="text-[15px] leading-none">{emoji}</span> : <Icon size={18} strokeWidth={active ? 2.2 : 1.8} />}
        {badge > 0 && <span className="sb11-dot" />}
        {live && <span className="sb11-live" />}
      </span>
      <span className="sb11-label">{label}</span>
      {badge > 0 && <span className="sb11-badge sb11-fade">{badge > 9 ? '9+' : badge}</span>}
      {children}
    </button>
  )
}

function SbSection({ children, action }) {
  return (
    <div className="sb11-section">
      <span className="sb11-fade">{children}</span>
      {action}
    </div>
  )
}

// Anneau de progression XP (arc doré), comme la carte « Go Pro » de la V11.
function XpRing({ progress, level }) {
  const r = 16, c = 2 * Math.PI * r
  return (
    <span className="relative flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full" style={{ background: 'rgba(255,255,255,0.08)', boxShadow: 'var(--sb-highlight)' }}>
      <svg width="40" height="40" viewBox="0 0 40 40" className="absolute inset-0 -rotate-90">
        <circle cx="20" cy="20" r={r} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="3" />
        <circle cx="20" cy="20" r={r} fill="none" stroke="url(#sb11-gold)" strokeWidth="3" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, Math.max(0.04, progress)))} style={{ transition: 'stroke-dashoffset 700ms var(--sb-ease)' }} />
        <defs>
          <linearGradient id="sb11-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffe6a0" /><stop offset="1" stopColor="#f5a83c" /></linearGradient>
        </defs>
      </svg>
      <span className="relative text-[11px] font-bold leading-none" style={{ color: '#ffe6a0' }}>{level}</span>
    </span>
  )
}

function SidebarV11({
  activePage, go, collapsed, onToggle, timerRunning, onCapture, onOpenPalette,
  inboxCount, waUnread, agentCount, user, userInitials, signOut,
  projects, sensors, onProjectDragEnd,
  editingId, editName, setEditName, editEmoji, setEditEmoji, startEdit, saveEdit, cancelEdit, onDeleteProject,
  addingProject, openAddProject, closeAddProject, newName, setNewName, newEmoji, setNewEmoji, onAddProject,
}) {
  const game = useGame()
  const { status } = useCloudSync()
  const ulycomExpanded = activePage === 'projet_p1' || activePage === 'ulycom_clients'
  const badgeOf = it => (it.badge ? inboxCount : it.waBadge ? waUnread : it.agentBadge ? agentCount : 0)
  const displayName = user?.user_metadata?.full_name || (user?.local ? 'Accès local' : (user?.email || '').split('@')[0])
  const statusColor = status === 'synced' ? '#5ee39a' : status === 'offline' ? '#ff6b7d' : status === 'local' ? 'rgba(255,255,255,0.55)' : '#ffd166'

  return (
    <aside
      aria-label="Navigation principale"
      data-collapsed={collapsed || undefined}
      className="sb11 fixed left-3 top-3 z-50 hidden sm:block"
      style={{ width: collapsed ? RAIL_W : PANEL_W, height: 'calc(100dvh - 24px)' }}
    >
      {/* Panneau clair : actions rapides */}
      <div className="sb11-strip" aria-hidden={collapsed || undefined}>
        <button type="button" className="sb11-act sb11-act--primary" onClick={onCapture} title="Capturer une tâche ou une idée" tabIndex={collapsed ? -1 : 0}>
          <Plus size={19} strokeWidth={2.2} />
        </button>
        <span className="sb11-strip-sep" />
        <button type="button" className="sb11-act" onClick={openAddProject} title="Nouveau projet" tabIndex={collapsed ? -1 : 0}><FolderPlus size={17} /></button>
        <button type="button" className="sb11-act" onClick={() => window.dispatchEvent(new Event('cockpit:voice-toggle'))} title="Dictée vocale (V)" tabIndex={collapsed ? -1 : 0}><Mic size={17} /></button>
        <button type="button" className="sb11-act" onClick={() => window.dispatchEvent(new Event('cockpit:open-wrapped'))} title="Bilan de la semaine" tabIndex={collapsed ? -1 : 0}><Sparkles size={17} /></button>
        <button type="button" className="sb11-act mt-auto" onClick={() => go('sessions')} title="Sessions" tabIndex={collapsed ? -1 : 0}>
          <Timer size={17} />
          {timerRunning && <span className="absolute right-1.5 top-1.5 h-2 w-2 animate-pulse rounded-full" style={{ background: 'var(--green-deep)' }} />}
        </button>
      </div>

      <div className="sb11-col" style={{ width: collapsed ? RAIL_W : PANEL_W - STRIP_W - 6 }}>
        {/* En-tête */}
        <div className="sb11-head">
          <button type="button" className="sb11-orb" onClick={collapsed ? onToggle : () => go('journee')} title={collapsed ? 'Déplier la barre' : 'Journée'}>
            <span className="flex h-[18px] w-[18px] items-center justify-center rounded-full" style={{ border: '2.5px solid #fff' }}>
              <span className="h-1.5 w-1.5 rounded-full bg-white" />
            </span>
          </button>
          <div className="sb11-fade min-w-0 flex-1 leading-tight">
            <p className="truncate text-[15px] font-semibold tracking-tight">Cockpit</p>
            <p className="truncate text-[11.5px]" style={{ color: 'var(--sb-text-muted)' }}>OS personnel</p>
          </div>
          <button type="button" className="sb11-round sb11-fade" onClick={onToggle} title="Plier la barre" aria-label="Plier la barre" tabIndex={collapsed ? -1 : 0}>
            <ChevronLeft size={15} />
          </button>
        </div>

        <button type="button" className="sb11-search" onClick={onOpenPalette} title={collapsed ? 'Rechercher (⌘K)' : undefined} aria-label="Rechercher">
          <Search size={17} className="flex-shrink-0" />
          <span className="sb11-fade">Rechercher…</span>
          <kbd className="sb11-kbd sb11-fade">⌘K</kbd>
        </button>

        {/* Navigation */}
        <nav className="sb11-scroll">
          {NAV_GROUPS.map(group => (
            <div key={group.label}>
              <SbSection>{group.label}</SbSection>
              <div className="sb11-list">
                {group.items.map(it => (
                  <SbRow key={it.id} label={it.label} Icon={it.Icon} collapsed={collapsed}
                    active={activePage === it.id} onClick={() => go(it.id)}
                    badge={badgeOf(it)} live={it.timer && timerRunning} />
                ))}
              </div>
            </div>
          ))}

          <SbSection action={
            <button type="button" className="sb11-mini sb11-fade" onClick={openAddProject} title="Ajouter un projet" tabIndex={collapsed ? -1 : 0}><Plus size={13} /></button>
          }>Projets</SbSection>

          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onProjectDragEnd}>
            <SortableContext items={projects.map(p => p.id)} strategy={verticalListSortingStrategy}>
              <div className="sb11-list">
                {projects.map(p => {
                  const isUlycom = p.id === 'p1'
                  const rowActive = activePage === `projet_${p.id}` || (isUlycom && activePage === 'ulycom_clients')
                  const isEditing = editingId === p.id && !collapsed
                  return (
                    <SortableProjectItem key={p.id} id={p.id}>
                      {isEditing ? (
                        <div className="sb11-edit">
                          <Input value={editEmoji} onChange={e => setEditEmoji(e.target.value)} maxLength={2}
                            className="h-7 w-7 rounded-lg border-0 p-0 text-center text-base shadow-none focus:ring-0" />
                          <Input autoFocus value={editName} onChange={e => setEditName(e.target.value)} placeholder="Nom…"
                            onKeyDown={e => { if (e.key === 'Enter') saveEdit(p.id); if (e.key === 'Escape') cancelEdit() }}
                            className="h-7 min-w-0 flex-1 rounded-lg border-0 px-1.5 text-sm shadow-none focus:ring-0" />
                          <button type="button" className="sb11-mini" onClick={() => saveEdit(p.id)} title="Enregistrer"><Check size={13} /></button>
                          <button type="button" className="sb11-mini" onClick={cancelEdit} title="Annuler"><X size={13} /></button>
                        </div>
                      ) : (
                        <div className="sb11-rowwrap relative">
                          <SbRow label={p.name} emoji={p.emoji} collapsed={collapsed} active={rowActive}
                            onClick={() => go(`projet_${p.id}`)}>
                            <span className="sb11-fade sb11-tier relative z-[1] flex-shrink-0 text-[9.5px] font-semibold">T{p.tier}</span>
                            {isUlycom && (
                              <ChevronDown size={13} className="sb11-fade sb11-tier relative z-[1] flex-shrink-0"
                                style={{ transform: ulycomExpanded ? 'rotate(180deg)' : 'none', transition: 'transform 300ms var(--sb-ease)' }} />
                            )}
                          </SbRow>
                          <div className="sb11-tools">
                            <ProjectQuickAdd project={p} triggerClassName="h-[22px] w-[22px] rounded-lg p-1"
                              triggerStyle={{ color: '#fff', background: 'var(--sb-primary)' }} />
                            <button type="button" className="sb11-tool" onClick={e => { e.stopPropagation(); startEdit(p) }} title="Renommer"><Pencil size={10} /></button>
                            <button type="button" className="sb11-tool" onClick={e => { e.stopPropagation(); onDeleteProject(p.id) }} title="Supprimer" data-danger><Trash2 size={10} /></button>
                          </div>
                        </div>
                      )}
                      {isUlycom && ulycomExpanded && !isEditing && (
                        <div className="sb11-sub">
                          {[
                            { id: 'projet_p1', label: 'Dashboard', Icon: LayoutDashboard },
                            { id: 'ulycom_clients', label: 'Clients', Icon: Users },
                          ].map(sub => (
                            <button type="button" key={sub.id} className="sb11-subrow" data-active={activePage === sub.id || undefined}
                              aria-current={activePage === sub.id ? 'page' : undefined} onClick={() => go(sub.id)}>
                              <sub.Icon size={13} /> {sub.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </SortableProjectItem>
                  )
                })}
              </div>
            </SortableContext>
          </DndContext>

          {addingProject && !collapsed && (
            <div className="sb11-edit mt-1.5">
              <Input value={newEmoji} onChange={e => setNewEmoji(e.target.value)} maxLength={2}
                className="h-7 w-7 rounded-lg border-0 p-0 text-center text-base shadow-none focus:ring-0" />
              <Input autoFocus value={newName} onChange={e => setNewName(e.target.value)} placeholder="Nom du projet…"
                onKeyDown={e => { if (e.key === 'Enter') onAddProject(); if (e.key === 'Escape') closeAddProject() }}
                className="h-7 min-w-0 flex-1 rounded-lg border-0 px-1.5 text-sm shadow-none focus:ring-0" />
              <button type="button" className="sb11-mini" onClick={onAddProject} title="Créer"><Check size={13} /></button>
              <button type="button" className="sb11-mini" onClick={closeAddProject} title="Annuler"><X size={13} /></button>
            </div>
          )}

          <SbSection>Ressources</SbSection>
          <div className="sb11-list">
            {RESSOURCES.map(({ id, label, Icon }) => (
              <SbRow key={id} label={label} Icon={Icon} collapsed={collapsed} active={activePage === id} onClick={() => go(id)} />
            ))}
          </div>
          <SbSection>Général</SbSection>
          <div className="sb11-list">
            <SbRow label="Trophées" Icon={Trophy} collapsed={collapsed} active={activePage === 'trophees'} onClick={() => go('trophees')} />
            <SbRow label="Intégrations" Icon={Plug} collapsed={collapsed} active={activePage === 'integrations'} onClick={() => go('integrations')} />
            <SbRow label="Données" Icon={HardDrive} collapsed={collapsed} active={['donnees', 'import', 'migrate'].includes(activePage)} onClick={() => go('donnees')} />
            <SbRow label="Déconnexion" Icon={LogOut} collapsed={collapsed} active={false} onClick={signOut} />
          </div>
        </nav>

        {/* Bas : niveau (anneau XP) puis profil */}
        <div className="sb11-foot">
          <button type="button" className="sb11-card" onClick={() => go('trophees')} title={`Niveau ${game.level} · ${game.title}`}>
            <XpRing progress={game.progress} level={game.level} />
            <span className="sb11-fade min-w-0 flex-1 leading-tight">
              <span className="flex items-center gap-1 truncate text-[13px] font-semibold">
                {game.title}
                {game.streak.current > 0 && <span className="flex items-center text-[11px] font-semibold" style={{ color: '#ffd38a' }}><Flame size={11} />{game.streak.current}</span>}
              </span>
              <span className="block truncate text-[11px]" style={{ color: 'var(--sb-text-muted)' }}>{game.current} / {game.need} XP</span>
            </span>
            <span className="sb11-gold sb11-fade">🪙 {game.coins.balance}</span>
          </button>
          <div className="sb11-user" title={collapsed ? displayName : undefined}>
            <span className="sb11-avatar">
              {userInitials}
              <span className="sb11-status" style={{ background: statusColor }} />
            </span>
            <span className="sb11-fade min-w-0 flex-1 leading-tight">
              <span className="block truncate text-[13px] font-semibold">{displayName}</span>
              <span className="block truncate text-[11px]" style={{ color: 'var(--sb-text-muted)' }}>{user?.local ? 'Données sur ce navigateur' : user?.email}</span>
            </span>
          </div>
        </div>
      </div>
    </aside>
  )
}

export default function FloatingNavbar({ activePage, setActivePage, timerRunning, compact = false, collapsed = false, onToggleCollapse, onCapture, onOpenPalette }) {
  const { state, dispatch } = useStore()
  const { user, signOut } = useAuth()
  const [addingProject, setAddingProject] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  // Pages plein écran (open space) : la barre reste pliée, on la déplie par-dessus la scène.
  const [peek, setPeek] = useState(false)
  const inboxCount = state.inbox.length
  const agentCount = needsHuman(state.agentMissions).length
  const wa = useWhatsApp()

  const isCollapsed = compact ? !peek : collapsed
  useEffect(() => {
    if (!peek) return
    const onKey = e => { if (e.key === 'Escape') setPeek(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [peek])
  function toggle() {
    if (compact) setPeek(v => !v)
    else onToggleCollapse?.()
  }
  function go(id) {
    setActivePage(id)
    setPeek(false)
  }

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

  function openAddProject() {
    setNewName('')
    setNewEmoji('📁')
    setAddingProject(true)
    if (isCollapsed) toggle()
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

  return (
    <>
      {compact && peek && (
        <div className="fixed inset-0 z-40 hidden sm:block" style={{ background: 'rgba(3,8,24,0.3)' }} onClick={() => setPeek(false)} aria-hidden />
      )}
      <SidebarV11
        activePage={activePage}
        go={go}
        collapsed={isCollapsed}
        onToggle={toggle}
        timerRunning={timerRunning}
        onCapture={onCapture}
        onOpenPalette={onOpenPalette}
        inboxCount={inboxCount}
        waUnread={wa?.unread || 0}
        agentCount={agentCount}
        user={user}
        userInitials={userInitials}
        signOut={signOut}
        projects={state.projects}
        sensors={sensors}
        onProjectDragEnd={handleProjectDragEnd}
        editingId={editingId}
        editName={editName}
        setEditName={setEditName}
        editEmoji={editEmoji}
        setEditEmoji={setEditEmoji}
        startEdit={startEdit}
        saveEdit={saveEdit}
        cancelEdit={() => setEditingId(null)}
        onDeleteProject={handleDeleteProject}
        addingProject={addingProject}
        openAddProject={openAddProject}
        closeAddProject={() => setAddingProject(false)}
        newName={newName}
        setNewName={setNewName}
        newEmoji={newEmoji}
        setNewEmoji={setNewEmoji}
        onAddProject={handleAddProject}
      />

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
