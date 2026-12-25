import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { empreinte, lireResultat, POINTS } from '../../src/lib/cerveau/format.js'
import { decrireRegion, reseauDe, SIGNAUX } from '../../src/lib/cerveau/regions.js'
import { bornes, comparer, correlation, creerRapport, momentsForts, niveaux, passagesCreux, placeParmi, signauxDisponibles, verification } from '../../src/lib/cerveau/signaux.js'
import { binMaillage, fichier, maillage, metaMaillage, octets } from './outils.js'

const rapport = async d => creerRapport(await lireResultat(octets(d)), maillage)
const groupe = n => (n?.startsWith('Visual') ? 'vision' : { Aud: 'son', Language: 'langage' }[n] || (n?.startsWith('DorsAttn') ? 'attention' : n?.startsWith('SalVenAttn') ? 'saillance' : null))

test('maillage : fichier intact, 20 484 points, et chaque région au bon endroit du cerveau', () => {
  assert.equal(createHash('sha256').update(binMaillage).digest('hex'), metaMaillage.sha256)
  assert.equal(maillage.faces.length, 2 * 20480 * 3)
  const centre = (test, axe) => { let s = 0; let n = 0; maillage.regions.forEach((r, i) => { if (test(reseauDe(maillage.noms[r]), i)) { s += maillage.positions[i * 3 + axe] / 32767 * maillage.echelle; n++ } }); return s / n }
  assert.ok(centre(n => groupe(n) === 'vision', 1) < -60, 'vision à l’arrière')
  assert.ok(centre((n, i) => n === 'Aud' && i < POINTS / 2, 0) < -45 && centre((n, i) => n === 'Aud' && i >= POINTS / 2, 0) > 45, 'son sur les côtés')
  const reseaux = new Set(maillage.noms.slice(1).map(reseauDe))
  for (const s of Object.values(SIGNAUX)) for (const r of s.reseaux) assert.ok(reseaux.has(r), r)
  for (const n of maillage.noms.slice(1)) assert.ok(decrireRegion(n), n)
  assert.equal(decrireRegion('—'), null)
})

test('chaque courbe ne lit que ses propres régions, à la bonne seconde et dans la bonne unité', async () => {
  const base = { vision: 0.5, son: -0.3, langage: 0.1, attention: 0.2, saillance: -0.1 }
  const r = await rapport(fichier({ valeur: (n, t) => (groupe(n) ? base[groupe(n)] + t * 0.01 : 9) }))
  for (const [id, b] of Object.entries(base)) assert.deepEqual(r.courbes[id].map(v => v.toFixed(3)), Array.from({ length: 12 }, (_, t) => (b + t * 0.01).toFixed(3)), id)
  assert.equal(r.duree, 12)
  assert.equal(r.modele.nom, 'facebook/tribev2')
})

test('un fichier qui ne vient pas de TRIBE v2, ou abîmé, est refusé', async () => {
  const bon = fichier()
  await assert.rejects(lireResultat(new TextEncoder().encode('bonjour').buffer), /illisible/)
  await assert.rejects(lireResultat(octets({ ...bon, format: 'autre' })), /carnet/)
  await assert.rejects(lireResultat(octets({ ...bon, modele: { nom: 'simulation' } })), /TRIBE v2/)
  await assert.rejects(lireResultat(octets({ ...bon, predictions: { ...bon.predictions, points: 1000 } })), /inattendu/)
  await assert.rejects(lireResultat(octets({ ...bon, predictions: { ...bon.predictions, ordre: ['droite', 'gauche'] } })), /inattendu/)
  await assert.rejects(lireResultat(octets({ ...bon, predictions: { ...bon.predictions, secondes: 11 } })), /incomplet/)
  await assert.rejects(lireResultat(octets({ ...bon, temps: bon.temps.map(() => 1) })), /incohérents/)
  assert.equal((await lireResultat(octets(bon, false))).secondes, 12, 'accepte aussi le fichier déjà décompressé')
  assert.equal(await empreinte(new TextEncoder().encode('a').buffer), createHash('sha256').update('a').digest('hex'))
})

test('sans son ni paroles, aucun score inventé pour le son ou le langage', async () => {
  assert.deepEqual(signauxDisponibles(['image']), ['vision', 'attention', 'saillance'])
  const d = fichier({ valeur: (n, t) => Math.sin(t) })
  const r = await rapport({ ...d, reglages: { ...d.reglages, modalites: ['image', 'son'] } })
  assert.deepEqual(Object.keys(r.courbes), ['vision', 'son', 'attention', 'saillance'])
})

test('niveaux : 0 au plus bas, 100 au plus haut ; une courbe plate n’est pas étirée', () => {
  const n = niveaux([0, 0, 0, 1, 1, 1], 0.5)
  assert.equal(Math.min(...n), 0)
  assert.equal(Math.max(...n), 100)
  assert.equal(niveaux([1, 1.01, 1, 1.01], 1), null)
})

test('un creux commun est trouvé à la bonne seconde, avec les paroles ; un creux isolé ne compte pas', async () => {
  const creux = t => (t >= 4 && t <= 7 ? 0 : 1)
  const r = await rapport(fichier({ valeur: (n, t) => creux(t) + (groupe(n) ? 0 : 0.5) }))
  const [c, ...reste] = passagesCreux(r)
  assert.equal(reste.length, 0)
  assert.deepEqual([c.debut, c.fin], [5, 7], 'bords adoucis par le lissage')
  assert.equal(c.paroles, 'moment creux')
  assert.ok(momentsForts(r).length >= 1)
  const seul = await rapport(fichier({ valeur: (n, t) => (groupe(n) === 'vision' ? creux(t) : t / 12) }))
  assert.equal(passagesCreux(seul).some(p => p.debut >= 4 && p.debut <= 7), false)
})

test('se comparer demande 8 vidéos et le même modèle ; la corrélation est de rang', async () => {
  const r = await rapport(fichier({ secondes: 3, valeur: (n, t) => 0.2 + t / 10 }))
  const tous = Array.from({ length: 8 }, (_, k) => ({ ...r, id: `r${k}`, courbes: { vision: [k, k, k] }, resultats: { retention: 80 - k } }))
  assert.equal(placeParmi(tous[0], tous.slice(0, 7)).signaux, null)
  assert.equal(placeParmi(tous[7], tous).signaux.vision, 100)
  assert.equal(placeParmi(tous[0], tous).signaux.vision, 0)
  assert.equal(placeParmi({ ...tous[7], modele: { revision: 'autre' } }, tous).signaux, null)
  assert.equal(verification(tous.slice(0, 7)).signaux, null)
  assert.equal(verification(tous).signaux.vision, -1)
  assert.equal(correlation([1, 2, 3], [5, 5, 5]), null)
})

test('A/B : écart sur les valeurs prédites, début compris, refusé si les réglages diffèrent', async () => {
  const a = await rapport(fichier({ valeur: () => 0.1 }))
  const b = await rapport(fichier({ valeur: (n, t) => (t < 3 ? 0.4 : 0.1) }))
  const v = comparer({ ...a, ecart: 0.1 }, { ...b, ecart: 0.1 }).find(x => x.signal === 'vision')
  assert.equal(v.accroche, 3)
  assert.equal(v.ensemble, 0.75)
  assert.equal(comparer(a, { ...b, reglages: { modalites: ['image'] } }), null)
})

test('couleurs du cerveau : percentiles 1 et 99, comme Meta', () => {
  assert.deepEqual(bornes(Int16Array.from({ length: 1000 }, (_, i) => i - 500)), [-491, 489])
})
