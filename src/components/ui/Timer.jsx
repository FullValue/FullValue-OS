/* eslint-disable react-refresh/only-export-components */
import { Cadran } from './apple'

export function formatTime(seconds) {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60).toString().padStart(2, '0')
  const s = (seconds % 60).toString().padStart(2, '0')
  return h ? `${h}:${m}:${s}` : `${m}:${s}`
}

// L'anneau suit la minute en cours : on voit d'un coup d'œil que le chrono tourne.
export default function Timer({ elapsed, isRunning }) {
  return <Cadran temps={formatTime(elapsed)} part={(elapsed % 60) / 60} couleur={isRunning ? '#ff9f0a' : 'rgba(var(--ink),0.3)'} legende={isRunning ? 'En cours' : elapsed ? 'En pause' : 'Prêt'} />
}
