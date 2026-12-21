// Build only the installable edition here. The Android host and single-file
// packer both consume the separate, root-relative dist/ build.
import { createHash } from 'node:crypto'
import { copyFileSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'

const dir = 'output/pages/'
const index = dir + 'index.html'
const html = readFileSync(index, 'utf8')
if (!html.includes('/Ink-breath/assets/') || !html.includes('</head>')) {
  throw Error('Expected the GitHub Pages build at /Ink-breath/. Run npm run build:pages.')
}
writeFileSync(index, html.replace('</head>', `<link rel="manifest" href="./manifest.webmanifest" />
    <link rel="apple-touch-icon" sizes="180x180" href="./icon-180.png" />
    <meta name="apple-mobile-web-app-title" content="Ink &amp; Breath" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
  </head>`), 'utf8')

for (const file of ['manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png']) {
  copyFileSync('pwa/' + file, dir + file)
}
// Derive the list after Vite fingerprints the desk and worker and the wiki
// embeds its scans. A change in any one of them installs a new cache.
const files = readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile() && entry.name !== 'sw.js')
  .map(entry => relative(dir, join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
  .sort()
if (!files.includes('docs/wiki/index.html') || !files.some(file => /finish\.worker-.*\.js$/.test(file))) {
  throw Error('The offline desk requires the wiki and the brush worker.')
}
const worker = readFileSync('pwa/sw.js', 'utf8')
const hash = createHash('sha256').update(worker)
for (const file of files) hash.update(file).update(readFileSync(dir + file))
const revision = hash.digest('hex').slice(0, 20)
writeFileSync(dir + 'sw.js',
  `const revision = "${revision}"\nconst files = ${JSON.stringify(files, null, 2)}\n` + worker, 'utf8')
console.log(`Offline edition ${revision} includes ${files.length} files`)
