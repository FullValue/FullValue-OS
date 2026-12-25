// Encaissé par mois : une seule série, montant du mois en clair, détail au survol ou au clavier.
import { eur } from '@/lib/billing'

const monthName = (key, style) => new Date(`${key}-15T12:00:00`).toLocaleDateString('fr-FR', { month: style })

export default function RevenueBars({ months, height = 56, showLabels = false }) {
  if (!months.some(m => m.value > 0)) return <p className="flex items-center text-sm text-[var(--text-tertiary)]" style={{ height }}>Rien d’encaissé sur les six derniers mois.</p>
  const max = Math.max(...months.map(m => m.value), 1)
  return (
    <div role="group" aria-label="Encaissé par mois">
      <div className="flex items-end gap-1.5 border-b border-[var(--border-medium)]" style={{ height }}>
        {months.map((m, i) => (
          <div key={m.month} tabIndex={showLabels ? 0 : -1} aria-label={`${monthName(m.month, 'long')} : ${eur(m.value)}`}
            className="group relative flex h-full flex-1 items-end outline-none">
            <div className="mx-auto w-full max-w-[24px] rounded-t transition-opacity group-hover:opacity-80 group-focus-visible:ring-2 group-focus-visible:ring-[var(--ring)]"
              style={{ height: m.value > 0 ? `${Math.max(6, (m.value / max) * 100)}%` : 0, background: i === months.length - 1 ? 'var(--accent)' : 'color-mix(in srgb, var(--accent) 45%, var(--bg-card))' }} />
            <span role="presentation" className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-lg border border-[var(--border-medium)] bg-[var(--bg-card)] px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] shadow-[var(--shadow-card)] group-hover:block group-focus-visible:block">
              {monthName(m.month, 'long')} · {eur(m.value)}
            </span>
          </div>
        ))}
      </div>
      {showLabels && (
        <div className="mt-1 flex gap-1.5" aria-hidden="true">
          {months.map(m => <span key={m.month} className="flex-1 truncate text-center text-[10px] text-[var(--text-tertiary)]">{monthName(m.month, 'short')}</span>)}
        </div>
      )}
    </div>
  )
}
