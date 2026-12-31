// What to say and when. Like the counter it knows nothing of the camera, so it can be tested on its own.

import { Counter, EXERCISES, needed, posture } from "./counter.js";
import { FAULTS, faultsOf, grade } from "./faults.js";

const COUNTDOWN = 10; // seconds to walk into place, unless chosen otherwise
const STILL = 1; // seconds to hold still in the starting position before counting starts. Getting there looks like reps
const CALM = 0.9; // part of the pictures of that time that has to agree, because the tracker is wrong now and then
const SWAY = 0.15, BEND = 15; // how far the body (part of the torso) and what is measured (degrees) may move in that time
// The tracker follows one person, and in a busy gym it may jump to another. From one picture to the next the hips of the one who lifts
// move less than a tenth of the length of the torso; in a jump it is nearly always more than this, or the size changes.
const JUMP = 0.5, RESIZE = 1.35;
const BACK = 1; // how near, in lengths of the torso, someone has to be to count as the same person again
const LOST = 0.5; // seconds of someone else before the first rep that mean it was not ready for you
const AWAY = 2; // the same after a rep: you came back in another place, or the phone was knocked. A short mix-up should not cost a rep
const PATIENCE = 3; // seconds in view without holding still before saying how to begin
const REMIND = 5; // seconds between two remarks about the view
const OVER = 8; // seconds without movement, or without anyone in view, that end the set
const BEAT = 0.5; // seconds between the ticks while the weight goes down
const KEEP = 20; // seconds of movement to remember until it is clear whether it was a rep
const WALK = 2; // seconds it takes at least to walk up and press Stop: a "rep" in that time is the walk

const NAMES = { 11: "shoulders", 13: "elbows", 15: "hands", 23: "hips", 25: "knees", 27: "feet" };

/** The side of the body that is seen best: 0 (left) or 1 (right). */
const better = (points, rules) => (needed(rules).reduce((sum, n) => sum + points[n].visibility - points[n + 1].visibility, 0) >= 0 ? 0 : 1);

/** What stops the body from being followed, or "" if nothing does. */
export function trouble(points, width, height, rules = {}) {
  if (!points) return "I can't see you";
  const side = better(points, rules);
  for (const n of needed(rules)) {
    const p = points[n + side];
    if (p.x < 0 || p.x > width || p.y < 0 || p.y > height || p.visibility < 0.4) return `I can't see your ${NAMES[n]}`;
  }
  const [a, b, hip] = [points[11], points[12], points[23]];
  if (Math.abs(a.x - b.x) > 0.6 * Math.hypot(a.x - hip.x, a.y - hip.y)) return "Turn your body, not the phone, until I see you from the side. Left or right is fine";
  return "";
}

/** Whether the body held still in the position where a rep begins. `poses` are those of the last moments. */
function still(poses, rules) {
  const spread = (of) => {
    const sorted = poses.map(of).sort((a, b) => a - b), cut = Math.round((1 - CALM) * sorted.length);
    return sorted[sorted.length - 1 - cut] - sorted[cut];
  };
  const { torso } = poses.at(-1);
  return poses.filter((pose) => rules.ready(pose) && (rules.begin?.(pose) ?? true)).length >= CALM * poses.length &&
    spread((pose) => pose[rules.follows ?? "bend"]) <= BEND &&
    ["x", "y", "hand"].every((key) => spread((pose) => pose[key]) <= SWAY * torso);
}

/** Where someone is and how large, from both sides of the body. */
function place(points) {
  const mid = (n) => ({ x: (points[n].x + points[n + 1].x) / 2, y: (points[n].y + points[n + 1].y) / 2 }), shoulder = mid(11), hip = mid(23);
  return { ...hip, size: Math.hypot(shoulder.x - hip.x, shoulder.y - hip.y) };
}

export class Coach {
  /** `say(words)`, `chime(kind)` and `show(big, cue, kind)` are called when there is something to tell. */
  constructor(exercise, target, { say, chime, show }, { aloud = true, report = faultsOf(EXERCISES[exercise]), focus = null, countdown = COUNTDOWN } = {}) {
    // `report`: the faults to look for. `focus`: the only one to talk about during the set, null for all.
    const watch = focus ? [focus] : report;
    Object.assign(this, { target, say, chime, show, report, focus, watch, countdown });
    this.aloud = aloud && watch.includes("fast"); // tick while the weight goes down
    this.film = []; // the joints of the last seconds, for the replay
    this.told = {}; // the rep at which each remark was last made
    this.counter = new Counter(exercise);
    this.stage = "countdown";
    this.left = countdown + 1;
    this.remarked = -REMIND;
    this.poses = []; // of the last moments before counting starts
  }

  get reps() {
    return this.counter.reps;
  }

  /** One picture. `t` in seconds. Returns true when the set is over. */
  see(t, points, width, height) {
    this.began ??= t;
    if (this.stage === "countdown") return this.countDown(t);
    if (this.stage === "checking") {
      this.check(t, points, trouble(points, width, height, this.counter.rules));
      return this.over(t);
    }
    if (points && !this.same(t, points)) {
      if (t - this.strange > (this.reps.length ? AWAY : LOST)) return this.again();
      points = null;
    }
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
    return this.over(t);
  }

  over(t) {
    return t - this.moved > OVER && this.reps.length > 0;
  }

  /** Whether this is still the person it got ready for. */
  same(t, points) {
    const now = place(points), { x, y, size } = this.person, near = this.strange === null ? JUMP : BACK;
    const same = Math.hypot(now.x - x, now.y - y) <= near * size && Math.max(now.size / size, size / now.size) <= RESIZE;
    if (same) Object.assign(this, { person: now, strange: null });
    else this.strange ??= t;
    return same;
  }

  /** It was ready for someone else, or lost you: get ready again. The reps so far stay. */
  again() {
    if (!this.reps.length) this.counter = new Counter(this.counter.exercise);
    Object.assign(this, { stage: "checking", clearSince: null, poses: [], film: [], rest: undefined });
    return false;
  }

  countDown(t) {
    const left = Math.ceil(this.countdown - (t - this.began));
    if (left < this.left) {
      this.left = left;
      if (left > 0) this.show(String(left), "Get into place", "count");
      if (left > 0 && left <= 3) this.chime("tick");
    }
    if (left <= 0) this.stage = "checking";
    return false;
  }

  check(t, points, problem) {
    const { rules } = this.counter;
    if (problem) {
      this.clearSince = null;
      this.poses = [];
      this.remark(t, problem);
      return false;
    }
    this.clearSince ??= t;
    const side = better(points, rules), hip = points[23 + side];
    this.poses.push({ t, ...posture(points, side), x: hip.x, y: hip.y });
    this.poses = this.poses.filter((pose) => pose.t >= t - STILL);
    if (t - this.clearSince >= STILL && still(this.poses, rules)) {
      this.stage = "counting";
      this.person = place(points);
      this.strange = null; // since when it sees someone else
      this.moved = t;
      this.say("Ready");
      this.show(String(this.reps.length), "Ready");
    } else if (t - this.clearSince >= PATIENCE) this.remark(t, rules.start);
    return false;
  }

  /** Something to change before counting can start. */
  remark(t, words) {
    if (t - this.remarked < REMIND) return;
    this.remarked = t;
    this.say(`${words}.`);
    this.show(words, "", "words");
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
