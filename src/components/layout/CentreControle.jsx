// Centre de contrôle : tout ce qui se règle d'un clic, derrière un seul bouton de la barre du haut.
import { useState } from 'react'
import { ChevronLeft, Cloud, CloudOff, Loader2, Moon, Snowflake, Sun, ToggleLeft, Volume2, VolumeX } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Button } from '@/components/ui/button'
import { Module, Reglage } from '@/components/ui/apple'
import { useAuth } from '@/contexts/AuthContext'
import { useCloudSync } from '@/contexts/CloudSyncContext'
import { useTheme } from '@/contexts/ThemeContext'
import { FONDS, VERRES, reglerAmbiance, useAmbiance } from '@/lib/ambiance'
import { localDateStr } from '@/lib/backup'
import { ARC_DEFAULT_FOCUS_MIN, ARC_DURATIONS, arcEndDate, arcInfo } from '@/lib/winterArc'
import { useStore } from '@/store/useStore'

function Segments({ label, options, valeur, onChange }) {
  return (
    <div role="group" aria-label={label} className="apple-segments">
      {options.map(o => <button key={o.id} type="button" aria-pressed={valeur === o.id} title={o.hint} onClick={() => onChange(o.id)}>{o.label}</button>)}
    </div>
  )
}

function Synchro() {
  const { leaveLocalMode } = useAuth()
  const { status, lastSyncedAt, syncNow } = useCloudSync()
  if (status === 'local') return <Reglage Icon={CloudOff} titre="Synchro" etat="Se connecter" onClick={leaveLocalMode} />
  const occupe = status === 'connecting' || status === 'syncing'
  const etat = status === 'offline' ? 'En attente' : occupe ? 'En cours…' : lastSyncedAt ? lastSyncedAt.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : 'À jour'
  return <Reglage Icon={occupe ? Loader2 : status === 'offline' ? CloudOff : Cloud} titre="Synchro" etat={etat} actif={status !== 'offline'} onClick={syncNow} />
}

function Arc({ arc, regler, onRetour }) {
  const [duree, setDuree] = useState('year-end')
  const lancer = () => {
    const now = new Date()
    regler({ active: true, completed: false, startDate: localDateStr(now), endDate: arcEndDate(duree, now), focusGoalMin: arc.focusGoalMin || ARC_DEFAULT_FOCUS_MIN, snow: true })
  }
  return (
    <div className="space-y-3">
      <button type="button" onClick={onRetour} className="-ml-1 flex min-h-8 items-center gap-0.5 text-[13px] font-semibold text-[var(--text-primary)]"><ChevronLeft size={17} aria-hidden="true" /> Winter Arc</button>
      {arc.active ? (
        <Module className="space-y-3">
          <p className="text-[26px] font-semibold leading-none text-[var(--text-primary)]">Jour {arc.dayIndex} <span className="text-[15px] font-normal text-[var(--text-secondary)]">sur {arc.totalDays}</span></p>
          <div className="h-1.5 overflow-hidden rounded-full bg-[rgba(var(--ink),0.13)]"><div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${Math.round((arc.dayIndex / arc.totalDays) * 100)}%` }} /></div>
          <p className="text-[12px] text-[var(--text-secondary)]">XP doublée, {arc.focusGoalMin / 60} h de focus par jour, encore {arc.daysLeft} jours.</p>
          <div className="flex gap-2">
            <Button size="sm" variant="subtle" onClick={() => regler({ snow: !arc.snow })}>{arc.snow ? 'Couper la neige' : 'Remettre la neige'}</Button>
            <Button size="sm" variant="ghost" onClick={() => { if (window.confirm('Arrêter le Winter Arc ? Ta progression reste, mais le succès ne sera pas débloqué.')) regler({ active: false }) }}>Arrêter</Button>
          </div>
        </Module>
      ) : (
        <Module className="space-y-3">
          <p className="text-[12px] leading-relaxed text-[var(--text-secondary)]">XP doublée, boss de glace et ambiance hiver. Une journée n’est validée que si le focus et les routines sont faits.</p>
          <div className="grid grid-cols-2 gap-1.5">
            {ARC_DURATIONS.map(d => <button key={d.id} type="button" aria-pressed={duree === d.id} onClick={() => setDuree(d.id)} className="apple-choix">{d.label}</button>)}
          </div>
          <Button className="w-full" onClick={lancer}>Lancer le Winter Arc</Button>
        </Module>
      )}
    </div>
  )
}

export default function CentreControle({ className }) {
  const { state, dispatch } = useStore()
  const { theme, setThemePreference } = useTheme()
  const { fond, verre } = useAmbiance()
  const [vue, setVue] = useState('accueil')
  const arc = arcInfo(state)
  const sombre = theme === 'dark'
  const sons = state.settings?.sounds !== false
  const reglages = patch => dispatch({ type: 'UPDATE_SETTINGS', payload: patch })
  return (
    <Popover onOpenChange={o => { if (o) setVue('accueil') }}>
      <PopoverTrigger asChild>
        <button type="button" className={className} aria-label="Centre de contrôle" title="Centre de contrôle">
          <ToggleLeft size={20} aria-hidden="true" />
          {arc.active && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-[#93c5fd]" />}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="apple-panneau">
        {vue === 'arc' ? <Arc arc={arc} regler={patch => reglages({ winterArc: { ...(state.settings?.winterArc || {}), ...patch } })} onRetour={() => setVue('accueil')} /> : (
          <div className="grid grid-cols-2 gap-2.5">
            <Module className="space-y-1.5">
              <Synchro />
              <Reglage Icon={sons ? Volume2 : VolumeX} titre="Sons" etat={sons ? 'Activés' : 'Coupés'} actif={sons} onClick={() => reglages({ sounds: !sons })} />
            </Module>
            <Module className="space-y-1.5">
              <Reglage Icon={sombre ? Moon : Sun} titre="Sombre" etat={sombre ? 'Activé' : 'Désactivé'} actif={sombre} onClick={() => setThemePreference(sombre ? 'light' : 'dark')} />
              <Reglage Icon={Snowflake} titre="Winter Arc" etat={arc.active ? `Jour ${arc.dayIndex} sur ${arc.totalDays}` : 'Non lancé'} actif={!!arc.active} onClick={() => setVue('arc')} />
            </Module>
            <Module className="col-span-2 space-y-2">
              <p className="apple-intitule">Fond</p>
              <Segments label="Fond" options={FONDS} valeur={fond} onChange={id => reglerAmbiance({ fond: id })} />
              <p className="apple-intitule pt-1">Transparence du verre</p>
              <Segments label="Transparence du verre" options={VERRES} valeur={verre} onChange={id => reglerAmbiance({ verre: id })} />
            </Module>
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}
