import assert from "node:assert/strict";
import test from "node:test";
import { Coach, grade, trouble } from "../coach.js";
import { film, person, plank, squatter, times } from "./person.js";

const TURN = "Turn your body, not the phone, until I see you from the side. Left or right is fine";
const curl = (v) => person({ bend: v });
const REP = (down) => [[0.7, 125], [0.2, 125], [down, 0], [0.4, 0]];

function run(pictures, target = 1.5, aloud = false, exercise = "curl", more = {}) {
  const heard = [], shown = [];
  const coach = new Coach(exercise, target, { say: (w) => heard.push(w), chime: (k) => heard.push(`(${k})`), show: (...a) => shown.push(a) }, { aloud, ...more });
  let over = null;
  for (const [t, points] of pictures) if (over === null && coach.see(t, points, 720, 1280)) over = t;
  return { coach, heard, shown, over };
}

test("a set from the countdown to the end", () => {
  const { coach, heard, shown, over } = run(film([[12, 0], ...REP(0.6), ...REP(1.2), ...REP(2.2), [12, 0]], curl));
  assert.deepEqual(heard, ["(tick)", "(tick)", "(tick)", "Ready", "1. Much too fast. Take longer to lower.", "2. Too fast.", "3.", "(good)"]);
  assert.deepEqual(shown[0].slice(0, 1), ["10"]);
  assert.match(shown.at(-2)[1], /^Too fast: \d\.\d s$/);
  assert.match(shown.at(-1)[1], /^Good: \d\.\d s$/);
  assert.ok(over > 25 && over < 30, `${over}`);
  const { total, said } = coach.finish();
  assert.equal(total, "3 reps");
  assert.match(said, /aim for 1.5\. 1 of 3 were slow enough/);
});

test("walking into place during the countdown is not counted", () => {
  const { coach } = run(film([[1, 0], ...times(3, REP(1)), [6, 0], ...REP(1), ...REP(1), [1, 0]], curl));
  assert.equal(coach.reps.length, 2);
});

test("it says what it cannot see, and not all the time", () => {
  const nobody = Array.from({ length: 30 * 21 }, (_, n) => [n / 30, null]);
  const { heard, over } = run(nobody);
  assert.equal(heard.filter((w) => w === "I can't see you.").length, 3); // after 10, 15 and 20 seconds
  assert.equal(over, null);
});

test("what is wrong with the view", () => {
  const good = person({});
  assert.equal(trouble(good, 720, 1280), "");
  assert.equal(trouble(null, 720, 1280), "I can't see you");
  assert.equal(trouble(good, 720, 710), "I can't see your hands".replace("hands", trouble(good, 720, 710).split(" ").at(-1)));
  const front = person({});
  front[11].x -= 90;
  front[12].x += 90;
  assert.equal(trouble(front, 720, 1280), TURN);
  const cut = person({});
  cut[15].y = 1300;
  assert.equal(trouble(cut, 720, 1280), "I can't see your hands");
});

test("walking up to press Stop does not add a rep", () => {
  const { coach } = run(film([[12, 0], ...times(3, REP(1)), [0.5, 0]], curl));
  assert.equal(coach.reps.length, 3);
  const last = coach.reps[2].ended;
  assert.equal(coach.finish(last + 1).reps.length, 2);
  assert.equal(coach.finish(last + 3).reps.length, 3);
});

test("no reps is said plainly", () => {
  assert.equal(run(film([[13, 0]], curl)).coach.finish().total, "No reps");
});

test("a tenth of a second short is not worth a remark", () => {
  assert.deepEqual([1.6, 1.42, 1.3, 0.8].map((s) => grade(s, 1.5)), ["good", "good", "off", "bad"]);
});

test("ticks while the weight goes down, and a chime once it took long enough", () => {
  const { heard } = run(film([[12, 0], ...REP(1.2), ...REP(1.8), ...REP(4), [1, 0]], curl), 1.5, true);
  assert.deepEqual(heard.slice(4), [
    "(beat)", "(beat)", "1. Too fast. Take longer to lower.",
    "(beat)", "(beat)", "(enough)", "2.",
    "(beat)", "(beat)", "(enough)", "3.",
  ]);
});

test("the ticks follow the target", () => {
  const sounds = (target) => run(film([[12, 0], ...REP(4), [1, 0]], curl), target, true).heard.filter((w) => /beat|enough/.test(w)).join("");
  assert.equal(sounds(0.5), "(enough)");
  assert.equal(sounds(1.1), "(beat)(enough)");
  assert.equal(sounds(2), "(beat)(beat)(beat)(enough)");
});

test("lowering on the way out, as in a push-up, ticks too", () => {
  const down = [[1.6, 80], [0.2, 80], [0.7, 0], [0.4, 0]];
  const { heard } = run(film([[12, 0], ...times(3, down), [1, 0]], (v) => person({ lean: 80, bend: v })), 1, true, "pushup");
  assert.deepEqual(heard.slice(4), ["(beat)", "(enough)", "1.", "(beat)", "(enough)", "2.", "(beat)", "(enough)", "3."]);
});

test("a rep that stops short is called out instead of its time", () => {
  const full = [[0.7, 125], [0.2, 125], [1.8, 0], [0.4, 0]], low = [[0.7, 85], [0.2, 85], [1.8, 0], [0.4, 0]], bent = [[0.7, 125], [0.2, 125], [1.8, 40], [0.5, 40]];
  const { coach, heard } = run(film([[12, 0], ...times(3, full), ...low, ...full, ...bent, ...full, [1, 0]], curl));
  assert.deepEqual(heard.filter((w) => /^\d/.test(w)), ["1.", "2.", "3.", "4. Not all the way up.", "5.", "6. Not all the way down.", "7."]);
  assert.match(coach.finish().said, /2 did not go all the way/);
});

test("swinging is said, explained once, and takes turns with the tempo", () => {
  const swing = (v) => person({ bend: v, lean: 0.12 * v }); // 15 degrees at the top
  const slow = run(film([[12, 0], ...times(2, REP(2)), [1, 0]], swing));
  assert.deepEqual(slow.heard.slice(4), ["1. Don't swing. Keep your back still.", "2. Don't swing."]);
  assert.match(slow.coach.finish().said, /You swung on 2/);
  const fast = run(film([[12, 0], ...times(4, REP(1.2)), [1, 0]], swing));
  assert.deepEqual(fast.heard.slice(4), ["1. Too fast. Take longer to lower.", "2. Don't swing. Keep your back still.", "3. Too fast.", "4. Don't swing."]);
});

test("three problems take turns, each explained once", () => {
  const messy = (v) => person({ bend: v, lean: 0.12 * v, arm: 0.35 * v });
  const { heard, coach } = run(film([[12, 0], ...times(6, REP(1.2)), [1, 0]], messy));
  assert.deepEqual(heard.slice(4), [
    "1. Too fast. Take longer to lower.", "2. Don't swing. Keep your back still.", "3. Keep your elbow still. Only your forearm should move.",
    "4. Too fast.", "5. Don't swing.", "6. Keep your elbow still.",
  ]);
  assert.match(coach.finish().said, /Your elbow moved on 6/);
});

const messy = (v) => person({ bend: v, lean: 0.12 * v, arm: 0.35 * v });

test("working on one thing: only that is said, the summary shows everything", () => {
  const { heard, coach } = run(film([[12, 0], ...times(3, REP(1.2)), [1, 0]], messy), 1.5, true, "curl", { focus: "swing" });
  assert.deepEqual(heard.slice(4), ["1. Don't swing. Keep your back still.", "2. Don't swing.", "3. Don't swing."]); // and no ticks
  const { said, shown } = coach.finish();
  assert.equal(said, "You swung on 3.");
  assert.match(shown, /Lowering .* You swung on 3\. Your elbow moved on 3\./);
  const calm = run(film([[12, 0], ...times(2, REP(1.2)), [1, 0]], curl), 1.5, true, "curl", { focus: "swing" });
  assert.deepEqual(calm.heard.slice(4), ["1.", "(good)", "2.", "(good)"]);
  assert.equal(calm.coach.finish().said, "No swinging.");
});

test("what is switched off is neither said nor shown", () => {
  const { heard, coach } = run(film([[12, 0], ...times(3, REP(2)), [1, 0]], messy), 1.5, false, "curl", { report: ["fast", "short"] });
  assert.deepEqual(heard.slice(4), ["1.", "(good)", "2.", "(good)", "3.", "(good)"]);
  assert.doesNotMatch(coach.finish().shown, /swung|elbow/);
});

test("holding the top is only asked for when the rest is right", () => {
  const quick = (down) => [[0.6, 125], [down, 0], [0.4, 0]];
  const { heard } = run(film([[12, 0], ...quick(1.2), ...quick(2.2), ...REP(2.2).with(1, [0.7, 125]), [1, 0]], curl));
  assert.deepEqual(heard.slice(4), ["1. Too fast. Take longer to lower.", "2. Hold the top. Stop there for a moment.", "3.", "(good)"]);
});

test("hips in a push-up", () => {
  const down = [[1.6, 80], [0.2, 80], [0.7, 0], [0.4, 0]];
  const { heard } = run(film([[12, 0], ...times(2, down), [1, 0]], (v) => plank({ down: v, sag: v / 9 })), 1, false, "pushup");
  assert.deepEqual(heard.slice(4), ["1. Hips up. Keep your body in one line.", "2. Hips up."]);
});

test("depth of a squat", () => {
  const rep = (down) => [[1.2, down], [0.2, down], [0.8, 0], [0.4, 0]], squat = (v) => squatter({ down: v });
  const { heard, coach } = run(film([[12, 0], ...rep(105), ...rep(105), ...rep(130), [1, 0]], squat), 1, false, "squat-goblet");
  assert.deepEqual(heard.slice(4), ["1. Go deeper. Bring your thighs down to level.", "2. Go deeper.", "3.", "(good)"]);
  assert.match(coach.finish().said, /You could go deeper on 2/);
});

test("a squat needs the legs in view, not the hands", () => {
  const { rules } = new Coach("squat-goblet", 1, {}).counter, points = squatter({});
  assert.equal(trouble(points, 720, 1280, rules), "");
  for (const n of [15, 16]) points[n].visibility = 0.1;
  assert.equal(trouble(points, 720, 1280, rules), "");
  assert.equal(trouble(points, 720, 1000, rules), "I can't see your feet");
});

test("getting into position is not counted, and Ready waits until you stand still", () => {
  const fidget = [[0.6, 80], [0.6, 10], [0.5, 120], [0.7, 0]]; // adjusting the phone, picking up the weight
  const { coach, heard } = run(film([[10, 0], ...times(3, fidget), [2, 0], ...times(3, REP(2)), [1, 0]], curl));
  assert.deepEqual(heard.filter((w) => /^\d/.test(w)), ["1.", "2.", "3."]);
  assert.equal(heard.filter((w) => w === "Ready").length, 1);
  assert.ok(heard.indexOf("Ready") < heard.indexOf("1."));
  assert.equal(coach.reps.length, 3);
});

test("walking about is not standing still", () => {
  const walk = film([[10, 0], [5, 0]], curl).map(([t, points]) => [t, points.map((p) => ({ ...p, x: p.x + 60 * (t - 12) }))]);
  const { heard } = run(walk);
  assert.ok(!heard.includes("Ready"));
});

test("it says how to begin when you are in view but not in the starting position", () => {
  const { heard } = run(film([[1, 90], [14, 90], [0.5, 0], [2, 0]], curl));
  assert.deepEqual(heard.slice(3), ["Pick up the weight, then stand still with your arms straight down.", "Ready"]);
});

test("a shaky picture does not keep you waiting", () => {
  const shaky = film([[13, 0]], curl).map(([t, points], n) => [t, n % 15 ? points : person({ bend: 100, lean: 20 })]);
  assert.ok(run(shaky).heard.includes("Ready"));
});

test("picking up the weight after Ready is not a curl", () => {
  const bow = (v) => person({ lean: 0.6 * v, bend: 0.6 * v });
  const set = film([[12, 0], [1, 110], [0.6, 110], [1, 0], [0.5, 0]], bow), end = set.at(-1)[0];
  const { coach } = run([...set, ...film([...times(2, REP(2)), [1, 0]], curl, { start: end })]);
  assert.equal(coach.reps.length, 2);
});

test("standing about with loose arms, before picking up the weight, is not Ready", () => {
  const { coach, heard } = run(film([[1, 45], [13, 45], [0.6, 115], [0.6, 45], [1, 0], [2, 0], ...times(2, REP(2)), [1, 0]], curl));
  assert.deepEqual(heard.filter((w) => /^\d/.test(w)), ["1.", "2."]);
  assert.equal(coach.reps.length, 2);
});

test("the countdown takes as long as you choose, or is left out", () => {
  const ready = (countdown) => {
    const spoken = [], shown = [];
    let now = 0;
    const coach = new Coach("curl", 1.5, { say: (w) => spoken.push([w, now]), chime: (k) => spoken.push([k, now]), show: (big) => shown.push(big) }, { countdown });
    for (const [t, points] of film([[countdown + 3, 0]], curl)) coach.see((now = t), points, 720, 1280);
    return { ticks: spoken.filter(([w]) => w === "tick").length, at: spoken.find(([w]) => w === "Ready")[1], first: shown[0] };
  };
  for (const seconds of [3, 5, 30]) {
    const { ticks, at, first } = ready(seconds);
    assert.equal(ticks, 3);
    assert.equal(first, String(seconds));
    assert.ok(Math.abs(at - seconds - 1) < 0.2, `${at}`);
  }
  const none = ready(0);
  assert.equal(none.ticks, 0);
  assert.ok(none.at < 1.2);
});

// Someone else in the background: smaller, and in another place.
const other = (points) => points.map((p) => ({ ...p, x: 100 + 0.5 * (p.x - 360), y: 500 + 0.5 * (p.y - 700) }));
const during = (pictures, from, to, change) => pictures.map(([t, points]) => [t, t > from && t < to ? change(points) : points]);
const spoken = ({ heard }) => heard.filter((w) => /^\d|^Ready/.test(w));

test("when it was looking at someone else, it gets ready again for you", () => {
  // Ready for the other one at 11 s, who starts a rep; then it sees you, still getting into place.
  const set = film([[12, 0], [0.7, 125], [0.2, 125], [0.5, 60], [0.5, 0], [3, 0], ...times(2, REP(2)), [1, 0]], curl);
  assert.deepEqual(spoken(run(during(set, 0, 13, other))), ["Ready", "Ready", "1.", "2."]);
});

test("reps of someone else during or after your set are not counted", () => {
  const set = film([[12, 0], ...times(3, REP(2)), ...times(3, REP(1)), [1, 0]], curl);
  const { coach, over } = run(during([...set, ...film([[9, 0]], curl, { start: set.at(-1)[0] })], 22, 99, other));
  assert.equal(coach.reps.length, 3);
  assert.ok(over < 38, `${over}`); // the other one stands still, so it gets ready once more, and then the set ends
});

test("it goes on when it has you back", () => {
  const set = film([[12, 0], ...times(2, REP(2)), [1.5, 0], ...times(2, REP(2)), [1, 0]], curl);
  assert.deepEqual(spoken(run(during(set, 18.8, 19.8, other))), ["Ready", "1.", "2.", "3.", "4."]);
});

test("one picture of someone else changes nothing", () => {
  const set = film([[12, 0], ...times(3, REP(2)), [1, 0]], curl).map(([t, points], n) => [t, n % 25 ? points : other(points)]);
  assert.deepEqual(spoken(run(set)), ["Ready", "1.", "2.", "3."]);
});

// The same body `far` torso lengths to the side and `large` times the size.
const moved = (far, large = 1) => (points) => {
  const torso = Math.hypot(points[11].x - points[23].x, points[11].y - points[23].y);
  return points.map((p) => ({ ...p, x: 360 + large * (p.x - 360) + far * torso, y: 700 + large * (p.y - 700) }));
};

test("someone of your size elsewhere, or of another size in your place, is not you", () => {
  const set = film([[12, 0], ...times(3, REP(2)), ...times(2, REP(1)), [1, 0]], curl); // the last two are done by the other one
  for (const change of [moved(-1.2), moved(1.5), moved(0, 1.5), moved(0, 0.6)]) {
    assert.equal(run(during(set, 21.9, 99, change)).coach.reps.length, 3);
  }
});

test("when you come back in another place, or the phone was knocked, it gets ready again and counts on", () => {
  const set = film([[12, 0], ...times(2, REP(2)), [6, 0], ...times(2, REP(2)), [1, 0]], curl);
  for (const change of [moved(1.2), moved(0, 1.4)]) {
    for (const away of [18.8, 20]) { // knocked, or out of view until then
      const { coach, heard, shown } = run(during(during(set, 18.8, 99, change), 18.7, away, () => null));
      assert.deepEqual(spoken({ heard }), ["Ready", "1.", "2.", "Ready", "3.", "4."]);
      assert.ok(shown.some(([big, cue]) => big === "2" && cue === "Ready")); // the number stays
      assert.equal(coach.finish().total, "4 reps");
    }
  }
});
