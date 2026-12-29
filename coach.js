// What to say and when. Like the counter it knows nothing of the camera, so it can be tested on its own.

import { Counter, EXERCISES, needed } from "./counter.js";
import { FAULTS, faultsOf, grade } from "./faults.js";

const COUNTDOWN = 10; // seconds to walk into place
const CLEAR = 1; // seconds the body has to be well in view before counting starts
const REMIND = 5; // seconds between two remarks about the view
const OVER = 8; // seconds without movement, or without anyone in view, that end the set
const BEAT = 0.5; // seconds between the ticks while the weight goes down
const KEEP = 20; // seconds of movement to remember until it is clear whether it was a rep
const WALK = 2; // seconds it takes at least to walk up and press Stop: a "rep" in that time is the walk

const NAMES = { 11: "shoulders", 13: "elbows", 15: "hands", 23: "hips", 25: "knees", 27: "feet" };

/** What stops the body from being followed, or "" if nothing does. */
export function trouble(points, width, height, rules = {}) {
  if (!points) return "I can't see you";
  const joints = needed(rules), better = joints.reduce((sum, n) => sum + points[n].visibility - points[n + 1].visibility, 0) >= 0 ? 0 : 1; // the side seen best
  for (const n of joints) {
    const p = points[n + better];
    if (p.x < 0 || p.x > width || p.y < 0 || p.y > height || p.visibility < 0.4) return `I can't see your ${NAMES[n]}`;
  }
  const [a, b, hip] = [points[11], points[12], points[23]];
  if (Math.abs(a.x - b.x) > 0.6 * Math.hypot(a.x - hip.x, a.y - hip.y)) return "Turn sideways to the phone";
  return "";
}

export class Coach {
  /** `say(words)`, `chime(kind)` and `show(big, cue, kind)` are called when there is something to tell. */
  constructor(exercise, target, { say, chime, show }, { aloud = true, report = faultsOf(EXERCISES[exercise]), focus = null } = {}) {
    // `report`: the faults to look for. `focus`: the only one to talk about during the set, null for all.
    const watch = focus ? [focus] : report;
    Object.assign(this, { target, say, chime, show, report, focus, watch });
    this.aloud = aloud && watch.includes("fast"); // tick while the weight goes down
    this.film = []; // the joints of the last seconds, for the replay
    this.told = {}; // the rep at which each remark was last made
    this.counter = new Counter(exercise);
    this.stage = "countdown";
    this.left = COUNTDOWN + 1;
    this.remarked = -REMIND;
  }

  get reps() {
    return this.counter.reps;
  }

  /** One picture. `t` in seconds. Returns true when the set is over. */
  see(t, points, width, height) {
    this.began ??= t;
    if (this.stage === "countdown") return this.countDown(t);
    if (this.stage === "checking") return this.check(t, trouble(points, width, height, this.counter.rules));
    const rep = this.counter.see(t, points);
    if (points) this.film.push({ t, points });
    if (rep) {
      rep.film = this.film.filter((shot) => shot.t > rep.began - 0.2 && shot.t < rep.ended + 0.1);
      this.film = this.film.filter((shot) => shot.t > rep.ended - 0.5);
      this.tell(rep);
    } else if (this.film[0]?.t < t - KEEP) this.film.shift();
    if (this.aloud) this.beat(this.counter.lowering);
    if (points && Math.abs(this.counter.value - (this.rest ?? -99)) > 15) {
      this.rest = this.counter.value;
      this.moved = t;
    }
    return t - this.moved > OVER && this.reps.length > 0;
  }

  countDown(t) {
    const left = Math.ceil(COUNTDOWN - (t - this.began));
    if (left < this.left) {
      this.left = left;
      if (left > 0) this.show(String(left), "Get into place", "count");
      if (left > 0 && left <= 3) this.chime("tick");
    }
    if (left <= 0) this.stage = "checking";
    return false;
  }

  check(t, problem) {
    if (problem) {
      this.clearSince = null;
      if (t - this.remarked >= REMIND) {
        this.remarked = t;
        this.say(problem);
        this.show(problem, "", "words");
      }
      return false;
    }
    this.clearSince ??= t;
    if (t - this.clearSince >= CLEAR) {
      this.stage = "counting";
      this.moved = t;
      this.say("Ready");
      this.show("0", "Ready");
    }
    return false;
  }

  /** A tick just before the target would only blur the chime. */
  beatAfter(seconds) {
    return seconds + BEAT > this.target - 0.2 ? this.target : seconds + BEAT;
  }

  /** Ticks while the weight goes down, and chimes when it has taken long enough. */
  beat(lowering) {
    if (!lowering) return;
    if (this.beats?.began !== lowering.began) this.beats = { began: lowering.began, next: this.beatAfter(0) };
    const { next } = this.beats;
    if (lowering.seconds < next) return;
    const enough = next === this.target;
    this.beats.next = enough ? Infinity : this.beatAfter(next);
    this.chime(enough ? "enough" : "beat");
    if (enough) this.praised = true;
  }

  found(rep, kinds) {
    return kinds.filter((kind) => FAULTS[kind].found(rep, this.counter.rules, this.target));
  }

  tell(rep) {
    const n = this.reps.length, praised = this.praised, found = this.found(rep, this.watch);
    this.praised = false;
    // The time says little about half a movement, and holding the top is the finishing touch: it only counts when the rest is right.
    const now = found.includes("short") ? ["short"] : found.length > 1 ? found.filter((kind) => kind !== "hold") : found;
    // One thing at a time: problems take turns. Say what was wrong ("slower" could also mean that it was slow), the first time also what to do.
    const last = (kind) => this.told[kind] ?? 0;
    const cue = now.reduce((a, b) => (a && last(a) <= last(b) ? a : b), undefined);
    const words = [`${n}.`];
    if (cue) words.push(FAULTS[cue].say(rep, this.target));
    if (cue && !last(cue)) words.push(FAULTS[cue].explain);
    if (cue) this.told[cue] = n;
    this.say(words.filter(Boolean).join(" "));
    if (!cue && !praised) this.chime("good");
    const how = grade(rep.lowering, this.target), form = [cue, ...now].find((kind) => kind && kind !== "fast"); // rather the one just said
    const tempo = this.watch.includes("fast") && cue !== "short";
    const lines = [tempo && `${how === "good" ? "Good" : "Too fast"}: ${rep.lowering.toFixed(1)} s`, form && FAULTS[form].screen(rep)].filter(Boolean);
    this.show(String(n), lines.join("\n") || "Good", !cue ? "good" : tempo && how === "bad" ? "bad" : "off");
  }

  /** The set is over. `pressed` is the time Stop was pressed, or null if it ended by itself. `said` is spoken, `shown` is all there is to tell. */
  finish(pressed = null) {
    const reps = this.reps.filter((rep) => pressed === null || rep.ended < pressed - WALK);
    if (!reps.length) return { reps, total: "No reps", said: "I did not count any reps.", shown: "I did not count any reps." };
    const average = reps.reduce((sum, rep) => sum + rep.lowering, 0) / reps.length;
    const good = reps.filter((rep) => grade(rep.lowering, this.target) === "good").length;
    const total = `${reps.length} rep${reps.length > 1 ? "s" : ""}`;
    const best = reps.indexOf(reps.reduce((a, b) => (b.lowering > a.lowering ? b : a))) + 1;
    const tempo = `Lowering ${average.toFixed(1)} seconds on average, aim for ${this.target}. ` +
      (good === reps.length ? "Every rep was slow enough." : good ? `${good} of ${reps.length} were slow enough.` : `Best was rep ${best}.`);
    const often = (kind) => reps.filter((rep) => this.found(rep, [kind]).length).length;
    const form = this.report.filter((kind) => kind !== "fast" && often(kind)), sentence = (kind) => FAULTS[kind].count(often(kind));
    const shown = [tempo, ...form.map(sentence)].join(" ");
    if (this.focus && this.focus !== "fast") return { reps, total, shown, said: often(this.focus) ? sentence(this.focus) : FAULTS[this.focus].none };
    const most = this.focus ? [] : [...form].sort((a, b) => often(b) - often(a)).slice(0, 2); // more than that nobody remembers
    return { reps, total, shown, said: [tempo, ...most.map(sentence)].join(" ") };
  }
}

export { EXERCISES, grade };
