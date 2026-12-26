// Pièces communes au style macOS / iOS : module du Centre de contrôle, notification, bouton rond et cadran de chrono.
import { cn } from '@/lib/utils'

export function Module({ className, children, ...props }) {
  return <div className={cn('apple-module', className)} {...props}>{children}</div>
}

// Réglage du Centre de contrôle : un rond qui s'allume, un nom, un état.
export function Reglage({ Icon, titre, etat, actif = false, onClick, disabled }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-pressed={actif} className="flex w-full min-w-0 items-center gap-2.5 rounded-2xl p-1 text-left disabled:opacity-50">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors" style={actif ? { background: 'var(--accent)', color: 'var(--on-accent)' } : { background: 'rgba(var(--ink),0.13)', color: 'var(--text-primary)' }}><Icon size={17} strokeWidth={1.8} aria-hidden="true" /></span>
      <span className="min-w-0">
        <span className="block truncate text-[13px] font-semibold leading-tight text-[var(--text-primary)]">{titre}</span>
        {etat && <span className="block truncate text-[11px] leading-tight text-[var(--text-secondary)]">{etat}</span>}
      </span>
    </button>
  )
}

export function Notification({ Icon, titre, texte, quand, onClick, href }) {
  const Balise = href ? 'a' : 'button'
  return (
    <li>
      <Balise {...(href ? { href, target: '_blank', rel: 'noreferrer' } : { type: 'button', onClick })} className="apple-module apple-notif flex w-full items-center gap-3 text-left">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[rgba(var(--ink),0.1)] text-[var(--text-primary)]"><Icon size={18} strokeWidth={1.7} aria-hidden="true" /></span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="truncate text-[13px] font-semibold text-[var(--text-primary)]">{titre}</span>
            {quand && <span className="shrink-0 text-[11px] text-[var(--text-tertiary)]">{quand}</span>}
          </span>
          <span className="block truncate text-[12px] text-[var(--text-secondary)]">{texte}</span>
        </span>
      </Balise>
    </li>
  )
}

const TONS = { vert: 'apple-rond--vert', rouge: 'apple-rond--rouge', orange: 'apple-rond--orange', gris: 'apple-rond--gris' }
// Bouton rond de l'app Horloge, avec son double liseré.
export function BoutonRond({ ton = 'gris', className, children, ...props }) {
  return <button type="button" className={cn('apple-rond', TONS[ton], className)} {...props}>{children}</button>
}

// Cadran : un anneau qui se remplit (la minute en cours, ou la séance Pomodoro) autour de chiffres fins.
export function Cadran({ temps, part, couleur = 'var(--accent)', legende, taille = 'min(78vw, 300px)' }) {
  const R = 47
  const C = 2 * Math.PI * R
  return (
    <div className="relative mx-auto flex items-center justify-center" style={{ width: taille, aspectRatio: '1' }}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r={R} fill="none" stroke="rgba(var(--ink),0.1)" strokeWidth="2.6" />
        <circle cx="50" cy="50" r={R} fill="none" stroke={couleur} strokeWidth="2.6" strokeLinecap="round" strokeDasharray={`${Math.max(0, Math.min(1, part)) * C} ${C}`} style={{ opacity: part > 0 ? 1 : 0, transition: 'stroke-dasharray 900ms linear' }} />
      </svg>
      <div className="text-center">
        <p className="apple-chiffres" style={{ fontSize: `calc(${taille} * ${temps.length > 5 ? 0.17 : 0.25})` }}>{temps}</p>
        {legende && <p className="mt-1 text-[13px] text-[var(--text-secondary)]">{legende}</p>}
      </div>
    </div>
  )
}
