import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TOOLS } from '../../server/mcp/tools.js'
import { annotationsOf, handleRpc } from '../../server/mcp/protocol.js'
import { mergeStates } from '../../src/lib/cloudSync.js'
import { parisDate } from '../../src/lib/brief.js'
import { memDb } from '../helpers.js'

function setup(extra = {}) {
  const db = memDb({
    projects: [{ id: 'p1', name: 'Ulycom' }, { id: 'p2', name: 'Yoovi' }], clients: [{ id: 'c1', name: 'Nefsy' }], tasks: [], sessions: [], appointments: [], inbox: [],
    clientNotes: [], clientDocuments: [], clientInvoices: [], deals: [], goals: [], habits: [], settings: {}, ...extra,
  })
  const ctx = { db, userId: 'u', actorLabel: 'Muse' }
  return {
    ctx, state: () => db.tables.user_state[0].state,
    run: (name, args = {}) => { const t = TOOLS.find(x => x.name === name); assert.ok(t, name); return t.run(args, ctx) },
  }
}

test('noms uniques ; chaque écriture est déclarée et absente du profil lecture', async () => {
  assert.equal(new Set(TOOLS.map(t => t.name)).size, TOOLS.length)
  for (const t of TOOLS.filter(x => /^(enregistrer|noter|supprimer|restaurer|modifier_reglages)/.test(x.name))) {
    assert.ok(t.writes, t.name)
    assert.equal(annotationsOf(t.name).readOnlyHint, false, t.name)
  }
  assert.equal(annotationsOf('supprimer').destructiveHint, true)
  assert.equal(annotationsOf('enregistrer_facture').destructiveHint, false)
})

test('chaque module : création, lecture, modification, suppression, restauration', async () => {
  const cases = [
    ['affaire', 'affaires', { nom: 'Site X', montant_ht: 1500 }, { etape: 'won' }, 'stage', 'won'],
    ['objectif', 'objectifs', { titre: '3 clients', project_id: 'p1', jalons: [{ title: 'A' }] }, { titre: '4 clients' }, 'title', '4 clients'],
    ['note_client', 'notes_clients', { client_id: 'c1', titre: 'Appel' }, { contenu: 'Ok' }, 'content', 'Ok'],
    ['document_client', 'documents_clients', { client_id: 'c1', nom: 'Drive', lien: 'https://ex.fr/a' }, { type: 'pdf' }, 'type', 'pdf'],
    ['facture', 'factures', { client_id: 'c1', lignes: [{ label: 'Site', qty: 2, unitPrice: 100 }] }, { statut: 'sent' }, 'status', 'sent'],
    ['session', 'sessions', { duree_min: 30 }, { note: 'Deck' }, 'note', 'Deck'],
    ['ressource', 'ressources', { titre: 'P', contenu: 'Texte' }, { tag: 'Vente' }, 'tag', 'Vente'],
    ['formation', 'formations', { titre: 'Livre', type: 'livre' }, { statut: 'done' }, 'status', 'done'],
    ['evenement', 'evenements', { titre: 'Deep work', date: '2099-01-02', debut: '14:30' }, { fin: '16:00' }, 'endTime', '16:00'],
    ['recompense', 'recompenses', { titre: 'Ciné', cout: 50 }, { cout: 60 }, 'cost', 60],
  ]
  for (const [un, des, create, patch, key, expected] of cases) {
    const { run } = setup()
    const made = await run(`enregistrer_${un}`, create)
    assert.equal(made.createdBy, 'Muse', un)
    assert.equal((await run(`enregistrer_${un}`, { id: made.id, ...patch }))[key], expected, un)
    assert.equal((await run(`lister_${des}`)).length, 1, des)
    const gone = await run('supprimer', { type: un, id: made.id, confirmer: true })
    assert.equal((await run(`lister_${des}`)).length, 0, des)
    await run('restaurer', { corbeille_id: gone.corbeille_id })
    assert.equal((await run(`lister_${des}`))[0][key], expected, un)
    await assert.rejects(run(`enregistrer_${un}`, {}), /requis manquant|obligatoire/, un)
    await assert.rejects(run(`enregistrer_${un}`, { id: 'inconnu', ...patch }), /introuvable/, un)
  }
})

test('factures : numéro, totaux, devis transformé, statuts, chiffre d’affaires', async () => {
  const { run, state } = setup({ settings: { billing: { defaultVat: 20, paymentDays: 15 } } })
  const y = parisDate().slice(0, 4)
  const quote = await run('enregistrer_facture', { genre: 'devis', client_id: 'c1', date: `${y}-03-01`, lignes: [{ label: 'Site', qty: 2, unitPrice: 100 }, { label: 'Site', unitPrice: 50 }] })
  assert.equal(quote.number, `D-${y}-001`)
  assert.equal(quote.amountHt, 250)
  assert.equal(quote.amountTtc, 300)
  assert.equal(new Set(quote.lines.map(l => l.id)).size, 2)
  await assert.rejects(run('enregistrer_facture', { id: quote.id, statut: 'paid' }), /impossible/)
  assert.equal(state().clientInvoices[0].status, 'draft')
  const inv = await run('enregistrer_facture', { depuis_devis: quote.id, date: `${y}-03-10` })
  assert.deepEqual([inv.number, inv.dueDate, inv.amountTtc, inv.fromQuote, inv.clientId], [`F-${y}-001`, `${y}-03-25`, 300, quote.number, 'c1'])
  assert.equal(state().clientInvoices.find(d => d.id === quote.id).status, 'accepted')
  const paid = await run('enregistrer_facture', { id: inv.id, statut: 'paid' })
  assert.equal(paid.paidAt, parisDate())
  assert.equal((await run('voir_chiffre_affaires')).encaisse_mois, 300)
  assert.equal((await run('lister_factures', { genre: 'devis' })).length, 1)
  await assert.rejects(run('enregistrer_facture', { client_id: 'c1' }), /lignes/)
})

test('valeurs refusées : type, borne, date, lien, référence inconnue, champ non vidable', async () => {
  const { run, state } = setup()
  await assert.rejects(run('enregistrer_affaire', { nom: 'X', etape: 'nimporte' }), /valeurs possibles/)
  await assert.rejects(run('enregistrer_affaire', { nom: 'X', montant_ht: '12' }), /nombre/)
  await assert.rejects(run('enregistrer_affaire', { nom: 'X', client_id: 'zzz' }), /Client introuvable/)
  await assert.rejects(run('enregistrer_document_client', { client_id: 'c1', nom: 'X', lien: 'javascript:alert(1)' }), /lien http/)
  await assert.rejects(run('enregistrer_evenement', { titre: 'X', date: '2026-13-01' }), /Date/)
  await assert.rejects(run('enregistrer_evenement', { titre: 'X', date: '2026-12-01', debut: '15:00', fin: '14:00' }), /après/)
  assert.equal(state().deals.length, 0)
  const d = await run('enregistrer_affaire', { nom: 'X', prochaine_action: 'Appeler', client_id: 'c1' })
  const cleared = await run('enregistrer_affaire', { id: d.id, effacer: ['prochaine_action', 'client_id'] })
  assert.deepEqual([cleared.nextAction, cleared.clientId, cleared.name], ['', null, 'X'])
  await assert.rejects(run('enregistrer_affaire', { id: d.id, effacer: ['nom'] }), /valeurs possibles/)
})

test('supprimer : aperçu sans effet, cascade, pas de retour par la synchro, restauration complète', async () => {
  const { run, state } = setup({
    clientNotes: [{ id: 'n1', clientId: 'c1', title: 'N' }, { id: 'n2', clientId: 'autre', title: 'M' }], clientInvoices: [{ id: 'f1', clientId: 'c1', number: 'F-1' }],
  })
  const phone = structuredClone(state())
  const preview = await run('supprimer', { type: 'client', id: 'c1' })
  assert.equal(preview.supprime, false)
  assert.deepEqual(preview.a_confirmer.emporte, { clientNotes: 1, clientInvoices: 1 })
  assert.equal(state().clients.length, 1)
  const gone = await run('supprimer', { type: 'client', id: 'c1', confirmer: true })
  assert.deepEqual([state().clients.length, state().clientNotes.length, state().clientInvoices.length], [0, 1, 0])
  assert.equal(mergeStates(phone, state()).clients.length, 0)
  assert.equal((await run('lister_corbeille'))[0].elements, 3)
  await run('restaurer', { corbeille_id: gone.corbeille_id })
  assert.deepEqual([state().clients.length, state().clientNotes.length, state().clientInvoices.length, state().agentTrash.length], [1, 2, 1, 0])
  assert.equal(mergeStates(phone, state()).clients.length, 1)
  await assert.rejects(run('supprimer', { type: 'mission', id: 'x', confirmer: true }), /valeurs possibles/)
})

test('prières, bilans, notes de projet, Inbox et détails de tâche', async () => {
  const { run, state } = setup({ inbox: [{ id: 'i1', text: 'Idée' }], prayerLogs: { [parisDate()]: { fajr: 'late' } } })
  await run('noter_priere', { priere: 'dhuhr', statut: 'ontime' })
  assert.deepEqual((await run('lister_prieres')).jours[parisDate()], { fajr: 'late', dhuhr: 'ontime' })
  await assert.rejects(run('noter_priere', { priere: 'dhuhr', statut: 'ontime', date: '2099-01-01' }), /à venir/)
  await run('enregistrer_bilan', { note: 4, victoires: ['Signé'] })
  await run('enregistrer_bilan', { priorites: ['Relancer'] })
  assert.equal(state().dailyReviews.length, 1)
  assert.deepEqual([state().dailyReviews[0].rating, state().dailyReviews[0].wins, state().dailyReviews[0].priorities], [4, ['Signé'], ['Relancer']])
  const n = await run('enregistrer_note_projet', { project_id: 'p1', titre: 'Idées' })
  await run('enregistrer_note_projet', { project_id: 'p1', id: n.id, contenu: 'Texte' })
  assert.equal((await run('lister_notes_projet', { project_id: 'p1' }))[0].content, 'Texte')
  const goal = await run('enregistrer_objectif', { titre: 'O', project_id: 'p1' })
  const t = await run('creer_tache', { title: 'Idée', inbox_id: 'i1', due_date: '2099-01-01', goal_id: goal.id, checklist: [{ label: 'a', done: true }, { label: 'b' }], tags: ['web'] })
  assert.equal(state().inbox.length, 0)
  assert.equal(state().tasks[0].progressPercentage, 50)
  assert.equal((await run('modifier_tache', { id: t.id, sans_echeance: true, status: 'done', fait_par_moi: true })).dueDate, null)
  assert.equal((await run('lister_objectifs'))[0].progression_pct, 100)
})

test('réglages : aucun secret renvoyé, IBAN masqué et non modifiable', async () => {
  const { run, state } = setup({ settings: { calendarFeedToken: 'SECRET1', pushSubscriptions: [{ endpoint: 'SECRET2' }], telegramChatId: 'SECRET3', ownerWhatsApp: 'SECRET4', billing: { iban: 'FR76 1234 5678 9012', company: 'A' } } })
  const text = JSON.stringify(await run('lire_reglages'))
  assert.ok(!/SECRET|5678/.test(text))
  assert.match(text, /…9012/)
  await run('modifier_reglages', { fin_de_journee: '19:00', facturation: { raison_sociale: 'B', iban: 'FR00' }, calendarFeedToken: 'x' })
  assert.deepEqual([state().settings.endOfWorkday, state().settings.billing.company, state().settings.billing.iban, state().settings.calendarFeedToken], ['19:00', 'B', 'FR76 1234 5678 9012', 'SECRET1'])
})

test('par le protocole : profil complet agit et journalise, les profils restreints sont refusés', async () => {
  const { ctx } = setup()
  const call = scope => handleRpc({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'enregistrer_affaire', arguments: { nom: 'Via Muse' } } }, { ...ctx, scope })
  assert.match((await call('complet')).result.content[0].text, /Via Muse/)
  assert.equal(ctx.db.tables.activity_log.length, 1)
  for (const s of ['lecture', 'assistant', 'executant']) assert.match((await call(s)).error.message, /non autorisé/)
})
