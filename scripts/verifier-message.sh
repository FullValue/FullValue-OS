#!/bin/sh
# Conventional Commits : « type(portée): résumé ». Les messages générés par git passent.
head -n 1 "$1" | grep -Eq '^((feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\([^)]+\))?!?: .+|Merge .+|Revert .+|(fixup|squash)! .+)$' && exit 0
echo "Message refusé. Exemple : feat(qg): ajoute la vue par entreprise"
exit 1
