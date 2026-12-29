import assert from "node:assert/strict";
import test from "node:test";
import { Counter, EXERCISES } from "../counter.js";
import { film, person, plank, presser, squatter, times } from "./person.js";

const POSES = {
  curl: (v) => person({ bend: v }),
  row: (v) => person({ lean: 70, bend: v }),
  rdl: (v) => person({ lean: v }),
  triceps: (v) => person({ bend: v, arm: 175 }),
  pushup: (v) => person({ lean: 80, bend: v }),
  "squat-goblet": (v) => squatter({ down: v }),
  "press-incline": presser,
};
const FAR = { curl: 125, row: 85, rdl: 65, triceps: 95, pushup: 80, "squat-goblet": 120, "press-incline": 100 };

function count(exercise, pictures) {
  const counter = new Counter(exercise), said = [];
  for (const [t, points] of pictures) if (counter.see(t, points)) said.push(t);
  return { reps: counter.reps, said };
}

/** `lowering` seconds down and 0.7 s up, in the order of the exercise. */
function reps(exercise, n, lowering, rest = 0.4) {
  const back = EXERCISES[exercise].lowers === "back";
  return times(n, [[back ? 0.7 : lowering, FAR[exercise]], [0.2, FAR[exercise]], [back ? lowering : 0.7, 0], [rest, 0]]);
}

for (const exercise of Object.keys(EXERCISES)) {
  for (const fps of [30, 15]) {
    test(`${exercise} at ${fps} pictures a second: every rep, and slow and fast lowering told apart`, () => {
      const fast = count(exercise, film([[1, 0], ...reps(exercise, 8, 0.8), [0.5, 0]], POSES[exercise], { fps }));
      const slow = count(exercise, film([[1, 0], ...reps(exercise, 8, 2), [0.5, 0]], POSES[exercise], { fps }));
      assert.equal(fast.reps.length, 8);
      assert.equal(slow.reps.length, 8);
      for (const rep of fast.reps) assert.ok(rep.lowering > 0.5 && rep.lowering < 0.95, `${rep.lowering}`);
      for (const rep of slow.reps) assert.ok(rep.lowering > 1.4 && rep.lowering < 2.1, `${rep.lowering}`);
    });
  }
}

test("a rep is told soon after it ends, also the last one", () => {
  const { reps: found, said } = count("curl", film([[1, 0], ...reps("curl", 3, 1), [2, 0]], POSES.curl));
  assert.equal(found.length, 3);
  found.forEach((rep, n) => assert.ok(said[n] - rep.ended < 0.8, `${said[n] - rep.ended}`));
});

test("reps without any stop in between are counted too", () => {
  assert.equal(count("pushup", film([[1, 0], ...times(6, [[0.6, 80], [0.5, 0]]), [1, 0]], POSES.pushup)).reps.length, 6);
});

test("single wrong pictures change nothing", () => {
  const pictures = film([[1, 0], ...reps("triceps", 8, 0.8), [0.5, 0]], POSES.triceps);
  for (let i = 7; i < pictures.length; i += 23) pictures[i][1] = person({ bend: 150, arm: 20 });
  assert.equal(count("triceps", pictures).reps.length, 8);
});

test("nobody in view for a moment between reps is not a rep", () => {
  const pictures = film([[1, 0], ...reps("curl", 3, 1), [0.5, 0]], POSES.curl).map(([t, p]) => [t, t > 3.5 && t < 3.7 ? null : p]);
  assert.equal(count("curl", pictures).reps.length, 3);
});

test("small movements and the wrong position are not reps", () => {
  assert.equal(count("curl", film([[1, 0], ...times(6, [[0.5, 30], [0.5, 0]])], POSES.curl)).reps.length, 0);
  assert.equal(count("pushup", film([[1, 0], ...reps("pushup", 4, 1)], POSES.curl)).reps.length, 0); // standing up
  assert.equal(count("row", film([[1, 0], ...reps("row", 4, 1)], POSES.curl)).reps.length, 0);
});

test("putting the weight down after a deadlift is not a rep", () => {
  assert.equal(count("rdl", film([[1, 0], ...reps("rdl", 6, 1), [1, 60], [4, 60], [1.5, 0], [1, 0]], POSES.rdl)).reps.length, 6);
});

test("lowering much slower than before still counts: that is what is asked for", () => {
  for (const exercise of Object.keys(EXERCISES)) {
    const parts = [[1, 0], ...reps(exercise, 5, 0.7), ...reps(exercise, 3, 4), [1, 0]];
    assert.equal(count(exercise, film(parts, POSES[exercise])).reps.length, 8, exercise);
  }
});

test("resting with a slightly bent arm is not slow lowering", () => {
  const rest = [[0.7, 110], [0.7, 12], [1.5, 6], [0.3, 0]];
  const { reps: found } = count("row", film([[1, 0], ...reps("row", 3, 0.7), ...rest, ...reps("row", 2, 0.7), [0.5, 0]], POSES.row));
  assert.equal(found.length, 6);
  assert.ok(found[3].lowering < 1, `${found[3].lowering}`);
});

test("up and down are not mixed up: the short end is named for every exercise", () => {
  const ends = { curl: "up", row: "up", rdl: "down", triceps: "down", pushup: "down", "squat-goblet": "down", "press-incline": "down" };
  for (const [exercise, end] of Object.entries(ends)) {
    const short = reps(exercise, 1, 1).map(([s, v]) => [s, 0.68 * v]);
    const { reps: found } = count(exercise, film([[1, 0], ...reps(exercise, 4, 1), ...short, ...reps(exercise, 1, 1), [1, 0]], POSES[exercise]));
    assert.deepEqual(found.map((rep) => rep.missing), ["", "", "", "", end, ""], exercise);
  }
});

test("the lowering is noticed at once, runs on while it lasts, and is given once", () => {
  for (const exercise of Object.keys(EXERCISES)) {
    for (const fps of [30, 15]) {
      const counter = new Counter(exercise), seen = new Map();
      for (const [t, points] of film([[1, 0], ...reps(exercise, 4, 3), [1, 0]], POSES[exercise], { fps })) {
        counter.see(t, points);
        if (counter.lowering) seen.set(counter.lowering.began, counter.lowering.seconds);
      }
      assert.equal(seen.size, 4, exercise);
      for (const seconds of seen.values()) assert.ok(seconds > 2 && seconds < 3.1, `${exercise} ${seconds}`);
    }
  }
});

test("swing: seen where it matters, and only when it is there", () => {
  const moving = {
    curl: (v) => person({ bend: v, lean: -0.1 * v }),
    row: (v) => person({ bend: v, lean: 70 - 0.25 * v }),
    triceps: (v) => person({ bend: v, arm: 175, lean: 0.13 * v }),
  };
  for (const exercise of Object.keys(EXERCISES)) {
    const parts = [[1, 0], ...reps(exercise, 4, 1), [0.5, 0]];
    assert.ok(count(exercise, film(parts, POSES[exercise])).reps.every((rep) => !rep.swung), exercise);
    if (moving[exercise]) assert.ok(count(exercise, film(parts, moving[exercise])).reps.every((rep) => rep.swung), exercise);
  }
});

test("one wrong picture is not a swing", () => {
  const pictures = film([[1, 0], ...reps("curl", 4, 1), [0.5, 0]], POSES.curl);
  for (let i = 40; i < pictures.length; i += 31) pictures[i][1] = person({ lean: 40 });
  assert.ok(count("curl", pictures).reps.every((rep) => !rep.swung));
});

test("the elbow: only on curls, and leaning back alone is not a moving elbow", () => {
  const parts = [[1, 0], ...reps("curl", 4, 1), [0.5, 0]];
  assert.ok(count("curl", film(parts, (v) => person({ bend: v, arm: 0.3 * v }))).reps.every((rep) => rep.drifted && !rep.swung));
  assert.ok(count("curl", film(parts, POSES.curl)).reps.every((rep) => !rep.drifted));
  // The whole body tips by 25 degrees, arm included.
  assert.ok(count("curl", film(parts, (v) => person({ bend: v, lean: -0.2 * v, arm: 0.2 * v }))).reps.every((rep) => !rep.drifted && rep.swung));
  assert.ok(count("row", film([[1, 0], ...reps("row", 4, 1), [0.5, 0]], (v) => person({ lean: 70, bend: v, arm: -0.7 * v }))).reps.every((rep) => !rep.drifted));
});

test("the hold at the top is timed", () => {
  const set = (hold) => count("curl", film([[1, 0], ...times(4, [[0.7, 125], [hold, 125], [1.5, 0], [0.4, 0]]), [0.5, 0]], POSES.curl)).reps;
  assert.ok(set(0).every((rep) => rep.rushed), JSON.stringify(set(0).map((rep) => rep.hold)));
  assert.ok(set(0.6).every((rep) => !rep.rushed && rep.hold > 0.5 && rep.hold < 1.1), JSON.stringify(set(0.6).map((rep) => rep.hold)));
});

test("sagging hips are seen in a push-up, hips that are too high are not called sagging", () => {
  const set = (sag) => count("pushup", film([[1, 0], ...reps("pushup", 4, 1), [0.5, 0]], (v) => plank({ down: v, sag: (sag * v) / 80 }))).reps;
  assert.deepEqual(set(0).map((rep) => rep.sagged), [false, false, false, false]);
  assert.deepEqual(set(9).map((rep) => rep.sagged), [true, true, true, true]);
  assert.deepEqual(set(-9).map((rep) => rep.sagged), [false, false, false, false]);
});

test("squats: too high is told from deep enough", () => {
  const set = (down) => count("squat-goblet", film([[1, 0], ...times(4, [[1, down], [0.2, down], [0.7, 0], [0.4, 0]]), [0.5, 0]], POSES["squat-goblet"])).reps;
  assert.deepEqual(set(130).map((rep) => [rep.shallow, Math.round(rep.thigh)]), times(4, [[false, 0]]));
  for (const rep of set(100)) assert.ok(rep.shallow && rep.thigh > 18 && rep.thigh < 24, `${rep.thigh}`);
});

test("picking the weight up before a squat and putting it down after is not a rep", () => {
  const floor = film([[1, 0], [1, 110], [0.5, 110], [1, 0], [1, 0]], (v) => squatter({ down: v, low: v > 40 }));
  const again = floor.map(([t, points]) => [t + 25, points]);
  const set = film([...reps("squat-goblet", 6, 1), [1, 0]], POSES["squat-goblet"], { start: 4.5 });
  assert.equal(count("squat-goblet", [...floor, ...set, ...again]).reps.length, 6);
  assert.equal(count("squat-goblet", floor).reps.length, 0);
});

test("an incline press only counts lying back with the hands up", () => {
  const parts = [[1, 0], ...reps("press-incline", 4, 1), [0.5, 0]];
  assert.equal(count("press-incline", film(parts, (v) => person({ lean: 10, bend: v, arm: 175 }))).reps.length, 0); // sitting up
  assert.equal(count("press-incline", film(parts, (v) => person({ lean: 60, bend: v }))).reps.length, 0); // arms hanging
});
