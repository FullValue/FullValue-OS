/* global clients */
// Service en arrière-plan du Cockpit : affiche les notifications push, même app fermée.
// Volontairement sans cache : l'app se charge toujours depuis le réseau.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))

self.addEventListener('push', event => {
  let data
  try { data = event.data.json() } catch { data = { body: event.data ? event.data.text() : '' } }
  event.waitUntil(self.registration.showNotification(data.title || 'Le Cockpit', {
    body: data.body || '', icon: '/icon-192.png', badge: '/icon-192.png', tag: data.tag || undefined, data: { url: data.url || '/' },
  }))
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => (list[0] ? list[0].focus() : clients.openWindow(event.notification.data?.url || '/'))))
})
