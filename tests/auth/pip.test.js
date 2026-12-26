import { test } from 'node:test'
import assert from 'node:assert/strict'
import { COLS, ETAT, EXPRESSIONS, LIGNES, adresseIncomplete, expression, matrice, posture } from '../../src/lib/pip.js'

const a = patch => expression({ ...ETAT, actifA: 100, ...patch }, 100.05)

test('Pip : une expression par situation, la plus importante gagne', () => {
  assert.equal(a({}), 'repos')
  assert.equal(a({ survol: true }), 'etoile')
  assert.equal(a({ champ: true, frappeA: 100 }), 'lit')
  assert.equal(a({ champ: true, secret: true, frappeA: 100 }), 'cache', 'jamais les yeux ouverts sur un mot de passe')
  assert.equal(a({ secret: true, erreurA: 99.5 }), 'croix')
  assert.equal(a({ charge: true, erreurA: 99.5 }), 'charge')
  assert.equal(a({ reussi: true, charge: true }), 'coeur')
  assert.equal(a({ joieA: 99.6, champ: true, frappeA: 100 }), 'content')
  assert.equal(a({ actifA: 80 }), 'dort')
})

test('Pip : chaque expression tient dans l’écran, même le regard au bord', () => {
  for (const nom of EXPRESSIONS) for (const [x, y] of [[0, 0], [-2.4, -2.4], [2.4, 2.4]]) {
    const m = matrice(nom, x, y, 1.3)
    assert.equal(m.length, COLS * LIGNES)
    assert.ok(m.some(v => v > 0), nom)
    const { y: h, rot } = posture({ ...ETAT, erreurA: 100 }, 100.2, nom, 0.3, 1)
    assert.ok(Math.abs(h) < 45 && Math.abs(rot) < 16, nom)
  }
})

test('adresse incomplète : signalée seulement si elle est commencée', () => {
  for (const v of ['', '  ', 'mila@quelm.so', 'a.b@c.fr ']) assert.equal(adresseIncomplete(v), false, v)
  for (const v of ['mila', 'mila@quelm', 'mila@quelm.']) assert.equal(adresseIncomplete(v), true, v)
})
