import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import { getAuthErrorMessage } from '@/lib/authErrors'
import AuthLayout, { BoutonPrincipal, Champ, Erreur } from './AuthLayout'

export default function LoginPage({ onNavigate, onCheckEmail, reussi }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [linkSent, setLinkSent] = useState(false)
  const [unconfirmed, setUnconfirmed] = useState(false)

  // Connexion sans mot de passe : un lien envoyé par email (crée le compte s'il n'existe pas).
  async function sendMagicLink() {
    setError('')
    if (!/^\S+@\S+\.\S+$/.test(email)) { setError('Saisis ton email d’abord.'); return }
    setLoading(true)
    try {
      const { error: err } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin } })
      if (err) setError(getAuthErrorMessage(err))
      else setLinkSent(true)
    } catch (err) {
      setError(getAuthErrorMessage(err, 'Connexion au serveur impossible.'))
    } finally {
      setLoading(false)
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const { error: err } = await supabase.auth.signInWithPassword({ email, password })
      setUnconfirmed(!!err && /email not confirmed/i.test(err.message || ''))
      if (err) setError(getAuthErrorMessage(err))
    } catch (err) {
      setError(getAuthErrorMessage(err, 'Connexion au serveur impossible.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout titre="Content de te revoir" texte="Connecte-toi pour retrouver ton Cockpit sur tous tes appareils." erreur={error} charge={loading} reussi={reussi}>
      <form onSubmit={handleSubmit} className="auth-champs">
        <Champ id="login-email" label="Email" type="email" required autoComplete="email" placeholder="toi@exemple.com" value={email} onChange={e => setEmail(e.target.value)} />
        <Champ id="login-password" label="Mot de passe" type="password" required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} />
        {error && (
          <Erreur>
            {error}
            {unconfirmed && (
              <button type="button" onClick={() => onCheckEmail(email)} className="mt-1 block font-semibold underline">Renvoyer l’email de confirmation</button>
            )}
          </Erreur>
        )}
        <BoutonPrincipal charge={loading} enCours="Vérification…">Se connecter</BoutonPrincipal>
      </form>

      {linkSent && <p role="status" className="auth-succes mt-3">Lien envoyé à {email}. Ouvre-le sur cet appareil pour te connecter.</p>}
      <div className="auth-liens">
        <button type="button" className="auth-lien" onClick={sendMagicLink} disabled={loading}>Recevoir un lien de connexion</button>
        <button type="button" className="auth-lien" onClick={() => onNavigate('forgot')}>Mot de passe oublié</button>
        <button type="button" className="auth-lien" onClick={() => onNavigate('signup')}>Créer un compte</button>
        <button type="button" className="auth-lien" onClick={() => onNavigate('local')}>Continuer en local</button>
      </div>
    </AuthLayout>
  )
}
