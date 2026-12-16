// Notifications push sur cet appareil : brief du matin, décisions d'agents, rappels de rendez-vous, de prière
// et d'habitude. L'abonnement est enregistré dans les réglages privés et part avec la synchro du compte.
import { useEffect, useState } from 'react'
import { BellRing, Check, X } from 'lucide-react'
import { useStore } from '@/store/useStore'
import { useAuth } from '@/contexts/AuthContext'
import { toast } from '@/lib/toast'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { pushSupported, isStandalone, currentSubscription, enablePush, disablePush, deviceLabel } from '@/lib/push'

function Row({ ok, children }) {
  return (
    <li className="flex items-start gap-2">
      <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full" style={{ background: ok ? 'var(--green-bg)' : 'var(--yellow-bg)', color: ok ? 'var(--green-deep)' : 'var(--yellow-deep)' }}>
        {ok ? <Check size={10} /> : <X size={10} />}
      </span>
      <span className="min-w-0">{children}</span>
    </li>
  )
}

export default function PushNotifications() {
  const { state, dispatch } = useStore()
  const { session, user } = useAuth()
  const subs = state.settings?.pushSubscriptions || []
  const [endpoint, setEndpoint] = useState(null)
  const [busy, setBusy] = useState(false)
  const supported = pushSupported()
  const ios = typeof navigator !== 'undefined' && /iPhone|iPad/.test(navigator.userAgent)
  const cloud = user && !user.local
  const here = !!endpoint && subs.some(s => s.endpoint === endpoint)

  useEffect(() => { currentSubscription().then(s => setEndpoint(s?.endpoint || null)).catch(() => {}) }, [])

  const save = list => dispatch({ type: 'UPDATE_SETTINGS', payload: { pushSubscriptions: list } })

  async function enable() {
    setBusy(true)
    try {
      const sub = await enablePush()
      setEndpoint(sub.endpoint)
      save([...subs.filter(s => s.endpoint !== sub.endpoint), { ...sub, label: deviceLabel(), createdAt: new Date().toISOString() }])
      toast.success('Notifications activées sur cet appareil')
    } catch (err) { toast.error(err.message) }
    setBusy(false)
  }
  async function disable() {
    setBusy(true)
    try {
      const gone = await disablePush()
      save(subs.filter(s => s.endpoint !== (gone || endpoint)))
      setEndpoint(null)
    } catch (err) { toast.error(err.message) }
    setBusy(false)
  }
  async function test() {
    setBusy(true)
    try {
      const res = await fetch('/api/agents-notify', { method: 'POST', headers: { Authorization: `Bearer ${session?.access_token}` } })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error || `Le serveur a répondu ${res.status}.`)
      toast.success('Notification envoyée', { description: 'Elle arrive dans quelques secondes.' })
    } catch (err) { toast.error(err.message) }
    setBusy(false)
  }

  return (
    <Card className="space-y-3 p-5">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: 'var(--accent)' }}><BellRing size={18} /></span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-[var(--text-primary)]">Notifications sur cet appareil</p>
          <p className="text-xs text-[var(--text-tertiary)]">Brief du matin, décisions d'agents, rappels de rendez-vous, de prière et d'habitude, même app fermée.</p>
        </div>
      </div>
      <ul className="space-y-1.5 text-xs text-[var(--text-secondary)]">
        <Row ok={cloud}>{cloud ? 'Connecté à ton compte.' : 'Connecte-toi à ton compte : en mode local, le serveur ne peut rien t’envoyer.'}</Row>
        {ios && <Row ok={isStandalone()}>{isStandalone() ? 'Ouvert depuis l’écran d’accueil.' : 'Sur iPhone, ouvre le Cockpit depuis son icône de l’écran d’accueil (Partager → Sur l’écran d’accueil), pas depuis Safari.'}</Row>}
        <Row ok={supported}>{supported ? 'Ce navigateur gère les notifications.' : 'Ce navigateur ne gère pas les notifications push.'}</Row>
        <Row ok={here}>{here ? 'Notifications activées ici.' : 'Pas encore activées sur cet appareil.'}</Row>
      </ul>
      <div className="flex flex-wrap gap-2">
        {!here && <Button size="sm" onClick={enable} disabled={busy || !supported || !cloud}>Activer les notifications</Button>}
        {here && <Button size="sm" onClick={test} disabled={busy}>Tester</Button>}
        {here && <Button size="sm" variant="outline" onClick={disable} disabled={busy}>Désactiver ici</Button>}
      </div>
      {subs.length > 0 && <p className="text-[11px] text-[var(--text-tertiary)]">Appareils abonnés : {subs.map(s => s.label || 'Appareil').join(', ')}.</p>}
    </Card>
  )
}
