// The wiki has its own entry point. None of the scans or lessons here enter the desk bundle.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { build } from 'vite'

const builds = await build({
  configFile: false,
  publicDir: false,
  build: {
    write: false,
    lib: { entry: 'docs/wiki/main.ts', name: 'CalligraphyStudy', formats: ['iife'] }
  }
})
const output = [builds].flat().flatMap(build => build.output)
if (output.length !== 1 || output[0].type !== 'chunk') throw Error('Expected a single self-contained wiki')
const read = name => readFileSync('docs/wiki/' + name, 'utf8')
const html = read('index.html')
  .replace('/seal.svg', 'data:image/svg+xml;base64,' + readFileSync('public/seal.svg').toString('base64'))
  .replace('<link rel="stylesheet" href="./wiki.css">', () => '<style>' + read('wiki.css') + '</style>')
  .replace('<script type="module" src="./main.ts"></script>', () =>
    '<script>' + output[0].code.replaceAll('</script', '<\\/script') + '</script>')
if (html.includes('./main.ts') || html.includes('./wiki.css')) throw Error('Check the wiki template')
const pages = process.argv.includes('--pages')
const web = pages || process.argv.includes('--web')
const dir = pages ? 'output/pages/docs/wiki' : web ? 'dist/docs/wiki' : 'output'
const file = dir + (web ? '/index.html' : '/calligraphy-wiki.html')
mkdirSync(dir, { recursive: true })
writeFileSync(file, html, 'utf8')
console.log('Created ' + file)
