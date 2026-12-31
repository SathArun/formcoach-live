// Keeps a copy of the app on the phone, so it works in a gym without a connection.
//
// A new version is only used when all of its files have arrived. Files of two versions do not work together.

const VERSION = "477f29107d9a"; // made from the files below by `npm run stamp`; a test fails if it is out of date
const APP = `formcoach-live-app-${VERSION}`, VENDOR = "formcoach-live-1"; // raise the number when a file in vendor changes
const TEXTS = ["./", "app.js", "coach.js", "counter.js", "faults.js", "replay.js", "record.js", "highlight.js", "phone.js", "style.css", "manifest.webmanifest"];
const ICONS = ["icon-180.png", "icon-512.png"];
const LARGE = ["vendor/vision_bundle.mjs", "vendor/vision_wasm_internal.js", "vendor/vision_wasm_internal.wasm", "vendor/pose_full.task"];

/** The version these texts are. Also used by stamp.js. */
async function fingerprint(texts) {
  const bytes = new TextEncoder().encode(texts.join("\n").replaceAll("\r", ""));
  const sum = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return [...sum.slice(0, 6)].map((n) => n.toString(16).padStart(2, "0")).join("");
}

async function install() {
  const get = async (file) => {
    const answer = await fetch(file, { cache: "no-cache" });
    if (!answer.ok) throw new Error(`${file}: ${answer.status}`);
    return answer;
  };
  const answers = await Promise.all([...TEXTS, ...ICONS].map(get));
  const texts = await Promise.all(answers.slice(0, TEXTS.length).map((answer) => answer.clone().text()));
  // Shortly after a release the server can still hand out some old files. Then this is tried again the next time the app is opened.
  if (await fingerprint(texts) !== VERSION) throw new Error("These files are not all of one version.");
  const large = await caches.open(VENDOR);
  for (const file of LARGE) if (!(await large.match(file))) await large.put(file, await get(file));
  const copy = await caches.open(APP);
  await Promise.all([...TEXTS, ...ICONS].map((file, n) => copy.put(file, answers[n])));
}

self.addEventListener("install", (event) => event.waitUntil(install()));

// A new version waits until the app is closed, or until the page asks for it while it starts.
self.addEventListener("message", (event) => event.data === "switch" && self.skipWaiting());

self.addEventListener("activate", (event) => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name !== APP && name !== VENDOR) await caches.delete(name);
  await self.clients.claim();
})()));

self.addEventListener("fetch", (event) => {
  const { request } = event, url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;
  event.respondWith((async () => {
    const copy = await caches.open(url.pathname.includes("/vendor/") ? VENDOR : APP);
    const file = url.pathname.endsWith("/index.html") ? "./" : request;
    return (await copy.match(file, { ignoreSearch: true })) ?? fetch(request);
  })());
});
