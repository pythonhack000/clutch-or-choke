const CACHE_NAME = 'clutch-or-choke-v1'

const PRECACHE_ASSETS = [
  '/',
  '/index.html',
  '/board',
  '/board.html',
  '/favicon.svg',
  '/moments.sample.json',
  '/sfx/start.mp3',
  '/sfx/vote.mp3',
  '/sfx/tick.mp3',
  '/sfx/reveal.mp3',
  '/sfx/right.mp3',
  '/sfx/wrong.mp3',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => {
            if (key !== CACHE_NAME) {
              return caches.delete(key)
            }
            return Promise.resolve()
          })
        )
      )
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') {
    return
  }

  const url = new URL(request.url)

  // Only handle same-origin or font/asset requests
  if (url.origin !== self.location.origin && !url.href.includes('fonts.')) {
    return
  }

  // Handle HTML navigation requests
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const clone = response.clone()
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone))
          }
          return response
        })
        .catch(async () => {
          const cached = await caches.match(request)
          if (cached) return cached

          // Fallback to board.html or index.html based on path
          if (url.pathname.startsWith('/board')) {
            const cachedBoard = await caches.match('/board.html')
            if (cachedBoard) return cachedBoard
          }
          const cachedIndex = await caches.match('/index.html')
          if (cachedIndex) return cachedIndex
          return caches.match('/')
        })
    )
    return
  }

  // Cache-first strategy for static assets, audio files, and fonts
  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      if (cachedResponse) {
        // Fetch in background to update cache (stale-while-revalidate for mutable assets)
        fetch(request)
          .then((networkResponse) => {
            if (networkResponse.ok) {
              caches.open(CACHE_NAME).then((cache) => cache.put(request, networkResponse))
            }
          })
          .catch(() => {
            // Offline: silently ignore network fetch failure
          })
        return cachedResponse
      }

      return fetch(request)
        .then((networkResponse) => {
          if (networkResponse.ok) {
            const clone = networkResponse.clone()
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone))
          }
          return networkResponse
        })
        .catch(() => {
          // If offline and request is for a font or sfx, try to find any matching cached asset
          return caches.match(request)
        })
    })
  )
})
