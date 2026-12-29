import assert from "node:assert/strict";
import test from "node:test";
import { numbers, plan, smooth } from "../highlight.js";

test("the part of the video with the rep, slower when it was quick", () => {
  const quick = plan({ began: 112, ended: 115 }, 100);
  assert.ok(quick.from < 12 && quick.to > 15 && quick.slow === 0.5 && quick.twice);
  const long = plan({ began: 112, ended: 121 }, 100);
  assert.ok(long.slow === 1 && !long.twice);
  assert.equal(plan({ began: 100.1, ended: 103 }, 100).from, 0);
});

test("the numbers do not claim what was not there", () => {
  const reps = [1, 2, 3].map((lowering) => ({ lowering }));
  assert.deepEqual(numbers(reps, 3, reps[2], 2), { big: "3 reps", lines: ["Every one clean", "2.0 s lowering on average", "Best rep: 3.0 s down"] });
  assert.equal(numbers(reps, 2, reps[2], 2).lines[0], "2 clean");
  assert.doesNotMatch(numbers(reps, 0, reps[2], 2).lines.join(), /clean/);
  assert.deepEqual(numbers(reps, 0, reps[2], 4).lines, []);
  assert.equal(numbers(reps.slice(0, 1), 1, reps[0], 2).big, "1 rep");
});

test("smoothing keeps the ends of the path", () => {
  const path = [[0, 0], [1, 3], [2, 0], [3, 3], [4, 0]], calm = smooth(path);
  assert.deepEqual([calm[0], calm[4]], [[0, 0], [4, 0]]);
  assert.ok(Math.abs(calm[2][1] - 1.2) < 1e-9);
});
