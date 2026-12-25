// Le code existant a des erreurs de lint. Ce contrôle refuse d'en ajouter : le plafond ne peut que baisser.
import { ESLint } from 'eslint'

const PLAFOND = 55
const results = await new ESLint().lintFiles(['.'])
const errors = results.reduce((n, r) => n + r.errorCount, 0)
if (errors > PLAFOND) {
  console.error(`${errors} erreurs de lint, ${PLAFOND} au plus. Lance « npm run lint » pour les voir.`)
  process.exit(1)
}
console.log(errors < PLAFOND ? `${errors} erreurs : baisse PLAFOND à ${errors}.` : `${errors} erreurs, plafond respecté.`)
