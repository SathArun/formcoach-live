// Writes the version into offline.js: `npm run stamp`, after every change to the app.

import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const at = (file) => new URL(file === "./" ? "index.html" : file, import.meta.url);
const code = () => readFileSync(at("offline.js"), "utf8");

/** The lists and the version in offline.js, and `now`: the version it should be. */
export async function versions() {
  const part = new Function("self", `${code()}; return { VERSION, TEXTS, ICONS, LARGE, VENDOR, fingerprint };`)({ addEventListener() {} });
  return { ...part, now: await part.fingerprint(part.TEXTS.map((file) => readFileSync(at(file), "utf8"))) };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { VERSION, now } = await versions();
  writeFileSync(at("offline.js"), code().replace(`VERSION = "${VERSION}"`, `VERSION = "${now}"`));
  console.log(`offline.js: version ${now}`);
}
