import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TOOLS } from '../../server/mcp/tools.js'
import { findClients, clientFollowUps, normalizePhone, cleanContacts } from '../../src/lib/crm.js'
import { buildBrief } from '../../src/lib/brief.js'

function fakeDb(state) {
  const row = { state, updated_at: '2026-01-01T00:00:00.000Z' }
  return {
    row,
    from(table) {
      const filters = {}
      let patch = null
      const q = {
        select() { return q },
        update(p) { patch = p; return q },
        insert() { return Promise.resolve({ error: null }) },
        eq(k, v) { filters[k] = v; return q },
        async maybeSingle() { return { data: row } },
        then(resolve) {
          const ok = table !== 'user_state' || !filters.updated_at || filters.updated_at === row.updated_at
          if (patch && ok) Object.assign(row, patch)
          resolve({ data: ok ? [{ user_id: 'u' }] : [], error: null })
        },
      }
      return q
    },
  }
}
const tool = name => TOOLS.find(t => t.name === name)
const clients = [
  { id: 'c1', name: 'Cabinet Dupont', status: 'active', contacts: [{ id: 'k1', name: 'Julie Martin', phone: '06 12 34 56 78', email: 'julie@dupont-sante.fr' }] },
  { id: 'c2', name: 'Boulangerie Léa', status: 'active', contacts: [] },
]

test('normalisation des numéros : national, international, 00', () => {
  assert.equal(normalizePhone('06 12 34 56 78'), '33612345678')
  assert.equal(normalizePhone('+33 6 12 34 56 78'), '33612345678')
  assert.equal(normalizePhone('0033612345678'), '33612345678')
})

test('trouver un client par téléphone, email, domaine ou nom', () => {
  assert.equal(findClients(clients, { phone: '+33612345678' })[0].client.id, 'c1')
  assert.equal(findClients(clients, { email: 'JULIE@dupont-sante.fr' })[0].via, 'email')
  assert.equal(findClients(clients, { email: 'compta@dupont-sante.fr' })[0].via, 'domaine')
  assert.equal(findClients(clients, { email: 'x@gmail.com' }).length, 0)
  assert.equal(findClients(clients, { name: 'julie' })[0].via, 'interlocuteur')
  assert.equal(findClients(clients, { name: 'boulangerie lea' })[0].client.id, 'c2')
  assert.equal(findClients(clients, { phone: '0700000000' }).length, 0)
})

test('relances : échéance atteinte, silence prolongé, fiches sans échange ignorées', () => {
  const list = [
    { id: 'a', name: 'A', status: 'active', nextAction: 'Envoyer le devis', nextActionDate: '2026-12-18' },
    { id: 'b', name: 'B', status: 'active' },
    { id: 'c', name: 'C', status: 'active' },
    { id: 'd', name: 'D', status: 'completed', nextActionDate: '2026-12-01' },
  ]
  const inter = [{ clientId: 'b', at: '2026-11-20T10:00:00Z' }]
  const f = clientFollowUps(list, inter, '2026-12-19')
  assert.deepEqual(f.map(x => [x.client.id, x.kind]), [['a', 'relance'], ['b', 'silence']])
  assert.equal(f[0].overdue, true)
  assert.equal(f[1].days, 29)
})

test('contacts nettoyés : lignes vides retirées, longueurs bornées', () => {
  const c = cleanContacts([{ name: '  ' }, { name: 'Paul', phone: '0601020304' }])
  assert.equal(c.length, 1)
  assert.ok(c[0].id)
})

test('Muse : trouver_client puis enregistrer_echange alimente le fil et la relance', async () => {
  const db = fakeDb({ clients: structuredClone(clients), clientInteractions: [], tasks: [], projects: [] })
  const ctx = { db, userId: 'u', actorLabel: 'Muse' }
  const found = await tool('trouver_client').run({ telephone: '+33 6 12 34 56 78' }, ctx)
  assert.equal(found[0].id, 'c1')
  assert.equal(found[0].sure, true)
  const e = await tool('enregistrer_echange').run({ client_id: 'c1', resume: 'Julie veut décaler la mise en ligne', demande: 'Mise en ligne lundi', action: 'Confirmer la date', canal: 'whatsapp', prochaine_action: 'Confirmer la date à Julie', date_relance: '2026-12-21' }, ctx)
  assert.equal(e.par, 'Muse')
  assert.equal(e.client.prochaine_action, 'Confirmer la date à Julie')
  assert.ok(e.client.dernier_echange)
  const fil = await tool('lister_echanges').run({ client_id: 'c1' }, ctx)
  assert.equal(fil.length, 1)
  assert.equal(fil[0].type, 'message')
  await assert.rejects(tool('enregistrer_echange').run({ client_id: 'zz', resume: 'x' }, ctx))
  const m = await tool('modifier_client').run({ id: 'c1', ajouter_contacts: [{ name: 'Marc', email: 'marc@dupont-sante.fr' }], prochaine_action: '' }, ctx)
  assert.equal(m.contacts.length, 2)
  assert.equal(m.prochaine_action, null)
})

test('brief du jour : section clients à relancer', () => {
  const b = buildBrief({ clients: [{ id: 'a', name: 'Cabinet Dupont', status: 'active', nextAction: 'Envoyer le devis', nextActionDate: '2026-12-19' }], clientInteractions: [] }, new Date('2026-12-19T07:00:00Z'))
  assert.equal(b.followUps.length, 1)
  assert.match(b.text, /Clients à relancer \(1\)/)
  assert.match(b.text, /Cabinet Dupont : Envoyer le devis/)
})

test('prospect : refusé sur une fiche client, renvoyé vers le Pipeline', async () => {
  const db = fakeDb({ clients: [], clientInteractions: [], tasks: [], projects: [] })
  const ctx = { db, userId: 'u', actorLabel: 'Muse' }
  await assert.rejects(tool('creer_client').run({ name: 'Nouveau', status: 'prospect' }, ctx), /Pipeline/)
  const c = await tool('creer_client').run({ name: 'Nouveau' }, ctx)
  assert.equal(c.status, 'active')
})
