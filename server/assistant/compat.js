// Fournisseur « compatible OpenAI » (POST {base}/chat/completions avec « tools ») : OpenRouter, Groq,
// Mistral, OpenAI, OpenCode Go… Configuré uniquement par variables d'environnement côté serveur.
import { randomUUID } from 'node:crypto'

export class ProviderError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

function frenchError(label, status, detail) {
  if (status === 401 || status === 403) return `Clé refusée par ${label} (ou abonnement non couvert) : vérifie la variable d'environnement.`
  if (status === 404) return `${label} : adresse ou modèle introuvable, vérifie ASSISTANT_COMPAT_URL et ASSISTANT_COMPAT_MODEL.`
  if (status === 429) return `${label} : limite d'usage atteinte pour le moment, réessaie plus tard.`
  if (status >= 500) return `${label} ne répond pas pour le moment.`
  return `${label} a refusé la requête (${status}) : ${String(detail).slice(0, 200)}`
}

export function compatProvider({ id = 'compat', label, url, key, model }) {
  const base = url.replace(/\/+$/, '')
  const opencode = /(^|\.)opencode\.ai$/i.test(new URL(base).hostname)
  return {
    id, label, model,
    start({ system, history, message, conversation }) {
      return {
        // OpenCode Go demande un identifiant de session stable par conversation (en-tête x-opencode-session).
        session: conversation || randomUUID(),
        messages: [{ role: 'system', content: system }, ...history.map(h => ({ role: h.role === 'model' ? 'assistant' : 'user', content: h.text })), { role: 'user', content: message }],
      }
    },
    async step(convo, tools) {
      const res = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json', Authorization: `Bearer ${key}`,
          // Identification honnête du client, comme le demandent OpenCode Go et OpenRouter.
          'User-Agent': 'le-cockpit-assistant/1.0', 'X-Title': 'Le Cockpit',
          ...(opencode ? { 'x-opencode-session': convo.session } : {}),
        },
        body: JSON.stringify({
          model, messages: convo.messages, temperature: 0.4, max_tokens: 2048,
          ...(tools.length ? { tools: tools.map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters || { type: 'object', properties: {} } } })), tool_choice: 'auto' } : {}),
        }),
      })
      const text = await res.text()
      let data = null
      try { data = JSON.parse(text) } catch { /* non JSON */ }
      if (!res.ok) throw new ProviderError(frenchError(label, res.status, data?.error?.message || text), res.status)
      const msg = data?.choices?.[0]?.message
      if (!msg) throw new ProviderError(`${label} n'a pas répondu.`, 502)
      convo.messages.push({ role: 'assistant', content: msg.content ?? '', ...(msg.tool_calls?.length ? { tool_calls: msg.tool_calls } : {}) })
      const calls = (msg.tool_calls || []).map(c => {
        let args
        try { args = c.function?.arguments ? JSON.parse(c.function.arguments) : {} } catch { args = {} }
        return { id: c.id, name: c.function?.name, args }
      })
      return { text: typeof msg.content === 'string' ? msg.content.trim() : '', calls }
    },
    addResults(convo, results) {
      for (const r of results) convo.messages.push({ role: 'tool', tool_call_id: r.id, content: JSON.stringify(r.response) })
    },
  }
}
