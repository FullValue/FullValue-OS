// Envoi du store vers Supabase sans écraser ce qu'un agent ou un autre appareil vient d'écrire.
// La ligne n'est remplacée que si elle n'a pas bougé depuis la dernière lecture (updated_at) ;
// sinon on relit, on fusionne et on réessaie. Même règle que les écritures MCP (server/mcp/state.js).
import { mergeStates } from './cloudSync.js'

/**
 * getLocal() : état local au moment de la fusion (il a pu changer pendant l'envoi).
 * onMerged(state) : appelé quand une fusion a eu lieu, pour que l'app affiche le résultat.
 * Renvoie { updatedAt, sent } ; lève une erreur si la base refuse ou si le conflit persiste.
 */
export async function pushState({ db, userId, clientId, snapshot, lastRemoteAt, getLocal, onMerged, attempts = 4 }) {
  let state = snapshot
  let seenAt = lastRemoteAt
  for (let i = 0; i < attempts; i++) {
    if (seenAt) {
      const { data, error } = await db.from('user_state')
        .update({ state, client_id: clientId, updated_at: new Date().toISOString() })
        .eq('user_id', userId).eq('updated_at', seenAt).select('updated_at')
      if (error) throw new Error(error.message)
      if (data?.length) return { updatedAt: data[0].updated_at, sent: state }
    }
    const { data: remote, error } = await db.from('user_state').select('state, updated_at').eq('user_id', userId).maybeSingle()
    if (error) throw new Error(error.message)
    if (!remote) {
      const { data, error: err } = await db.from('user_state').insert({ user_id: userId, state, client_id: clientId, updated_at: new Date().toISOString() }).select('updated_at')
      if (!err) return { updatedAt: data[0].updated_at, sent: state }
      if (err.code !== '23505') throw new Error(err.message)
      seenAt = null // un autre appareil vient de créer la ligne : on la relit
      continue
    }
    state = mergeStates(getLocal(), remote.state)
    onMerged(state)
    seenAt = remote.updated_at
  }
  throw new Error('Le Cockpit est modifié ailleurs en ce moment : nouvel essai au prochain changement.')
}
