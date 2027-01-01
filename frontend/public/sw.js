/* Service worker sederhana: cache berkas statis agar aplikasi bisa dibuka saat offline.
   Permintaan ke API (/api/...) selalu diambil dari jaringan agar data tidak basi. */

const CACHE = "nihonggohub-v3";
const PRECACHE = ["/", "/index.html", "/favicon.svg", "/manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;

  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // Jangan cache API, data harus selalu segar
  if (url.pathname.startsWith("/api")) return;

  // Navigasi: coba jaringan, kalau gagal pakai index.html dari cache (SPA offline)
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() => caches.match("/index.html").then((res) => res || Response.error()))
    );
    return;
  }

  // index.html dan sw.js tidak boleh dilayani dari cache: kalau build ulang,
  // index.html lama menunjuk berkas JS yang sudah tidak ada (halaman jadi blank).
  if (url.pathname === "/index.html" || url.pathname === "/sw.js") {
    event.respondWith(fetch(request));
    return;
  }

  // Aset statis: cache dulu, perbarui di latar belakang
  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (response.ok && url.origin === self.location.origin) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
