// =====================================================================
// GMAO CIMKO — service worker (application installable)
//  - Les données (/api) ne sont JAMAIS mises en cache : elles restent
//    toujours synchronisées avec le serveur.
//  - L'interface et les bibliothèques sont mises en cache pour un
//    démarrage plus rapide et un écran de secours hors connexion.
// =====================================================================
const VERSION = "gmao-v7";
const SHELL = ["/", "/app.jsx", "/manifest.webmanifest", "/assets/logo.png", "/assets/icon-192.png", "/assets/vendor/react.production.min.js", "/assets/vendor/react-dom.production.min.js", "/assets/vendor/prop-types.min.js", "/assets/vendor/babel.min.js", "/assets/vendor/lucide.min.js", "/assets/vendor/Recharts.js", "/assets/vendor/qrcode-generator.js", "/assets/vendor/html5-qrcode.min.js", "/assets/vendor/jszip.min.js"];
const CDN_HOSTS = ["fonts.googleapis.com", "fonts.gstatic.com"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) =>
      Promise.all(SHELL.map((url) => cache.add(url).catch(() => null)))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Données de l'application : toujours directement depuis le serveur
  if (url.origin === self.location.origin && url.pathname.startsWith("/api/")) return;

  // Fichiers de l'application : réseau d'abord (mises à jour immédiates), cache en secours
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || (req.mode === "navigate" ? caches.match("/") : Response.error())))
    );
    return;
  }

  // Bibliothèques externes (React, Babel, icônes, polices) : cache d'abord, mise à jour en arrière-plan
  if (CDN_HOSTS.includes(url.hostname)) {
    event.respondWith(
      caches.match(req).then((hit) => {
        const network = fetch(req)
          .then((res) => {
            if (res && (res.ok || res.type === "opaque")) {
              const copy = res.clone();
              caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
            }
            return res;
          })
          .catch(() => hit);
        return hit || network;
      })
    );
  }
});
