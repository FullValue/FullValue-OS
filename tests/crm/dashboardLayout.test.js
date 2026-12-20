import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolveLayout, moveCard, toggleCard, setWidth, DASHBOARD_CARDS, EMPTY_LAYOUT } from '../../src/lib/dashboardLayout.js'

test('disposition par défaut : toutes les cartes, dans l’ordre d’origine', () => {
  assert.deepEqual(resolveLayout(EMPTY_LAYOUT).map(c => c.id), DASHBOARD_CARDS.map(c => c.id))
  assert.deepEqual(resolveLayout(EMPTY_LAYOUT).filter(c => c.hidden).map(c => c.id), ['progress', 'chrono'])
})

test('masquer, déplacer, élargir, et ignorer les ids inconnus', () => {
  let l = toggleCard(EMPTY_LAYOUT, 'boss')
  l = moveCard(l, 'clients', -1)
  l = setWidth(l, 'clients', '12')
  const cards = resolveLayout({ ...l, order: [...l.order, 'inconnu'] })
  const ids = cards.map(c => c.id)
  assert.ok(ids.indexOf('clients') < ids.indexOf('poles'))
  assert.equal(cards.find(c => c.id === 'boss').hidden, true)
  assert.equal(cards.find(c => c.id === 'clients').span, 12)
  assert.ok(!ids.includes('inconnu'))
  assert.equal(setWidth(l, 'clients', '').widths.clients, undefined)
})

test('une carte absente de l’ordre enregistré reprend sa place par défaut', () => {
  const order = DASHBOARD_CARDS.map(c => c.id).filter(id => id !== 'chrono')
  const ids = resolveLayout({ order }).map(c => c.id)
  assert.equal(ids.indexOf('chrono'), ids.indexOf('progress') + 1)
})

test('cartes masquées par défaut (chrono, progression) : réactivables', () => {
  const def = resolveLayout(EMPTY_LAYOUT)
  assert.equal(def.find(c => c.id === 'chrono').hidden, true)
  const l = toggleCard(EMPTY_LAYOUT, 'chrono')
  assert.equal(resolveLayout(l).find(c => c.id === 'chrono').hidden, false)
  assert.equal(resolveLayout(toggleCard(l, 'chrono')).find(c => c.id === 'chrono').hidden, true)
})
