// Choix de la couleur d'un client : une palette prête à l'emploi et une couleur libre.
import { Check, Pipette } from 'lucide-react'
import { CLIENT_COLORS } from '@/lib/crm'

export default function ColorPicker({ value, onChange }) {
  const custom = value && !CLIENT_COLORS.includes(value)
  return (
    <div className="flex flex-wrap items-center gap-2">
      {CLIENT_COLORS.map(c => (
        <button key={c} type="button" onClick={() => onChange(c)} aria-label={`Couleur ${c}`} aria-pressed={value === c}
          className="flex h-7 w-7 items-center justify-center rounded-full transition-transform hover:scale-110"
          style={{ background: c, boxShadow: value === c ? `0 0 0 2px var(--bg-card), 0 0 0 4px ${c}` : 'none' }}>
          {value === c && <Check size={13} className="text-[#0a0a0a]" strokeWidth={3} />}
        </button>
      ))}
      <label title="Couleur libre" className="relative flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-dashed border-[var(--border-strong)] transition-transform hover:scale-110"
        style={custom ? { background: value, borderStyle: 'solid', boxShadow: `0 0 0 2px var(--bg-card), 0 0 0 4px ${value}` } : {}}>
        <Pipette size={12} className={custom ? 'text-[#0a0a0a]' : 'text-[var(--text-tertiary)]'} />
        <input type="color" value={value || '#8B7CFF'} onChange={e => onChange(e.target.value.toUpperCase())} aria-label="Couleur libre"
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
      </label>
    </div>
  )
}
