// scripts/pages.mjs supplies revision and files. Relative URLs keep this
// worker confined to the project on the owner's shared github.io origin.
const scope = self.registration.scope
const prefix = 'ink-breath:' + scope + ':'
const version = prefix + revision
const urls = new Set(files.map(file => new URL(file, scope).href))

async function prepare() {
  const cache = await caches.open(version)
  const present = new Set((await cache.keys()).map(request => request.url))
  const missing = Array.from(urls).filter(url => !present.has(url))
  if (missing.length) {
    await cache.addAll(missing.map(url => new Request(url, { cache: 'reload' })))
  }
}

// Let the previous worker finish its open sessions. A forced reload would
// discard unsaved artwork and could mix different versions of the brush.
self.addEventListener('install', event => event.waitUntil(prepare()))
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) {
    if (key.startsWith(prefix) && key !== version) await caches.delete(key)
  }
  await self.clients.claim()
})()))

// An installed web app may have a different store from its Safari tab.
// Confirm the entire set in this store, repairing any evicted files.
self.addEventListener('message', event => {
  if (event.data !== 'check-offline' || !event.ports[0]) return
  event.waitUntil(prepare().then(
    () => event.ports[0].postMessage(true),
    () => event.ports[0].postMessage(false)
  ))
})

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return
  const url = new URL(event.request.url)
  url.search = ''
  url.hash = ''
  const key = url.href === scope ? scope + 'index.html' : url.href
  if (!urls.has(key)) return
  event.respondWith(caches.match(key, { cacheName: version })
    .then(response => response || fetch(event.request)))
})
