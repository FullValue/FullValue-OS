// Compte propriétaire du Cockpit (cron, bot Telegram) : celui dont l'email est COCKPIT_OWNER_EMAIL
// (ancien nom accepté : WHATSAPP_OWNER_EMAIL). Sans email, l'unique compte synchronisé.
let ownerCache = null
export async function resolveOwnerId(db, email = process.env.COCKPIT_OWNER_EMAIL || process.env.WHATSAPP_OWNER_EMAIL) {
  if (!email) {
    const { data, error } = await db.from('user_state').select('user_id').limit(2)
    if (error) throw error
    if (data?.length === 1) return data[0].user_id
    throw new Error('COCKPIT_OWNER_EMAIL doit être défini (plusieurs comptes ou aucun).')
  }
  if (ownerCache?.email === email) return ownerCache.id
  const { data, error } = await db.auth.admin.listUsers({ perPage: 1000 })
  if (error) throw error
  const user = data.users.find(u => u.email?.toLowerCase() === email.toLowerCase())
  if (!user) throw new Error(`Aucun compte Cockpit pour ${email}.`)
  ownerCache = { email, id: user.id }
  return user.id
}
