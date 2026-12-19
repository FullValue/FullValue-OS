# Open space + serveur MCP

Le serveur MCP qui permet à Claude, Codex, Muse et aux autres agents d'agir sur le Cockpit. (Le schéma SQL « open space » de la migration 005 n'est plus utilisé que pour les jetons et le journal.)

> Missions d'agents (OpenClaw, Uly), dossiers clients et garde-fous : voir `docs/AGENTS_MISSIONS.md`.

## Ce qui existe

| Élément | Fichier |
|---|---|
| Schéma (projets clients, membres, demandes, messages, journal, jetons) + RLS + temps réel | `supabase/migrations/005_open_space.sql` |
| Endpoint MCP (Vercel, `POST /api/mcp`) | `api/mcp.js` |
| Protocole JSON-RPC MCP sans état | `server/mcp/protocol.js` |
| Outils | `server/mcp/tools.js` |
| Jetons (hash SHA-256, client service role) | `server/mcp/auth.js` |
| Création d'un jeton | `scripts/create-mcp-token.mjs` |

Les **pôles** réutilisent la table `projects` (Ulycom, Yoovi, E-commerce). Un prestataire est un `profile` avec `role = 'prestataire'`. Il voit uniquement les projets clients dont il est membre (`project_members`) et les demandes qui lui sont adressées.

## Mise en route

1. **Créer un nouveau projet Supabase.** L'ancien (`dbybne…supabase.co`) n'existe plus : son nom de domaine ne résout plus.
2. Dans l'éditeur SQL, exécuter dans l'ordre `001` → `005` de `supabase/migrations/`.
3. Variables d'environnement (`.env.local` et Vercel) :
   - `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` : côté navigateur.
   - `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` : **côté serveur uniquement**. Ne jamais préfixer la clé service role par `VITE_`, sinon elle partirait dans le bundle.
4. Créer ton compte (connexion Supabase dans l'app), puis générer un jeton par agent :
   ```bash
   node --env-file=.env.local scripts/create-mcp-token.mjs ton@email.com Claude
   node --env-file=.env.local scripts/create-mcp-token.mjs ton@email.com Codex
   ```
   Le libellé (`Claude`, `Codex`) est le nom affiché dans le journal d'activité et sur les demandes (`created_via = 'mcp:Claude'`).

## Brancher les agents

**Claude Code**
```bash
claude mcp add --transport http cockpit https://<ton-domaine>/api/mcp --header "Authorization: Bearer ckpt_..."
```

**Codex** (`~/.codex/config.toml`)
```toml
[mcp_servers.cockpit]
url = "https://<ton-domaine>/api/mcp"
bearer_token_env_var = "COCKPIT_MCP_TOKEN"
```
Ensuite, exporter `COCKPIT_MCP_TOKEN=ckpt_...` dans ton shell.

**Claude.ai (web / desktop)** : les connecteurs personnalisés y passent par OAuth et non par un jeton Bearer. Ce sera une étape ultérieure.

## Outils

Tous les outils agissent sur le store de l'app (`user_state`, le même document que la synchro) : `server/mcp/cockpit.js`, `missions.js`, `modules.js`. Liste complète : `tools/list`, ou `docs/ECOSYSTEME_AGENTS.md`. Seul `journal_activite` lit une table SQL (`activity_log`).

Les anciens outils SQL (projets clients, prestataires, demandes) ont été retirés le 19/12/2026 : l'app ne lisait pas ces tables. Les tables restent dans Supabase.

Chaque écriture est tracée dans `activity_log` au nom de l'agent. Le serveur utilise la clé service role, donc **chaque requête filtre sur l'utilisateur du jeton** et vérifie que les ids reçus lui appartiennent.
