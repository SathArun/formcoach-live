import assert from "node:assert/strict";
import test from "node:test";
import { fileName, record } from "../record.js";

globalThis.window = globalThis;

/** A recorder that hands over its last part only after a while, as real ones do. */
class Recorder {
  static isTypeSupported(type) { return type === "video/mp4"; }
  constructor(stream, options) { Object.assign(this, { stream, options, state: "inactive" }); }
  start() { this.state = "recording"; this.ondataavailable({ data: new Blob(["one"]) }); }
  stop() {
    this.state = "inactive";
    setTimeout(() => { this.ondataavailable({ data: new Blob(["two"]) }); this.onstop(); }, 50);
  }
}
globalThis.MediaRecorder = Recorder;

test("the video is complete, also its last part", async () => {
  const blob = await record({}, 30)();
  assert.equal(await blob.text(), "onetwo");
  assert.equal(blob.type, "video/mp4");
});

test("stopping one that has already ended still gives the video", async () => {
  let made;
  globalThis.MediaRecorder = class extends Recorder { constructor(...a) { super(...a); made = this; } };
  const stop = record({}, 60);
  made.stop();
  assert.equal(await (await stop()).text(), "onetwo");
});

test("the name tells the exercise and the time", () => {
  assert.equal(fileName("curl", new Date(2026, 0, 5, 7, 3), "video/mp4"), "curl-2026-01-05-0703.mp4");
});
