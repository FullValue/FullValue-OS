// Profils de jeton MCP : ce qu'un agent a le droit d'appeler. Logique pure, partagée app + serveur.
// Un jeton sans profil (créé avant la migration 010) est « complet ». Un profil inconnu n'a droit à rien.

export const SCOPES = {
  complet: { label: 'Complet', hint: 'Tous les outils. Pour tes propres outils de travail (Claude Code, Codex).' },
  assistant: { label: 'Assistant personnel', hint: 'Brief du jour, tâches, rendez-vous, Inbox et habitudes. Ni clients, ni missions.' },
  executant: { label: 'Exécutant de missions', hint: 'Lecture des tâches et dossiers, cycle de mission (proposer, démarrer, livrer), mémoire client et brouillons de contenu. Pour Uly et OpenClaw.' },
  lecture: { label: 'Lecture seule', hint: 'Tous les outils de lecture, aucune écriture.' },
}
export const DEFAULT_SCOPE = 'complet'

const ALLOW = {
  assistant: ['brief_du_jour', 'tableau_de_bord', 'lister_projets', 'lister_taches', 'creer_tache', 'modifier_tache', 'lister_missions',
    'lister_rendez_vous', 'creer_rendez_vous', 'modifier_rendez_vous', 'capturer', 'lister_habitudes', 'cocher_habitude'],
  executant: ['brief_du_jour', 'tableau_de_bord', 'lister_projets', 'lister_taches', 'lister_clients', 'taches_delegables', 'lister_missions', 'lister_signaux_agents', 'lire_mission',
    'proposer_mission', 'demarrer_mission', 'journaliser_mission', 'questionner_mission', 'livrer_mission', 'signaler_echec_mission',
    'lister_documents_projet', 'lire_document_projet', 'enregistrer_document_projet',
    'lire_dossier_client', 'memoriser_client', 'lister_contenus', 'enregistrer_contenu',
    'lister_analyses_cerveau', 'voir_analyse_cerveau', 'enregistrer_conseils_cerveau'],
}

export function toolAllowed(scope, name, readOnly = false) {
  if (scope === undefined || scope === null || scope === 'complet') return true
  if (scope === 'lecture') return !!readOnly
  return !!ALLOW[scope]?.includes(name)
}
