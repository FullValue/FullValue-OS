// Position de lecture partagée par la vidéo, le cerveau et les courbes. Sans vidéo, une horloge interne fait défiler l'analyse.
import { useCallback, useEffect, useRef, useState } from 'react'

export function useLecteur(duree) {
  const video = useRef(null)
  const [t, setT] = useState(0)
  const [lecture, setLecture] = useState(false)
  const courant = useRef(0)

  const aller = useCallback(s => {
    const v = Math.min(Math.max(0, s), duree)
    courant.current = v
    if (video.current) video.current.currentTime = v
    setT(v)
  }, [duree])

  useEffect(() => {
    if (!lecture) return
    let raf
    let avant = performance.now()
    let affiche = 0
    const tick = now => {
      const el = video.current
      courant.current = el ? el.currentTime : courant.current + (now - avant) / 1000
      avant = now
      if (courant.current >= duree) { setT(duree); setLecture(false); el?.pause(); return }
      if (now - affiche > 80) { affiche = now; setT(courant.current) } // 12 images par seconde suffisent aux couleurs
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [lecture, duree])

  const basculer = useCallback(() => {
    const el = video.current
    if (lecture) { el?.pause(); setLecture(false); return }
    if (courant.current >= duree - 0.05) aller(0)
    if (el) el.play().then(() => setLecture(true), () => setLecture(false))
    else setLecture(true)
  }, [lecture, duree, aller])

  return { video, t, lecture, basculer, aller }
}

// Seconde affichée → position dans les prédictions (les instants ne se suivent pas toujours).
export function positionDans(temps, t) {
  let i = 0
  while (i + 1 < temps.length && temps[i + 1] <= t) i++
  const suivant = temps[i + 1]
  return suivant === undefined ? i : i + Math.min(1, Math.max(0, (t - temps[i]) / (suivant - temps[i])))
}
