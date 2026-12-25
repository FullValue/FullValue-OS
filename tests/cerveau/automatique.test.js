import { test, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import process from 'node:process'
import { execFileSync } from 'node:child_process'
import handler from '../../api/cerveau.js'
import { clientKaggle, conclure } from '../../server/cerveau/kaggle.js'
import { SCRIPT_KAGGLE } from '../../server/cerveau/scriptKaggle.js'
import { readFileSync } from 'node:fs'
import { Buffer } from 'node:buffer'

const ENV = { VITE_SUPABASE_URL: 'https://base.test', VITE_SUPABASE_ANON_KEY: 'anon', KIE_ALLOWED_EMAILS: 'moi@exemple.test', CERVEAU_GPU_URL: 'https://gpu.test/', CERVEAU_GPU_SECRET: 'secret-du-service' }
const json = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } })
let vrai, avant, gpu, compte, kaggle
const KAGGLE = 'https://api.kaggle.com/v1/'
beforeEach(() => {
  vrai = globalThis.fetch
  avant = { ...process.env }
  Object.assign(process.env, ENV)
  gpu = []
  compte = 'moi@exemple.test'
  kaggle = { appels: [], statut: { status: 'RUNNING' }, quota: { gpuQuota: { timeUsed: '36000s', totalTimeAllowed: '108000s' }, quotaRefreshTime: '2026-12-26T00:00:00Z' }, pousser: { ref: '/code/moi/x', versionNumber: 1 }, suivi: null }
  globalThis.fetch = async (u, init = {}) => {
    const url = String(u?.url || u)
    if (url.startsWith(KAGGLE)) {
      const methode = url.split('/').at(-1)
      kaggle.appels.push({ url, methode, auth: init.headers.Authorization, corps: JSON.parse(init.body) })
      if (methode === 'GetKernelSessionStatus' && kaggle.statut === 404) return json({ message: 'Not found' }, 404)
      return json({ IntrospectToken: { active: true, username: 'moi' }, GetAcceleratorQuotaStatistics: kaggle.quota, SaveKernel: kaggle.pousser, GetKernelSessionStatus: kaggle.statut, DeleteKernel: {} }[methode])
    }
    if (url.includes('.json?token=lire')) return kaggle.suivi ? json(kaggle.suivi) : json({}, 404)
    if (url.startsWith('https://gpu.test/')) { gpu.push({ url, init }); return url.includes('/lancer') ? json({ appel: 'fc-abc123' }) : json({ etat: 'en_cours', etape: 'Transcription des paroles' }) }
    if (url.includes('/auth/v1/user')) return json({ id: 'u1', email: compte })
    if (url.includes('/object/upload/sign/')) return json({ url: `/object/upload/sign/creative-files/${url.split('creative-files/')[1]}?token=depot` })
    if (url.includes('/object/sign/')) return json({ signedURL: `/object/sign/creative-files/${url.split('creative-files/')[1]}?token=lire` })
    throw new Error(`appel inattendu : ${url}`)
  }
})
afterEach(() => { globalThis.fetch = vrai; delete process.env.KAGGLE_API_TOKEN; for (const k of Object.keys(ENV)) if (k in avant) process.env[k] = avant[k]; else delete process.env[k] })

async function appeler({ method = 'POST', body, query = {}, token = 'jeton-utilisateur' }) {
  const r = {}
  const res = { status(c) { r.code = c; return res }, json(b) { r.body = b; return res }, end() { return res } }
  await handler({ method, body, query, headers: token ? { authorization: `Bearer ${token}` } : {} }, res)
  return r
}
const demande = { videoPath: 'u1/cerveau/v.mp4', nom: 'v.mp4', langue: 'fr' }

test('le GPU reçoit deux adresses temporaires, jamais le jeton du compte ; le navigateur ne voit pas le secret', async () => {
  const r = await appeler({ body: demande })
  assert.equal(r.code, 200)
  assert.equal(r.body.appel, 'fc-abc123')
  assert.match(r.body.resultPath, /^u1\/cerveau\/[\w-]+\.gz$/)
  assert.equal(gpu[0].url, 'https://gpu.test/lancer')
  assert.equal(gpu[0].init.headers.Authorization, 'Bearer secret-du-service')
  const envoye = JSON.parse(gpu[0].init.body)
  assert.match(envoye.video, /token=lire$/)
  assert.ok(envoye.depot.includes(r.body.resultPath) && /token=depot$/.test(envoye.depot))
  assert.doesNotMatch(gpu[0].init.body, /jeton-utilisateur/)
  assert.doesNotMatch(JSON.stringify(r.body), /secret-du-service/)
})

test('refus : sans connexion, compte non autorisé, fichier d’un autre compte, langue ou appel inconnus', async () => {
  assert.equal((await appeler({ body: demande, token: null })).code, 401)
  for (const videoPath of ['u2/cerveau/v.mp4', 'u1/cerveau/../../u2/v.mp4', 'u1/assets/v.mp4', '']) assert.equal((await appeler({ body: { ...demande, videoPath } })).code, 400, videoPath)
  assert.equal((await appeler({ body: { ...demande, langue: 'xx' } })).code, 400)
  assert.equal((await appeler({ method: 'GET', query: { appel: 'fc-a/../lancer' } })).code, 400)
  compte = 'intrus@exemple.test'
  assert.equal((await appeler({ body: demande })).code, 403)
  assert.equal(gpu.length, 0, 'aucun calcul payant lancé')
})

test('sans GPU branché, le Cockpit le dit et ne lance rien ; sinon il suit l’avancement', async () => {
  assert.deepEqual((await appeler({ method: 'GET', token: null })).body, { actif: true, service: 'modal' })
  assert.equal((await appeler({ method: 'GET', query: { appel: 'fc-abc123' } })).body.etape, 'Transcription des paroles')
  delete process.env.CERVEAU_GPU_URL
  assert.deepEqual((await appeler({ method: 'GET', token: null })).body, { actif: false, service: null })
  assert.equal((await appeler({ body: demande })).code, 503)
})

const JETON = `KGAT_${'0'.repeat(32)}`
const envoi = m => kaggle.appels.find(a => a.methode === m)

test('Kaggle : notebook privé avec GPU, mêmes messages que leur client officiel, sans jeton ni accès au compte', async () => {
  process.env.KAGGLE_API_TOKEN = JETON
  const r = await appeler({ body: demande })
  assert.equal(r.code, 200, r.body.error)
  const id = /^kg-([0-9a-f]{12})$/.exec(r.body.appel)[1]
  assert.equal(r.body.resultPath, `u1/cerveau/${id}.gz`)
  const e = envoi('SaveKernel')
  assert.equal(e.url, `${KAGGLE}kernels.KernelsApiService/SaveKernel`)
  assert.equal(e.auth, `Bearer ${JETON}`)
  const { text, ...reste } = e.corps
  // Relevé en faisant tourner kagglesdk 0.1.40 le 25 décembre 2026.
  assert.deepEqual(reste, { slug: `moi/cockpit-cerveau-${id}`, newTitle: `cockpit cerveau ${id}`, language: 'python', kernelType: 'script', isPrivate: true, enableGpu: true, enableInternet: true, sessionTimeoutSeconds: 6900, machineShape: 'NvidiaTeslaT4' })
  assert.doesNotMatch(text, /__DEMANDE__|__FICHIERS__/)
  const recu = JSON.parse(Buffer.from(/DEMANDE = json\.loads\(base64\.b64decode\("([^"]+)"/.exec(text)[1], 'base64').toString())
  assert.deepEqual(Object.keys(recu).sort(), ['depot', 'langue', 'nom', 'suivi', 'video'])
  assert.ok(recu.depot.includes(`${id}.gz`) && recu.suivi.includes(`${id}.json`))
  assert.doesNotMatch(JSON.stringify(recu) + JSON.stringify(r.body), /KGAT_|jeton-utilisateur/)
})

test('Kaggle : l’avancement, la fin et l’échec viennent du calcul ; un calcul mort n’est jamais attendu', async () => {
  process.env.KAGGLE_API_TOKEN = JETON
  const etat = async () => (await appeler({ method: 'GET', query: { appel: 'kg-0123456789ab' } })).body
  kaggle.statut = {} // une valeur absente vaut « en file d’attente » dans leur format
  assert.match((await etat()).etape, /En attente d’un GPU/)
  kaggle.statut = { status: 'RUNNING' }
  kaggle.suivi = { etat: 'en_cours', etape: 'Transcription des paroles' }
  assert.deepEqual(await etat(), { etat: 'en_cours', etape: 'Transcription des paroles' })
  assert.equal(envoi('DeleteKernel'), undefined)
  kaggle.statut = { status: 'ERROR', failureMessage: 'Timeout' }
  assert.match((await etat()).message, /interrompu le calcul\. Timeout/)
  assert.equal(envoi('DeleteKernel'), undefined, 'gardé après un échec : son journal sert à comprendre')
  kaggle.suivi = null
  assert.match((await etat()).message, /téléphone/)
  kaggle.suivi = { etat: 'termine', secondes_gpu: 900, alertes: [] }
  assert.equal((await etat()).secondes_gpu, 900)
  assert.deepEqual(envoi('DeleteKernel').corps, { userName: 'moi', kernelSlug: 'cockpit-cerveau-0123456789ab' })
  kaggle.statut = 404
  assert.equal((await etat()).etat, 'termine', 'réponse perdue : la lecture suivante dit la même chose')
  kaggle.suivi = null
  assert.equal((await etat()).introuvable, true)
  assert.equal((await appeler({ method: 'GET', query: { appel: 'kg-../x' } })).code, 400)
  assert.equal(conclure(null, { statut: 'COMPLETE' }).etat, 'echec')
})

test('Kaggle : quota affiché, épuisé ou inconnu ; clé refusée ; trop de calculs à la fois', async () => {
  process.env.KAGGLE_API_TOKEN = JETON
  assert.deepEqual((await appeler({ method: 'GET' })).body.quota, { reste: 20, total: 30, retour: '2026-12-26T00:00:00Z' })
  assert.equal((await appeler({ method: 'GET', token: null })).body.quota, undefined, 'rien sans connexion')
  kaggle.quota = { gpuQuota: { timeUsed: '107000s', totalTimeAllowed: '108000s' }, quotaRefreshTime: '2026-12-26T00:00:00Z' }
  const r = await appeler({ body: demande })
  assert.equal(r.code, 429)
  assert.match(r.body.error, /samedi 26 décembre/)
  assert.equal(envoi('SaveKernel'), undefined)
  kaggle.quota = {}
  assert.equal((await appeler({ method: 'GET' })).body.quota, null, 'aucun chiffre inventé')
  kaggle.pousser = { error: 'Maximum batch GPU session count of 2 reached.' }
  assert.match((await appeler({ body: demande })).body.error, /maximum de vidéos/)
  await assert.rejects(clientKaggle(JETON, async () => json({}, 401)).quota(), /recrée-la/)
})

test('le calcul envoyé à Kaggle est exactement celui du dépôt, avec les versions figées', () => {
  const lire = f => readFileSync(new URL(`../../outils/cerveau/${f}`, import.meta.url), 'utf8')
  const fichiers = JSON.parse(Buffer.from(/FICHIERS = json\.loads\(base64\.b64decode\("([^"]+)"/.exec(SCRIPT_KAGGLE)[1], 'base64').toString())
  for (const [nom, texte] of Object.entries(fichiers)) assert.equal(texte, lire(nom), `${nom} : relance construire_carnet.py`)
  assert.equal(SCRIPT_KAGGLE.replace(/(FICHIERS = json\.loads\(base64\.b64decode\(")[^"]+/, '$1__FICHIERS__'), lire('lanceur_kaggle.py'))
  assert.match(fichiers['exigences.txt'], /^transformers==4\.57\.6$/m)
  assert.match(fichiers['exigences.txt'], /^accelerate==/m)
})

const python = (() => { try { execFileSync('python3', ['-c', 'import numpy'], { stdio: 'ignore' }); return true } catch { return false } })()
const DOSSIER = new URL('../../outils/cerveau', import.meta.url).pathname
test('service GPU : reçoit la vidéo, dépose le résultat, et refuse une copie modifiée de Llama', { skip: !python && 'python3 avec numpy absent' }, () => {
  const code = `
import sys, json, gzip, pathlib, tempfile, threading; sys.path.insert(0, sys.argv[1]); sys.dont_write_bytecode = True
from http.server import BaseHTTPRequestHandler, HTTPServer
import travail, analyser as A
recu = {}
class S(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self): self.send_response(200); self.end_headers(); self.wfile.write(b"contenu-video" * 10)
    def do_PUT(self): recu["corps"] = self.rfile.read(int(self.headers["Content-Length"])); self.send_response(200); self.end_headers()
s = HTTPServer(("127.0.0.1", 0), S); threading.Thread(target=s.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{s.server_port}"; vus = []; etapes = []
def faux(video, langue, texte, etape):
    vus.append((pathlib.Path(video).name, pathlib.Path(video).read_bytes()[:7], langue, texte)); etape("Calcul"); return {"ok": True, "alertes": ["note"]}
r = travail.traiter({"video": base + "/v", "depot": base + "/d", "nom": "../../etc/Ma vidéo.MOV", "langue": "fr"}, faux, etapes.append)
assert vus[0] == ("Ma vidéo.MOV", b"contenu", "fr", True), vus
assert json.loads(gzip.decompress(recu["corps"])) == {"ok": True, "alertes": ["note"]} and r["alertes"] == ["note"]
assert etapes == ["Réception de la vidéo", "Calcul", "Envoi du résultat"]
travail.traiter({"video": base + "/v", "depot": base + "/d", "nom": None, "langue": ""}, faux)
assert vus[1][0] == "video.mp4" and vus[1][3] is False, "sans langue : pas de paroles"
travail.TAILLE_MAX = 5
try: travail.traiter({"video": base + "/v", "depot": base + "/d"}, faux); raise SystemExit("trop lourd accepté")
except ValueError as e: assert "300 Mo" in str(e)
with tempfile.TemporaryDirectory() as d:
    f = {"a.json": b"{}", "b.safetensors": b"poids"}
    import hashlib
    for n, c in f.items(): (pathlib.Path(d) / n).write_bytes(c)
    A.LLAMA_FICHIERS = {"a.json": hashlib.sha1(b"blob 2\\0{}").hexdigest(), "b.safetensors": hashlib.sha256(b"poids").hexdigest()}
    A.verifier_llama(d); (pathlib.Path(d) / "a.json").write_bytes(b"{ }")
    try: A.verifier_llama(d); raise SystemExit("copie modifiée acceptée")
    except ValueError as e: assert "a.json" in str(e)
print("ok")`
  assert.equal(execFileSync('python3', ['-c', code, DOSSIER], { encoding: 'utf8' }).trim(), 'ok')
})
