// Pack the production build for direct use from file://, like the original demo.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const read = path => readFileSync('dist' + path, 'utf8')
const url = (path, mime) => 'data:' + mime + ';base64,' + readFileSync('dist' + path).toString('base64')
const html = read('/index.html')
  .replace(/<script [^>]*src="(\/assets\/[^"]+\.js)"><\/script>/,
    (_, path) => '<script type="module">' + read(path).replaceAll('</script', '<\\/script') + '</script>')
  .replace(/<link rel="stylesheet"[^>]+href="(\/assets\/[^"]+\.css)"[^>]*>/,
    (_, path) => '<style>' + read(path).replace(/url\(["']?(\/[^)"']+\.png)["']?\)/g,
      (_, image) => 'url(' + url(image, 'image/png') + ')') + '</style>')
  .replaceAll('/seal.svg', url('/seal.svg', 'image/svg+xml'))

if (html.includes('/assets/index-') || html.includes('/tools.png') || html.includes('/mountains.png')) {
  throw Error('The production asset layout has changed. Check the standalone packer.')
}
mkdirSync('output', { recursive: true })
writeFileSync('output/ink_breath.html', html, 'utf8')
console.log('Created output/ink_breath.html')
