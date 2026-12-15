// Guarda as telas do app para abrir sem internet. Os dados do cliente não passam por aqui.
const CAIXA = 'vectrya-telas-1'
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CAIXA).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
))
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return
  e.respondWith(
    fetch(e.request).then((r) => {
      if (r.ok) { const copia = r.clone(); e.waitUntil(caches.open(CAIXA).then((c) => c.put(e.request, copia))) }
      return r
    }).catch(async () => (await caches.match(e.request)) || Response.error()),
  )
})
