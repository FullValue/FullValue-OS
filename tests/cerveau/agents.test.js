import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { TOOLS } from '../../server/mcp/tools.js'
import { toolAllowed } from '../../src/lib/mcpScopes.js'
import { lireResultat } from '../../src/lib/cerveau/format.js'
import { creerRapport } from '../../src/lib/cerveau/signaux.js'
import { memDb } from '../helpers.js'
import { fichier, maillage, octets } from './outils.js'

const run = (db, name, args = {}, actorLabel = 'Claude') => TOOLS.find(t => t.name === name).run(args, { db, userId: 'u', actorLabel })
const lire = f => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8')

test('un agent lit l’analyse et date ses conseils, sans pouvoir toucher aux prédictions', async () => {
  const rapport = { id: 'r1', title: 'Accroche v1', ...creerRapport(await lireResultat(octets(fichier({ valeur: (n, t) => (t >= 4 && t <= 7 ? 0 : 1) }))), maillage) }
  const avant = JSON.stringify([rapport.courbes, rapport.temps])
  const db = memDb({ brainReports: [rapport] })
  const vue = await run(db, 'voir_analyse_cerveau', { id: 'r1' })
  assert.equal(vue.passages_a_revoir[0].paroles, 'moment creux')
  assert.equal(vue.signaux.length, 5)
  assert.ok(vue.limites.some(l => /ni une mesure de l’attention/.test(l)))
  await run(db, 'enregistrer_conseils_cerveau', { id: 'r1', conseils: [{ seconde: 5, constat: 'Creux commun', action: 'Couper ce plan' }] })
  await run(db, 'enregistrer_conseils_cerveau', { id: 'r1', conseils: [{ seconde: 2, constat: 'Texte tardif', action: 'Avancer le titre' }] }, 'Uly')
  await run(db, 'enregistrer_conseils_cerveau', { id: 'r1', conseils: [{ seconde: 6, constat: 'Creux', action: 'Accélérer' }] })
  await assert.rejects(run(db, 'enregistrer_conseils_cerveau', { id: 'r1', conseils: [{ seconde: 40, constat: 'x', action: 'y' }] }), /n’existe pas/)
  await assert.rejects(run(db, 'enregistrer_conseils_cerveau', { id: 'r1', conseils: [] }))
  const r = db.tables.user_state[0].state.brainReports[0]
  assert.deepEqual(r.conseils.map(c => [c.seconde, c.par]), [[2, 'Uly'], [6, 'Claude']])
  assert.equal(JSON.stringify([r.courbes, r.temps]), avant)
  assert.equal((await run(db, 'lister_analyses_cerveau'))[0].conseils, 2)
  assert.ok(toolAllowed('executant', 'enregistrer_conseils_cerveau'))
  assert.equal(toolAllowed('assistant', 'voir_analyse_cerveau'), false)
})

test('le carnet contient exactement le script du dépôt, avec les versions figées et aucun jeton', () => {
  const carnet = JSON.parse(lire('public/cerveau/TRIBE_v2_vers_Cockpit.ipynb'))
  const cellules = carnet.cells.map(c => c.source.join(''))
  const script = lire('outils/cerveau/analyser.py')
  assert.ok(cellules.includes(`%%writefile analyser.py\n${script}`.replace(/\n+$/, '')), 'relance outils/cerveau/construire_carnet.py')
  assert.ok(cellules.some(c => c.includes(`tribev2.git@${/^CODE = "(\w{40})"/m.exec(script)[1]}`)))
  assert.ok(cellules.includes(`%%writefile exigences.txt\n${lire('outils/cerveau/exigences.txt')}`.replace(/\n+$/, '')))
  assert.doesNotMatch(JSON.stringify(carnet), /hf_[A-Za-z0-9]{20,}/)
})

// Le script Python et le Cockpit doivent parler le même format. Demande python3 avec numpy, sinon ignoré.
const python = (() => { try { execFileSync('python3', ['-c', 'import numpy'], { stdio: 'ignore' }); return true } catch { return false } })()
test('un fichier écrit par le script Python se lit à l’identique dans le Cockpit', { skip: !python && 'python3 avec numpy absent' }, async () => {
  const code = `
import sys, json; sys.path.insert(0, sys.argv[1]); sys.dont_write_bytecode = True
import numpy as np, analyser as A
p = np.zeros((3, A.POINTS), dtype=np.float32); p[1, 0] = 1.5; p[2, 10242] = -0.75; p[2, 20483] = 0.25
meta = {"cree_le": "2026-12-25T00:00:00+00:00", "modele": {"nom": A.MODELE, "revision": A.REVISION}, "video": {"nom": "v.mp4", "sha256": "a", "duree": 3.0}, "reglages": {"langue": None, "modalites": ["image"], "pas_s": 1.0, "decalage_s": 5.0}}
refus = 0
for mauvais, temps in ((p[:, :10], [0, 1, 2]), (p, [0, 1]), (p, [0, 2, 1]), (p * 0, [0, 1, 2]), (p * np.nan, [0, 1, 2])):
    try: A.empaqueter(mauvais, temps, [], meta)
    except ValueError: refus += 1
assert refus == 5, refus
assert A.lire_transcription({"segments": [{"text": 'Un "mot"', "words": [{"word": "Un", "start": 0.5, "end": 0.7}, {"word": "mot"}]}]}) == [{"text": "Un", "start": 0.5, "duration": 0.7 - 0.5, "sequence_id": 0, "sentence": "Un mot"}]
assert "--align_model" not in A.commande_whisperx("a.wav", "fr", "d", True) and "--align_model" in A.commande_whisperx("a.wav", "en", "d", True)
print(json.dumps(A.empaqueter(p, [0, 1, 2], [], meta)))`
  const sortie = execFileSync('python3', ['-c', code, new URL('../../outils/cerveau', import.meta.url).pathname], { encoding: 'utf8', maxBuffer: 1 << 26 })
  const r = await lireResultat(octets(JSON.parse(sortie)))
  const val = (t, i) => r.valeurs[t * 20484 + i] * r.echelle
  assert.ok(Math.abs(val(1, 0) - 1.5) < 1e-4 && Math.abs(val(2, 10242) + 0.75) < 1e-4 && Math.abs(val(2, 20483) - 0.25) < 1e-4)
  assert.equal(val(0, 5), 0)
  assert.deepEqual(Object.keys(creerRapport(r, maillage).courbes), ['vision', 'attention', 'saillance'])
})
