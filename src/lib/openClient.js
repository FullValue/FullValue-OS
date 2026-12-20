// Ouvre la fiche d'un client dans l'espace Clients, depuis n'importe quelle page.
// ClientSpace lit l'id au montage (sessionStorage) ou l'écoute s'il est déjà affiché (événement).
export function openClient(id, onNavigate) {
  sessionStorage.setItem('cockpit:open-client', id)
  window.dispatchEvent(new CustomEvent('cockpit:open-client', { detail: id }))
  onNavigate('ulycom_clients')
}
