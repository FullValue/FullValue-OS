import { flushSync } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Moon, Sun } from 'lucide-react'
import { useTheme } from '@/contexts/ThemeContext'

// Bouton rond (même format que la cloche) : un appui bascule clair ↔ sombre.
// Le nouveau thème se dévoile en cercle depuis le bouton (View Transitions) ; sans prise en charge, bascule directe.
export default function AppearanceMenu({ className = '' }) {
  const { theme, setThemePreference } = useTheme()
  const dark = theme === 'dark'
  const label = dark ? 'Passer en mode clair' : 'Passer en mode sombre'

  function toggle(e) {
    const next = dark ? 'light' : 'dark'
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!document.startViewTransition || reduce) return setThemePreference(next)
    const r = e.currentTarget.getBoundingClientRect()
    const root = document.documentElement
    root.style.setProperty('--vt-x', `${r.left + r.width / 2}px`)
    root.style.setProperty('--vt-y', `${r.top + r.height / 2}px`)
    document.startViewTransition(() => flushSync(() => setThemePreference(next)))
  }

  return (
    <button type="button" onClick={toggle} className={`${className} overflow-hidden active:scale-90`} aria-label={label} title={label}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={theme} className="flex"
          initial={{ rotate: -90, scale: 0.4, opacity: 0 }} animate={{ rotate: 0, scale: 1, opacity: 1 }} exit={{ rotate: 90, scale: 0.4, opacity: 0 }}
          transition={{ duration: 0.18, ease: [0.32, 0.72, 0, 1] }}>
          {dark ? <Moon size={17} aria-hidden="true" /> : <Sun size={17} aria-hidden="true" />}
        </motion.span>
      </AnimatePresence>
    </button>
  )
}
