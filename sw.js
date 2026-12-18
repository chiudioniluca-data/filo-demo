const scope = self.registration.scope
const prefix = 'filo-demo:' + scope + ':'
const version = prefix + 'v1'
const assets = [
  'index.html', 'css/style.css', 'js/main.js', 'data/demo.json',
  'manifest.webmanifest', 'icons/filo-180.png', 'icons/filo-192.png', 'icons/filo-512.png'
].map(path => new URL(path, scope).href)

self.addEventListener('install', event => {
  event.waitUntil(caches.open(version).then(cache =>
    cache.addAll(assets.map(url => new Request(url, { cache: 'reload' })))
  ))
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== version) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = request.url === scope ? assets[0] : request.url
  if (!assets.includes(url)) return
  event.respondWith(caches.open(version).then(async cache =>
    (await cache.match(url)) || fetch(request)
  ))
})
