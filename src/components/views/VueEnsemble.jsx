// Vue d'ensemble : où en est chaque projet, et lequel a besoin de toi. Le plus urgent en premier.
import { useMemo, useState } from 'react'
import { Bot, ChevronRight, FolderInput, MessageCircleQuestion, Play } from 'lucide-react'
import { useStore } from '@/store/useStore'
import { ETATS, missionConfiee, vueEnsemble } from '@/lib/vueEnsemble'
import { globalRule } from '@/lib/autonomy'
import { needsHuman } from '@/lib/missions'
import { URGENCY_LABEL, urgency } from '@/lib/priorities'
import { eur } from '@/lib/billing'
import { localDateStr } from '@/lib/backup'
import { toast } from '@/lib/toast'
import Triage from '@/components/qg/Triage'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { EmptyState } from '@/components/ui/empty-state'

const COULEUR = { besoin: 'var(--red-deep)', surveiller: 'var(--orange-deep)', avance: 'var(--green-deep)', calme: 'var(--text-tertiary)' }
const pl = (n, un, plusieurs = `${un}s`) => `${n} ${n > 1 ? plusieurs : un}`
const jour = d => new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })
const LIGNE = 'flex min-h-11 w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-[rgba(var(--ink),0.05)]'

// Sur téléphone, une rubrique vide ne prend pas de place.
function Colonne({ titre, vide, children }) {
  return <section className={`min-w-0 ${vide ? 'hidden sm:block' : ''}`}><h3 className="px-2 text-[13px] font-semibold text-[var(--text-secondary)]">{titre}</h3><div className="mt-1">{children}</div></section>
}

function Ligne({ titre, detail, alerte, onClick }) {
  return (
    <button type="button" onClick={onClick} className={LIGNE}>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm text-[var(--text-primary)]">{titre}</span>
        {detail && <span className="block truncate text-[13px]" style={{ color: alerte ? 'var(--red-deep)' : 'var(--text-secondary)' }}>{detail}</span>}
      </span>
      <ChevronRight size={14} className="shrink-0 text-[var(--text-tertiary)]" aria-hidden="true" />
    </button>
  )
}

const Vide = ({ children }) => <p className="px-2 py-1.5 text-sm text-[var(--text-secondary)]">{children}</p>

function Projet({ data, onNavigate, onStartTask }) {
  const { state, dispatch } = useStore()
  const { project, etat, raisons, prochaine, missions, clients, relances, cap, documents, tasks, revenue, invoiceCount } = data
  const attente = missions.toDecide[0]
  const today = localDateStr()
  const niveau = prochaine && urgency(prochaine, today)
  const enCours = [...missions.working, ...missions.waiting]
  const aRelancer = new Map(relances.map(r => [r.client.id, r]))
  // Clients qui demandent quelque chose d'abord.
  const listeClients = [...clients].sort((a, b) => aRelancer.has(b.client.id) - aRelancer.has(a.client.id) || b.late - a.late || b.open - a.open)
  const ouvrir = () => onNavigate(`projet_${project.id}`)
  function ouvrirClient(id) {
    sessionStorage.setItem('cockpit:open-client', id)
    onNavigate('ulycom_clients')
  }
  function confier() {
    const mission = missionConfiee(state, prochaine)
    if (!mission) return
    dispatch({ type: 'ADD_ENTITY', payload: { collection: 'agentMissions', item: mission } })
    toast.success(globalRule(state.agentRules).paused ? 'Tâche confiée. Les agents sont en pause : elle attendra leur reprise.' : 'Tâche confiée. Uly la prend dès qu’il est ouvert et te prévient s’il a une question.')
  }
  return (
    <Card className="p-0">
      <article aria-label={project.name}>
        <button type="button" onClick={ouvrir} className="flex w-full items-center gap-3 p-5 pb-3 text-left">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[rgba(var(--ink),0.06)] text-xl" aria-hidden="true">{project.emoji || project.name.charAt(0)}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[20px] font-semibold leading-tight tracking-tight text-[var(--text-primary)]">{project.name}</span>
            <span className="mt-0.5 block text-sm leading-snug text-[var(--text-secondary)]">
              <span className="mr-1.5 inline-block h-2 w-2 rounded-full align-middle" style={{ background: COULEUR[etat] }} aria-hidden="true" />
              <span className="font-semibold" style={{ color: COULEUR[etat] }}>{ETATS[etat].label}</span> : {raisons.slice(0, 3).join(', ')}
            </span>
          </span>
          <ChevronRight size={18} className="shrink-0 text-[var(--text-tertiary)]" aria-hidden="true" />
        </button>

        <div className="mx-5 rounded-2xl bg-[rgba(var(--ink),0.045)] p-4">
          {attente && (
            <div className={`flex flex-wrap items-center gap-3 ${prochaine ? 'mb-4 border-b border-[var(--border-medium)] pb-4' : ''}`}>
              <p className="min-w-0 flex-1 basis-56">
                <span className="block text-[13px] text-[var(--text-secondary)]">{attente.agent || 'Un agent'} t’attend</span>
                <span className="block text-[15px] font-semibold leading-snug text-[var(--text-primary)]">{attente.title}</span>
              </p>
              <Button onClick={() => onNavigate('agents')}><MessageCircleQuestion size={15} /> {{ question: 'Répondre', a_valider: 'Relire', proposee: 'Décider' }[attente.status]}</Button>
            </div>
          )}
          {prochaine ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="min-w-0 flex-1 basis-56">
                <span className="block text-[13px] text-[var(--text-secondary)]">
                  Prochaine action{niveau && <span style={{ color: niveau === 'overdue' ? 'var(--red-deep)' : undefined }}>, {niveau === 'overdue' ? `prévue le ${jour(prochaine.dueDate)}` : URGENCY_LABEL[niveau].toLowerCase()}</span>}
                </span>
                <span className="block text-[15px] font-semibold leading-snug text-[var(--text-primary)]">{prochaine.title}</span>
              </p>
              <span className="flex flex-wrap gap-2">
                <Button variant={attente ? 'outline' : 'default'} onClick={() => onStartTask(project.id, prochaine.id)}><Play size={14} /> Commencer</Button>
                <Button variant="outline" onClick={confier}><Bot size={15} /> Confier à Uly</Button>
              </span>
            </div>
          ) : !attente && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-[var(--text-secondary)]">{tasks.open ? 'Tout ce qui reste est entre les mains des agents.' : 'Aucune tâche prévue dans ce projet.'}</p>
              {!tasks.open && <Button variant="outline" onClick={ouvrir}>Prévoir la suite</Button>}
            </div>
          )}
        </div>

        <div className="grid gap-x-4 gap-y-4 p-5 pt-4 sm:grid-cols-3 sm:px-3">
          <Colonne titre="Uly" vide={!enCours.length && !documents.length}>
            {enCours.slice(0, 2).map(m => <Ligne key={m.id} titre={m.title} detail={m.status === 'en_cours' ? 'En cours' : 'Démarre dès que possible'} onClick={() => onNavigate('agents')} />)}
            {documents.slice(0, enCours.length ? 1 : 2).map(d => <Ligne key={d.id} titre={d.title} detail="Rapport reçu" onClick={ouvrir} />)}
            {!enCours.length && !documents.length && <Vide>Rien en cours.</Vide>}
          </Colonne>
          <Colonne titre="Objectif" vide={!cap.texte}>
            {cap.texte ? (
              <button type="button" onClick={() => onNavigate(cap.auto ? 'objectifs' : `projet_${project.id}`)} className={`${LIGNE} flex-col !items-stretch !gap-1.5`}>
                <span className="flex items-baseline justify-between gap-2 text-sm"><span className="min-w-0 truncate text-[var(--text-primary)]">{cap.texte}</span><span className="tabular-nums text-[var(--text-secondary)]">{cap.pct} %</span></span>
                <Progress value={cap.pct} aria-label={`Progression : ${cap.pct} %`} />
              </button>
            ) : <Vide>Pas encore défini.</Vide>}
          </Colonne>
          <Colonne titre={clients.length ? pl(clients.length, 'client') : 'Clients'} vide={!clients.length}>
            {listeClients.slice(0, 2).map(({ client, open, late }) => {
              const r = aRelancer.get(client.id)
              return <Ligne key={client.id} titre={client.name} alerte={!!late || !!r?.overdue} onClick={() => ouvrirClient(client.id)}
                detail={r ? (r.kind === 'silence' ? r.text : `À relancer : ${r.text}`) : late ? pl(late, 'tâche en retard', 'tâches en retard') : open ? pl(open, 'tâche ouverte', 'tâches ouvertes') : 'À jour'} />
            })}
            {clients.length > 2 && <button type="button" onClick={() => onNavigate('ulycom_clients')} className="min-h-9 px-2 text-sm font-medium text-[var(--accent)]">Voir les {clients.length}</button>}
            {!clients.length && <Vide>Aucun client ici.</Vide>}
          </Colonne>
        </div>

        <p className="border-t border-[var(--border-soft)] px-5 py-3 text-[13px] text-[var(--text-secondary)]">
          {pl(tasks.open, 'tâche ouverte', 'tâches ouvertes')}{data.finies > 0 && `, ${pl(data.finies, 'finie', 'finies')} cette semaine`}
          {invoiceCount > 0 && <button type="button" onClick={() => onNavigate('facturation')} className="ml-3 underline-offset-2 hover:underline">{eur(revenue.paidMonth)} encaissés ce mois, {eur(revenue.pending)} à encaisser</button>}
        </p>
      </article>
    </Card>
  )
}

export default function VueEnsemble({ onNavigate, onStartTask }) {
  const { state } = useStore()
  const [rangement, setRangement] = useState(false)
  const { projets, clientsSansProjet, tachesSansProjet } = useMemo(() => vueEnsemble(state), [state])
  const besoin = projets.filter(p => p.etat === 'besoin')
  const aRanger = [clientsSansProjet.length && pl(clientsSansProjet.length, 'client'), tachesSansProjet && pl(tachesSansProjet, 'tâche')].filter(Boolean)
  // Décisions qui ne tombent dans aucun projet : elles resteraient invisibles ici.
  const ailleurs = needsHuman(state.agentMissions).length - projets.reduce((n, p) => n + p.missions.toDecide.length, 0)

  return (
    <div className="mx-auto w-full max-w-4xl space-y-5">
      <header>
        <h1 className="text-[34px] font-semibold leading-tight tracking-tight text-[var(--text-primary)]">Vue d’ensemble</h1>
        <p className="mt-1 text-[15px] text-[var(--text-secondary)]">
          {!projets.length ? 'Tes projets apparaîtront ici.' : besoin.length ? `${besoin.map(p => p.project.name).join(' et ').replace(/ et (?=.* et )/g, ', ')} ${besoin.length > 1 ? 'ont' : 'a'} besoin de toi.` : 'Aucun projet n’est bloqué par toi.'}
        </p>
      </header>

      {aRanger.length > 0 && (
        <Card className="flex flex-wrap items-center gap-3 p-4">
          <FolderInput size={20} strokeWidth={1.7} className="shrink-0 text-[var(--text-secondary)]" aria-hidden="true" />
          <p className="min-w-0 flex-1 basis-48 text-sm text-[var(--text-primary)]">{aRanger.join(' et ')} {clientsSansProjet.length + tachesSansProjet > 1 ? 'ne sont' : 'n’est'} dans aucun projet, donc absent{clientsSansProjet.length + tachesSansProjet > 1 ? 's' : ''} de cette page.</p>
          <Button variant="outline" onClick={() => setRangement(true)}>Ranger</Button>
        </Card>
      )}
      {ailleurs > 0 && <Card className="flex flex-wrap items-center justify-between gap-3 p-4"><p className="text-sm text-[var(--text-primary)]">{pl(ailleurs, 'décision')} hors projet {ailleurs > 1 ? 'attendent' : 'attend'} ta réponse.</p><Button variant="outline" onClick={() => onNavigate('agents')}>Voir</Button></Card>}

      {projets.length ? projets.map(p => <Projet key={p.id} data={p} onNavigate={onNavigate} onStartTask={onStartTask} />)
        : <EmptyState title="Aucun projet" description="Crée ton premier projet depuis la barre latérale." />}
      <Triage open={rangement} onClose={() => setRangement(false)} />
    </div>
  )
}
