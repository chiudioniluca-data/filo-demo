importScripts('./assets.js')
const base = self.registration.scope
const prefix = 'filo-lab:' + base + ':'
const key = prefix + 'v2'
const files = ['index.html', 'lab.css', 'lab.js', 'assets.js', 'ATTRIBUTIONS.txt', ...self.ocrAssets]
if (self.ocrAssets.length) files.push('engine.html')
const urls = files.map(file => new URL(file, base).href)
self.addEventListener('install', event => {
  event.waitUntil(caches.open(key).then(cache =>
    cache.addAll(urls.map(url => new Request(url, {cache: 'reload'})))
  ))
})
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(prefix) && name !== key) await caches.delete(name)
    }
    await self.clients.claim()
  })())
})
self.addEventListener('fetch', event => {
  const request = event.request
  const url = request.url === base ? urls[0] : request.url
  if (request.method !== 'GET' || !urls.includes(url)) {
    event.respondWith(Response.error())
    return
  }
  event.respondWith(caches.open(key).then(async cache => (await cache.match(url)) || Response.error()))
})
