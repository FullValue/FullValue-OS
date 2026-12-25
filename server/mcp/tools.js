// Outils MCP du Cockpit. Chaque outil reçoit `ctx` = { db, userId, actorLabel }.
// `db` est un client Supabase service role : il contourne la RLS, donc chaque
// requête filtre explicitement sur ctx.userId.
// Tous les outils agissent sur le store de l'app (user_state) ; seul le journal lit une table SQL (activity_log).

import { COCKPIT_TOOLS } from './cockpit.js'
import { MISSION_TOOLS } from './missions.js'
import { MODULE_TOOLS } from './modules.js'
import { QG_TOOLS } from './qg.js'
import { CERVEAU_TOOLS } from './cerveau.js'

function unwrap({ data, error }) {
  if (error) throw new Error(error.message)
  return data
}

const JOURNAL_TOOL = {
  name: 'journal_activite',
  description: "Dernières actions des agents sur le Cockpit (toi, Claude, Codex, Muse…).",
  inputSchema: { type: 'object', properties: { limit: { type: 'integer', minimum: 1, maximum: 100 } } },
  async run(args, ctx) {
    return unwrap(await ctx.db.from('activity_log').select('*').eq('user_id', ctx.userId).order('created_at', { ascending: false }).limit(args.limit ?? 20))
  },
}

export const TOOLS = [...COCKPIT_TOOLS, ...MISSION_TOOLS, ...MODULE_TOOLS, ...QG_TOOLS, ...CERVEAU_TOOLS, JOURNAL_TOOL]
