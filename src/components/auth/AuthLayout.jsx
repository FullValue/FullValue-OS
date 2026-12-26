import { useEffect, useRef, useState } from 'react'
import { AlertCircle, Loader2 } from 'lucide-react'
import AppearanceMenu from '@/components/ui/AppearanceMenu'
import { ETAT, adresseComplete, adresseIncomplete } from '@/lib/pip'
import { PipCorps, PipMains } from './Pip'
import './pip.css'

const maintenant = () => performance.now() / 1000

// Page d'accès : la carte, et Pip derrière elle, qui réagit aux champs. `erreur`, `charge` et `reussi` viennent du formulaire.
export default function AuthLayout({ titre, texte, erreur = '', charge = false, reussi = false, children }) {
  const etat = useRef({ ...ETAT, longueur: 0 })
  useEffect(() => { Object.assign(etat.current, { charge, reussi }) }, [charge, reussi])
  useEffect(() => { if (erreur) etat.current.erreurA = maintenant() }, [erreur])

  const regarder = cible => {
    const champ = cible instanceof HTMLInputElement
    Object.assign(etat.current, { champ, secret: champ && cible.type === 'password', longueur: champ && cible.type !== 'password' ? cible.value.length : 0, actifA: maintenant() })
  }
  return (
    <main className="auth-page fond-app">
      <div className="fixed right-4 top-4 z-40"><AppearanceMenu className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--bg-card)] text-[var(--text-secondary)] shadow-[var(--shadow-card)] hover:text-[var(--text-primary)]" /></div>
      <div
        className="auth-bloc"
        onFocus={e => regarder(e.target)}
        onBlur={e => {
          regarder(e.relatedTarget)
          if (e.target.type === 'email' && adresseIncomplete(e.target.value)) etat.current.erreurA = maintenant()
        }}
        onInput={e => {
          regarder(e.target)
          const complete = e.target.type === 'email' && adresseComplete(e.target.value)
          if (complete && !etat.current.complete) etat.current.joieA = maintenant()
          Object.assign(etat.current, { complete, frappeA: maintenant() })
        }}
        onInvalidCapture={() => { etat.current.erreurA = maintenant() }}
        onPointerOver={e => { etat.current.survol = !!e.target.closest('[type="submit"]') }}
        onPointerLeave={() => { etat.current.survol = false }}
      >
        <div className="pip-scene" data-pip-scene aria-hidden="true">
          <div className="pip-derriere"><PipCorps etatRef={etat} /></div>
          <div className="pip-devant"><PipMains /></div>
        </div>
        <section className="auth-carte">
          <p className="auth-surtitre">Le Cockpit</p>
          <h1 className="auth-titre">{reussi ? 'Bon retour !' : titre}</h1>
          {texte && !reussi && <p className="auth-texte">{texte}</p>}
          <div inert={reussi} className="mt-7">{children}</div>
        </section>
      </div>
    </main>
  )
}

// Champ en pilule : le libellé à gauche, la valeur à droite, l'indication au bout si l'adresse quittée est incomplète.
export function Champ({ id, label, onChange, ...props }) {
  const [incomplete, setIncomplete] = useState(false)
  const indication = incomplete ? 'Adresse incomplète' : ''
  return (
    <div className="auth-champ" data-erreur={indication ? '' : undefined}>
      <label htmlFor={id}>{label}</label>
      <input id={id} aria-invalid={indication ? true : undefined} aria-describedby={indication ? `${id}-indication` : undefined}
        onBlur={e => setIncomplete(props.type === 'email' && adresseIncomplete(e.target.value))}
        onChange={e => { setIncomplete(false); onChange(e) }} {...props} />
      {indication && <span id={`${id}-indication`} className="auth-indication">{indication}</span>}
    </div>
  )
}

export function BoutonPrincipal({ charge, enCours, children }) {
  return (
    <button type="submit" className="auth-bouton" disabled={charge}>
      {charge ? <><Loader2 size={18} className="animate-spin" aria-hidden="true" /> {enCours}</> : children}
    </button>
  )
}

export function Erreur({ id, children }) {
  return <div id={id} role="alert" className="auth-erreur"><AlertCircle size={16} aria-hidden="true" /><div>{children}</div></div>
}
