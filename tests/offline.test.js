import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { versions } from "../stamp.js";

const root = new URL("../", import.meta.url), read = (file) => readFileSync(new URL(file, root));

test("the version was raised after the last change, or phones would never get it", async () => {
  const { VERSION, now } = await versions();
  assert.equal(VERSION, now, "run: npm run stamp");
});

test("every file the app uses is kept on the phone", async () => {
  const { TEXTS, ICONS, LARGE } = await versions(), kept = new Set([...TEXTS, ...ICONS, ...LARGE]);
  for (const file of readdirSync(root).filter((name) => /\.(js|css|png|webmanifest)$/.test(name) && !["offline.js", "stamp.js"].includes(name))) {
    assert.ok(kept.has(file), `${file} is missing in offline.js`);
  }
  for (const file of kept) assert.ok(existsSync(new URL(file, root)), `${file} does not exist`);
});

test("changed files in vendor get a new place, because the old ones are never fetched again", async () => {
  const { LARGE, VENDOR } = await versions(), sum = createHash("sha256");
  for (const file of LARGE) sum.update(read(file));
  assert.deepEqual([VENDOR, sum.digest("hex").slice(0, 12)], ["formcoach-live-1", "db9b08db3a21"], "raise VENDOR in offline.js, then correct this line");
});
