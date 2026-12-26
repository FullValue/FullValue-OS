import { useMemo, useState, useEffect } from 'react'
import {
  Home, Inbox, Calendar, CalendarClock, CheckSquare, Timer, BookOpen, GraduationCap,
  Users, FileJson, Sun, Moon, Plus, Zap, Focus, ClipboardCheck,
  Keyboard, Folder, LayoutGrid, Play, Database, Building2, HardDrive, Repeat, Target, KanbanSquare, Receipt, Trophy, Mountain, Clapperboard, ShoppingBag, Bot, Landmark,
} from 'lucide-react'
import {
  CommandDialog, CommandInput, CommandList, CommandGroup, CommandItem,
} from '@/components/ui/command'
import { useStore } from '@/store/useStore'
import { parseQuickAdd, parsePreview } from '@/lib/quickadd'
import { pickNextAction } from '@/lib/priorities'
import { localDateStr } from '@/lib/backup'
import { toast } from '@/lib/toast'

const PAGES = [
  { id: 'journee', label: 'Journée', Icon: Home, kbd: 'G J' },
  { id: 'qg', label: 'QG (toutes les entreprises)', Icon: Landmark, kbd: 'G Q' },
  { id: 'open-space', label: 'Open space 3D', Icon: Building2, kbd: 'G O' },
  { id: 'ascension', label: 'Ascension (montagne du Winter Arc)', Icon: Mountain, kbd: 'G A' },
  { id: 'studio', label: 'Studio Créatif (contenus, veille, assets, montages)', Icon: Clapperboard, kbd: 'G E' },
  { id: 'etsy', label: 'Sourcing & comparatif Etsy', Icon: ShoppingBag },
  { id: 'revue', label: 'Revue hebdo', Icon: ClipboardCheck, kbd: 'G H' },
  { id: 'donnees', label: 'Données & sauvegardes', Icon: HardDrive },
  { id: 'inbox', label: 'Inbox', Icon: Inbox, kbd: 'G I' },
  { id: 'agents', label: 'Agents (missions, salle de contrôle, recettes)', Icon: Bot },
  { id: 'habitudes', label: 'Habitudes', Icon: Repeat },
  { id: 'objectifs', label: 'Objectifs du trimestre', Icon: Target },
  { id: 'pipeline', label: 'Pipeline commercial', Icon: KanbanSquare },
  { id: 'facturation', label: 'Facturation (devis, factures)', Icon: Receipt },
  { id: 'trophees', label: 'Trophées et succès', Icon: Trophy },
  { id: 'calendrier', label: 'Calendrier', Icon: Calendar, kbd: 'G C' },
  { id: 'rendez-vous', label: 'Rendez-vous', Icon: CalendarClock },
  { id: 'taches', label: 'Tâches', Icon: CheckSquare, kbd: 'G T' },
  { id: 'sessions', label: 'Sessions', Icon: Timer, kbd: 'G S' },
  { id: 'projets', label: 'Projets', Icon: LayoutGrid, kbd: 'G P' },
  { id: 'ulycom_clients', label: 'Espace Clients', Icon: Users, kbd: 'G U' },
  { id: 'hub-ressources', label: 'Hub Ressources', Icon: BookOpen, kbd: 'G R' },
  { id: 'formation', label: 'Formation', Icon: GraduationCap, kbd: 'G F' },
  { id: 'import', label: 'Import bulk', Icon: FileJson },
  { id: 'migrate', label: 'Migration Supabase', Icon: Database },
]

function Ligne({ Icon, emoji, children, genre, ...props }) {
  return (
    <CommandItem {...props}>
      <span className="spotlight-icone">{emoji || <Icon size={19} strokeWidth={1.6} aria-hidden="true" />}</span>
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {genre && <span className="spotlight-genre">{genre}</span>}
    </CommandItem>
  )
}

function Chip({ children }) {
  return (
    <span className="rounded-md bg-[var(--violet-bg)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--violet-deep)]">
      {children}
    </span>
  )
}

export default function CommandPalette({
  open,
  onOpenChange,
  onNavigate,
  theme,
  onToggleTheme,
  onOpenFocus,
  onOpenClosing,
  onOpenShortcuts,
  onStartTask,
}) {
  const { state, dispatch } = useStore()
  const [query, setQuery] = useState('')

  useEffect(() => {
    if (!open) setQuery('')
  }, [open])

  const parsed = useMemo(
    () => parseQuickAdd(query, state.projects),
    [query, state.projects]
  )
  const chips = useMemo(() => parsePreview(parsed), [parsed])

  const openTasks = useMemo(
    () => state.tasks.filter(t => t.status !== 'done').slice(0, 60),
    [state.tasks]
  )

  const projectById = useMemo(
    () => Object.fromEntries(state.projects.map(p => [p.id, p])),
    [state.projects]
  )

  function close() {
    onOpenChange(false)
  }

  function go(page) {
    onNavigate(page)
    close()
  }

  function createTask() {
    if (!parsed.title) return
    dispatch({
      type: 'ADD_TASK',
      payload: {
        title: parsed.title,
        projectId: parsed.projectId || state.projects[0]?.id,
        status: 'todo',
        impact: parsed.impact,
        ship80: parsed.ship80,
        today: parsed.today,
        dueDate: parsed.dueDate,
        notes: '',
      },
    })
    const proj = parsed.projectId ? projectById[parsed.projectId] : state.projects[0]
    toast.success('Tâche créée', {
      description: `${parsed.title}${proj ? ` — ${proj.name}` : ''}${parsed.dueLabel ? ` · ${parsed.dueLabel}` : ''}`,
    })
    close()
  }

  function captureInbox() {
    if (!query.trim()) return
    dispatch({ type: 'ADD_INBOX', payload: { text: query.trim(), type: 'task' } })
    toast.success('Capturé dans l’Inbox')
    close()
  }

  const cherche = query.trim()
  const prochaine = pickNextAction(state.tasks, localDateStr())
  const nouveauRdv = () => { go('rendez-vous'); setTimeout(() => window.dispatchEvent(new Event('cockpit:new-rdv')), 80) }

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput value={query} onValueChange={setQuery} placeholder="Rechercher" />
      <CommandList>
        {!cherche && prochaine && (
          <CommandGroup heading="Suggestion">
            <Ligne value="suggestion prochaine action" Icon={Play} genre="Lancer le chrono" onSelect={() => { onStartTask?.(prochaine.projectId, prochaine.id); close() }}>{prochaine.title}</Ligne>
          </CommandGroup>
        )}

        <CommandGroup heading="Pages">
          {PAGES.map(p => <Ligne key={p.id} value={`page ${p.label}`} Icon={p.Icon} genre={p.kbd || 'Page'} onSelect={() => go(p.id)}>{p.label}</Ligne>)}
          {state.projects.map(p => <Ligne key={p.id} value={`projet ${p.name}`} Icon={Folder} emoji={p.emoji} genre="Projet" onSelect={() => go(`projet_${p.id}`)}>{p.name}</Ligne>)}
        </CommandGroup>

        {cherche && openTasks.length > 0 && (
          <CommandGroup heading="Tâches">
            {openTasks.map(t => {
              const proj = projectById[t.projectId]
              return <Ligne key={t.id} value={`tache ${t.title} ${proj?.name || ''} ${t.id}`} Icon={CheckSquare} genre="Lancer le chrono" onSelect={() => { onStartTask?.(t.projectId, t.id); close() }}>{t.title}</Ligne>
            })}
          </CommandGroup>
        )}
        {cherche && state.clients.length > 0 && (
          <CommandGroup heading="Clients">
            {state.clients.map(c => <Ligne key={c.id} value={`client ${c.name} ${c.city || ''} ${c.id}`} Icon={Users} genre={c.city || 'Client'} onSelect={() => go('ulycom_clients')}>{c.name}</Ligne>)}
          </CommandGroup>
        )}
        {cherche && state.appointments.length > 0 && (
          <CommandGroup heading="Rendez-vous">
            {[...state.appointments].sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || ''))).slice(0, 30).map(a => (
              <Ligne key={a.id} value={`rendez-vous rdv ${a.title} ${a.location || ''} ${a.date} ${a.id}`} Icon={CalendarClock} genre={`${(a.date || '').split('-').reverse().join('/')} ${a.time || ''}`} onSelect={() => go('rendez-vous')}>{a.title}</Ligne>
            ))}
          </CommandGroup>
        )}
        {cherche && state.resources.length > 0 && (
          <CommandGroup heading="Ressources">
            {state.resources.slice(0, 20).map(r => <Ligne key={r.id} value={`ressource ${r.title} ${r.category || ''} ${r.tag || ''} ${r.id}`} Icon={BookOpen} genre="Ressource" onSelect={() => go('hub-ressources')}>{r.title}</Ligne>)}
          </CommandGroup>
        )}

        <CommandGroup heading="Actions">
          <Ligne value="action nouveau rendez-vous rdv ajouter" Icon={CalendarClock} genre="Action" onSelect={nouveauRdv}>Nouveau rendez-vous</Ligne>
          <Ligne value="action session demarrer timer chrono" Icon={Play} genre="Action" onSelect={() => go('sessions')}>Démarrer une session</Ligne>
          <Ligne value="action mode focus concentration" Icon={Focus} genre="Action" onSelect={() => { onOpenFocus?.(); close() }}>Mode focus</Ligne>
          <Ligne value="action cloture journee bilan" Icon={ClipboardCheck} genre="Action" onSelect={() => { onOpenClosing?.(); close() }}>Clôturer la journée</Ligne>
          <Ligne value="action theme sombre clair dark light" Icon={theme === 'dark' ? Sun : Moon} genre="Réglage" onSelect={() => { onToggleTheme?.(); close() }}>{theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}</Ligne>
          <Ligne value="action raccourcis clavier aide" Icon={Keyboard} genre="Aide" onSelect={() => { onOpenShortcuts?.(); close() }}>Raccourcis clavier</Ligne>
        </CommandGroup>

        {/* Toujours proposé en dernier : la recherche sert aussi à noter. */}
        {cherche && (
        <CommandGroup heading="Créer" forceMount>
          <CommandItem forceMount value={`creer-tache ${query}`} onSelect={createTask}>
            <span className="spotlight-icone"><Plus size={19} strokeWidth={1.6} aria-hidden="true" /></span>
            <span className="min-w-0 flex-1 truncate">Créer la tâche « {parsed.title || query} »</span>
            <span className="flex shrink-0 items-center gap-1">{chips.map((c, i) => <Chip key={i}>{c.label}</Chip>)}</span>
          </CommandItem>
          <CommandItem forceMount value={`capturer-inbox ${query}`} onSelect={captureInbox}>
            <span className="spotlight-icone"><Zap size={19} strokeWidth={1.6} aria-hidden="true" /></span>
            <span className="min-w-0 flex-1 truncate">Noter « {query} » dans l’Inbox</span>
          </CommandItem>
        </CommandGroup>
        )}
      </CommandList>
    </CommandDialog>
  )
}
