// Suit les analyses en cours, quelle que soit la page ouverte, et range le rapport dès que le GPU a fini.
import { useEffect, useRef } from 'react'
import { useStore } from '@/store/useStore'
import { useAuth } from '@/contexts/AuthContext'
import { toast } from '@/lib/toast'
import { supprimerFichiers } from '@/lib/cerveau/fichiers'
import { demanderRapport } from '@/lib/cerveau/ouvrir'

const JOBS = 'brainJobs'
const RYTHME = 12000

export default function CerveauSuivi({ onNavigate }) {
  const { state, dispatch } = useStore()
  const { user } = useAuth()
  const enCours = (state.brainJobs || []).filter(j => j.etat === 'en_cours')
  const refs = useRef({ enCours, onNavigate })
  useEffect(() => { refs.current = { enCours, onNavigate } })
  const actif = enCours.length > 0 && !!user && !user.local

  useEffect(() => {
    if (!actif) return
    let arrete = false
    let minuterie
    const patch = (id, p) => dispatch({ type: 'UPDATE_ENTITY', payload: { collection: JOBS, id, patch: p } })
    async function suivre(job) {
      const { DELAI_MAX, etatCalcul, fichierSuivi, terminer } = await import('@/lib/cerveau/calcul')
      let e
      try { e = await etatCalcul(job.appel) } catch { e = { etat: 'en_cours' } } // coupure passagère : on retentera
      if (arrete) return
      if (e.etat === 'termine' || e.etat === 'expire') {
        try {
          const rapport = await terminer(job)
          if (arrete) return
          dispatch({ type: 'ADD_ENTITY', payload: { collection: 'brainReports', item: { ...rapport, secondesGpu: e.secondes_gpu ?? null } } })
          dispatch({ type: 'DELETE_ENTITY', payload: { collection: JOBS, id: job.id } })
          supprimerFichiers([fichierSuivi(job)]).catch(() => {})
          toast.success('Analyse terminée', { description: job.title, duration: 10000, action: { label: 'Voir', onClick: () => { refs.current.onNavigate('studio'); demanderRapport(job.id) } } })
        } catch (err) { patch(job.id, { etat: 'echec', message: err.message }) }
      } else if (e.etat === 'echec') patch(job.id, { etat: 'echec', message: e.message || 'Le calcul a échoué.' })
      else if (e.introuvable && Date.now() - Date.parse(job.lanceLe) > 10 * 60000) patch(job.id, { etat: 'echec', message: 'Le calcul n’existe plus chez Kaggle.' })
      else if (Date.now() - Date.parse(job.lanceLe) > DELAI_MAX) patch(job.id, { etat: 'echec', message: 'Aucune réponse du GPU depuis plus de deux heures.' })
      else if (e.etape && e.etape !== job.etape) patch(job.id, { etape: e.etape })
    }
    async function boucle() {
      for (const job of refs.current.enCours) if (!arrete) await suivre(job)
      if (!arrete) minuterie = setTimeout(boucle, RYTHME)
    }
    boucle()
    return () => { arrete = true; clearTimeout(minuterie) }
  }, [actif, dispatch])
  return null
}
