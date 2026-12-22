// Guarda as telas do app no aparelho. Os dados do cliente não passam por aqui.
const CAIXA = 'vectrya-telas-3'
// Registro das notificações deste aparelho. Os dois nomes também estão em src/notificar.ts.
const AVISOS = 'vectrya-avisos', REGISTRO = './aviso-deste-aparelho'
const ESPERA_MS = 1500
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CAIXA && k !== AVISOS).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
))
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.searchParams.has('state')) return // a volta do login não é guardada
  if (u.pathname.endsWith('.apk')) return // o APK é baixado uma vez e não ocupa espaço guardado
  const guardado = () => caches.match(e.request)
  const buscar = (opcoes) => fetch(e.request, opcoes).then(async (r) => {
    if (r.ok) { const copia = r.clone(); await caches.open(CAIXA).then((c) => c.put(e.request, copia)).catch(() => {}) }
    return r
  })
  // Os arquivos de assets/ mudam de nome a cada versão: o que já está no aparelho serve na hora.
  if (u.pathname.includes('/assets/')) return e.respondWith(guardado().then((c) => c || buscar()))
  // O resto vem da internet para receber versões novas, mas não espera uma conexão lenta.
  // 'no-cache' confere com o site: sem isso, o navegador repete a página antiga por 10 minutos.
  const rede = buscar({ cache: 'no-cache' })
  e.waitUntil(rede.catch(() => {}))
  // O endereço da planilha quase nunca muda: usa o guardado e confere por trás.
  if (u.pathname.endsWith('/config.js')) return e.respondWith(guardado().then((c) => c || rede))
  e.respondWith(Promise.race([
    rede,
    new Promise((pronto) => setTimeout(() => guardado().then((c) => c && pronto(c)), ESPERA_MS)),
  ]).catch(async () => (await guardado()) || Response.error()))
})

/* ---------- notificações ---------- */

// O aviso chega sem nada escrito. O texto vem da planilha, com a chave que só este aparelho tem.
async function buscarAvisos() {
  try {
    const r = await (await caches.open(AVISOS)).match(REGISTRO)
    if (r) {
      const { endereco, chave } = await r.json()
      const j = await (await fetch(endereco, { method: 'POST', body: JSON.stringify({ acao: 'notificacao', chave }), signal: AbortSignal.timeout(20000) })).json()
      if (j.ok && j.avisos.length) return j.avisos
    }
  } catch { /* sem internet: mostra o aviso geral */ }
  // O navegador exige mostrar alguma coisa a cada aviso que chega.
  return [{ id: 'geral', titulo: 'Vectrya Monitoramento', texto: 'Há uma novidade. Toque para abrir o app.', onde: '' }]
}
const contar = () => self.clients.matchAll({ type: 'window' }).then((l) => l.forEach((c) => c.postMessage({ chegou: true })))
self.addEventListener('push', (e) => e.waitUntil(contar().then(buscarAvisos).then((l) => Promise.all(l.map((a) =>
  self.registration.showNotification(a.titulo, { body: a.texto, tag: a.id, icon: 'app-192.png', badge: 'aviso-96.png', lang: 'pt-BR', data: { onde: a.onde } }))))))
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const onde = e.notification.data?.onde || ''
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (l) => {
    const aberta = l.find((c) => c.url.startsWith(self.registration.scope))
    if (!aberta) return self.clients.openWindow(self.registration.scope + '#abrir=' + encodeURIComponent(onde))
    await aberta.focus().catch(() => {})
    aberta.postMessage({ abrir: onde })
  }))
})
