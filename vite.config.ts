import { defineConfig, type Plugin } from 'vite'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

// Génère dist/sw.js à partir de src/sw.js : y injecte la liste des fichiers
// produits par le build (pour le hors-ligne) et un numéro de version qui
// change à chaque build (pour que le téléphone récupère la nouvelle version).
function serviceWorker(): Plugin {
  return {
    name: 'service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const files = ['./', ...Object.keys(bundle).map((f) => './' + f)]
      for (const f of ['manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png']) {
        files.push('./' + f)
      }
      const version = createHash('sha256').update(files.join('|') + Date.now()).digest('hex').slice(0, 12)
      const source = readFileSync('src/sw.js', 'utf8')
        .replace('__VERSION__', version)
        .replace('__PRECACHE__', JSON.stringify(files))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}

export default defineConfig({
  // Chemins relatifs : marche en local comme sur pseudo.github.io/data-career-quiz/
  base: './',
  plugins: [serviceWorker()],
})
