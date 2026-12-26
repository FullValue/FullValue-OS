import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { getAuthErrorMessage } from '@/lib/authErrors'
import AuthLayout, { Erreur } from './AuthLayout'

const RESEND_DELAY = 60

export default function CheckEmailPage({ email, onNavigate }) {
  const [cooldown, setCooldown] = useState(RESEND_DELAY)
  const [sending, setSending] = useState(false)
  const [message, setMessage] = useState(null)

  useEffect(() => {
    if (cooldown <= 0) return
    const t = setTimeout(() => setCooldown(c => c - 1), 1000)
    return () => clearTimeout(t)
  }, [cooldown])

  async function resend() {
    if (!email) return
    setSending(true)
    setMessage(null)
    try {
      const { error } = await supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo: window.location.origin } })
      setMessage(error ? { tone: 'error', text: getAuthErrorMessage(error) } : { tone: 'ok', text: 'Email renvoyé.' })
      if (!error) setCooldown(RESEND_DELAY)
    } catch (err) {
      setMessage({ tone: 'error', text: getAuthErrorMessage(err, 'Connexion au serveur impossible.') })
    } finally {
      setSending(false)
    }
  }

  return (
    <AuthLayout
      titre="Vérifie ta boîte mail"
      texte={<>On a envoyé un lien de confirmation{email ? <> à <strong>{email}</strong></> : ''}. Clique dessus pour activer ton compte.</>}
      erreur={message?.tone === 'error' ? message.text : ''}
      charge={sending}
    >
      <ul className="space-y-1.5 text-sm" style={{ color: 'var(--text-secondary)' }}>
        <li>Regarde aussi dans <strong>Spam</strong> et <strong>Promotions</strong> (expéditeur Supabase Auth).</li>
        <li>Ouvre le lien <strong>sur cet appareil, dans ce navigateur</strong> : tes données de l’accès invité y sont, elles seront envoyées dans ton compte à la première connexion.</li>
      </ul>
      {email && (
        <button type="button" className="auth-bouton mt-5" onClick={resend} disabled={cooldown > 0 || sending}>
          {cooldown > 0 ? `Renvoyer l’email (${cooldown} s)` : 'Renvoyer l’email'}
        </button>
      )}
      {message && (message.tone === 'ok' ? <p role="status" className="auth-succes mt-3">{message.text}</p> : <div className="mt-3"><Erreur>{message.text}</Erreur></div>)}
      <div className="auth-liens">
        <button type="button" className="auth-lien" onClick={() => onNavigate('login')}>Retour à la connexion</button>
        <button type="button" className="auth-lien" onClick={() => onNavigate('local')}>Continuer en local</button>
      </div>
    </AuthLayout>
  )
}
