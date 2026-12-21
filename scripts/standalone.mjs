// Pack the production build for direct use from file://, like the original demo.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const read = path => readFileSync('dist' + path, 'utf8')
const url = (path, mime) => 'data:' + mime + ';base64,' + readFileSync('dist' + path).toString('base64')
// Keep the worker local on file://, where a separate module cannot load.
function script(path) {
  return read(path)
    .replace(/["'`](\/assets\/finish\.worker-[\w-]+\.js)["'`]/g,
      (_, worker) => 'URL.createObjectURL(new Blob([' + JSON.stringify(read(worker)) + '],{type:"text/javascript"}))')
    .replaceAll('</script', '<\\/script')
}
const desk = read('/index.html')
  .replace(/<script [^>]*src="(\/assets\/[^"]+\.js)"><\/script>/,
    (_, path) => '<script type="module">' + script(path) + '</script>')
  .replace(/<link rel="stylesheet"[^>]+href="(\/assets\/[^"]+\.css)"[^>]*>/,
    (_, path) => '<style>' + read(path).replace(/url\(["']?(\/[^)"']+\.png)["']?\)/g,
      (_, image) => 'url(' + url(image, 'image/png') + ')') + '</style>')
  .replaceAll('/seal.svg', url('/seal.svg', 'image/svg+xml'))

if (desk.includes('/assets/') || desk.includes('/tools.png') || desk.includes('/mountains.png')) {
  throw Error('The production asset layout has changed. Check the standalone packer.')
}
// Keep the wiki inert until it is opened, even when running without a server.
const wiki = JSON.stringify(read('/docs/wiki/index.html')).replaceAll('<', '\\u003c')
const html = desk.replace('</body>', () => '<script type="application/json" id="wiki-source">' + wiki + '</script></body>')
mkdirSync('output', { recursive: true })
writeFileSync('output/ink_breath.html', html, 'utf8')
console.log('Created output/ink_breath.html')
