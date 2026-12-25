#!/bin/bash
# Active l'analyse automatique du Studio › Cerveau : déploie le service GPU sur Modal et le relie au Cockpit (Vercel).
# À relancer sans risque : un nouveau secret remplace l'ancien des deux côtés. Le secret n'est jamais affiché.
set -euo pipefail
cd "$(dirname "$0")/../.."
stop() { echo "❌ $1" >&2; exit 1; }

command -v uvx >/dev/null || stop "uv est absent. Installe-le : brew install uv"
command -v vercel >/dev/null || stop "vercel est absent. Installe-le : npm i -g vercel"
[ -f "$HOME/.modal.toml" ] || [ -n "${MODAL_TOKEN_ID:-}" ] || stop "Modal n'est pas connecté. Lance d'abord : uvx modal setup"
vercel whoami >/dev/null 2>&1 || stop "Vercel n'est pas connecté. Lance d'abord : vercel login"
[ -e .vercel/project.json ] || [ -e .vercel/repo.json ] || vercel link

umask 077
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
openssl rand -hex 32 | tr -d '\n' > "$TMP/secret"
printf 'CERVEAU_SECRET=%s\n' "$(cat "$TMP/secret")" > "$TMP/env"

echo "1/3 · Déploiement du service GPU (la première fois, compte plusieurs minutes)"
uvx modal secret create --force --from-dotenv "$TMP/env" cockpit-cerveau >/dev/null
uvx modal deploy outils/cerveau/service_modal.py 2>&1 | tee "$TMP/deploiement"
URL=$(grep -oE 'https://[A-Za-z0-9.-]+\.modal\.run' "$TMP/deploiement" | tail -1)
[ -n "$URL" ] || stop "Adresse du service introuvable dans la réponse de Modal."

echo "2/3 · Contrôle du service"
code() { curl -s -o /dev/null -w '%{http_code}' --max-time 90 "$@" "$URL/etat?appel=essai"; }
[ "$(code)" = 401 ] || stop "Le service répond sans secret : rien n'est relié au Cockpit."
printf 'header = "Authorization: Bearer %s"\n' "$(cat "$TMP/secret")" > "$TMP/curl"
[ "$(code -K "$TMP/curl")" = 400 ] || stop "Le service ne reconnaît pas son secret."

echo "3/3 · Liaison avec le Cockpit"
printf '%s' "$URL" | vercel env add CERVEAU_GPU_URL production --force >/dev/null
vercel env add CERVEAU_GPU_SECRET production --force --sensitive < "$TMP/secret" >/dev/null
echo "✅ Service prêt. Le Cockpit l'utilisera à sa prochaine mise en production."
