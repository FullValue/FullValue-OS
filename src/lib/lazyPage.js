// Page chargée à la demande. Après un déploiement, un onglet resté ouvert peut réclamer un fichier
// qui n'existe plus : on recharge alors la page une fois pour récupérer la nouvelle version.
import { lazy } from 'react'

const KEY = 'cockpit:chunk-reload'

export function lazyPage(load) {
  return lazy(() => load().then(
    mod => { sessionStorage.removeItem(KEY); return mod },
    err => {
      if (!sessionStorage.getItem(KEY)) {
        sessionStorage.setItem(KEY, '1')
        window.location.reload()
        return new Promise(() => {})
      }
      throw err
    },
  ))
}
