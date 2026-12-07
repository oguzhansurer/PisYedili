self.addEventListener('install', event => event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(shell))))
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('pis7-') && key !== cacheName).map(key => caches.delete(key))))))
self.addEventListener('fetch', event => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin || request.headers.has('authorization')) return
  const path = request.mode === 'navigate' && url.pathname === '/' ? '/index.html' : url.pathname
  if (!shell.includes(path)) return
  event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(path)) || fetch(request)))
})
self.addEventListener('push', event => {
  let payload = {}
  try { payload = event.data?.json() || {} } catch {}
  const code = /^\d{6}$/.test(payload.code) ? payload.code : ''
  event.waitUntil(self.registration.showNotification('Pis 7 — Dostluk Bozan', {
    body: 'Masaya davet edildin.', icon: '/icons/icon-192.png', tag: 'pis7-'+(payload.id || 'davet'), data: {code}
  }))
})
self.addEventListener('notificationclick', event => {
  event.notification.close()
  const code = event.notification.data?.code
  const path = /^\d{6}$/.test(code) ? '/?oda='+code : '/'
  event.waitUntil(self.clients.openWindow(path))
})
