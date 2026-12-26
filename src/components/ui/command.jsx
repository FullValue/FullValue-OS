import { forwardRef } from 'react'
import { Command as CommandPrimitive } from 'cmdk'
import { Search } from 'lucide-react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { Dialog, DialogPortal, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

export const Command = forwardRef(function Command({ className, ...props }, ref) {
  return (
    <CommandPrimitive
      ref={ref}
      className={cn('flex h-full w-full flex-col overflow-hidden rounded-2xl bg-[var(--bg-surface)]', className)}
      {...props}
    />
  )
})

const plat = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
// Chaque mot tapé doit se retrouver dans le texte ; un début de mot passe devant. Pas de lettres éparpillées.
function filtrer(value, recherche) {
  const v = plat(value)
  const mots = plat(recherche).split(/\s+/).filter(Boolean)
  if (!mots.every(m => v.includes(m))) return 0
  return mots.every(m => new RegExp(`(^|[^a-z0-9])${m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(v)) ? 1 : 0.5
}

// Comme Spotlight : un grand champ de verre posé sur l'écran, sans assombrir ce qu'il y a derrière.
export function CommandDialog({ children, ...props }) {
  return (
    <Dialog {...props}>
      <DialogPortal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[90]" />
        <DialogPrimitive.Content aria-describedby={undefined} className="spotlight cockpit-material">
          <DialogTitle className="sr-only">Rechercher dans le Cockpit</DialogTitle>
          <Command loop filter={filtrer} className="rounded-none bg-transparent">{children}</Command>
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  )
}

export const CommandInput = forwardRef(function CommandInput({ className, ...props }, ref) {
  return (
    <div className="spotlight-champ" cmdk-input-wrapper="">
      <Search size={24} strokeWidth={2} className="shrink-0 text-[var(--text-secondary)]" aria-hidden="true" />
      <CommandPrimitive.Input ref={ref} className={className} {...props} />
    </div>
  )
})

export const CommandList = forwardRef(function CommandList({ className, ...props }, ref) {
  return (
    <CommandPrimitive.List
      ref={ref}
      className={cn('spotlight-liste', className)}
      {...props}
    />
  )
})

export const CommandEmpty = forwardRef(function CommandEmpty({ className, ...props }, ref) {
  return (
    <CommandPrimitive.Empty
      ref={ref}
      className={cn('py-8 text-center text-sm text-[var(--text-tertiary)]', className)}
      {...props}
    />
  )
})

export const CommandGroup = forwardRef(function CommandGroup({ className, ...props }, ref) {
  return (
    <CommandPrimitive.Group ref={ref} className={cn('overflow-hidden', className)} {...props} />
  )
})

export const CommandSeparator = forwardRef(function CommandSeparator({ className, ...props }, ref) {
  return (
    <CommandPrimitive.Separator
      ref={ref}
      className={cn('-mx-1.5 my-1 h-px bg-[var(--border-soft)]', className)}
      {...props}
    />
  )
})

export const CommandItem = forwardRef(function CommandItem({ className, ...props }, ref) {
  return (
    <CommandPrimitive.Item
      ref={ref}
      className={cn(
        'spotlight-ligne',
        'data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50',
        className
      )}
      {...props}
    />
  )
})

export function CommandShortcut({ className, ...props }) {
  return (
    <span
      className={cn('ml-auto font-mono text-[10px] tracking-wide text-[var(--text-tertiary)]', className)}
      {...props}
    />
  )
}
