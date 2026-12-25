// Surface du cortex (fsaverage5) colorée par l'activité prédite, comme dans les figures de Meta. Sans prédictions, le cerveau reste gris.
import { useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { Canvas, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { TABLE } from '@/lib/cerveau/couleurs'
import { POINTS } from '@/lib/cerveau/format'
import { decrireRegion } from '@/lib/cerveau/regions'
import { mot } from '@/lib/cerveau/signaux'
import { formatTime } from '@/lib/video'

const MOITIE = POINTS / 2
const GRIS = 0.32
const VUES = { gauche: ['Gauche', [-1, 0.12, 0.12]], droite: ['Droite', [1, 0.12, 0.12]], dessus: ['Dessus', [0, 1, 0.001]], arriere: ['Arrière', [0, 0.15, 1]], avant: ['Avant', [0, 0.15, -1]] }
const DISTANCE = 6.4

function geometrie(m, cote) {
  const debut = cote * MOITIE
  const pos = new Float32Array(MOITIE * 3)
  for (let i = 0; i < MOITIE; i++) {
    const [x, y, z] = [0, 1, 2].map(k => (m.positions[(debut + i) * 3 + k] / 32767) * m.echelle / 50)
    pos.set([x + (cote ? 0.03 : -0.03), z - 0.25, -y - 0.35], i * 3) // droite, haut, arrière
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MOITIE * 3), 3))
  g.setIndex(new THREE.BufferAttribute(m.faces.slice(cote * m.faces.length / 2, (cote + 1) * m.faces.length / 2), 1))
  g.computeVertexNormals()
  return g
}

// Activité d'un point entre deux secondes, ramenée entre 0 et 1 (percentiles 1 à 99 de la vidéo).
function activite(donnees, i, position) {
  const { valeurs, secondes, bornes: [bas, haut] } = donnees
  const a = Math.min(secondes - 1, Math.floor(position))
  const b = Math.min(secondes - 1, a + 1)
  const v = valeurs[a * POINTS + i] + (valeurs[b * POINTS + i] - valeurs[a * POINTS + i]) * (position - a)
  return Math.min(1, Math.max(0, (v - bas) / (haut - bas || 1)))
}

function colorier(g, cote, m, donnees, position) {
  const attr = g.getAttribute('color')
  for (let i = 0; i < MOITIE; i++) {
    const n = cote * MOITIE + i
    const ombre = 1 - 0.38 * (m.sillons[n] / 255) ** 2
    if (!donnees || m.regions[n] === 0) { attr.array.fill(GRIS * ombre, i * 3, i * 3 + 3); continue }
    const k = Math.round(activite(donnees, n, position) * 255) * 3
    for (let c = 0; c < 3; c++) attr.array[i * 3 + c] = TABLE[k + c] * ombre
  }
  attr.needsUpdate = true
}

function Hemisphere({ cote, maillage, donnees, position, onPoint }) {
  const g = useMemo(() => geometrie(maillage, cote), [maillage, cote])
  const invalidate = useThree(s => s.invalidate)
  useEffect(() => () => g.dispose(), [g])
  useEffect(() => { colorier(g, cote, maillage, donnees, position); invalidate() }, [g, cote, maillage, donnees, position, invalidate])
  const viser = e => { e.stopPropagation(); onPoint({ point: cote * MOITIE + e.face.a, x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY, large: e.nativeEvent.target.clientWidth || 400 }) }
  return (
    <mesh geometry={g} onPointerMove={viser} onClick={viser} onPointerOut={() => onPoint(null)}>
      <meshStandardMaterial vertexColors roughness={0.62} metalness={0} />
    </mesh>
  )
}

function Camera({ vue }) {
  const { camera, invalidate, controls, size } = useThree()
  useEffect(() => {
    // Sur un écran étroit, on recule pour garder le cerveau entier.
    const recul = Math.max(1, 1.25 / (size.width / size.height))
    camera.position.copy(new THREE.Vector3(...VUES[vue.id][1]).normalize().multiplyScalar(DISTANCE * recul))
    camera.lookAt(0, 0, 0)
    controls?.target.set(0, 0, 0)
    controls?.update()
    invalidate()
  }, [vue, camera, controls, invalidate, size.width, size.height])
  return null
}

export default function BrainScene({ maillage, donnees = null, position = 0, temps = 0, className = '' }) {
  const [vue, setVue] = useState({ id: 'gauche' })
  const [vise, setVise] = useState(null)
  const region = vise && decrireRegion(maillage.noms[maillage.regions[vise.point]])
  const niveau = region && donnees ? Math.round(activite(donnees, vise.point, position) * 100) : null
  return (
    <div className={`relative overflow-hidden rounded-[20px] [&_canvas]:[touch-action:pan-y!important] ${className}`} style={{ background: 'radial-gradient(90% 80% at 50% 42%, #262b38 0%, #12151d 70%, #0b0d13 100%)' }}>
      <Canvas frameloop="demand" flat dpr={[1, 2]} camera={{ fov: 30, near: 0.1, far: 60 }} role="img" aria-label={donnees ? 'Cerveau coloré par l’activité prédite, à faire tourner et à survoler' : 'Cerveau sans activité, à faire tourner et à survoler'}>
        <ambientLight intensity={1.7} />
        <directionalLight position={[-6, 5, 4]} intensity={1.5} />
        <directionalLight position={[6, 4, -4]} intensity={1.1} />
        {[0, 1].map(c => <Hemisphere key={c} cote={c} maillage={maillage} donnees={donnees} position={position} onPoint={setVise} />)}
        {/* Ni molette ni glissé vertical au doigt : la page doit continuer à défiler. */}
        <OrbitControls makeDefault enablePan={false} enableZoom={false} />
        <Camera vue={vue} />
      </Canvas>
      <div className="absolute inset-x-3 top-3 flex flex-wrap gap-1">
        {Object.entries(VUES).map(([id, [label]]) => (
          <button key={id} type="button" aria-pressed={vue.id === id} onClick={() => { setVue({ id }); setVise(null) }} className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${vue.id === id ? 'bg-white text-[#12151d]' : 'bg-white/10 text-white/80 hover:bg-white/20'}`}>{label}</button>
        ))}
      </div>
      {vise && region && (
        <div className="pointer-events-none absolute z-10 w-[210px] rounded-xl px-3 py-2 text-[12px] leading-snug text-white" style={{ background: 'rgba(12,16,28,0.94)', boxShadow: '0 0 0 1px rgba(255,255,255,0.12)', left: Math.max(8, Math.min(vise.x + 14, vise.large - 218)), top: Math.max(8, vise.y - 96) }}>
          <p className="font-semibold">{region.label} · {region.cote}</p>
          <p className="text-white/70">{region.role}.{region.lieu ? ` Zone située ${region.lieu}.` : ''}</p>
          {niveau !== null && <p className="mt-0.5">Activité prédite à {formatTime(temps)} : <strong>{mot(niveau)}</strong></p>}
        </div>
      )}
    </div>
  )
}
