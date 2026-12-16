# Notifications push sur le téléphone

Le Cockpit envoie de vraies notifications (Web Push) aux appareils abonnés, même app fermée : brief du matin, décisions d'agents, rappels de rendez-vous, de prière sans réponse et d'habitude à heure fixe.

## Activer sur l'iPhone

1. Le Cockpit doit être ajouté à l'écran d'accueil (Safari → Partager → « Sur l'écran d'accueil ») et ouvert depuis cette icône. iOS 16.4 ou plus récent.
2. Être connecté à son compte (pas le mode local) : c'est le serveur qui envoie.
3. Menu **Plus → Intégrations → Notifications sur cet appareil → Activer**, puis **Tester**.

## Côté serveur

- `VAPID_PRIVATE_KEY` dans les variables Vercel (Production). La clé publique correspondante est dans `src/lib/pushKey.js`. Pour changer de paire : `npx web-push generate-vapid-keys`, remplacer les deux, puis réactiver sur chaque appareil.
- Les abonnements vivent dans `settings.pushSubscriptions` (réglages privés, synchronisés). Aucun outil MCP ne les expose. Un abonnement refusé par Apple ou Google (404 / 410) est retiré tout seul.
- `server/push/core.js` (envoi, rappels), `src/lib/reminders.js` (quels rappels sont dus, heure de Paris), `public/sw.js` (affichage), `src/lib/push.js` (abonnement), `api/agents-notify.js` (cron, passage fréquent, test).

## Ce qui part, et quand

| Notification | Déclencheur |
|---|---|
| Décision d'agent (proposition, question, livraison, échec) | Tout de suite, quand l'agent écrit. Pas entre 22 h et 8 h. |
| Brief du matin + récapitulatif des décisions | Cron Vercel quotidien (7 h UTC). |
| Rappel de rendez-vous, prière sans réponse (30 min après l'heure), habitude à heure fixe | À chaque passage du planificateur (ci-dessous). |

## Rappels à l'heure : il faut un passage fréquent

Le cron Vercel du plan gratuit ne tourne qu'une fois par jour. Pour les rappels à heure fixe, fais appeler `GET /api/agents-notify?tick=1` toutes les 5 minutes, avec l'en-tête `Authorization: Bearer <CRON_SECRET>`. Chaque rappel n'est envoyé qu'une fois (`state.pushLog`) et reste dû 30 minutes, donc un passage manqué n'est pas grave.

Le plus simple, gratuit, dans l'éditeur SQL de Supabase (remplace `<CRON_SECRET>` par la valeur de la variable Vercel, sans la publier ailleurs) :

```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('cockpit-rappels', '*/5 * * * *', $$
  select net.http_get(
    url := 'https://full-value-os.vercel.app/api/agents-notify?tick=1',
    headers := jsonb_build_object('Authorization', 'Bearer <CRON_SECRET>')
  );
$$);
```

Pour arrêter : `select cron.unschedule('cockpit-rappels');`
