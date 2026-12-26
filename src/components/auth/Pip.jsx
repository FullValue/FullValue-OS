import { useEffect, useRef } from 'react'
import { ECRAN, dessiner, enErreur, expression, matrice, posture } from '@/lib/pip'

const REPOS = [[8, 128], [152, 128]]
const DEVANT = [[44, 60], [108, 60]]
const OEIL = { x: 100, y: 82 }

const Oreille = ({ cote }) => <div className={`pip-oreille ${cote}`}><i /><b data-pip="lumiere" /></div>
const Main = () => <div className="pip-main" data-pip="main"><i /><i /><i /></div>

// Deux couches : le corps passe derrière la carte, les mains devant. `etatRef` est lu à chaque image, sans rendu React.
export function PipCorps({ etatRef }) {
  const ref = useRef(null)
  useEffect(() => {
    const scene = ref.current.closest('[data-pip-scene]')
    const un = nom => scene.querySelector(`[data-pip="${nom}"]`)
    const tous = nom => [...scene.querySelectorAll(`[data-pip="${nom}"]`)]
    const corps = un('corps'), antenne = un('antenne'), boule = un('boule'), halo = un('halo')
    const lumieres = tous('lumiere'), mains = tous('main')
    const net = un('led').getContext('2d'), flou = un('led-halo').getContext('2d')
    const calme = window.matchMedia('(prefers-reduced-motion: reduce)')
    let raf = 0, nom = 'repos', avant = 'repos', depuisA = -9, px = 0, py = 0

    const image = ms => {
      raf = requestAnimationFrame(image)
      const n = ms / 1000
      const e = etatRef.current
      const voulu = expression(e, n)
      if (voulu !== nom) { avant = nom; nom = voulu; depuisA = n }
      const depuis = n - depuisA
      const dist = Math.hypot(px, py) || 1
      const force = Math.min(1, dist / 200) * 2.4
      const lecture = nom === 'lit'
      const gx = lecture ? -2 + Math.min(1, e.longueur / 16) * 3.2 : (px / dist) * force
      const gy = lecture ? 2 : (py / dist) * force
      dessiner(net, flou, matrice(avant, gx, gy, n), matrice(nom, gx, gy, n), calme.matches || nom === 'cligne' ? 1.5 : depuis / 0.34)

      const { y, rot } = calme.matches ? { y: 0, rot: 0 } : posture(e, n, nom, depuis, Math.max(-1, Math.min(1, px / 400)))
      corps.style.transform = `translateY(${y}px) rotate(${rot}deg)`
      antenne.style.transform = `rotate(${-rot * 1.4}deg)`
      const rouge = enErreur(e, n) && nom === 'croix'
      const allume = rouge || ['etoile', 'charge', 'coeur'].includes(nom)
      scene.dataset.lumiere = rouge ? 'rouge' : allume ? 'verte' : 'eteinte'
      for (const l of [boule, halo, ...lumieres]) l.style.opacity = allume ? 1 : 0
      const k = nom === 'cache' ? 1 : 0
      mains.forEach((m, i) => {
        const [x0, y0] = k ? DEVANT[i] : REPOS[i]
        m.style.transform = `translate(${x0}px,${y0 + y * k}px) rotate(${(i ? -1 : 1) * -14 * k}deg) scale(${1 + 0.35 * k})`
      })
    }
    const pointeur = ev => {
      const r = scene.getBoundingClientRect()
      const s = r.width / 200 || 1
      px = (ev.clientX - r.left) / s - OEIL.x
      py = (ev.clientY - r.top) / s - OEIL.y
      etatRef.current.actifA = performance.now() / 1000
    }
    etatRef.current.actifA = performance.now() / 1000
    raf = requestAnimationFrame(image)
    window.addEventListener('pointermove', pointeur)
    window.addEventListener('pointerdown', pointeur)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('pointermove', pointeur); window.removeEventListener('pointerdown', pointeur) }
  }, [etatRef])

  return (
    <div ref={ref} className="pip-corps" data-pip="corps">
      <Oreille cote="gauche" /><Oreille cote="droite" />
      <div className="pip-antenne" data-pip="antenne">
        <div className="pip-tige" /><div className="pip-halo" data-pip="halo" /><div className="pip-boule" /><div className="pip-boule-lumiere" data-pip="boule" />
      </div>
      <div className="pip-tete">
        <div className="pip-reflet" /><div className="pip-cadre" />
        <div className="pip-ecran">
          <canvas className="pip-led-halo" data-pip="led-halo" width={ECRAN.w * ECRAN.dpr} height={ECRAN.h * ECRAN.dpr} />
          <canvas data-pip="led" width={ECRAN.w * ECRAN.dpr} height={ECRAN.h * ECRAN.dpr} />
          <div className="pip-verre" />
        </div>
      </div>
    </div>
  )
}

export const PipMains = () => <><Main /><Main /></>
