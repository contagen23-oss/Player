/* Service worker do Player.
   Serve para o Chrome tratar o Player como aplicativo instalável.
   Não guarda músicas nem interfere no áudio: pedidos para outros
   domínios (Google Drive) passam direto, sem passar por aqui. */

const CACHE = "player-v8";
const APP_SHELL = [
  "./",
  "./index.html",
  "./styles.css?v=8",
  "./config.js?v=8",
  "./app.js?v=8",
  "./manifest.webmanifest",
  "./icon.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  // Áudio e capas vêm do Google Drive: nunca interceptar.
  if (url.origin !== self.location.origin) return;
  // Pedidos parciais de mídia também passam direto.
  if (request.headers.has("range")) return;

  // Rede primeiro, para atualizações do Player chegarem na hora;
  // o cache é só reserva para abrir sem conexão.
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok && response.type === "basic") {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request, { ignoreSearch: true });
        if (cached) return cached;
        if (request.mode === "navigate") {
          const shell = await caches.match("./index.html", { ignoreSearch: true });
          if (shell) return shell;
        }
        throw new Error("Sem conexão e sem cópia em cache.");
      })
  );
});
