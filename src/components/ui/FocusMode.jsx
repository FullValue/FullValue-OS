import { useEffect, useState, useRef } from 'react'
import { X } from 'lucide-react'
import { useStore } from '@/store/useStore'
import { useTimerElapsed } from '@/lib/timerClock'
import { Button } from '@/components/ui/button'
import { BoutonRond, Cadran } from '@/components/ui/apple'
import { formatTime } from '@/components/ui/Timer'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'

const POMODORO_WORK = 25 * 60
const POMODORO_BREAK = 5 * 60

export default function FocusMode({
  isOpen, onClose,
  timerRunning, timerProject, timerTask,
  onPause, onResume, onStop,
}) {
  const { state } = useStore()
  const elapsed = useTimerElapsed()
  const [pomodoroOn, setPomodoroOn] = useState(false)
  const [mode, setMode] = useState('work')
  const [cycleStart, setCycleStart] = useState(0)
  const [cycles, setCycles] = useState(0)
  const audioRef = useRef(null)

  useEffect(() => {
    if (!pomodoroOn || !timerRunning) return
    const targetSec = mode === 'work' ? POMODORO_WORK : POMODORO_BREAK
    if (elapsed - cycleStart >= targetSec) {
      try { audioRef.current?.play() } catch { /* Browsers may block autoplay. */ }
      if (mode === 'work') {
        // The timer crossing a pomodoro boundary is an external clock event.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setMode('break')
        setCycles(c => c + 1)
      } else {
        setMode('work')
      }
      setCycleStart(elapsed)
    }
  }, [elapsed, pomodoroOn, mode, cycleStart, timerRunning])

  const project = state.projects.find(p => p.id === timerProject)
  const task = state.tasks.find(t => t.id === timerTask)
  const accent = project?.color || 'var(--violet-deep)'

  const targetSec = mode === 'work' ? POMODORO_WORK : POMODORO_BREAK
  const remaining = pomodoroOn ? Math.max(0, targetSec - (elapsed - cycleStart)) : elapsed
  const cycleProgress = pomodoroOn ? Math.min(100, ((elapsed - cycleStart) / targetSec) * 100) : 0

  function handleTogglePomodoro() {
    if (!pomodoroOn) {
      setMode('work')
      setCycleStart(elapsed)
      setCycles(0)
    }
    setPomodoroOn(v => !v)
  }

  function handleStop() {
    setPomodoroOn(false)
    setMode('work')
    setCycles(0)
    setCycleStart(0)
    onStop?.()
    onClose()
  }

  return (
    <Dialog open={isOpen} onOpenChange={open => { if (!open) onClose() }}>
      <DialogContent
        hideClose
        motion={false}
        className="inset-0 left-0 top-0 flex h-[100dvh] w-full max-h-none max-w-none translate-x-0 translate-y-0 flex-col items-center justify-center rounded-none border-0 p-0"
        style={{ background: 'color-mix(in srgb, var(--bg-page) 82%, transparent)' }}
      >
        <DialogTitle className="sr-only">Mode focus</DialogTitle>

      <audio ref={audioRef} preload="auto">
        <source src="data:audio/wav;base64,UklGRl9vT19XQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=" />
      </audio>

      <Button type="button" variant="ghost" size="sm" onClick={onClose}
        className="absolute right-6 top-6 h-auto gap-2 px-2 py-1 text-xs hover:bg-[rgba(var(--ink),0.05)] hover:text-[var(--text-primary)]"
        style={{ color: 'var(--text-tertiary)' }}>
        <X size={16} />
        <span className="hidden sm:inline">Quitter (Esc)</span>
      </Button>

      {project && (
        <div className="absolute top-6 left-6 flex items-center gap-2">
          <div className="w-2 h-2 rounded-full" style={{ background: accent }} />
          <span className="text-xs font-medium" style={{ color: 'var(--text-tertiary)' }}>
            {project.name}
          </span>
        </div>
      )}

      <div className="flex w-full max-w-2xl flex-col items-center px-6 text-center">
        <h2 className="mb-8 line-clamp-2 text-[22px] font-semibold leading-tight text-[var(--text-primary)] sm:text-[28px]">{task ? task.title : 'Session libre'}</h2>

        <Cadran
          temps={formatTime(pomodoroOn ? remaining : elapsed)}
          part={pomodoroOn ? cycleProgress / 100 : (elapsed % 60) / 60}
          couleur={pomodoroOn && mode === 'break' ? '#30d158' : '#ff9f0a'}
          legende={pomodoroOn ? (mode === 'work' ? `Pomodoro, cycle ${cycles + 1}` : 'Pause') : timerRunning ? 'Temps total' : 'En pause'}
          taille="min(76vw, 46dvh, 420px)"
        />

        <div className="mt-8 flex w-full max-w-[360px] items-center justify-between">
          <BoutonRond ton="rouge" onClick={handleStop}>Terminer</BoutonRond>
          <button type="button" onClick={handleTogglePomodoro} aria-pressed={pomodoroOn} className="apple-choix !min-h-9 !rounded-full !px-4 !text-[13px]">Pomodoro 25/5</button>
          {timerRunning
            ? <BoutonRond ton="orange" onClick={onPause}>Pause</BoutonRond>
            : <BoutonRond ton="vert" onClick={onResume}>Reprendre</BoutonRond>}
        </div>
      </div>
      </DialogContent>
    </Dialog>
  )
}
