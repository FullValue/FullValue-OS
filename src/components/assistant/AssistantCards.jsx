// Cartes de réponse structurées de l'assistant (chiffres, tâches, rendez-vous, clients, projets, missions)
// et carte de confirmation des actions qui écrivent. Les données viennent des outils, jamais du texte du modèle.
import { CalendarClock, CheckCircle2, ListTodo, Users, FolderKanban, Bot, AlertTriangle } from 'lucide-react'

const frDate = d => (d ? new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }) : '')

function Rows({ card, render }) {
  return (
    <>
      <div className="ai-rows">{card.items.map((it, i) => <div className="ai-row" key={it.id || i}>{render(it)}</div>)}</div>
      {card.more > 0 && <p className="ai-more">…et {card.more} de plus.</p>}
    </>
  )
}

const ICONS = { tasks: ListTodo, appointments: CalendarClock, clients: Users, projects: FolderKanban, missions: Bot }

function Card({ card }) {
  const Icon = ICONS[card.type]
  const title = card.title && <p className="ai-card__title">{Icon && <Icon size={13} />}{card.title}</p>
  switch (card.type) {
    case 'stats':
      return (
        <div className="ai-card">
          {title}
          <div className="ai-stats">
            {card.items.map(s => <div className="ai-stat" key={s.label} data-tone={s.tone}><b>{s.value}</b><span>{s.label}</span></div>)}
          </div>
        </div>
      )
    case 'tasks':
      return (
        <div className="ai-card">
          {title}
          <Rows card={card} render={t => (
            <>
              <span className="ai-row__icon" style={t.late ? { background: 'var(--red-bg)', color: 'var(--red-deep)' } : undefined}>
                {t.late ? <AlertTriangle size={15} /> : <CheckCircle2 size={15} />}
              </span>
              <span className="ai-row__main">
                <span className="ai-row__title">{t.title}</span>
                <span className="ai-row__sub block">{[t.project, t.status].filter(Boolean).join(' · ') || 'Sans projet'}</span>
              </span>
              {t.due && <span className="ai-pill" data-tone={t.late ? 'warn' : undefined}>{frDate(t.due)}</span>}
              {!t.due && t.impact === 'high' && <span className="ai-pill" data-tone="brand">Impact fort</span>}
            </>
          )} />
        </div>
      )
    case 'appointments':
      return (
        <div className="ai-card">
          {title}
          <Rows card={card} render={a => (
            <>
              <span className="ai-row__icon" style={{ flexDirection: 'column', fontSize: 10, fontWeight: 700, lineHeight: 1.05 }}>
                <span>{a.time || '—'}</span>
              </span>
              <span className="ai-row__main">
                <span className="ai-row__title">{a.title}</span>
                <span className="ai-row__sub block">{[frDate(a.date), a.location].filter(Boolean).join(' · ')}</span>
              </span>
            </>
          )} />
        </div>
      )
    case 'clients':
      return (
        <div className="ai-card">
          {title}
          <Rows card={card} render={c => (
            <>
              <span className="ai-row__icon">{(c.name || '?').slice(0, 1).toUpperCase()}</span>
              <span className="ai-row__main">
                <span className="ai-row__title">{c.name}</span>
                <span className="ai-row__sub block">{[c.status, c.city].filter(Boolean).join(' · ')}</span>
              </span>
              {c.open !== null && c.open !== undefined && <span className="ai-pill" data-tone={c.open ? 'brand' : undefined}>{c.open} ouverte{c.open > 1 ? 's' : ''}</span>}
            </>
          )} />
        </div>
      )
    case 'projects':
      return (
        <div className="ai-card">
          {title}
          <Rows card={card} render={p => (
            <>
              <span className="ai-row__icon">{p.emoji || (p.name || '?').slice(0, 1)}</span>
              <span className="ai-row__main">
                <span className="ai-row__title">{p.name}</span>
                <span className="ai-row__sub block">{p.northStar || 'Pas de North Star'}</span>
              </span>
              {p.late > 0 && <span className="ai-pill" data-tone="warn">{p.late} en retard</span>}
              {p.open !== null && p.open !== undefined && !p.late && <span className="ai-pill">{p.open} ouverte{p.open > 1 ? 's' : ''}</span>}
            </>
          )} />
        </div>
      )
    case 'missions':
      return (
        <div className="ai-card">
          {title}
          <Rows card={card} render={m => (
            <>
              <span className="ai-row__icon"><Bot size={15} /></span>
              <span className="ai-row__main">
                <span className="ai-row__title">{m.title}</span>
                <span className="ai-row__sub block">{m.agent}</span>
              </span>
              <span className="ai-pill" data-tone="brand">{m.status}</span>
            </>
          )} />
        </div>
      )
    default:
      return null
  }
}

export function AssistantCards({ cards }) {
  if (!cards?.length) return null
  return cards.map((c, i) => <Card key={`${c.type}-${c.title || ''}-${i}`} card={c} />)
}

// Carte « Confirmer » : rien ne s'exécute avant le clic.
export function ConfirmCard({ action, onConfirm, onCancel }) {
  const done = action.state === 'done'
  const cancelled = action.state === 'cancelled'
  return (
    <div className="ai-confirm">
      <p className="ai-card__title" style={{ margin: 0, color: 'var(--brand-700)' }}>À confirmer · {action.title}</p>
      <dl>
        {action.lines.map(l => (
          <div key={l.label} style={{ display: 'contents' }}><dt>{l.label}</dt><dd>{l.value}</dd></div>
        ))}
      </dl>
      {action.error && <p className="mb-2 text-xs font-medium" style={{ color: 'var(--red-deep)' }}>{action.error}</p>}
      {done ? (
        <p className="flex items-center gap-1.5 text-[13px] font-semibold" style={{ color: 'var(--green-deep)' }}><CheckCircle2 size={15} /> Fait</p>
      ) : cancelled ? (
        <p className="text-[13px] font-medium" style={{ color: 'var(--text-tertiary)' }}>Annulé : rien n'a été modifié.</p>
      ) : (
        <div className="flex gap-2">
          <button type="button" className="ai-btn ai-btn--primary" disabled={action.state === 'running'} onClick={onConfirm}>
            {action.state === 'running' ? 'En cours…' : action.verb}
          </button>
          <button type="button" className="ai-btn ai-btn--ghost" disabled={action.state === 'running'} onClick={onCancel}>Annuler</button>
        </div>
      )}
    </div>
  )
}
