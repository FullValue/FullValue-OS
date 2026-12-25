// Courbes d'une analyse : une carte par signal, et le comparatif de deux versions sur une échelle commune.
import { useState } from 'react'
import { SIGNAUX } from '@/lib/cerveau/regions'
import { comparer, lisser, mot } from '@/lib/cerveau/signaux'
import { formatTime } from '@/lib/video'

const COULEUR_MOT = { faible: 'var(--text-tertiary)', moyenne: 'var(--text-secondary)', forte: 'var(--text-primary)' }

export function CarteSignal({ id, niveaux, temps, index, rang, onAller }) {
  const [survol, setSurvol] = useState(null)
  const s = SIGNAUX[id]
  const i = survol ?? index
  const viser = e => {
    const r = e.currentTarget.getBoundingClientRect()
    return Math.min(temps.length - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * temps.length)))
  }
  return (
    <div className="rounded-[18px] bg-[var(--bg-card)] px-4 py-3 shadow-[var(--shadow-card)]" title={s.aide}>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[13px] font-semibold text-[var(--text-primary)]">{s.label}</p>
        <p className="text-[11px] tabular-nums text-[var(--text-tertiary)]">à {formatTime(temps[i])}</p>
      </div>
      {niveaux ? (
        <>
          <p className="mt-0.5 flex items-baseline gap-2">
            <span className="text-[24px] font-semibold leading-none tabular-nums text-[var(--text-primary)]">{niveaux[i]}</span>
            <span className="text-[12px] font-medium" style={{ color: COULEUR_MOT[mot(niveaux[i])] }}>{mot(niveaux[i])}</span>
          </p>
          <div className="mt-2 flex h-9 cursor-pointer items-end" style={{ gap: temps.length > 90 ? 0 : 1 }} role="img" aria-label={`${s.label}, niveau seconde par seconde. Les chiffres sont dans le tableau en bas de page.`}
            onPointerMove={e => setSurvol(viser(e))} onPointerLeave={() => setSurvol(null)} onClick={e => onAller(temps[viser(e)])}>
            {niveaux.map((n, k) => <span key={k} className="flex-1 rounded-t-[2px]" style={{ height: `${Math.max(6, n)}%`, background: 'var(--accent)', opacity: k === i ? 1 : 0.38 }} />)}
          </div>
        </>
      ) : <p className="py-2 text-[12px] text-[var(--text-tertiary)]">Trop stable dans cette vidéo pour distinguer un moment haut d’un moment bas.</p>}
      <p className="mt-1.5 text-[11px] text-[var(--text-tertiary)]">{s.role}{rang != null ? ` · au-dessus de ${rang} % de tes vidéos` : ''}</p>
    </div>
  )
}

const L = 320
const H = 84
function Duel({ id, a, b }) {
  const [x, setX] = useState(null)
  const [ca, cb] = [lisser(a.courbes[id]), lisser(b.courbes[id])]
  const fin = Math.max(a.temps.at(-1), b.temps.at(-1)) || 1
  const [bas, haut] = [Math.min(...ca, ...cb), Math.max(...ca, ...cb)]
  const px = t => (t / fin) * L
  const py = v => 6 + (1 - (v - bas) / (haut - bas || 1)) * (H - 12)
  const trace = (r, c) => c.map((v, i) => `${i ? 'L' : 'M'}${px(r.temps[i]).toFixed(1)} ${py(v).toFixed(1)}`).join('')
  const lire = (r, c) => { let i = -1; r.temps.forEach((t, k) => { if (t <= x) i = k }); return x > r.temps.at(-1) + 1 || i < 0 ? 'terminée' : c[i].toFixed(2).replace('.', ',') }
  return (
    <figure>
      <figcaption className="flex justify-between text-[12px]">
        <span className="font-semibold text-[var(--text-primary)]">{SIGNAUX[id].label}</span>
        <span className="tabular-nums text-[var(--text-tertiary)]">{x === null ? `0 à ${formatTime(fin)}` : `${formatTime(x)} · A ${lire(a, ca)} · B ${lire(b, cb)}`}</span>
      </figcaption>
      <svg viewBox={`0 0 ${L} ${H}`} className="mt-1 w-full overflow-visible" role="img" aria-label={`${SIGNAUX[id].label} : version A et version B sur la même échelle`}
        onPointerMove={e => { const r = e.currentTarget.getBoundingClientRect(); setX(Math.round(((e.clientX - r.left) / r.width) * fin)) }} onPointerLeave={() => setX(null)}>
        <line x1="0" x2={L} y1={H - 1} y2={H - 1} stroke="var(--border-soft)" />
        {x !== null && <line x1={px(x)} x2={px(x)} y1="0" y2={H} stroke="var(--border-strong)" />}
        <path d={trace(a, ca)} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" />
        <path d={trace(b, cb)} fill="none" stroke="var(--serie-b)" strokeWidth="2" strokeLinejoin="round" />
      </svg>
    </figure>
  )
}

const ecartEnMots = v => (Math.abs(v) < 0.1 ? 'équivalentes' : `${v > 0 ? 'B' : 'A'} plus haute de ${Math.abs(v).toFixed(1).replace('.', ',')}`)

export function Comparatif({ a, b }) {
  const lignes = comparer(a, b)
  if (!lignes) return <p className="text-[13px] text-[var(--text-secondary)]">Ces deux analyses n’ont pas été faites avec les mêmes réglages (paroles, son ou version du modèle) : les comparer serait trompeur.</p>
  return (
    <div className="space-y-4">
      <p className="flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-[var(--text-secondary)]">
        {[['A', a, 'var(--accent)'], ['B', b, 'var(--serie-b)']].map(([l, r, c]) => <span key={l} className="flex items-center gap-2"><span className="h-0.5 w-4 rounded" style={{ background: c }} />{l} : {r.title}</span>)}
      </p>
      <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
        {lignes.map(l => (
          <div key={l.signal}>
            <Duel id={l.signal} a={a} b={b} />
            <p className="mt-1 text-[12px] text-[var(--text-secondary)]">3 premières secondes&nbsp;: {ecartEnMots(l.accroche)}. Ensemble&nbsp;: {ecartEnMots(l.ensemble)}.</p>
          </div>
        ))}
      </div>
      <p className="text-[12px] text-[var(--text-tertiary)]">Écarts en unités de variation du modèle. Une version plus haute n’est pas forcément meilleure : vérifie avec tes vrais résultats.</p>
    </div>
  )
}
