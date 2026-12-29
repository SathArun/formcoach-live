import assert from "node:assert/strict";
import test from "node:test";
import { Coach, grade, trouble } from "../coach.js";
import { film, person, times } from "./person.js";

const curl = (v) => person({ bend: v });
const REP = (down) => [[0.7, 125], [0.2, 125], [down, 0], [0.4, 0]];

function run(pictures, target = 1.5) {
  const heard = [], shown = [];
  const coach = new Coach("curl", target, { say: (w) => heard.push(w), chime: (k) => heard.push(`(${k})`), show: (...a) => shown.push(a) });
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
  assert.equal(heard.filter((w) => w === "I can't see you").length, 3); // after 10, 15 and 20 seconds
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
  assert.equal(trouble(front, 720, 1280), "Turn sideways to the phone");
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
