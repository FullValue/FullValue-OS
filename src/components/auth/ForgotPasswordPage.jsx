import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import { getAuthErrorMessage } from '@/lib/authErrors'
import AuthLayout, { BoutonPrincipal, Champ, Erreur } from './AuthLayout'

export default function ForgotPasswordPage({ onNavigate }) {
  const [email, setEmail]   = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent]     = useState(false)
  const [error, setError]   = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const { error: err } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin,
      })
      if (err) { setError(getAuthErrorMessage(err)); return }
      setSent(true)
    } catch (err) {
      setError(getAuthErrorMessage(err, 'Connexion au serveur impossible.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout titre="Mot de passe oublié" texte="Saisis ton email, tu recevras un lien pour en choisir un nouveau." erreur={error} charge={loading}>
      {sent ? (
        <p role="status" className="auth-succes">Email envoyé. Vérifie ta boîte de réception.</p>
      ) : (
        <form onSubmit={handleSubmit} className="auth-champs">
          <Champ id="forgot-email" label="Email" type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} />
          {error && <Erreur>{error}</Erreur>}
          <BoutonPrincipal charge={loading} enCours="Envoi…">Envoyer le lien</BoutonPrincipal>
        </form>
      )}
      <div className="auth-liens"><button type="button" className="auth-lien" onClick={() => onNavigate('login')}>Retour à la connexion</button></div>
    </AuthLayout>
  )
}
