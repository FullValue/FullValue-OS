import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import { getAuthErrorMessage } from '@/lib/authErrors'
import AuthLayout, { BoutonPrincipal, Champ, Erreur } from './AuthLayout'

// Affiché après un clic sur le lien « mot de passe oublié » reçu par email.
export default function UpdatePasswordPage({ onDone }) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    if (password.length < 6) { setError('Au moins 6 caractères.'); return }
    if (password !== confirm) { setError('Les mots de passe ne correspondent pas.'); return }
    setLoading(true)
    const { error: err } = await supabase.auth.updateUser({ password })
    setLoading(false)
    if (err) setError(getAuthErrorMessage(err))
    else onDone()
  }

  return (
    <AuthLayout titre="Nouveau mot de passe" texte="Choisis le mot de passe de ton compte Cockpit." erreur={error} charge={loading}>
      <form onSubmit={handleSubmit} className="auth-champs">
        <Champ id="new-password" label="Mot de passe" type="password" required autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} />
        <Champ id="new-password-confirm" label="Confirmer" type="password" required autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} />
        {error && <Erreur>{error}</Erreur>}
        <BoutonPrincipal charge={loading} enCours="Enregistrement…">Enregistrer</BoutonPrincipal>
      </form>
    </AuthLayout>
  )
}
