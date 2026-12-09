const CACHE = 'tabiyui-v3'
self.addEventListener('install', () => { self.skipWaiting() })
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return
  e.respondWith(
    fetch(e.request)
      .then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return res })
      .catch(() => caches.match(e.request))
  )
})

// ---- Push notifications (sent by the Supabase `push` function) ----
self.addEventListener('push', (e) => {
  let p = {}
  try { p = e.data?.json() ?? {} } catch { p = { body: e.data?.text() } }
  e.waitUntil((async () => {
    // Someone is looking at the app right now: it already shows the message, so don't buzz too.
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    if (!p.urgent && wins.some((w) => w.focused && w.visibilityState === 'visible')) return
    await self.registration.showNotification(p.title || 'Tabiyui', {
      body: p.body || '',
      icon: '/icon-192.png',
      badge: '/badge-96.png',
      tag: p.tag,
      renotify: !!p.tag,
      requireInteraction: !!p.urgent,
      vibrate: p.urgent ? [300, 150, 300, 150, 300] : [120],
      data: { url: p.url || '/' },
    })
  })())
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const url = new URL(e.notification.data?.url || '/', self.location.origin).href
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const win = wins.find((w) => new URL(w.url).origin === self.location.origin)
    if (win) { await win.focus(); win.postMessage({ type: 'open', url }); return }
    await self.clients.openWindow(url)
  })())
})
