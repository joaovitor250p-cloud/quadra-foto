const CACHE = 'quadra-foto-v2';
const BASE = ['./', 'style.css', 'app.js', 'zip.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(BASE)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith('quadra-foto-') && k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
// Internet primeiro, para pegar versão nova; sem internet, usa a cópia guardada.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith('http')) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copia = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copia))); }
    return r;
  }).catch(async () => (await caches.match(e.request, { ignoreSearch: e.request.mode === 'navigate' })) || Response.error()));
});
