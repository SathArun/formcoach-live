import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";

// Time only passes in wait(), so a busy computer makes no difference.
let clock = 0;
mock.timers.enable({ apis: ["setTimeout"] });
const wait = async (ms) => {
  for (const end = clock + ms; clock < end; clock += 5) {
    mock.timers.tick(5);
    await new Promise((done) => setImmediate(done)); // lets everything that waited for this go on
  }
};
const outcome = async (promise) => {
  let answer;
  promise.then((it) => { answer = it; });
  await wait(3000);
  return answer;
};

/** The voice of an iPhone with its faults: what is said right after a cancel is never spoken and blocks the queue. */
class Voice {
  constructor({ broken = 0, paused = false, mute = false } = {}) {
    Object.assign(this, { broken, paused, mute, queue: [], heard: [], cancelled: -1000 });
  }
  get speaking() { return this.queue.some((said) => said.begun); }
  get pending() { return this.queue.some((said) => !said.begun); }
  getVoices() { return []; }
  resume() { this.paused = false; this.next(); }
  cancel() { this.queue = []; this.cancelled = clock; clearTimeout(this.timer); }
  speak(said) {
    said.lost = clock - this.cancelled < 50 || this.broken-- > 0;
    this.queue.push(said);
    this.next();
  }
  next() {
    const said = this.queue[0];
    if (!said || said.lost || said.begun || this.paused) return;
    said.begun = true;
    this.heard.push(said.text);
    this.timer = setTimeout(() => { if (!this.mute) said.onstart?.(); this.timer = setTimeout(() => { this.queue.shift(); if (!this.mute) said.onend?.(); this.next(); }, this.mute ? 1000 : 300); }, 5);
  }
}

globalThis.window = globalThis;
globalThis.document ??= { addEventListener() {}, hidden: false };
globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
const { speak } = await import(process.env.PHONE ?? "../phone.js");

beforeEach(() => wait(700));
const use = (faults) => (globalThis.speechSynthesis = new Voice(faults));

test("a cue that cuts off the one before is heard, and so are all after it", async () => {
  const voice = use();
  speak("1. Too fast.");
  await wait(100);
  speak("2. Too fast.");
  await wait(600);
  speak("3.");
  await wait(200);
  assert.deepEqual(voice.heard, ["1. Too fast.", "2. Too fast.", "3."]);
});

test("a cue that never starts is tried again", async () => {
  const voice = use({ broken: 1 });
  speak("4. Too fast.");
  await wait(1300);
  assert.deepEqual(voice.heard, ["4. Too fast."]);
});

test("a voice left paused, as after leaving the app, goes on", async () => {
  const voice = use({ paused: true });
  speak("5.");
  await wait(100);
  assert.deepEqual(voice.heard, ["5."]);
});

test("only the newest cue is said when several come at once", async () => {
  const voice = use();
  for (const words of ["1.", "2.", "3."]) speak(words);
  await wait(1200);
  assert.equal(voice.heard.at(-1), "3.");
  assert.ok(!voice.heard.includes("2."));
});

test("it tells when the phone has no working voice", async () => {
  use({ broken: 99 });
  assert.equal(await outcome(speak("Ready")), false);
  use();
  assert.equal(await outcome(speak("Ready")), true);
});

test("a voice that does not report its start is not made to repeat itself", async () => {
  const voice = use({ mute: true });
  speak("6. Too fast.");
  await wait(1300);
  assert.deepEqual(voice.heard, ["6. Too fast."]);
});
