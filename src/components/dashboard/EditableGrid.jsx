// Grille de la Journée. En mode édition : glisser un bloc par sa poignée pour le déplacer, tirer son
// bord droit pour l'élargir (par colonnes, sur 12), le masquer ou réafficher un bloc masqué.
// Chaque ligne se remplit : le dernier bloc d'une ligne prend la place restante (packRows).
import { useRef, useState } from 'react'
import { DndContext, closestCenter, PointerSensor, KeyboardSensor, useSensor, useSensors } from '@dnd-kit/core'
import { SortableContext, useSortable, rectSortingStrategy, sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical, EyeOff, Plus } from 'lucide-react'
import { resolveLayout, packRows, placeCard, toggleCard, setWidth, MIN_SPAN, MAX_SPAN } from '@/lib/dashboardLayout'

// Classes écrites en entier pour que Tailwind les garde.
const SPAN = {
  3: 'lg:col-span-3', 4: 'lg:col-span-4', 5: 'lg:col-span-5', 6: 'lg:col-span-6', 7: 'lg:col-span-7',
  8: 'lg:col-span-8', 9: 'lg:col-span-9', 10: 'lg:col-span-10', 11: 'lg:col-span-11', 12: 'lg:col-span-12',
}
const GAP = 20 // gap-5

function EditableCard({ card, children, onHide, onResizeStart, resizing }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: card.id })
  return (
    <div
      ref={setNodeRef}
      data-card={card.id}
      className={`relative min-w-0 ${SPAN[card.fill] || SPAN[12]}`}
      style={{ transform: CSS.Translate.toString(transform), transition, zIndex: isDragging ? 30 : undefined, opacity: isDragging ? 0.85 : 1 }}
    >
      <div className="pointer-events-none select-none rounded-[26px] outline-dashed outline-2 outline-offset-4" style={{ outlineColor: 'var(--accent)' }} aria-hidden>
        {children}
      </div>
      <div className="absolute -top-4 left-4 z-10 flex items-center gap-1 rounded-full border border-[var(--border-medium)] bg-[var(--bg-card)] py-0.5 pl-0.5 pr-2 text-xs font-medium text-[var(--text-primary)] shadow-[var(--shadow-card)]">
        <button type="button" {...attributes} {...listeners} aria-label={`Déplacer ${card.label}`} title="Glisser pour déplacer"
          className="flex h-7 w-7 cursor-grab touch-none items-center justify-center rounded-full hover:bg-[rgba(var(--ink),0.06)] active:cursor-grabbing">
          <GripVertical size={14} />
        </button>
        {card.label}
        <span className="ml-1 font-mono text-[10px] text-[var(--text-tertiary)]">{resizing ? `${card.span}/12` : ''}</span>
        <button type="button" onClick={onHide} aria-label={`Masquer ${card.label}`} title="Masquer"
          className="ml-1 flex h-6 w-6 items-center justify-center rounded-full text-[var(--text-tertiary)] hover:bg-[rgba(var(--ink),0.06)] hover:text-[var(--red-deep)]">
          <EyeOff size={12} />
        </button>
      </div>
      <button type="button" onPointerDown={onResizeStart} aria-label={`Élargir ou réduire ${card.label}`} title="Tirer pour changer la largeur"
        className="absolute -right-2.5 top-1/2 z-10 hidden h-14 w-3 -translate-y-1/2 cursor-ew-resize touch-none rounded-full bg-[var(--accent)] shadow-[var(--shadow-card)] lg:block" />
    </div>
  )
}

export default function EditableGrid({ layout, onChange, blocks, editing }) {
  const gridRef = useRef(null)
  const [preview, setPreview] = useState(null) // { id, span } pendant un redimensionnement
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const cards = resolveLayout(layout).map(c => (preview?.id === c.id ? { ...c, span: preview.span } : c))
  const rows = packRows(cards)
  const hidden = cards.filter(c => c.hidden)

  function startResize(card, e) {
    e.preventDefault()
    const grid = gridRef.current
    if (!grid) return
    const col = (grid.getBoundingClientRect().width + GAP) / MAX_SPAN
    const x0 = e.clientX
    // On part de la largeur affichée (un dernier bloc de ligne peut être plus large que sa largeur choisie).
    const base = card.fill
    let span = base
    const move = ev => {
      span = Math.max(MIN_SPAN, Math.min(MAX_SPAN, base + Math.round((ev.clientX - x0) / col)))
      setPreview({ id: card.id, span })
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      setPreview(null)
      if (span !== base) onChange(setWidth(layout, card.id, span))
    }
    setPreview({ id: card.id, span })
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  if (!editing) {
    return (
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {rows.map(c => <div key={c.id} className={`min-w-0 ${SPAN[c.fill] || SPAN[12]}`}>{blocks[c.id]}</div>)}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {hidden.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-dashed border-[var(--border-strong)] px-4 py-3">
          <span className="text-xs text-[var(--text-tertiary)]">Blocs masqués :</span>
          {hidden.map(c => (
            <button key={c.id} type="button" onClick={() => onChange(toggleCard(layout, c.id))}
              className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-card)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)] shadow-[var(--shadow-card)] hover:text-[var(--text-primary)]">
              <Plus size={12} /> {c.label}
            </button>
          ))}
        </div>
      )}
      <DndContext sensors={sensors} collisionDetection={closestCenter}
        onDragEnd={({ active, over }) => { if (over && active.id !== over.id) onChange(placeCard(layout, active.id, over.id)) }}>
        <SortableContext items={rows.map(c => c.id)} strategy={rectSortingStrategy}>
          <div ref={gridRef} className="grid grid-cols-1 gap-x-5 gap-y-8 pt-3 lg:grid-cols-12">
            {rows.map(c => (
              <EditableCard key={c.id} card={c} resizing={preview?.id === c.id}
                onHide={() => onChange(toggleCard(layout, c.id))} onResizeStart={e => startResize(c, e)}>
                {blocks[c.id]}
              </EditableCard>
            ))}
          </div>
        </SortableContext>
      </DndContext>
    </div>
  )
}
