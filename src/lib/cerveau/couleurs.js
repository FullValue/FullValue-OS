// Échelle « inferno » : du plus bas au plus haut de la vidéo. Approximation polynomiale de Matt Zucker (domaine public).
const C = [
  [0.0002189403691192265, 0.001651004631001012, -0.01948089843709184], [0.1065134194856116, 0.5639564367884091, 3.932712388889277],
  [11.60249308247187, -3.972853965665698, -15.9423941062914], [-41.70399613139459, 17.43639888205313, 44.35414519872813],
  [77.162935699427, -33.40235894210092, -81.80730925738993], [-71.31942824499214, 32.62606426397723, 73.20951985803202],
  [25.13112622477341, -12.24266895238567, -23.07032500287172],
]
const DEBUT = 0.14 // les tons presque noirs rendraient le relief illisible
const versLineaire = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)

export function inferno(x) {
  const t = DEBUT + (1 - DEBUT) * Math.min(1, Math.max(0, x))
  return [0, 1, 2].map(k => Math.min(1, Math.max(0, C.reduceRight((acc, c) => acc * t + c[k], 0))))
}
export const css = x => `rgb(${inferno(x).map(v => Math.round(v * 255)).join(' ')})`
export const DEGRADE = `linear-gradient(90deg, ${Array.from({ length: 9 }, (_, i) => css(i / 8)).join(', ')})`
// Table de 256 couleurs en lumière linéaire, l'unité attendue par le moteur 3D.
export const TABLE = Float32Array.from({ length: 256 * 3 }, (_, i) => versLineaire(inferno(Math.floor(i / 3) / 255)[i % 3]))
