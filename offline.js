// Keeps a copy of the app on the phone, so it works in a gym without a connection.

const COPY = "formcoach-live-1"; // raise when a file in vendor changes
const FILES = ["./", "app.js", "coach.js", "counter.js", "faults.js", "replay.js", "record.js", "highlight.js", "phone.js", "style.css", "manifest.webmanifest", "icon-180.png",
  "vendor/vision_bundle.mjs", "vendor/vision_wasm_internal.js", "vendor/vision_wasm_internal.wasm", "vendor/pose_full.task"];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(COPY).then((copy) => copy.addAll(FILES)));
});

self.addEventListener("activate", (event) => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name !== COPY) await caches.delete(name);
  await self.clients.claim();
})()));

self.addEventListener("fetch", (event) => {
  const { request } = event, url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;
  event.respondWith((async () => {
    const copy = await caches.open(COPY), saved = await copy.match(request, { ignoreSearch: true });
    if (saved && url.pathname.includes("/vendor/")) return saved; // large, and never changes within a version
    try {
      const fresh = await fetch(request, { signal: AbortSignal.timeout(saved ? 3000 : 60000), cache: "no-cache" });
      if (fresh.ok) await copy.put(request, fresh.clone());
      return fresh;
    } catch (error) {
      if (saved) return saved;
      throw error;
    }
  })());
});
