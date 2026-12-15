/* PawMap service worker: offline app shell, cached map tiles, and push. */
import { precacheAndRoute, cleanupOutdatedCaches, createHandlerBoundToURL } from 'workbox-precaching'
import { registerRoute, NavigationRoute } from 'workbox-routing'
import { CacheFirst, StaleWhileRevalidate, NetworkFirst } from 'workbox-strategies'
import { ExpirationPlugin } from 'workbox-expiration'

self.skipWaiting()
cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST)

// Single-page app: every navigation serves index.html, so routes work offline.
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html')))

// Map tiles, glyphs and sprites: keep a few thousand for the places people visit.
registerRoute(
  ({ url }) => url.hostname === 'tiles.openfreemap.org',
  new CacheFirst({
    cacheName: 'map-tiles',
    plugins: [new ExpirationPlugin({ maxEntries: 3000, maxAgeSeconds: 30 * 24 * 3600 })],
  }),
)
registerRoute(
  ({ url }) => url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com',
  new StaleWhileRevalidate({ cacheName: 'fonts' }),
)
// Public read functions (map cells, places, receipts) fall back to the last copy offline.
registerRoute(
  ({ url, request }) => request.method === 'GET' && url.pathname.startsWith('/rest/v1/') && url.hostname.endsWith('supabase.co'),
  new NetworkFirst({ cacheName: 'api-reads', networkTimeoutSeconds: 6 }),
)

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data?.json() ?? {}
  } catch {
    data = { title: 'PawMap', body: event.data?.text() }
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'PawMap', {
      body: data.body || '',
      icon: '/favicon.svg',
      badge: '/favicon.svg',
      tag: data.tag,
      data: { link: data.link || '/inbox' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const link = event.notification.data?.link || '/'
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
      const open = wins.find((w) => w.url.startsWith(self.location.origin))
      if (open) {
        open.navigate(link)
        return open.focus()
      }
      return self.clients.openWindow(link)
    }),
  )
})
