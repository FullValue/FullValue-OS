// Réseaux du cortex (Schaefer 2018 / Kong 2022) et ce que le Cockpit en affiche.
// Attention au sens : une activité prédite dans le réseau de l'attention n'est pas une mesure de l'attention.
export const SIGNAUX = {
  vision: { label: 'Vision', reseaux: ['VisualA', 'VisualB', 'VisualC'], modalite: 'image', role: 'Formes, visages, mouvement', aide: 'Réseaux visuels, à l’arrière du cerveau.' },
  son: { label: 'Son', reseaux: ['Aud'], modalite: 'son', role: 'Voix, musique, bruits', aide: 'Réseau auditif, sur les côtés.' },
  langage: { label: 'Langage', reseaux: ['Language'], modalite: 'texte', role: 'Compréhension des paroles', aide: 'Réseau du langage, surtout à gauche.' },
  attention: { label: 'Attention', reseaux: ['DorsAttnA', 'DorsAttnB'], role: 'Suivre et chercher du regard', aide: 'Réseau attentionnel dorsal. C’est une activité prédite, pas une mesure de l’attention de ton audience.' },
  saillance: { label: 'Saillance', reseaux: ['SalVenAttnA', 'SalVenAttnB'], role: 'Repérer ce qui ressort', aide: 'Réseau de saillance : réagit à ce qui surprend ou change.' },
}
const AUTRES = {
  controle: { label: 'Contrôle', reseaux: ['ContA', 'ContB', 'ContC'], role: 'Raisonner, tenir une consigne' },
  defaut: { label: 'Récit intérieur', reseaux: ['DefaultA', 'DefaultB', 'DefaultC'], role: 'Suivre une histoire, penser à soi ou aux autres' },
  moteur: { label: 'Corps et mouvement', reseaux: ['SomMotA', 'SomMotB'], role: 'Toucher, bouger' },
}
const GROUPE = Object.fromEntries(Object.entries({ ...SIGNAUX, ...AUTRES }).flatMap(([id, g]) => g.reseaux.map(r => [r, { id, ...g }])))

const LIEUX = [
  [/^(Striate|ExStr)/, 'à l’arrière'], [/^(ST|Temp|TempPole|TempOcc)$/, 'sur le côté, en bas'], [/^PHC$/, 'en dessous, vers l’intérieur'],
  [/^(IPL|SPL|IPS|PostC|ParOper|ParOcc)$/, 'en haut, vers l’arrière'], [/^(pCun|PCC|RSC|Cing)/, 'à l’intérieur, entre les deux moitiés'],
  [/^(PFC|FPole|IFG|OFC|FrOper|FrMed)/, 'à l’avant'], [/^PrC/, 'en haut, au milieu'], [/^Ins$/, 'dans le repli latéral'],
]

export const reseauDe = nom => nom?.split('_')[1] || null

export function decrireRegion(nom) {
  const [hemi, reseau, lieu] = String(nom || '').split('_')
  const g = GROUPE[reseau]
  if (!g) return null
  return { signal: g.id, label: g.label, role: g.role, cote: hemi === 'LH' ? 'gauche' : 'droite', lieu: LIEUX.find(([re]) => re.test(lieu || ''))?.[1] || null, code: nom }
}
