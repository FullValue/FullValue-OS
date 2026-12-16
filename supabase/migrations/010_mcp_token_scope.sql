-- Profil d'un jeton MCP : ce que l'agent a le droit d'appeler (src/lib/mcpScopes.js).
-- Les jetons existants restent « complet ».
ALTER TABLE mcp_tokens ADD COLUMN IF NOT EXISTS scope TEXT NOT NULL DEFAULT 'complet';
ALTER TABLE mcp_tokens DROP CONSTRAINT IF EXISTS mcp_tokens_scope_check;
ALTER TABLE mcp_tokens ADD CONSTRAINT mcp_tokens_scope_check CHECK (scope IN ('complet', 'assistant', 'executant', 'lecture'));
