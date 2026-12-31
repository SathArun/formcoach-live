// Counts reps and times the lowering, one picture at a time. No camera or screen in here, so it can be tested on its own.
//
// Everything is measured from how far the body is from the position a rep starts in: the bend of the elbow, or for the deadlift
// the lean of the torso, and for the squat the bend of the knee. A rep goes away from that position ("out") and comes back.

const EAR = 7, SHOULDER = 11, ELBOW = 13, WRIST = 15, PINKY = 17, INDEX = 19, HIP = 23, KNEE = 25, ANKLE = 27; // left; the right one is the next number

const ARMS = [SHOULDER, ELBOW, WRIST, HIP], LEGS = [SHOULDER, HIP, KNEE, ANKLE];

// `ready`: the body is where a rep can start. `over`: where it can end, less strict because the last rep often runs into putting the
// weight down. `swing`: degrees the torso may move; without it the torso is meant to move, or swinging is no issue.
// `elbow`: degrees the upper arm may move against the torso. `hold`: seconds to stop at the top. `hips`: how far they may sag, in percent of
// the length of the body. `depth`: degrees the thigh may stay above level at the bottom. `follows`: what is measured, the elbow if not given.
// `stays`: true during the whole rep, or it was picking the weight up or putting it down.
// `short`: part of the movement that may be missing, more where the weight hides the hand. `needs`: the joints that must be in view.
// The names of the exercises are those of formcoach where it has the same one, so it knows what a saved video shows.
// `start`: how to stand, sit or lie before the first rep. `begin`: what that needs besides `ready`; loose arms without a weight are more bent.
// `settles`: between reps the body rests and drifts a little, which is not lowering yet.
export const EXERCISES = {
  curl: { name: "Bicep curl", target: 1.5, lowers: "back", least: 40, swing: 8, elbow: 20, hold: 0.35, start: "Pick up the weight, then stand still with your arms straight down", begin: (b) => b.bend < 35, stays: (b) => b.lean < 35, ready: (b) => b.lean < 35 && b.bend < 60, over: (b) => b.bend < 70 },
  row: { name: "One-arm row", lean: true, target: 1.5, lowers: "back", least: 40, swing: 14, hold: 0.35, start: "Lean forward, let your arm hang straight and hold still", ready: (b) => b.lean > 35 && b.bend < 70, over: (b) => b.bend < 80 },
  rdl: { name: "Romanian deadlift", follows: "lean", target: 1.5, lowers: "out", least: 25, start: "Stand up straight and hold still", ready: (b) => b.lean < 30 && b.bend < 60, over: (b) => b.lean < 35 },
  triceps: { name: "Triceps extension", target: 1.5, lowers: "out", least: 40, swing: 8, start: "Hold the weight still above your head with your arms straight", ready: (b) => b.lean < 45 && b.bend < 70 && b.handsUp, over: (b) => b.bend < 80 && b.handsUp },
  pushup: { name: "Push-up", target: 1.0, lowers: "out", least: 40, hips: 5, start: "Hold still at the top with your arms straight", ready: (b) => b.lean > 50 && b.bend < 60, over: (b) => b.lean > 45 && b.bend < 70 },
  "squat-goblet": { name: "Goblet squat", follows: "knee", needs: LEGS, target: 1.0, lowers: "out", least: 50, depth: 8, settles: true, start: "Stand up straight and hold still", stays: (b) => b.low < 60, ready: (b) => b.lean < 35 && b.knee < 40, over: (b) => b.lean < 40 && b.knee < 50 },
  "press-incline": { name: "Incline dumbbell press", follows: "low", target: 1.0, lowers: "out", least: 55, short: 0.3, settles: true, start: "Hold the weight still above you with your arms straight", stays: (b) => b.lean > 30, ready: (b) => b.lean > 30 && b.bend < 60 && b.handsUp, over: (b) => b.lean > 30 && b.bend < 70 && b.handsUp },
};

const SMOOTH = 0.06; // seconds
const STILL = 0.3; // seconds without going further that count as having arrived
const CREEP = 0.05; // part of the movement that is not worth waiting for
const MOMENT = 0.4; // seconds
const SETTLED = 0.5, DRIFT = 0.03; // seconds, and the part of the movement the body may drift in that time while it rests
const QUICK = 0.7; // seconds: nobody does a whole rep faster
const NEAR = 0.75; // part of the usual size of the torso
const STAY = 0.8; // part of the pictures of a rep
const EDGE = 0.05; // the first and last bit of a movement is not timed, because it creeps

// While the weight is still going down:
const SURE = 0.12; // part of the movement after which it is really on its way
const PAUSE = 0.15; // seconds without getting further that mean it has stopped
const FURTHER = 0.02; // part of the movement that counts as getting further
const REST = 0.5; // seconds: after a longer pause, moving on is no longer the same lowering

const FIRST = 3; // the first reps, which show how far this person goes
const SHORT = 0.2; // part of the movement that may be missing

const TOP = 0.04; // part of the torso length: this close to its highest point the hand is still at the top
const STEADY = 0.07; // seconds to both sides over which the height of the hand is averaged

const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];

const between = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

function angle(a, b, c) {
  const one = Math.atan2(a.y - b.y, a.x - b.x), two = Math.atan2(c.y - b.y, c.x - b.x);
  const turn = Math.abs(((one - two) * 180) / Math.PI) % 360;
  return turn > 180 ? 360 - turn : turn;
}

/** Direction from the hip to the shoulder in degrees: 0 = upright, positive = to the right. */
const tilt = (hip, shoulder) => (Math.atan2(shoulder.x - hip.x, hip.y - shoulder.y) * 180) / Math.PI;

/** How far the hip is below the line from shoulder to ankle, in percent of its length. */
function sag(shoulder, hip, ankle) {
  const x = ankle.x - shoulder.x, y = ankle.y - shoulder.y, length = Math.hypot(x, y);
  if (ankle.visibility < 0.5 || Math.abs(x) < 0.5 * length) return 0; // not lying: there is no below
  return (100 * ((hip.y - shoulder.y) * Math.abs(x) - (hip.x - shoulder.x) * y * Math.sign(x))) / length ** 2;
}

/** How far the thigh is above level in degrees, negative when the hip is below the knee. */
const above = (hip, knee) => (Math.atan2(knee.y - hip.y, Math.abs(knee.x - hip.x)) * 180) / Math.PI;

/** The body as this app sees it. `points` are the 33 points of MediaPipe in pixels, `side` is 0 (left) or 1 (right). */
export function posture(points, side) {
  const at = (n) => points[n + side], shoulder = at(SHOULDER), hip = at(HIP);
  return {
    bend: 180 - angle(shoulder, at(ELBOW), at(WRIST)),
    lean: (Math.atan2(Math.abs(shoulder.x - hip.x), hip.y - shoulder.y) * 180) / Math.PI,
    knee: 180 - angle(hip, at(KNEE), at(ANKLE)),
    thigh: above(hip, at(KNEE)),
    handsUp: at(WRIST).y < shoulder.y,
    tilt: tilt(hip, shoulder),
    arm: angle(at(ELBOW), shoulder, hip),
    low: (100 * ((at(WRIST).y + at(PINKY).y + at(INDEX).y) / 3 - shoulder.y)) / Math.hypot(shoulder.x - hip.x, shoulder.y - hip.y),
    hand: -(at(WRIST).y + at(PINKY).y + at(INDEX).y) / 3,
    torso: Math.hypot(shoulder.x - hip.x, shoulder.y - hip.y),
    sag: sag(shoulder, hip, at(ANKLE)),
    // Both sides together: pulling with one arm turns the shoulders, which is not swinging.
    tiltBoth: tilt(between(points[HIP], points[HIP + 1]), between(points[SHOULDER], points[SHOULDER + 1])),
  };
}

/** The joints that have to be seen for this exercise, as those of the left side. */
export const needed = (rules) => rules.needs ?? ARMS;

export class Counter {
  constructor(exercise) {
    this.exercise = exercise;
    this.rules = EXERCISES[exercise];
    this.reps = [];
    this.lookingAt = 0; // above 0: the right side is seen better
    this.raw = [];
    this.path = []; // [time, value] since the last rep ended
    // [time, tilt of the torso, upper arm against the torso, sag of the hips, height of the hand, length of the torso, thigh above level,
    // whether `stays` is true] of the last few seconds
    this.tilts = [];
    this.value = null;
    this.lowered = 0; // seconds, of the latest lowering
    this.lowering = null; // the lowering that is going on now, see watch
    this.going = "home";
    this.last = { ready: -1, over: -1 }; // when the body was last in these positions
  }

  get side() {
    return this.lookingAt > 0 ? 1 : 0;
  }

  /** One picture. Returns the rep that was just completed, or null. `t` in seconds, `points` null if nobody was seen. */
  see(t, points) {
    this.lowering = null;
    if (!points) return null;
    const seen = (side) => needed(this.rules).reduce((sum, n) => sum + points[n + side].visibility, 0) / 4;
    if (this.going === "home") this.lookingAt = 0.95 * this.lookingAt + 0.05 * (seen(1) - seen(0)); // never switch halfway a rep
    const body = posture(points, this.side), now = body[this.rules.follows ?? "bend"];
    this.body = body;
    if (Number.isNaN(now)) return null;
    this.raw = [...this.raw.slice(-2), now];
    const clean = middle(this.raw); // one wrong picture does not count
    this.tilts.push([t, this.exercise === "row" ? Math.abs(body.tiltBoth) : body.tilt, body.arm, body.sag, body.hand, body.torso, body.thigh, this.rules.stays?.(body)]);
    const passed = t - (this.t ?? t);
    this.t = t;
    this.value = this.value === null || passed > 1 ? clean : this.value + (clean - this.value) * (1 - Math.exp(-passed / SMOOTH));
    const rep = this.follow(t, this.value, body);
    this.lowering = this.watch(t, this.value);
    return rep;
  }

  /** When the weight began to go down and for how many seconds it really has by now, or null when it is not going down. */
  watch(t, v) {
    const back = this.rules.lowers === "back";
    if (!(back ? ["out", "back"] : ["home", "out"]).includes(this.going)) return (this.down = null);
    const from = back ? this.far : this.home, gone = Math.abs(v - from.v);
    const size = this.reps.length ? middle(this.reps.map((r) => r.size)) : back ? this.far.v - this.home.v : 1.5 * this.rules.least;
    if (this.down?.from !== from.t) this.down = { from: from.t, best: 0, over: false }; // it went further the other way after all
    const down = this.down;
    if (gone > down.best + FURTHER * size && !down.over) Object.assign(down, { best: gone, at: t });
    if (gone < SURE * size || (!back && !this.home.ready)) return null;
    if (down.began === undefined) {
      const edge = this.path.filter(([at, value]) => at >= from.t && Math.abs(value - from.v) <= EDGE * size);
      down.began = this.rules.settles ? this.leaves(from, size) : edge.at(-1)?.[0] ?? from.t;
    }
    this.lowered = down.at - down.began;
    if (t - down.at > REST) down.over = true;
    return t - down.at > PAUSE ? null : { began: down.began, seconds: this.lowered };
  }

  /** How far a movement must go before it counts as one. Known better after a few reps. */
  get enough() {
    const usual = this.reps.length > 1 ? middle(this.reps.map((r) => r.size)) : 0;
    return Math.max(this.rules.least, 0.55 * usual);
  }

  /** Whether the body was in this position a moment ago. Asking only for this picture would let one bad one cost a rep. */
  lately(position, t) {
    return t - this.last[position] < MOMENT;
  }

  follow(t, v, body) {
    for (const position of ["ready", "over"]) if (this.rules[position](body)) this.last[position] = t;
    this.path.push([t, v]);
    const turn = 0.5 * this.enough;
    if (this.going === "home") {
      if (!this.home || v <= this.home.v) {
        this.home = { t, v, ready: this.lately("ready", t), over: this.lately("over", t) };
        this.path = this.path.filter(([at]) => at > t - 3);
      } else if (v - this.home.v > turn) {
        this.going = "out";
        this.far = { t, v };
      }
      return null;
    }
    if (this.going === "out") {
      if (v >= this.far.v) this.far = { t, v };
      else if (this.far.v - v > turn) {
        this.going = "back";
        this.deepest = { t, v };
        this.end = { t, v, ready: this.lately("ready", t), over: this.lately("over", t) };
      }
      return null;
    }
    if (v <= this.end.v) this.end = { t, v, ready: this.lately("ready", t), over: this.lately("over", t) };
    const size = this.far.v - this.home.v, back = this.far.v - this.end.v;
    if (v < this.deepest.v - CREEP * size) this.deepest = { t, v }; // still really moving, not resting with a slightly bent arm
    const arrived = back > 0.8 * size && t - this.deepest.t > STILL;
    if (!arrived && v - this.end.v <= turn) return null;
    return this.finish(t, size, back);
  }

  finish(t, size, back) {
    const { home, far, end } = this, [began, turned] = this.span(home, far), [left, ended] = this.span(far, end);
    const lowering = this.rules.lowers === "out" ? turned - began : ended - left;
    const rep = { began, ended, said: t, size, lowering, rest: ended - began - lowering };
    // Putting the weight down looks like a rep with a long break in it. The lowering itself may take as long as it likes.
    const usual = this.reps.length > 2 ? middle(this.reps.map((r) => r.rest)) : 3;
    const real = home.ready && end.over && size >= this.enough && back > 0.6 * size && rep.rest < 2.5 * usual && this.stayed(rep);
    this.going = "home";
    this.home = end;
    rep.lowering = Math.max(lowering, this.lowered); // both run a little short, and what was counted aloud has to hold
    this.lowered = 0;
    this.path = this.path.filter(([at]) => at >= end.t);
    if (!real) return null;
    rep.far = far.v;
    rep.end = end.v;
    rep.missing = this.missing(rep);
    rep.swing = this.moved(rep, 1, this.exercise === "row"); // in a row only coming up counts
    rep.elbow = this.moved(rep, 2);
    rep.hips = this.rules.hips ? Math.max(0, ...this.calm(rep, 3)) : 0;
    rep.hold = this.rules.hold ? this.held(rep) : 0;
    rep.thigh = this.rules.depth ? Math.max(0, Math.min(...this.calm(rep, 6))) : 0;
    this.tilts = this.tilts.filter(([at]) => at > ended - 1);
    rep.swung = rep.swing > this.rules.swing;
    rep.drifted = rep.elbow > this.rules.elbow;
    rep.sagged = rep.hips > this.rules.hips;
    rep.shallow = rep.thigh > this.rules.depth;
    rep.rushed = rep.hold < this.rules.hold;
    this.reps.push(rep);
    return rep;
  }

  /** Column `which` of `tilts` during the rep, without single wrong pictures. */
  calm({ began, ended }, which) {
    const during = this.tilts.filter(([t]) => t >= began && t <= ended).map((row) => row[which]);
    return during.slice(4).map((_, n) => middle(during.slice(n, n + 5)));
  }

  /** Whether the body stayed in position, and as far from the phone as before. A few wrong pictures do not count. */
  stayed(rep) {
    if (!this.rules.stays) return true;
    if (rep.ended - rep.began < QUICK) return false;
    const during = this.tilts.filter(([t]) => t >= rep.began && t <= rep.ended);
    rep.torso = middle(during.map((row) => row[5]));
    if (this.reps.length > 2 && rep.torso < NEAR * middle(this.reps.map((r) => r.torso))) return false;
    return during.filter((row) => row[7]).length >= STAY * during.length;
  }

  /** Seconds the hand stayed at its highest point. */
  held({ began, ended }) {
    const rows = this.tilts.filter(([t]) => t > began - 0.2 && t < ended + 0.2);
    const height = rows.map(([t]) => {
      const near = rows.filter(([at]) => Math.abs(at - t) <= STEADY).map((row) => row[4]).sort((a, b) => a - b);
      const calm = near.length > 4 ? near.slice(1, -1) : near;
      return calm.reduce((a, b) => a + b, 0) / calm.length;
    });
    const top = height.indexOf(Math.max(...height)), least = height[top] - TOP * middle(rows.map((row) => row[5]));
    let first = top, last = top;
    while (first > 0 && height[first - 1] > least) first--;
    while (last < rows.length - 1 && height[last + 1] > least) last++;
    return rows[last][0] - rows[first][0];
  }

  /** How far column `which` of `tilts` moved from where it was when the rep began, in degrees. */
  moved({ began, ended }, which, onlyLess = false) {
    const start = middle(this.tilts.filter(([t]) => Math.abs(t - began) < 0.1).map((row) => row[which]));
    return Math.max(0, ...this.calm({ began, ended }, which).map((v) => (onlyLess ? start - v : Math.abs(v - start))));
  }

  /** Where this rep fell clearly short of the first ones: "up", "down" or "". */
  missing({ far, end }) {
    if (this.reps.length < FIRST) return "";
    const first = this.reps.slice(0, FIRST), usual = (key) => middle(first.map((r) => r[key]));
    const allowed = (this.rules.short ?? SHORT) * (usual("far") - usual("end")), [away, home] = this.rules.lowers === "back" ? ["up", "down"] : ["down", "up"];
    return usual("far") - far > allowed ? away : end - usual("end") > allowed ? home : "";
  }

  /** When the movement from one turning point to the next began and ended, without the creeping at both ends. */
  span(from, to) {
    const step = EDGE * (to.v - from.v), up = Math.sign(step) || 1;
    let first = from.t, last = to.t, arrived = false;
    for (const [t, v] of this.path) {
      if (t < from.t || t > to.t || arrived) continue;
      if ((v - from.v - step) * up <= 0) first = t;
      if ((to.v - step - v) * up <= 0) { last = t; arrived = true; }
    }
    if (this.rules.settles && from === this.home) first = this.leaves(from, to.v - from.v);
    return [first, last];
  }

  /** When the body left its resting position: the last moment it had not got further for a while. */
  leaves(from, size) {
    const path = this.path.filter(([t]) => t >= from.t);
    let first = from.t, old = 0; // `old`: the first one that still counts as a moment ago
    for (let n = 0; n < path.length && path[n][1] - from.v <= 0.3 * size; n++) {
      const [t, v] = path[n];
      while (path[old][0] < t - SETTLED) old++;
      if (v - Math.min(...path.slice(old, n + 1).map(([, value]) => value)) <= DRIFT * size) first = t;
    }
    return first;
  }
}
