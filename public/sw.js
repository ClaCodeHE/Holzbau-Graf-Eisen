/*
 * Service Worker: hält die App auf dem Handy bereit, damit sie auch ohne
 * Internet startet (Baustelle ohne Empfang).
 * - Die Startseite wird immer zuerst aus dem Internet geholt (neueste Version),
 *   nur ohne Verbindung aus dem Speicher.
 * - Programmteile, Schriften und Bilder kommen aus dem Speicher (schnell).
 * - Anfragen an andere Server (Microsoft, Supabase) werden nie gespeichert.
 */
const PREFIX = "bga-app-";

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const res = await fetch("precache.json", { cache: "no-store" });
      const { build, files } = await res.json();
      const cache = await caches.open(PREFIX + build);
      // Einzeln, damit eine fehlende Datei nicht alles verhindert
      await Promise.all(files.map((f) => cache.add(new Request(f, { cache: "reload" })).catch(() => {})));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Die zwei neuesten Fassungen behalten (falls eine offene Seite noch Teile der alten braucht)
      const names = (await caches.keys()).filter((n) => n.startsWith(PREFIX)).sort().reverse();
      await Promise.all(names.slice(2).map((n) => caches.delete(n)));
      await self.clients.claim();
    })(),
  );
});

async function fromCache(request) {
  const names = (await caches.keys()).filter((n) => n.startsWith(PREFIX)).sort().reverse();
  for (const n of names) {
    // ignoreVary: Server schicken z. B. "Vary: Origin" – sonst würde die gespeicherte
    // Fassung für Programmdateien (mit Origin-Kopfzeile angefragt) nicht gefunden
    const hit = await (await caches.open(n)).match(request, { ignoreSearch: true, ignoreVary: true });
    if (hit) return hit;
  }
  return undefined;
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith("/sw.js") || url.pathname.endsWith("/precache.json")) return;

  if (req.mode === "navigate") {
    // Startseite: erst Internet (höchstens 4 Sekunden warten), sonst gespeicherte Fassung
    event.respondWith(
      (async () => {
        try {
          const ctrl = new AbortController();
          const t = setTimeout(() => ctrl.abort(), 4000);
          const res = await fetch(req, { signal: ctrl.signal });
          clearTimeout(t);
          return res;
        } catch {
          return (await fromCache(new Request(new URL("./", self.location.href)))) || Response.error();
        }
      })(),
    );
    return;
  }

  event.respondWith(
    (async () => {
      const hit = await fromCache(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok && url.pathname.includes("/assets/")) {
        const names = (await caches.keys()).filter((n) => n.startsWith(PREFIX)).sort().reverse();
        if (names[0]) (await caches.open(names[0])).put(req, res.clone()).catch(() => {});
      }
      return res;
    })(),
  );
});
