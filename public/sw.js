// Service worker minimal: cukup agar Chrome menganggap situs "installable".
// Tidak meng-cache apa pun (bundle Vite ber-hash & berubah tiap deploy), jadi tidak ada data basi.
// ponytail: offline shell belum ada; tambah cache network-first untuk "/" bila perlu akses tanpa internet.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
