const CACHE_NAME = 'sik-syahida-v12';
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './manifest.json',
  './assets/css/style.css',
  './assets/css/print.css',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './js/config.js',
  './js/api.js',
  './js/auth.js',
  './js/utils.js',
  './js/app.js',
  './js/modules/dashboard.js',
  './js/modules/users.js',
  './js/modules/master.js',
  './js/modules/presensi.js',
  './js/modules/akademik.js',
  './js/modules/piket.js',
  './js/modules/kesiswaan.js',
  './js/modules/administrasi.js',
  './js/modules/keuangan.js'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS_TO_CACHE))
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});
