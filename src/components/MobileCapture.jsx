// Téléphone : feuille de capture ouverte par le bouton « + ». On écrit ou on dicte, et la phrase devient
// une tâche (projet ou date reconnus) ou un élément d'Inbox. Ancrée en haut : en bas, le clavier iOS la masquerait.
import { useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { Mic, Search, Square, ArrowUp } from 'lucide-react'
import { useStore } from '@/store/useStore'
import { useVoiceCapture, spokenToQuickAdd } from '@/hooks/useVoiceCapture'
import { captureText } from '@/hooks/useVoiceToCockpit'
import { parseQuickAdd } from '@/lib/quickadd'
import { toast } from '@/lib/toast'

export default function MobileCapture({ open, onOpenChange, onOpenSearch }) {
  const { state, dispatch } = useStore()
  const [text, setText] = useState('')
  const voice = useVoiceCapture((spoken, error) => {
    if (error) toast.error(error === 'not-allowed' ? 'Autorise le micro pour la dictée.' : `Dictée interrompue (${error}).`)
    else if (spoken) setText(prev => (prev.trim() ? `${prev.trim()} ${spoken}` : spoken))
  })

  const value = text.trim()
  const parsed = value ? parseQuickAdd(spokenToQuickAdd(value), state.projects) : null
  const asTask = !!(parsed?.title && (parsed.projectId || parsed.dueDate))
  const chips = asTask ? ['Tâche', parsed.projectName, parsed.dueLabel, parsed.impact === 'high' ? 'Fort impact' : null].filter(Boolean) : value ? ['Inbox'] : []

  function close(next) {
    if (!next) { voice.stop(); setText('') }
    onOpenChange(next)
  }
  function submit(e) {
    e?.preventDefault()
    if (!value) return
    captureText(value, state, dispatch)
    close(false)
  }

  return (
    <Dialog.Root open={open} onOpenChange={close}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[90] animate-overlayShow bg-[var(--overlay)] backdrop-blur-[6px]" />
        <Dialog.Content
          aria-describedby={undefined}
          className="liquid-glass mobile-page-in fixed inset-x-3 z-[95] rounded-[28px] p-4 focus:outline-none"
          style={{ top: 'calc(12px + env(safe-area-inset-top))' }}
        >
          <Dialog.Title className="sr-only">Capturer une tâche ou une idée</Dialog.Title>
          <form onSubmit={submit}>
            <textarea
              autoFocus rows={3} value={voice.listening && voice.interim ? `${value ? `${value} ` : ''}${voice.interim}` : text}
              onChange={e => setText(e.target.value)} readOnly={voice.listening}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) submit(e) }}
              enterKeyHint="done"
              placeholder="Écris ou dicte… « Relancer Martin demain projet Ulycom »"
              className="w-full resize-none bg-transparent text-[17px] leading-snug text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none"
            />
            <div className="mt-1 flex min-h-7 flex-wrap items-center gap-1.5">
              {voice.listening ? (
                <span className="flex items-center gap-2 text-xs font-medium text-[var(--red-deep)]"><span className="h-2 w-2 animate-pulse rounded-full bg-[var(--red-deep)]" /> Je t’écoute…</span>
              ) : chips.map((c, i) => (
                <span key={c} className="rounded-full px-2.5 py-1 text-[11px] font-semibold" style={{ background: i === 0 ? 'var(--accent)' : 'rgba(var(--ink),0.08)', color: i === 0 ? '#fff' : 'var(--text-secondary)' }}>{c}</span>
              ))}
            </div>
            <div className="mt-3 flex items-center gap-2">
              <button type="button" onClick={() => { close(false); onOpenSearch() }} aria-label="Rechercher" className="flex h-12 w-12 items-center justify-center rounded-full bg-[rgba(var(--ink),0.07)] text-[var(--text-secondary)] active:scale-90"><Search size={19} /></button>
              {voice.supported ? (
                <button type="button" onClick={voice.listening ? voice.stop : voice.start}
                  className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full text-sm font-semibold transition-transform active:scale-95"
                  style={{ background: voice.listening ? 'var(--red-bg)' : 'rgba(var(--ink),0.07)', color: voice.listening ? 'var(--red-deep)' : 'var(--text-primary)' }}>
                  {voice.listening ? <><Square size={15} fill="currentColor" /> Arrêter</> : <><Mic size={18} /> Dicter</>}
                </button>
              ) : (
                <p className="flex-1 px-1 text-[11px] leading-snug text-[var(--text-tertiary)]">Pour dicter, touche le micro <Mic size={11} className="inline" /> du clavier.</p>
              )}
              <button type="submit" disabled={!value || voice.listening} aria-label="Ajouter"
                className="flex h-12 w-12 items-center justify-center rounded-full text-white transition-transform active:scale-90 disabled:opacity-40" style={{ background: 'var(--hero-gradient)' }}>
                <ArrowUp size={21} strokeWidth={2.4} />
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
