// Vidéo et prédictions d'une analyse : stockage du compte si tu es connecté, sinon cet appareil (IndexedDB).
import { supabase } from '@/lib/supabase'
import { CREATIVE_BUCKET, removeCreativeFiles, uploadCreativeFile } from '@/lib/studio'

const LOCAL = 'local:'

function base(mode, action) {
  return new Promise((ok, ko) => {
    const o = indexedDB.open('cockpit-cerveau', 1)
    o.onupgradeneeded = () => o.result.createObjectStore('fichiers')
    o.onerror = () => ko(new Error('Stockage de cet appareil indisponible.'))
    o.onsuccess = () => {
      const t = o.result.transaction('fichiers', mode)
      const r = action(t.objectStore('fichiers'))
      t.oncomplete = () => { o.result.close(); ok(r.result) }
      t.onerror = t.onabort = () => { o.result.close(); ko(new Error('Place insuffisante sur cet appareil.')) }
    }
  })
}

export async function garderFichier(file, userId) {
  if (userId) return uploadCreativeFile(file, userId, 'cerveau')
  const cle = LOCAL + crypto.randomUUID()
  await base('readwrite', s => s.put(file, cle))
  return cle
}

// Adresse lisible par une balise vidéo. Pour un fichier local, à libérer avec URL.revokeObjectURL.
export async function adresseFichier(chemin) {
  if (!chemin) return null
  if (chemin.startsWith(LOCAL)) {
    const f = await base('readonly', s => s.get(chemin))
    return f ? URL.createObjectURL(f) : null
  }
  const { data } = await supabase.storage.from(CREATIVE_BUCKET).createSignedUrl(chemin, 3600)
  return data?.signedUrl || null
}

export async function lireFichier(chemin) {
  const url = await adresseFichier(chemin)
  if (!url) throw new Error('Les prédictions de cette analyse sont introuvables sur cet appareil.')
  try {
    const r = await fetch(url)
    if (!r.ok) throw new Error('Les prédictions n’ont pas pu être chargées.')
    return await r.arrayBuffer()
  } finally { if (url.startsWith('blob:')) URL.revokeObjectURL(url) }
}

export async function supprimerFichiers(chemins) {
  const liste = chemins.filter(Boolean)
  await Promise.all(liste.filter(c => c.startsWith(LOCAL)).map(c => base('readwrite', s => s.delete(c))))
  await removeCreativeFiles(liste.filter(c => !c.startsWith(LOCAL)))
}
