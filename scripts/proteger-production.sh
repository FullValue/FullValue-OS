#!/bin/sh
# Un push sur main met le Cockpit en ligne. Il faut le demander explicitement :
#   MISE_EN_PROD=oui git push origin main
[ "$PRE_COMMIT_REMOTE_BRANCH" = "refs/heads/main" ] || exit 0
[ "$MISE_EN_PROD" = "oui" ] && exit 0
echo "Push sur main refusé : il mettrait le Cockpit en production."
echo "Avec l'accord de Marwann : MISE_EN_PROD=oui git push origin main"
exit 1
