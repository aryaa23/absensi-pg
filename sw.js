// Naikkan versi setiap kali ada file yang diubah
const CACHE = 'progo-v10';
const ASET = ['./', 'index.html', 'style.css', 'config.js', 'logo.js', 'logo.png', 'api.js', 'ui.js',
  'tab-absen.js', 'tab-publik.js', 'tab-riwayat.js', 'tab-profil.js', 'tab-admin.js', 'pin.js', 'app.js', 'manifest.json', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASET)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x))))
    .then(() => self.clients.claim()));
});

// Stale-while-revalidate untuk file sendiri; Supabase (beda domain) selalu langsung ke jaringan
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const simpanan = await c.match(e.request);
    const baru = fetch(e.request).then(r => {
      if (r.ok) c.put(e.request, r.clone());
      return r;
    });
    if (simpanan) {
      e.waitUntil(baru.catch(() => {}));
      return simpanan;
    }
    return baru;
  }));
});
