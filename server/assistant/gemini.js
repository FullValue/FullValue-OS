// Appel REST à l'API Gemini (generateContent) avec function calling. Pas de SDK : un fetch suffit
// et évite une dépendance de plus dans la fonction Vercel. Format vérifié sur la doc officielle
// (aistudio.google.com/docs/function-calling et /docs/thought-signatures, décembre 2026).
const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models'
export const DEFAULT_MODEL = 'gemini-3.8-flash'

// Gemini accepte un sous-ensemble d'OpenAPI pour « parameters » : on garde les clés connues,
// le reste (pattern, maxItems, maxLength…) passe dans la description ou disparaît.
const KEEP = ['type', 'description', 'enum', 'minimum', 'maximum', 'format']
export function toGeminiSchema(schema) {
  if (!schema || typeof schema !== 'object') return undefined
  const out = {}
  for (const k of KEEP) if (schema[k] !== undefined) out[k] = schema[k]
  if (schema.pattern && !out.description) out.description = schema.pattern === '^\\d{4}-\\d{2}-\\d{2}$' ? 'Date AAAA-MM-JJ' : `Format : ${schema.pattern}`
  if (schema.type === 'array') out.items = toGeminiSchema(schema.items) || { type: 'string' }
  if (schema.type === 'object' && schema.properties) {
    const props = Object.entries(schema.properties)
    if (!props.length) return undefined
    out.properties = Object.fromEntries(props.map(([k, v]) => [k, toGeminiSchema(v) || { type: 'string' }]))
    const req = (schema.required || []).filter(r => schema.properties[r])
    if (req.length) out.required = req
  }
  return out
}

export function functionDeclaration(tool, extra = {}) {
  const parameters = toGeminiSchema(extra.inputSchema || tool.inputSchema)
  return { name: tool.name, description: extra.description || tool.description, ...(parameters ? { parameters } : {}) }
}

export class GeminiError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

function frenchError(status, detail) {
  if (status === 400 && /api key/i.test(detail)) return 'Clé Gemini refusée : vérifie GEMINI_API_KEY dans Vercel.'
  if (status === 401 || status === 403) return 'Clé Gemini refusée ou sans accès à ce modèle : vérifie GEMINI_API_KEY et le projet Google.'
  if (status === 404) return 'Modèle Gemini introuvable : vérifie GEMINI_MODEL.'
  if (status === 429) return 'Quota Gemini atteint pour le moment : réessaie dans une minute.'
  if (status >= 500) return 'Gemini ne répond pas pour le moment : réessaie dans un instant.'
  return `Gemini a refusé la requête (${status}) : ${String(detail).slice(0, 200)}`
}

// Un appel generateContent. `contents` est renvoyé tel quel à chaque tour : les parts du modèle
// (et leur thoughtSignature) doivent repartir inchangées, sinon Gemini 3+ répond 4xx.
export async function generate({ apiKey, model = DEFAULT_MODEL, system, contents, tools, signal }) {
  const res = await fetch(`${ENDPOINT}/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents,
      ...(tools?.length ? { tools: [{ functionDeclarations: tools }], toolConfig: { functionCallingConfig: { mode: 'AUTO' } } } : {}),
      generationConfig: { temperature: 0.4, maxOutputTokens: 2048 },
    }),
    signal,
  })
  const text = await res.text()
  let data = null
  try { data = JSON.parse(text) } catch { /* réponse non JSON */ }
  if (!res.ok) throw new GeminiError(frenchError(res.status, data?.error?.message || text), res.status)
  const candidate = data?.candidates?.[0]
  if (!candidate?.content) {
    const reason = data?.promptFeedback?.blockReason || candidate?.finishReason || 'réponse vide'
    throw new GeminiError(`Gemini n'a pas répondu (${reason}).`, 502)
  }
  return { content: candidate.content, finishReason: candidate.finishReason, usage: data.usageMetadata || null }
}

// Interface commune des fournisseurs (voir providers.js) : start → step (texte + appels d'outils) → addResults.
export function geminiProvider({ key, model = DEFAULT_MODEL }) {
  return {
    id: 'gemini', label: 'Google Gemini', model,
    start({ system, history, message }) {
      return { system, contents: [...history.map(h => ({ role: h.role, parts: [{ text: h.text }] })), { role: 'user', parts: [{ text: message }] }] }
    },
    async step(convo, tools) {
      const { content } = await generate({ apiKey: key, model, system: convo.system, contents: convo.contents, tools })
      // Le contenu du modèle repart tel quel au tour suivant (thoughtSignature comprise).
      convo.contents.push(content)
      const parts = content.parts || []
      return {
        text: parts.filter(p => typeof p.text === 'string' && !p.thought).map(p => p.text).join('').trim(),
        calls: parts.filter(p => p.functionCall).map(p => ({ id: p.functionCall.id, name: p.functionCall.name, args: p.functionCall.args || {} })),
      }
    },
    addResults(convo, results) {
      // Toutes les réponses d'un même tour repartent ensemble, dans un seul message « user ».
      convo.contents.push({ role: 'user', parts: results.map(r => ({ functionResponse: { name: r.name, response: r.response, ...(r.id ? { id: r.id } : {}) } })) })
    },
  }
}
