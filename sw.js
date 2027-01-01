/* =========================================================================
   BIBO ACADEMY — OFFLINE SERVICE WORKER (iPad Safari & PWA Ready)
   - Pre-caches app shell + Minh Hoang real-photo app icons for zero-Wi-Fi use
   - Network-first for HTML so GitHub Pages updates arrive immediately when online
   - Instant cache fallback when iPad is offline / Airplane Mode
   ========================================================================= */
const CACHE_NAME = 'bibo-academy-offline-v64-5';
const RUNTIME_CACHE = 'bibo-academy-runtime-v64-5';

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icons/apple-touch-icon-180.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/favicon-64.png",
  "./audio/vi/v_0cc175b9.mp3",
  "./audio/vi/v_10b10db4.mp3",
  "./audio/vi/v_10c7593d.mp3",
  "./audio/vi/v_12a46147.mp3",
  "./audio/vi/v_1674669e.mp3",
  "./audio/vi/v_22405423.mp3",
  "./audio/vi/v_296d06af.mp3",
  "./audio/vi/v_2b0e7104.mp3",
  "./audio/vi/v_2ce5c319.mp3",
  "./audio/vi/v_36b7148a.mp3",
  "./audio/vi/v_3cab2588.mp3",
  "./audio/vi/v_3ccb26cb.mp3",
  "./audio/vi/v_432cd3a0.mp3",
  "./audio/vi/v_4fafb584.mp3",
  "./audio/vi/v_4ff05f1b.mp3",
  "./audio/vi/v_5435c69e.mp3",
  "./audio/vi/v_56bc3371.mp3",
  "./audio/vi/v_690382dd.mp3",
  "./audio/vi/v_703493b4.mp3",
  "./audio/vi/v_7b774eff.mp3",
  "./audio/vi/v_7be523c7.mp3",
  "./audio/vi/v_7d930cb8.mp3",
  "./audio/vi/v_8397e523.mp3",
  "./audio/vi/v_898e3ca1.mp3",
  "./audio/vi/v_8c18d3bc.mp3",
  "./audio/vi/v_8d7cc2ad.mp3",
  "./audio/vi/v_92dc985f.mp3",
  "./audio/vi/v_a4b6c578.mp3",
  "./audio/vi/v_a4dbfd6a.mp3",
  "./audio/vi/v_af655963.mp3",
  "./audio/vi/v_b4b00764.mp3",
  "./audio/vi/v_c398641f.mp3",
  "./audio/vi/v_d77fdd35.mp3",
  "./audio/vi/v_d9567975.mp3",
  "./audio/vi/v_e1671797.mp3",
  "./audio/vi/v_ef6cc862.mp3",
  "./audio/vi/v_f071921d.mp3",
  "./audio/vi/v_f6c240ac.mp3"
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && k !== RUNTIME_CACHE)
          .map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Never intercept or cache external AI / video APIs
  if (
    url.hostname.includes('generativelanguage.googleapis.com') ||
    url.hostname.includes('youtube.com') ||
    url.hostname.includes('youtube-nocookie.com') ||
    url.hostname.includes('ytimg.com') ||
    url.hostname.includes('translate.googleapis.com')
  ) {
    return;
  }

  // 1. Same-origin HTML navigation: Network-first, fallback to cached index.html offline
  if (req.mode === 'navigate' || (url.origin === self.location.origin && (url.pathname.endsWith('/') || url.pathname.endsWith('.html')))) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put('./index.html', copy.clone());
              cache.put(req, copy);
            }).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html') || caches.match('./')))
    );
    return;
  }

  // 2. Same-origin static assets (icons, manifest): Cache-first with background refresh
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const net = fetch(req).then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        }).catch(() => cached);
        return cached || net;
      })
    );
    return;
  }

  // 3. Fonts & Tailwind CDN: Stale-while-revalidate so offline iPad keeps fonts & styling
  if (
    url.hostname === 'fonts.googleapis.com' ||
    url.hostname === 'fonts.gstatic.com' ||
    url.hostname === 'cdn.tailwindcss.com'
  ) {
    event.respondWith(
      caches.open(RUNTIME_CACHE).then((cache) =>
        cache.match(req).then((cached) => {
          const fetched = fetch(req).then((res) => {
            if (res && (res.status === 200 || res.type === 'opaque')) {
              cache.put(req, res.clone()).catch(() => {});
            }
            return res;
          }).catch(() => cached);
          return cached || fetched;
        })
      )
    );
  }
});
