// Service worker ROYAL PRIESTHOOD: aplikasi bisa dipasang dan tetap terbuka saat sinyal lemah.
// Halaman selalu diambil dari internet dulu (supaya versi terbaru langsung dipakai); salinan cadangan dipakai saat offline.
// Data (/api) tidak pernah disimpan di sini. Notifikasi push juga ditampilkan dari sini.
const CACHE = 'rp-shell-v1';

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(['/', '/assets/brand/rp-icon-192.png'])).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(res => {
      if (res.ok && url.pathname === '/') { const copy = res.clone(); caches.open(CACHE).then(c => c.put('/', copy)); }
      return res;
    }).catch(() => caches.match('/')));
    return;
  }

  if (url.pathname.startsWith('/assets/')) {
    e.respondWith(caches.open(CACHE).then(async c => {
      const hit = await c.match(req);
      const net = fetch(req).then(async res => {
        if (res.ok) {
          // Versi lama berkas yang sama (?v= berbeda) dibuang supaya cache tidak menumpuk
          const old = (await c.keys()).filter(k => { const u = new URL(k.url); return u.pathname === url.pathname && u.search !== url.search; });
          await Promise.all(old.map(k => c.delete(k)));
          await c.put(req, res.clone());
        }
        return res;
      }).catch(() => hit);
      // Berkas bertanda versi (?v=) tidak berubah isinya: pakai salinan bila ada. Yang lain diperbarui di belakang layar.
      return hit ? (url.search.includes('v=') ? hit : (e.waitUntil(net), hit)) : net;
    }));
  }
});

// Notifikasi dari server (/api/push): pengumuman, undangan event, pengingat tugas
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'ROYAL PRIESTHOOD', {
    body: d.body || '', icon: d.icon || '/assets/brand/rp-icon-192.png', tag: d.tag || undefined, renotify: !!d.tag,
    data: { url: d.url || '/' }
  }));
});

// Mengetuk notifikasi membuka aplikasi (atau jendela yang sudah terbuka) di bagian yang dituju
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || '/', self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const win = list.find(c => new URL(c.url).origin === self.location.origin);
    if (win) { win.postMessage({ type: 'rp-open', url }); return win.focus(); }
    return self.clients.openWindow(url);
  }));
});
