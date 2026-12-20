// Secondes écoulées du chrono, gardées hors de l'état React de l'App : seul ce qui affiche le temps
// (chrono du haut, carte Chrono, page Sessions, mode focus) se redessine chaque seconde.
import { useSyncExternalStore } from 'react'

let value = 0
const subscribers = new Set()

export const timerClock = {
  get: () => value,
  set(v) {
    if (v === value) return
    value = v
    subscribers.forEach(f => f())
  },
  subscribe(f) {
    subscribers.add(f)
    return () => subscribers.delete(f)
  },
}

export function useTimerElapsed() {
  return useSyncExternalStore(timerClock.subscribe, timerClock.get)
}
