// Assistant IA du Cockpit : bouton flottant (orbe) monté depuis App, et panneau de conversation.
// Desktop : tiroir à droite. Téléphone : plein écran, bouton au-dessus de la barre d'onglets.
// Connecté : POST /api/assistant (Gemini ou autre fournisseur, côté serveur, clé jamais exposée).
// Mode local, ou API injoignable (vite dev) : les raccourcis sont calculés sur l'appareil, sans IA, et c'est affiché.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowUp, X, RotateCcw, Sparkles, CalendarClock, Users, FolderKanban, AlarmClock, Bot, ListChecks, ChevronRight, WifiOff, Laptop } from 'lucide-react'
import { useStore } from '@/store/useStore'
import { useAuth } from '@/contexts/AuthContext'
import { SHORTCUTS, localAnswer, pendingDecisions } from '@/lib/assistant'
import { AssistantCards, ConfirmCard } from './AssistantCards'
import './assistant.css'

const SHORTCUT_ICONS = { journee: ListChecks, clients: Users, projets: FolderKanban, retard: AlarmClock, rdv: CalendarClock, deleguer: Bot }
const PROVIDER_KEY = 'cockpit:assistant-provider'
const IMMERSIVE = new Set(['open-space', 'ascension'])
let seq = 0
const uid = () => `m${Date.now().toString(36)}${(seq++).toString(36)}`

export function Orb({ state = 'idle', size }) {
  return (
    <span className="ai-orb" data-state={state} aria-hidden="true" style={size ? { '--orb-size': `${size}px` } : undefined}>
      <span className="ai-orb__eyes"><i /><i /></span>
    </span>
  )
}

// Rendu minimal du texte du modèle : paragraphes, puces, **gras**. Pas de HTML injecté.
function RichText({ text }) {
  const blocks = []
  let list = null
  for (const raw of String(text || '').split('\n')) {
    const line = raw.trim()
    const bullet = /^([-*•]|\d+[.)])\s+(.*)$/.exec(line)
    if (bullet) {
      if (!list) { list = []; blocks.push({ list }) }
      list.push(bullet[2])
    } else {
      list = null
      if (line) blocks.push({ p: line.replace(/^#+\s*/, '') })
    }
  }
  const inline = s => s.split(/(\*\*[^*]+\*\*)/g).map((part, i) => (part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : part))
  return (
    <div className="ai-text">
      {blocks.map((b, i) => (b.list ? <ul key={i}>{b.list.map((li, j) => <li key={j}><span>{inline(li)}</span></li>)}</ul> : <p key={i}>{inline(b.p)}</p>))}
    </div>
  )
}

const TAGS = {
  local: { Icon: Laptop, text: 'Mode local · calculé sur ton appareil, sans IA', bg: 'var(--yellow-bg)', fg: 'var(--yellow-deep)' },
  offline: { Icon: WifiOff, text: "Aperçu hors ligne · l'API ne répond pas ici, calculé sur ton appareil, sans IA", bg: 'var(--yellow-bg)', fg: 'var(--yellow-deep)' },
  error: { Icon: WifiOff, text: 'Erreur', bg: 'var(--red-bg)', fg: 'var(--red-deep)' },
}

function useIsMobile() {
  const [m, setM] = useState(() => window.matchMedia('(max-width: 639px)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)')
    const on = e => setM(e.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return m
}

async function callApi(session, body) {
  let res
  try {
    res = await fetch('/api/assistant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` },
      body: JSON.stringify(body),
    })
  } catch {
    return { offline: true }
  }
  // En `vite dev`, /api/* n'existe pas : la réponse n'est pas du JSON (ou 404). On le signale comme hors ligne.
  if (!(res.headers.get('content-type') || '').includes('application/json')) return { offline: true }
  const data = await res.json().catch(() => null)
  if (!data) return { offline: true }
  return { ok: res.ok, status: res.status, data }
}

export default function AssistantDock({ activePage, onNavigate }) {
  const { state } = useStore()
  const { user, session } = useAuth()
  const isMobile = useIsMobile()
  const isLocal = !!user?.local
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState([])
  const [conversation, setConversation] = useState(() => crypto.randomUUID())
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [remoteState, setApiState] = useState('unknown') // unknown | online | offline | nokey
  const apiState = isLocal ? 'local' : remoteState
  const [providers, setProviders] = useState([])
  const [provider, setProvider] = useState(() => localStorage.getItem(PROVIDER_KEY) || '')
  const scrollRef = useRef(null)
  const inputRef = useRef(null)

  const decisions = pendingDecisions(state)
  const firstName = (user?.user_metadata?.full_name || 'Marwann').split(' ')[0]
  const orbState = busy ? 'thinking' : 'idle'

  // À l'ouverture (connecté) : fournisseurs configurés côté serveur, sans les clés.
  useEffect(() => {
    if (!open || isLocal || apiState !== 'unknown') return
    let alive = true
    callApi(session, { info: true }).then(r => {
      if (!alive) return
      if (r.offline) return setApiState('offline')
      if (r.ok) {
        setProviders(r.data.providers || [])
        setApiState(r.data.providers?.length ? 'online' : 'nokey')
      } else setApiState(r.status === 401 ? 'offline' : 'online')
    })
    return () => { alive = false }
  }, [open, isLocal, apiState, session])

  useEffect(() => {
    if (!open) return
    const onKey = e => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey)
    const t = setTimeout(() => inputRef.current?.focus(), 250)
    return () => { window.removeEventListener('keydown', onKey); clearTimeout(t) }
  }, [open])

  useEffect(() => {
    const onOpen = () => setOpen(true)
    window.addEventListener('cockpit:assistant-open', onOpen)
    return () => window.removeEventListener('cockpit:assistant-open', onOpen)
  }, [])

  // Plein écran sur téléphone : la page derrière ne défile plus.
  useEffect(() => {
    if (!open || !isMobile) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [open, isMobile])

  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }, [messages, busy])

  const push = useCallback(m => setMessages(ms => [...ms, { id: uid(), ...m }]), [])

  const send = useCallback(async (text, shortcutId = null) => {
    const message = String(text || '').trim()
    if (!message || busy) return
    setInput('')
    const history = messages.filter(m => m.text && !m.tag).map(m => ({ role: m.role === 'user' ? 'user' : 'model', text: m.text }))
    push({ role: 'user', text: message })
    const apiMessage = SHORTCUTS.find(s => s.id === shortcutId)?.prompt || message

    const fallback = (tag, intro) => {
      const local = shortcutId ? localAnswer(shortcutId, state) : null
      push({
        role: 'bot', tag,
        text: local ? local.text : intro,
        cards: local?.cards || [],
        ...(local && intro && tag !== 'local' ? { note: intro } : {}),
      })
    }

    if (isLocal) {
      return fallback('local', "En mode local, tes données restent dans ce navigateur : l'IA, qui tourne sur le serveur, ne peut pas les lire. Connecte-toi à ton compte pour poser des questions libres. Les raccourcis ci-dessus marchent quand même, calculés ici.")
    }
    setBusy(true)
    const r = await callApi(session, { message: apiMessage, history, conversation, provider: provider || undefined })
    setBusy(false)
    if (r.offline) {
      setApiState('offline')
      return fallback('offline', "Je n'arrive pas à joindre l'assistant (en local, /api ne tourne qu'avec « vercel dev » ou sur Vercel). Les raccourcis restent disponibles, calculés sur ton appareil.")
    }
    if (!r.ok) {
      if (r.data?.code === 'no_key') {
        setApiState('nokey')
        return fallback('offline', r.data.error)
      }
      return push({ role: 'bot', tag: 'error', text: r.data?.error || 'Erreur inconnue.' })
    }
    setApiState('online')
    push({
      role: 'bot', text: r.data.reply, cards: r.data.cards || [], provider: r.data.provider,
      actions: (r.data.actions || []).map(a => ({ ...a, state: 'pending' })),
    })
  }, [busy, messages, push, isLocal, session, provider, state, conversation])

  const setAction = (msgId, actionId, patch) => setMessages(ms => ms.map(m => (m.id !== msgId ? m : { ...m, actions: m.actions.map(a => (a.id === actionId ? { ...a, ...patch } : a)) })))

  async function confirmAction(msgId, action) {
    setAction(msgId, action.id, { state: 'running', error: null })
    const r = await callApi(session, { confirm: { tool: action.tool, args: action.args } })
    if (r.ok) setAction(msgId, action.id, { state: 'done' })
    else setAction(msgId, action.id, { state: 'pending', error: r.offline ? "L'API ne répond pas : rien n'a été fait." : r.data?.error || 'Échec : rien n’a été fait.' })
  }

  const status = useMemo(() => {
    if (apiState === 'local') return { dot: 'var(--yellow-deep)', text: 'Mode local · raccourcis sans IA' }
    if (apiState === 'offline') return { dot: 'var(--yellow-deep)', text: 'Hors ligne · aperçu calculé ici' }
    if (apiState === 'nokey') return { dot: 'var(--yellow-deep)', text: 'Clé API à configurer' }
    const p = providers.find(x => x.id === provider) || providers[0]
    if (apiState === 'online' && p) return { dot: 'var(--green-deep)', text: providers.length > 1 ? p.model : `${p.label} · ${p.model}` }
    return { dot: 'var(--text-tertiary)', text: 'Connexion…' }
  }, [apiState, providers, provider])

  const empty = messages.length === 0
  const fabOffset = !isMobile && IMMERSIVE.has(activePage) ? { right: 412, bottom: 68 } : undefined

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-hidden={open}
        aria-label={decisions ? `Assistant IA : ${decisions} décision${decisions > 1 ? 's' : ''} en attente` : 'Ouvrir l’assistant IA'}
        className={`ai-fab liquid-glass ${isMobile ? 'ai-fab--mobile' : 'ai-fab--desktop'}`}
        style={fabOffset}
      >
        <Orb state={orbState} />
        {!isMobile && (
          <span className="ai-fab__label">
            <b>Assistant</b>
            <small>{busy ? 'Réfléchit…' : decisions ? `${decisions} décision${decisions > 1 ? 's' : ''} t’attend${decisions > 1 ? 'ent' : ''}` : 'Demande-moi'}</small>
          </span>
        )}
        {decisions > 0 && <span className="ai-fab__badge">{decisions > 9 ? '9+' : decisions}</span>}
      </button>

      <AnimatePresence>
        {open && (
          <>
            {!isMobile && (
              <motion.div className="ai-backdrop" onClick={() => setOpen(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} />
            )}
            <motion.aside
              role="dialog" aria-label="Assistant IA" aria-modal="true"
              className={`ai-panel ${isMobile ? 'ai-panel--mobile' : 'ai-panel--desktop'}`}
              initial={isMobile ? { y: '100%' } : { x: 40, opacity: 0, scale: 0.98 }}
              animate={isMobile ? { y: 0 } : { x: 0, opacity: 1, scale: 1 }}
              exit={isMobile ? { y: '100%' } : { x: 40, opacity: 0, scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 380, damping: 36 }}
            >
              <header className="ai-panel__head">
                <Orb state={orbState} size={34} />
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold leading-tight tracking-[-0.01em]">Assistant</p>
                  <p className="flex items-center gap-1.5 truncate text-[11.5px] text-[var(--text-tertiary)]">
                    <span className="ai-status-dot" style={{ background: status.dot }} />{busy ? 'Réfléchit…' : status.text}
                  </p>
                </div>
                {providers.length > 1 && (
                  <select
                    aria-label="Modèle"
                    value={provider || providers[0].id}
                    onChange={e => { setProvider(e.target.value); localStorage.setItem(PROVIDER_KEY, e.target.value) }}
                    className="h-[34px] max-w-[130px] rounded-full border border-[var(--border-soft)] bg-[var(--bg-card-soft)] px-3 text-xs font-semibold text-[var(--text-primary)] outline-none"
                  >
                    {providers.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
                  </select>
                )}
                {!empty && (
                  <button type="button" className="ai-icon-btn" aria-label="Nouvelle conversation" title="Nouvelle conversation" onClick={() => { setMessages([]); setConversation(crypto.randomUUID()) }}><RotateCcw size={15} /></button>
                )}
                <button type="button" className="ai-icon-btn" aria-label="Fermer" onClick={() => setOpen(false)}><X size={17} /></button>
              </header>

              <div className="ai-scroll" ref={scrollRef}>
                {decisions > 0 && (
                  <button type="button" className="ai-decision" onClick={() => { setOpen(false); onNavigate?.('agents') }}>
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15"><Bot size={17} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-semibold">{decisions} décision{decisions > 1 ? 's' : ''} d’agent{decisions > 1 ? 's' : ''} t’attend{decisions > 1 ? 'ent' : ''}</span>
                      <span className="block text-[11.5px] text-white/70">Rien ne démarre sans ton accord. Ouvrir la page Agents</span>
                    </span>
                    <ChevronRight size={17} className="shrink-0 opacity-80" />
                  </button>
                )}

                {empty && (
                  <div className="ai-hero">
                    <Orb state={orbState} />
                    <h2 className="text-[22px] font-semibold tracking-[-0.02em]">Bonjour {firstName}</h2>
                    <p className="mt-1.5 max-w-[320px] text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
                      Je lis ton Cockpit (tâches, rendez-vous, clients, projets) et je prépare les actions. Tu confirmes avant que j’écrive quoi que ce soit.
                    </p>
                    <div className="ai-grid mt-5">
                      {SHORTCUTS.map(s => {
                        const Icon = SHORTCUT_ICONS[s.id] || Sparkles
                        return (
                          <button key={s.id} type="button" className="ai-chip" disabled={busy} onClick={() => send(s.label, s.id)}>
                            <Icon size={15} className="shrink-0" />{s.label}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}

                {messages.map(m => (m.role === 'user' ? (
                  <div key={m.id} className="ai-msg-user">{m.text}</div>
                ) : (
                  <div key={m.id} className="ai-msg-bot">
                    <Orb />
                    <div className="ai-msg-body">
                      {m.tag && TAGS[m.tag] && (() => {
                        const t = TAGS[m.tag]
                        return <span className="ai-tag" style={{ background: t.bg, color: t.fg }}><t.Icon size={12} />{t.text}</span>
                      })()}
                      {m.note && <p className="text-[12.5px] leading-snug text-[var(--text-tertiary)]">{m.note}</p>}
                      <RichText text={m.text} />
                      <AssistantCards cards={m.cards} />
                      {m.actions?.map(a => (
                        <ConfirmCard key={a.id} action={a} onConfirm={() => confirmAction(m.id, a)} onCancel={() => setAction(m.id, a.id, { state: 'cancelled' })} />
                      ))}
                    </div>
                  </div>
                )))}

                {busy && (
                  <div className="ai-msg-bot">
                    <Orb state="thinking" />
                    <span className="ai-typing" aria-label="L’assistant réfléchit"><i /><i /><i /></span>
                  </div>
                )}
              </div>

              {!empty && (
                <div className="ai-chiprow">
                  {SHORTCUTS.map(s => {
                    const Icon = SHORTCUT_ICONS[s.id] || Sparkles
                    return <button key={s.id} type="button" className="ai-chip" disabled={busy} onClick={() => send(s.label, s.id)}><Icon size={14} />{s.label}</button>
                  })}
                </div>
              )}

              <form className="ai-compose" onSubmit={e => { e.preventDefault(); send(input) }}>
                <div className="ai-input">
                  <textarea
                    ref={inputRef} rows={1} value={input} maxLength={2000}
                    placeholder={isLocal ? 'Connecte-toi pour écrire…' : 'Demande ou dicte une tâche…'}
                    onChange={e => setInput(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input) } }}
                  />
                  <button type="submit" className="ai-send" aria-label="Envoyer" disabled={!input.trim() || busy}><ArrowUp size={18} /></button>
                </div>
                <p className="ai-foot">L’assistant propose, tu décides : aucune écriture, mission ou envoi sans ta confirmation.</p>
              </form>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  )
}
