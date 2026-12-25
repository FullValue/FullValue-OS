import { test } from 'node:test'
import assert from 'node:assert/strict'
import { allCompanies, companyOf, monthlyRevenue } from '../../src/lib/qg.js'
import { acceptance, agentStats, costOf } from '../../src/lib/controlRoom.js'
import { moveContent, publishContent, missingParts } from '../../src/lib/content.js'
import { looksLikeSecret, memoryGaps } from '../../src/lib/clientMemory.js'
import { duplicateGroups, isUnreadable, triage } from '../../src/lib/triage.js'
import { TOOLS } from '../../server/mcp/tools.js'
import { annotationsOf } from '../../server/mcp/protocol.js'
import { memDb } from '../helpers.js'

const NOW = new Date('2026-12-25T10:00:00.000Z')
const paid = (id, clientId, amount, paidAt) => ({ id, clientId, kind: 'invoice', status: 'paid', paidAt, lines: [{ qty: 1, unitPrice: amount }], vatRate: 0 })
const S = {
  projects: [{ id: 'p1', name: 'Ulycom' }, { id: 'p2', name: 'Yoovi' }],
  clients: [{ id: 'c1', name: 'Nefsy', projectId: 'p1', status: 'active' }, { id: 'c2', name: 'Orphelin', status: 'active' }],
  clientInvoices: [paid('f1', 'c1', 1000, '2026-12-03'), paid('f2', 'c1', 500, '2026-10-10'), paid('f3', 'c2', 200, '2026-12-05'), { id: 'd1', clientId: 'c1', kind: 'quote', status: 'accepted', lines: [{ qty: 1, unitPrice: 9999 }] }],
  tasks: [{ id: 't1', title: 'A', clientId: 'c1', status: 'done' }, { id: 't2', title: 'B', clientId: 'c1', status: 'todo', dueDate: '2026-12-01' }],
  agentMissions: [{ id: 'm1', taskId: 't2', status: 'en_cours', updatedAt: NOW.toISOString() }],
}
const run = (db, name, args = {}, actorLabel = 'Uly') => TOOLS.find(t => t.name === name).run(args, { db, userId: 'u', actorLabel })

test('chiffre d’affaires par entreprise : rien de caché, les devis ne comptent pas', () => {
  const { companies, orphan } = allCompanies(S, NOW)
  assert.deepEqual(companies.map(c => [c.project.name, c.revenue.paidMonth, c.revenue.paidYear]), [['Ulycom', 1000, 1500], ['Yoovi', 0, 0]])
  assert.equal(orphan.revenue.paidMonth, 200)
  assert.equal(companies[0].clients[0].pct, 50)
  assert.equal(companies[0].clients[0].late, 1)
  assert.equal(companies[0].missions.working.length, 1, 'mission rattachée par sa tâche puis son client')
  assert.equal(companyOf(S, { taskId: 't2' }), 'p1')
  const months = monthlyRevenue(S.clientInvoices, NOW)
  assert.deepEqual(months.map(m => m.month), ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'])
  assert.deepEqual(months.map(m => m.value), [0, 0, 0, 500, 0, 1200])
})

test('taux d’acceptation et coûts : une donnée absente n’est jamais un zéro', () => {
  assert.equal(acceptance([{ status: 'en_cours' }]).pct, null)
  assert.deepEqual(acceptance([{ status: 'terminee', revisions: 1 }, { status: 'terminee' }, { status: 'a_valider', revisions: 1 }]), { accepted: 2, sentBack: 2, reviewed: 4, pct: 50 })
  assert.deepEqual(costOf([{ cost: { eur: 1.5 }, result: {} }, { result: {} }]), { eur: 1.5, known: 1, unknown: 1 })
  const [a] = agentStats([{ agent: 'Uly', status: 'en_cours', updatedAt: '2026-12-20T10:00:00.000Z', events: [] }], NOW.toISOString())
  assert.equal(a.state, 'silencieux')
})

test('contenu : un agent s’arrête à la validation', async () => {
  const c = { id: 'k', title: 'Post', stage: 'validation' }
  assert.throws(() => moveContent(c, 'publication', { actor: 'Uly' }), /Seul Marwann/)
  const ok = moveContent(c, 'publication', { actor: 'me' })
  assert.ok(ok.approvedAt)
  assert.throws(() => moveContent(ok, 'script', { actor: 'Uly' }), /déjà validé/)
  assert.throws(() => publishContent(c), /Valide/)
  assert.ok(publishContent(ok, { url: 'https://x.fr' }).publishedAt)
  assert.equal(moveContent(ok, 'script', { actor: 'me', feedback: 'Plus court' }).approvedAt, null)
  assert.deepEqual(missingParts({ format: 'video' }), ['le script', 'un visuel'])

  const db = memDb({ ...structuredClone(S), contents: [{ ...ok, id: 'fini' }] })
  const made = await run(db, 'enregistrer_contenu', { titre: 'Idée', client_id: 'c1' })
  assert.equal(made.project_id, 'p1')
  assert.equal((await run(db, 'enregistrer_contenu', { id: made.id, script: 'Texte', etape: 'validation' })).etape, 'validation')
  await assert.rejects(run(db, 'enregistrer_contenu', { id: made.id, etape: 'publication' }), /valeurs possibles/)
  await assert.rejects(run(db, 'enregistrer_contenu', { id: 'fini', script: 'autre' }), /déjà validé/)
})

test('mémoire client : à confirmer, sans secret, sans doublon, rendue dans le dossier', async () => {
  for (const s of ['mot de passe : azerty12', 'MDP=toto1234', 'sk-proj-abcdefghijklmnop', 'FR76 3000 6000 0112 3456 7890 189', 'https://admin:secret@site.fr', 'api key: 9f8e7d6c']) assert.ok(looksLikeSecret(s), s)
  for (const s of ['Accès Shopify dans 1Password, coffre Nefsy', 'Demander le mot de passe à Sarah', 'Police : Inter, bleu #1F4FD1', 'Site refait en 2026']) assert.ok(!looksLikeSecret(s), s)
  const db = memDb(structuredClone(S))
  await assert.rejects(run(db, 'memoriser_client', { client_id: 'c1', type: 'acces', titre: 'WordPress', contenu: 'mdp: hunter22' }), /mot de passe/)
  const entry = { client_id: 'c1', type: 'charte', titre: 'Couleur', contenu: 'Bleu nuit' }
  assert.equal((await run(db, 'memoriser_client', entry)).a_confirmer, true)
  await assert.rejects(run(db, 'memoriser_client', entry), /déjà/)
  let d = await run(db, 'lire_dossier_client', { client_id: 'c1' })
  assert.equal(d.memoire.charte.length, 0)
  assert.equal(d.a_confirmer[0].titre, 'Couleur')
  assert.ok(d.manque.includes('les accès'))
  db.tables.user_state[0].state.clientMemories[0].confirmed = true
  d = await run(db, 'lire_dossier_client', { client_id: 'c1' })
  assert.equal(d.memoire.charte[0].contenu, 'Bleu nuit')
  assert.deepEqual(memoryGaps({ clientMemories: [] }, { id: 'c1', brief: 'x', links: [{}] }), ['acces', 'charte'])
})

test('supprimer un client emporte sa mémoire, restaurer la ramène', async () => {
  const db = memDb({ ...structuredClone(S), clientMemories: [{ id: 'z', clientId: 'c1', kind: 'charte', title: 'x' }] })
  await run(db, 'supprimer', { type: 'client', id: 'c1', confirmer: true })
  const s = () => db.tables.user_state[0].state
  assert.equal(s().clientMemories.length, 0)
  await run(db, 'restaurer', { corbeille_id: s().agentTrash[0].id })
  assert.equal(s().clientMemories.length, 1)
})

test('tri : doublons, démo, illisibles, clients à rattacher ; rien d’autre', () => {
  const tasks = [
    { id: 'a', title: 'Créer le site de produits ménagers', status: 'todo', notes: 'détails' }, { id: 'b', title: 'créer site produits ménagers', status: 'todo' },
    { id: 'c', title: 'Relancer Nefsy pour le logo', status: 'todo' }, { id: 't4', title: 'Rédiger la landing page SaaS', status: 'todo' },
    { id: 'd', title: 'njjjj', status: 'todo' }, { id: 'e', title: 'Appeler la banque', status: 'todo' }, { id: 'f', title: 'Appeler le comptable', status: 'todo' },
  ]
  const r = triage({ ...S, tasks })
  assert.deepEqual(r.duplicates.map(g => [g.keep.id, g.extra.map(x => x.id)]), [['a', ['b']]])
  assert.deepEqual(r.demo.map(t => t.id), ['t4'])
  assert.deepEqual(r.unreadable.map(t => t.id), ['d'])
  assert.deepEqual(r.toLink.map(x => [x.task.id, x.client.id]), [['c', 'c1']])
  assert.deepEqual(r.orphans.map(c => c.id), ['c2'])
  assert.ok(!isUnreadable('SEO') && !isUnreadable('Appel www.site.fr demain'))
  assert.equal(duplicateGroups([{ id: '1', title: 'Audit SEO', clientId: 'x', status: 'todo' }, { id: '2', title: 'Audit SEO', clientId: 'y', status: 'todo' }]).length, 0, 'deux clients différents')
})

test('voir_entreprises et les nouvelles lectures sont annoncées en lecture seule', async () => {
  const list = await run(memDb(structuredClone(S)), 'voir_entreprises')
  assert.equal(list.at(-1).nom, 'Sans entreprise')
  for (const n of ['voir_entreprises', 'lire_dossier_client', 'lister_contenus', 'lister_recettes', 'lister_chiffres']) assert.ok(annotationsOf(n).readOnlyHint, n)
  for (const n of ['memoriser_client', 'enregistrer_contenu', 'lancer_recette']) assert.ok(!annotationsOf(n).readOnlyHint && TOOLS.find(t => t.name === n).writes, n)
})
