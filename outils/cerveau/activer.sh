#!/bin/bash
# Relie le Studio › Cerveau à ton compte Kaggle (GPU gratuit, sans carte bancaire).
# Ta clé n'est jamais affichée. Elle est gardée à deux endroits : ~/.kaggle/access_token (emplacement officiel de Kaggle,
# lisible par toi seul) et dans les variables secrètes du Cockpit sur Vercel. À relancer pour changer de clé.
set -euo pipefail
cd "$(dirname "$0")/../.."
stop() { echo "❌ $1" >&2; exit 1; }

command -v vercel >/dev/null || stop "vercel est absent. Installe-le : npm i -g vercel"
vercel whoami >/dev/null 2>&1 || stop "Vercel n'est pas connecté. Lance d'abord : vercel login"
[ -e .vercel/project.json ] || [ -e .vercel/repo.json ] || vercel link

printf 'Colle ta clé Kaggle (elle commence par KGAT_), puis appuie sur Entrée. Rien ne s’affichera : '
IFS= read -rs CLE
echo
CLE=$(printf '%s' "$CLE" | tr -d '[:space:]')
[[ "$CLE" =~ ^KGAT_[0-9a-fA-F]{32}$ ]] || stop "Ce n'est pas une clé Kaggle récente. Sur kaggle.com : Settings › API › Generate New Token."

echo "1/2 · Contrôle de la clé auprès de Kaggle"
KAGGLE_API_TOKEN="$CLE" node outils/cerveau/essai.mjs controle || stop "Kaggle a refusé cette clé : rien n'a été enregistré."

echo "2/2 · Enregistrement"
umask 077
mkdir -p "$HOME/.kaggle"
printf '%s' "$CLE" > "$HOME/.kaggle/access_token"
chmod 600 "$HOME/.kaggle/access_token"
printf '%s' "$CLE" | vercel env add KAGGLE_API_TOKEN production --force --sensitive >/dev/null
echo "✅ Kaggle est relié. Le Cockpit l'utilisera à sa prochaine mise en production."
