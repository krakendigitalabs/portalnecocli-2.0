// sw.js - Service Worker mínimo para Neco-Dispatch (sin interceptar fetch)
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});
