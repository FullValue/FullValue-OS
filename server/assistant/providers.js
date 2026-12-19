// Fournisseurs d'IA de l'assistant, choisis côté serveur par variables d'environnement.
// Les clés ne quittent jamais le serveur : le navigateur ne reçoit que l'identifiant, le nom et le modèle.
//   VERTEX_API_KEY (+ VERTEX_MODEL)                       → Vertex AI, mode express (prioritaire)
//   GEMINI_API_KEY (+ GEMINI_MODEL)                       → Google Gemini (AI Studio)
//   ASSISTANT_COMPAT_URL + ASSISTANT_COMPAT_KEY + ASSISTANT_COMPAT_MODEL (+ ASSISTANT_COMPAT_LABEL)
//                                                         → toute API compatible OpenAI (OpenRouter, Groq, Mistral, OpenCode Go…)
//   ASSISTANT_PROVIDER = vertex | gemini | compat        → fournisseur par défaut quand plusieurs sont configurés
import { geminiProvider, DEFAULT_MODEL, DEFAULT_VERTEX_MODEL } from './gemini.js'
import { compatProvider } from './compat.js'

export function configuredProviders(env = process.env) {
  const out = []
  if (env.VERTEX_API_KEY) out.push(geminiProvider({ api: 'vertex', key: env.VERTEX_API_KEY, model: env.VERTEX_MODEL || DEFAULT_VERTEX_MODEL }))
  if (env.GEMINI_API_KEY) out.push(geminiProvider({ key: env.GEMINI_API_KEY, model: env.GEMINI_MODEL || DEFAULT_MODEL }))
  if (env.ASSISTANT_COMPAT_URL && env.ASSISTANT_COMPAT_KEY && env.ASSISTANT_COMPAT_MODEL) {
    try {
      out.push(compatProvider({ url: env.ASSISTANT_COMPAT_URL, key: env.ASSISTANT_COMPAT_KEY, model: env.ASSISTANT_COMPAT_MODEL, label: env.ASSISTANT_COMPAT_LABEL || 'API compatible OpenAI' }))
    } catch { /* URL invalide : fournisseur ignoré */ }
  }
  const preferred = env.ASSISTANT_PROVIDER
  return preferred ? [...out.filter(p => p.id === preferred), ...out.filter(p => p.id !== preferred)] : out
}

// Fournisseur demandé par le panneau s'il est configuré, sinon celui par défaut.
export function pickProvider(requested, env = process.env) {
  const all = configuredProviders(env)
  return all.find(p => p.id === requested) || all[0] || null
}

export const publicInfo = p => ({ id: p.id, label: p.label, model: p.model })
