// Panneau « Personnaliser » de la Journée : afficher ou masquer, réordonner et élargir les cartes.
import { ArrowUp, ArrowDown, Eye, EyeOff, RotateCcw } from 'lucide-react'
import Drawer from '@/components/ui/Drawer'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/select'
import { resolveLayout, moveCard, toggleCard, setWidth, WIDTHS, EMPTY_LAYOUT } from '@/lib/dashboardLayout'

export default function CustomizeDashboard({ open, onClose, layout, onChange }) {
  const cards = resolveLayout(layout)
  return (
    <Drawer isOpen={open} onClose={onClose} title="Personnaliser la Journée">
      <p className="mb-3 text-xs text-[var(--text-tertiary)]">
        Choisis les cartes affichées, leur ordre et leur largeur. Réglage gardé sur ce navigateur.
      </p>
      <ul className="space-y-1.5">
        {cards.map((c, i) => (
          <li key={c.id} className="flex items-center gap-2 rounded-xl border border-[var(--border-medium)] bg-[var(--bg-card)] px-2.5 py-2" style={{ opacity: c.hidden ? 0.55 : 1 }}>
            <Button variant="ghost" size="icon-sm" onClick={() => onChange(toggleCard(layout, c.id))}
              aria-label={c.hidden ? `Afficher ${c.label}` : `Masquer ${c.label}`} title={c.hidden ? 'Afficher' : 'Masquer'}>
              {c.hidden ? <EyeOff size={14} /> : <Eye size={14} />}
            </Button>
            <span className="min-w-0 flex-1 truncate text-sm text-[var(--text-primary)]">{c.label}</span>
            <NativeSelect value={layout.widths?.[c.id] || ''} onChange={e => onChange(setWidth(layout, c.id, e.target.value))}
              className="h-8 w-[120px] text-xs" aria-label={`Largeur de ${c.label}`}>
              <option value="">Par défaut</option>
              {Object.entries(WIDTHS).map(([w, label]) => <option key={w} value={w}>{label}</option>)}
            </NativeSelect>
            <Button variant="ghost" size="icon-sm" disabled={i === 0} onClick={() => onChange(moveCard(layout, c.id, -1))} aria-label={`Monter ${c.label}`}><ArrowUp size={13} /></Button>
            <Button variant="ghost" size="icon-sm" disabled={i === cards.length - 1} onClick={() => onChange(moveCard(layout, c.id, 1))} aria-label={`Descendre ${c.label}`}><ArrowDown size={13} /></Button>
          </li>
        ))}
      </ul>
      <Button variant="ghost" size="sm" className="mt-4" onClick={() => onChange(EMPTY_LAYOUT)}>
        <RotateCcw size={13} /> Revenir à la disposition d'origine
      </Button>
      <p className="mt-2 text-[11px] text-[var(--text-tertiary)]">Sur téléphone, les cartes s'empilent en une colonne : seul l'ordre compte.</p>
    </Drawer>
  )
}
