import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { TOOLS } from '../../server/mcp/tools.js'
import { toolAllowed } from '../../src/lib/mcpScopes.js'

const ROOT = new URL('../../agents/uly/', import.meta.url)
const read = path => readFileSync(new URL(path, ROOT), 'utf8')
const skills = readdirSync(new URL('cockpit/skills/', ROOT)).map(name => ({ name, text: read(`cockpit/skills/${name}/SKILL.md`) }))

test('les compétences ne citent que des outils existants et ouverts au jeton Exécutant', () => {
  const names = new Set(TOOLS.map(t => t.name))
  for (const { name, text } of skills) {
    const cited = [...text.matchAll(/`([a-z]+(?:_[a-z]+)+)`/g)].map(m => m[1])
    const tools = cited.filter(c => names.has(c))
    assert.ok(tools.length >= 3, `${name} : outils attendus`)
    for (const t of tools) assert.ok(toolAllowed('executant', t), `${name} : ${t} refusé au jeton Exécutant`)
    const params = new Set([...TOOLS.flatMap(t => Object.keys(t.inputSchema.properties || {})), 'agents_en_pause'])
    for (const c of cited) assert.ok(names.has(c) || params.has(c), `${name} : « ${c} » n’existe pas`)
  }
})

test('le jeton Exécutant ne peut ni valider, ni changer une règle, ni supprimer', () => {
  for (const t of ['supprimer', 'modifier_reglages', 'enregistrer_facture', 'lancer_recette']) assert.equal(toolAllowed('executant', t), false, t)
  assert.ok(!TOOLS.some(t => /valider_mission|approuver_mission|autonomie/.test(t.name)))
})

test('le plugin demande le jeton à l’installation et n’en contient aucun', () => {
  const plugin = JSON.parse(read('cockpit/plugin.json'))
  assert.equal(plugin.settings.jeton.type, 'secret')
  assert.equal(plugin.connections[0].headers.Authorization, 'Bearer ${settings.jeton}')
  assert.ok(plugin.connections[0].url.startsWith('https://'))
})

test('l’atelier respecte le format des projets Work', () => {
  const project = JSON.parse(read('atelier/.uly/work-project.json'))
  assert.equal(project.version, 1)
  for (const a of project.agents) {
    assert.match(a.id, /^agent_[a-zA-Z0-9-]{1,80}$/)
    assert.ok(a.description.length <= 500 && a.instructions.length <= 30000)
    assert.ok(skills.some(s => a.instructions.includes(s.name)), `${a.name} : compétence introuvable`)
  }
})
