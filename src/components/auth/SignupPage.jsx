import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import { getAuthErrorMessage } from '@/lib/authErrors'
import AuthLayout, { BoutonPrincipal, Champ, Erreur } from './AuthLayout'

export default function SignupPage({ onNavigate, onCheckEmail, reussi }) {
  const [fullName, setFullName] = useState('')
  const [email, setEmail]       = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm]   = useState('')
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    if (password !== confirm) { setError('Les mots de passe ne correspondent pas.'); return }
    if (password.length < 6)  { setError('Le mot de passe doit contenir au moins 6 caractères.'); return }
    setLoading(true)
    try {
      const { data, error: err } = await supabase.auth.signUp({
        email,
        password,
        // Le lien de confirmation ramène sur ce site (sinon Supabase utilise sa « Site URL »).
        options: { data: { full_name: fullName }, emailRedirectTo: window.location.origin },
      })
      if (err) { setError(getAuthErrorMessage(err)); return }
      // Confirmation par email désactivée côté Supabase : la session est ouverte tout de suite.
      if (data?.session) return
      // Adresse déjà inscrite : Supabase répond sans erreur mais sans identité.
      if (data?.user && !data.user.identities?.length) {
        setError('Un compte existe déjà avec cette adresse : connecte-toi, ou utilise « Mot de passe oublié ».')
        return
      }
      onCheckEmail(email)
    } catch (err) {
      setError(getAuthErrorMessage(err, 'Connexion au serveur impossible.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout titre="Créer un compte" erreur={error} charge={loading} reussi={reussi}>
      <form onSubmit={handleSubmit} className="auth-champs">
        <Champ id="signup-name" label="Nom complet" type="text" required autoComplete="name" value={fullName} onChange={e => setFullName(e.target.value)} />
        <Champ id="signup-email" label="Email" type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} />
        <Champ id="signup-password" label="Mot de passe" type="password" required autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} />
        <Champ id="signup-confirm" label="Confirmer" type="password" required autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} />
        {error && (
          <Erreur>
            {error}
            <button type="button" onClick={() => onNavigate('local')} className="mt-1 block font-semibold underline">Continuer en local</button>
          </Erreur>
        )}
        <BoutonPrincipal charge={loading} enCours="Création…">Créer mon compte</BoutonPrincipal>
      </form>
      <div className="auth-liens"><button type="button" className="auth-lien" onClick={() => onNavigate('login')}>Déjà un compte ? Se connecter</button></div>
    </AuthLayout>
  )
}
