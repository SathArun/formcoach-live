import assert from "node:assert/strict";
import test from "node:test";
import { Coach } from "../coach.js";
import { choose, describe } from "../replay.js";
import { film, person } from "./person.js";

const REP = (down, lean) => [[0.7, [125, lean]], [0.6, [125, lean]], [down, [0, 0]], [0.4, [0, 0]]];

/** A set of curls; each rep is [seconds down, lean at the top]. */
function set(...reps) {
  const parts = [[12, [0, 0]], ...reps.flatMap(([down, lean]) => REP(down, lean)), [1, [0, 0]]];
  const track = (k) => film(parts.map(([s, v]) => [s, v[k]]), (v) => v);
  const bend = track(0), lean = track(1);
  const coach = new Coach("curl", 1.5, { say() {}, chime() {}, show() {} });
  bend.forEach(([t, v], n) => coach.see(t, person({ bend: v, lean: lean[n][1] }), 720, 1280));
  return coach;
}
const pick = (coach, kinds = coach.report) => choose(coach.reps, kinds, coach.counter.rules, 1.5);

test("the best and the worst rep, and what sets them apart", () => {
  const coach = set([2, 0], [2, 16], [1.5, 0]), { best, worst, kind } = pick(coach);
  assert.equal(kind, "swing");
  assert.equal(coach.reps.indexOf(worst), 1);
  assert.equal(coach.reps.indexOf(best), 0);
  assert.match(describe(worst, coach.report, coach.counter.rules, 1.5).join(), /Upper body moved 1\d°/);
  assert.deepEqual(describe(best, coach.report, coach.counter.rules, 1.5), ["Nothing to fix"]);
});

test("judged by what the set was about", () => {
  const coach = set([0.7, 0], [2, 16], [2, 0]);
  assert.equal(coach.reps.indexOf(pick(coach, ["fast"]).worst), 0);
  assert.equal(coach.reps.indexOf(pick(coach, ["swing"]).worst), 1);
});

test("nothing to compare: one rep, or all alike", () => {
  assert.equal(pick(set([1, 0])), null);
  assert.equal(pick(set([2, 0], [2, 0], [2, 0])), null);
});

test("every rep keeps its own joints, and no more than that", () => {
  const coach = set([2, 0], [2, 0], [2, 0]);
  for (const rep of coach.reps) {
    assert.ok(Math.abs(rep.film[0].t - rep.began) < 0.25 && Math.abs(rep.film.at(-1).t - rep.ended) < 0.15);
  }
  assert.ok(coach.film.length < 90);
});
