// Notifications push côté navigateur : abonnement de cet appareil. Sur iPhone, cela ne marche que
// depuis l'app ajoutée à l'écran d'accueil (iOS 16.4 ou plus récent), et après un appui de l'utilisateur.
import { VAPID_PUBLIC_KEY } from './pushKey.js'

export function pushSupported() {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

export function isStandalone() {
  return typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true)
}

function keyBytes(base64url) {
  const b64 = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(b64), c => c.charCodeAt(0))
}

export async function currentSubscription() {
  if (!pushSupported()) return null
  const reg = await navigator.serviceWorker.getRegistration('/')
  return reg ? reg.pushManager.getSubscription() : null
}

// Demande l'autorisation puis abonne l'appareil. Renvoie { endpoint, keys } à enregistrer dans les réglages.
export async function enablePush() {
  if (!pushSupported()) throw new Error('Ce navigateur ne gère pas les notifications push.')
  const reg = await navigator.serviceWorker.register('/sw.js')
  await navigator.serviceWorker.ready
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw new Error('Notifications refusées : autorise-les dans les réglages de ton téléphone.')
  const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) })
  const json = sub.toJSON()
  return { endpoint: json.endpoint, keys: json.keys }
}

export async function disablePush() {
  const sub = await currentSubscription()
  if (!sub) return null
  await sub.unsubscribe()
  return sub.endpoint
}

// Nom lisible de l'appareil, pour la liste dans Intégrations.
export function deviceLabel() {
  const ua = navigator.userAgent
  return /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'PC' : 'Appareil'
}
