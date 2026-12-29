// What to say and when. Like the counter it knows nothing of the camera, so it can be tested on its own.

import { Counter, EXERCISES } from "./counter.js";

const COUNTDOWN = 10; // seconds to walk into place
const CLEAR = 1; // seconds the body has to be well in view before counting starts
const REMIND = 5; // seconds between two remarks about the view
const OVER = 8; // seconds without movement, or without anyone in view, that end the set
const BEAT = 0.5; // seconds between the ticks while the weight goes down
const UNSURE = 0.1; // seconds the timing can be off: do not complain about less
const WALK = 2; // seconds it takes at least to walk up and press Stop: a "rep" in that time is the walk

const NEEDED = [[11, "shoulders"], [13, "elbows"], [15, "hands"], [23, "hips"]];

export function grade(lowering, target) {
  return lowering + UNSURE >= target ? "good" : lowering >= 0.6 * target ? "off" : "bad";
}

/** What stops the body from being followed, or "" if nothing does. */
export function trouble(points, width, height) {
  if (!points) return "I can't see you";
  const better = NEEDED.reduce((sum, [n]) => sum + points[n].visibility - points[n + 1].visibility, 0) >= 0 ? 0 : 1; // the side seen best
  for (const [n, name] of NEEDED) {
    const p = points[n + better];
    if (p.x < 0 || p.x > width || p.y < 0 || p.y > height || p.visibility < 0.4) return `I can't see your ${name}`;
  }
  const [a, b, hip] = [points[11], points[12], points[23]];
  if (Math.abs(a.x - b.x) > 0.6 * Math.hypot(a.x - hip.x, a.y - hip.y)) return "Turn sideways to the phone";
  return "";
}

export class Coach {
  /** `say(words)`, `chime(kind)` and `show(big, cue, kind)` are called when there is something to tell. */
  constructor(exercise, target, { say, chime, show }, { aloud = true, swing = true, elbow = true } = {}) {
    Object.assign(this, { target, say, chime, show, aloud, swing, elbow }); // `aloud`: also tick while the weight goes down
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
    if (this.stage === "checking") return this.check(t, trouble(points, width, height));
    const rep = this.counter.see(t, points);
    if (rep) this.tell(rep);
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
      if (left > 0) this.show(String(left), "Get into place");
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

  tell(rep) {
    const n = this.reps.length, how = grade(rep.lowering, this.target);
    const praised = this.praised;
    this.praised = false;
    if (rep.missing) { // the time says little about half a movement
      this.say(`${n}. Not all the way ${rep.missing}.`);
      this.show(String(n), `Not all the way ${rep.missing}`, "off");
      return;
    }
    // Say what was wrong with the rep: "slower" could also mean that it was slow. The first time, also what to do.
    const cues = [];
    if (how !== "good") cues.push(["fast", how === "off" ? "Too fast." : "Much too fast.", "Take longer to lower."]);
    if (rep.swung && this.swing) cues.push(["swing", "Don't swing.", "Keep your back still."]);
    if (rep.drifted && this.elbow) cues.push(["elbow", "Keep your elbow still.", "Only your forearm should move."]);
    const last = ([kind]) => this.told[kind] ?? 0;
    const cue = cues.reduce((a, b) => (a && last(a) <= last(b) ? a : b), undefined); // one thing at a time: problems take turns
    const words = [`${n}.`];
    if (cue) words.push(cue[1]);
    if (cue && !last(cue)) words.push(cue[2]);
    if (cue) this.told[cue[0]] = n;
    this.say(words.join(" "));
    if (!cue && !praised) this.chime("good");
    const form = [cue, ...cues].find((c) => c && c[0] !== "fast"); // the one just said, if it was about form
    this.show(String(n), `${how === "good" ? "Good" : "Too fast"}: ${rep.lowering.toFixed(1)} s${form ? { swing: "\nDon't swing", elbow: "\nKeep elbow still" }[form[0]] : ""}`, how === "good" && cue ? "off" : how);
  }

  /** The set is over. `pressed` is the time Stop was pressed, or null if it ended by itself. */
  finish(pressed = null) {
    const reps = this.reps.filter((rep) => pressed === null || rep.ended < pressed - WALK);
    if (!reps.length) return { reps, total: "No reps", said: "I did not count any reps." };
    const average = reps.reduce((sum, rep) => sum + rep.lowering, 0) / reps.length;
    const good = reps.filter((rep) => grade(rep.lowering, this.target) === "good").length;
    const total = `${reps.length} rep${reps.length > 1 ? "s" : ""}`;
    const best = reps.indexOf(reps.reduce((a, b) => (b.lowering > a.lowering ? b : a))) + 1;
    const said = `Lowering ${average.toFixed(1)} seconds on average, aim for ${this.target}. ` +
      (good === reps.length ? "Every rep was slow enough." : good ? `${good} of ${reps.length} were slow enough.` : `Best was rep ${best}.`);
    const short = reps.filter((rep) => rep.missing).length;
    const swung = this.swing ? reps.filter((rep) => rep.swung).length : 0;
    const drifted = this.elbow ? reps.filter((rep) => rep.drifted).length : 0;
    return { reps, total, said: said + (short ? ` ${short} did not go all the way.` : "") + (swung ? ` You swung on ${swung}.` : "") + (drifted ? ` Your elbow moved on ${drifted}.` : "") };
  }
}

export { EXERCISES };
