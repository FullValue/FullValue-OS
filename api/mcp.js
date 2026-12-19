// Fonction Vercel : point d'entrée MCP du Cockpit (POST /api/mcp).
import { handleRpc } from '../server/mcp/protocol.js'
import { resolveContext, serviceClient } from '../server/mcp/auth.js'
import { readState } from '../server/mcp/state.js'
import { buildBrief } from '../src/lib/brief.js'
import { toolAllowed } from '../src/lib/mcpScopes.js'
import assistantHandler from '../server/assistant/handler.js'

export default async function handler(req, res) {
  // POST /api/assistant (réécrit ici par vercel.json) : assistant IA du panneau, authentifié par la session Supabase.
  if (req.query?.assistant !== undefined) return assistantHandler(req, res)
  // GET /api/brief?key=<jeton> (réécrit ici par vercel.json) : brief du jour en texte brut, pour les agents
  // personnels qui ne parlent pas MCP mais savent ouvrir une URL. Lecture seule. Pas de fichier api/ à part :
  // le nombre de fonctions Vercel est limité.
  const brief = req.method === 'GET' && req.query?.brief !== undefined
  if (req.method !== 'POST' && !brief) {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Utilise POST (MCP Streamable HTTP, sans état).' })
  }

  let ctx
  try {
    // Jeton en en-tête (Claude Code, Codex) ou dans l'URL ?key= (connecteurs Claude.ai et ChatGPT, sans en-tête possible).
    const key = typeof req.query?.key === 'string' ? req.query.key : null
    ctx = await resolveContext(req.headers.authorization || (key ? `Bearer ${key}` : ''), serviceClient())
  } catch (err) {
    return res.status(500).json({ error: err.message })
  }
  if (!ctx) {
    res.setHeader('WWW-Authenticate', 'Bearer')
    return res.status(401).json({ error: 'Jeton MCP manquant ou invalide.' })
  }

  if (brief) {
    res.setHeader('Cache-Control', 'no-store')
    if (!toolAllowed(ctx.scope, 'brief_du_jour', true)) return res.status(403).json({ error: 'Ce jeton ne donne pas accès au brief.' })
    try {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8')
      return res.status(200).send(buildBrief((await readState(ctx)).state).text)
    } catch (err) {
      return res.status(500).json({ error: err.message })
    }
  }

  let body = req.body
  if (typeof body === 'string') {
    try { body = JSON.parse(body) } catch {
      return res.status(400).json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON invalide' } })
    }
  }

  const reply = await handleRpc(body, ctx)
  if (!reply) return res.status(202).end()
  return res.status(200).json(reply)
}
