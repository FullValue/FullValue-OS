// Essai du vrai modèle chez Kaggle, sans passer par le Cockpit. Clé lue dans ~/.kaggle/access_token (voir activer.sh).
//   node outils/cerveau/essai.mjs controle            → compte et heures de GPU restantes
//   node outils/cerveau/essai.mjs lancer              → analyse la vidéo de démonstration de Meta (52 s, en anglais)
//   node outils/cerveau/essai.mjs etat <id>
//   node outils/cerveau/essai.mjs recuperer <id> <dossier>
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { Buffer } from 'node:buffer'
import { clientKaggle, nouvelId } from '../../server/cerveau/kaggle.js'

// Vidéo du carnet officiel de TRIBE v2 : Meta y publie la forme du résultat (53 × 20484) et les zones attendues.
const DEMO = 'https://download.blender.org/durian/trailer/sintel_trailer-480p.mp4'
const SORTIE = 'demo.cerveau.gz'
const [action, id, dossier = '.'] = process.argv.slice(2)
const jeton = (process.env.KAGGLE_API_TOKEN || await readFile(join(homedir(), '.kaggle/access_token'), 'utf8').catch(() => '')).trim()
if (!jeton) { console.error('Clé Kaggle absente : lance d’abord outils/cerveau/activer.sh'); process.exit(1) }
const kaggle = clientKaggle(jeton)

const actions = {
  async controle() {
    const q = await kaggle.quota()
    console.log(`Compte Kaggle : ${await kaggle.nom()} · GPU restant cette semaine : ${q ? `${q.reste} h sur ${q.total} h` : 'non communiqué'}`)
  },
  async lancer() {
    const n = nouvelId()
    const r = await kaggle.lancer(n, { video: DEMO, depot: null, suivi: null, sortie: `/kaggle/working/${SORTIE}`, nom: 'demo-meta.mp4', langue: 'en' })
    console.log(`Lancé : ${n} · https://www.kaggle.com${r.ref?.startsWith('/') ? r.ref : `/code/${r.ref || ''}`}`)
  },
  async etat() { console.log(await kaggle.statut(id)) },
  async recuperer() {
    const { files = [], log } = await kaggle.sortie(id)
    await mkdir(dossier, { recursive: true })
    if (log) await writeFile(join(dossier, 'journal.txt'), log)
    for (const f of files.filter(x => x.fileName?.endsWith('.cerveau.gz'))) await writeFile(join(dossier, SORTIE), Buffer.from(await (await fetch(f.url)).arrayBuffer()))
    console.log('Récupéré :', files.map(f => f.fileName).join(', ') || 'aucun fichier', log ? '+ journal' : '')
  },
}
if (!actions[action]) { console.error('Actions : controle, lancer, etat <id>, recuperer <id> <dossier>'); process.exit(1) }
await actions[action]().catch(e => { console.error(`❌ ${e.message}`); process.exit(1) })
