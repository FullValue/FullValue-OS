// Pip, le petit robot de la page de connexion : son écran LED (19 × 14 points) et ce qui décide de son expression.
// Logique pure, sans DOM ni réseau. Il ne voit que des états (« un champ mot de passe a le focus »), jamais ce qui est tapé.

const TAU = Math.PI * 2
const borne = v => Math.min(1, Math.max(0, v))
const mele = (a, b, k) => a + (b - a) * k
export const doux = t => { const x = borne(t); return x * x * x * (x * (x * 6 - 15) + 10) }
const hasard = i => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) }

export const COLS = 19
export const LIGNES = 14
export const ECRAN = { w: 164, h: 124, dpr: 2 }
const PAS = 8
const POINT = 5.4
const OX = (ECRAN.w - (COLS - 1) * PAS) / 2
const OY = (ECRAN.h - (LIGNES - 1) * PAS) / 2
const COL_YEUX = [2, 10]

// Un œil par expression : 9 lignes de 7 points.
const VIDE = '.......'
const YEUX = {
  repos: ['..###..', '.#####.', '#######', '#######', '#######', '#######', '.#####.', '..###..', VIDE],
  cligne: [VIDE, VIDE, VIDE, VIDE, '#######', VIDE, VIDE, VIDE, VIDE],
  lit: [VIDE, VIDE, VIDE, '.#####.', '#######', '#######', '.#####.', VIDE, VIDE],
  etoile: ['...#...', '...#...', '..###..', '#######', '..###..', '..#.#..', '.#...#.', VIDE, VIDE],
  coeur: [VIDE, '.##.##.', '#######', '#######', '.#####.', '..###..', '...#...', VIDE, VIDE],
  content: [VIDE, VIDE, '..###..', '.#...#.', '#.....#', VIDE, VIDE, VIDE, VIDE],
  dort: [VIDE, VIDE, VIDE, VIDE, VIDE, '#######', '.#####.', VIDE, VIDE],
  cache: [VIDE, VIDE, VIDE, VIDE, '.#####.', '#######', VIDE, VIDE, VIDE],
  croix: ['#.....#', '.#...#.', '..#.#..', '...#...', '..#.#..', '.#...#.', '#.....#', VIDE, VIDE],
}
// « charge » : un anneau de 8 points, une tête brillante qui tourne.
const ANNEAU = [[3, 1], [5, 2], [6, 4], [5, 6], [3, 7], [1, 6], [0, 4], [1, 2]]
const SUIT_LE_REGARD = new Set(['repos', 'cligne', 'lit'])

export const EXPRESSIONS = [...Object.keys(YEUX), 'charge']

export function matrice(nom, gx, gy, t) {
  const g = new Float32Array(COLS * LIGNES)
  const [dx, dy] = SUIT_LE_REGARD.has(nom) ? [Math.round(gx), Math.round(gy)] : [0, 0]
  for (const ex of COL_YEUX) {
    if (nom === 'charge') {
      ANNEAU.forEach(([c, r], j) => { g[(3 + r) * COLS + ex + c] = 0.25 + 0.75 * (1 - ((((j / 8 - t * 1.6) % 1) + 1) % 1)) ** 3 })
      continue
    }
    YEUX[nom].forEach((ligne, r) => [...ligne].forEach((p, c) => {
      const x = ex + c + dx
      const y = 2 + r + dy
      if (p === '#' && x >= 0 && x < COLS && y >= 0 && y < LIGNES) g[y * COLS + x] = 1
    }))
  }
  return g
}

// Fondu point par point : chacun attend un délai fixe de 0 à 40 %, puis bascule.
export function dessiner(net, halo, a, b, k) {
  for (const c of [net, halo]) { c.setTransform(ECRAN.dpr, 0, 0, ECRAN.dpr, 0, 0); c.clearRect(0, 0, ECRAN.w, ECRAN.h) }
  for (let i = 0; i < COLS * LIGNES; i++) {
    const v = mele(a[i], b[i], doux((k - hasard(i) * 0.4) / 0.6))
    const x = OX + (i % COLS) * PAS
    const y = OY + Math.floor(i / COLS) * PAS
    net.fillStyle = v > 0.01 ? `rgba(246,244,236,${Math.max(v, 0.04)})` : 'rgba(255,255,255,0.04)'
    net.beginPath()
    net.roundRect(x - POINT / 2, y - POINT / 2, POINT, POINT, 1.8)
    net.fill()
    if (v > 0.01) {
      halo.fillStyle = `rgba(220,255,236,${v * 0.8})`
      halo.beginPath()
      halo.arc(x, y, 4.2, 0, TAU)
      halo.fill()
    }
  }
}

export const ETAT = { charge: false, reussi: false, secret: false, champ: false, survol: false, erreurA: -99, frappeA: -99, joieA: -99, actifA: 0 }
const DUREE_ERREUR = 1.8

export const enErreur = (e, n) => n - e.erreurA < DUREE_ERREUR
// Une seule expression à la fois, de la plus importante à la plus calme.
export function expression(e, n) {
  if (e.reussi) return 'coeur'
  if (e.charge) return 'charge'
  if (enErreur(e, n)) return 'croix'
  if (e.secret) return 'cache'
  if (n - e.joieA < 0.9) return 'content'
  if (e.champ && n - e.frappeA < 1.2) return 'lit'
  if (e.survol) return 'etoile'
  if (n - e.actifA > 9) return 'dort'
  return Math.floor(n * 10) % 41 === 0 ? 'cligne' : 'repos'
}

// Corps : il flotte, se penche vers le pointeur, sursaute à chaque touche, fait « non », saute de joie, s'endort.
export function posture(e, n, nom, depuis, penche) {
  let y = 2 * Math.sin((n * TAU) / 2)
  let rot = penche * 5
  if (nom === 'etoile') y -= 12
  if (nom === 'charge') { y -= 12; rot += 3 * Math.sin(n * TAU * 1.4) }
  if (nom === 'dort') y += 24 * doux(depuis / 0.6)
  if (nom === 'cache') y += 8
  if (nom === 'content') y -= 8 * Math.sin(Math.PI * borne(depuis / 0.35))
  if (nom === 'coeur' && depuis < 0.6) y -= 36 * Math.sin((Math.PI * depuis) / 0.6)
  if (n - e.frappeA < 0.12) y -= 3
  const u = n - e.erreurA
  if (u < 1.2) rot += 9 * Math.sin(u * TAU * 2.2) * Math.exp(-2.2 * u)
  return { y, rot }
}

// Adresse commencée mais incomplète (« mila@quelm ») : ce que Pip signale en quittant le champ.
export const adresseComplete = v => /^\S+@\S+\.\S{2,}$/.test(v.trim())
export const adresseIncomplete = v => v.trim() !== '' && !adresseComplete(v)
