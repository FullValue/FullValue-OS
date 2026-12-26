import { useState } from 'react'
import AuthLayout, { BoutonPrincipal, Champ, Erreur } from './AuthLayout'

export default function AccessCodePage({ onUnlock, onBack, reussi }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')

  function handleSubmit(event) {
    event.preventDefault()
    if (!/^\d{4}$/.test(code)) {
      setError('Entre un code composé de 4 chiffres.')
      return
    }
    if (!onUnlock(code)) {
      setError('Code incorrect.')
      setCode('')
    }
  }

  return (
    <AuthLayout titre="Accès privé" texte="Entre ton code à 4 chiffres. Tes données restent dans ce navigateur." erreur={error} reussi={reussi}>
      <form onSubmit={handleSubmit} className="auth-champs">
        <Champ
          id="access-code"
          label="Code d’accès"
          type="password"
          inputMode="numeric"
          pattern="[0-9]{4}"
          maxLength={4}
          autoComplete="one-time-code"
          autoFocus
          value={code}
          onChange={event => {
            setCode(event.target.value.replace(/\D/g, '').slice(0, 4))
            setError('')
          }}
        />
        {error && <Erreur>{error}</Erreur>}
        <BoutonPrincipal>Ouvrir le Cockpit</BoutonPrincipal>
      </form>
      {onBack && <div className="auth-liens"><button type="button" className="auth-lien" onClick={onBack}>Se connecter pour synchroniser</button></div>}
    </AuthLayout>
  )
}
