const scope = self.registration.scope
const prefix = 'filo-barcode:' + scope + ':'
const version = prefix + 'v6'
const urls = [
  'index.html', 'style.css', 'main.js', 'offline.js', 'manifest.webmanifest',
  'domain/gtin.js', 'domain/interpret.js', 'domain/lookup.js', 'services/scanner.js', 'ui/product.js',
  'data/products.json', 'vendor/zxing-browser.min.js', 'vendor/ATTRIBUTIONS.txt',
  'icons/barcode-180.png', 'icons/barcode-192.png', 'icons/barcode-512.png'
].map(path => new URL(path, scope).href)

const reload = url => new Request(url, { cache: 'reload', redirect: 'error' })

self.addEventListener('install', event => {
  event.waitUntil(caches.open(version).then(cache => cache.addAll(urls.map(reload))))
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
  const path = request.url.split('#')[0]
  const url = path === scope ? urls[0] : path
  if (request.method !== 'GET' || !urls.includes(url)) return
  event.respondWith((async () => {
    const cache = await caches.open(version)
    const hit = await cache.match(url)
    return hit || fetch(reload(url))
  })())
})

async function checkCache() {
  const cache = await caches.open(version)
  const missing = []
  for (const url of urls) {
    if (!(await cache.match(url))?.ok) missing.push(url)
  }
  // Ripristina solo gli asset mancanti. addAll fallisce se anche un solo GET fallisce.
  if (missing.length) await cache.addAll(missing.map(reload))
}

self.addEventListener('message', event => {
  if (event.data !== 'check-barcode' || !event.ports[0]) return
  const reply = ready => event.ports[0].postMessage(ready)
  event.waitUntil(checkCache().then(() => reply(true), () => reply(false)))
})
