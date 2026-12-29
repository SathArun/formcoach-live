// The best and the worst rep of a set, side by side as moving stick figures. Only the joints are kept, never the picture.

import { BONES } from "./phone.js";
import { FAULTS } from "./faults.js";

const LEAD = 0.4; // seconds to stand still before each round

/** How far off a rep was, over all these faults. 0 is clean. */
function excess(rep, kinds, rules, target) {
  return kinds.reduce((all, kind) => all + (FAULTS[kind].found(rep, rules, target) ? Math.max(0.01, FAULTS[kind].excess(rep, rules, target)) : 0), 0);
}

/** The rep with the least wrong; of equals, the one lowered longest. */
export function bestOf(reps, kinds, rules, target) {
  const sum = (rep) => excess(rep, kinds, rules, target);
  return reps.reduce((a, b) => (sum(b) < sum(a) || (sum(b) === sum(a) && b.lowering > a.lowering) ? b : a));
}

/** Which reps to show and what sets them apart: { best, worst, kind }, or null if there is nothing to compare. */
export function choose(reps, kinds, rules, target) {
  const sum = (rep) => excess(rep, kinds, rules, target), one = (rep, kind) => excess(rep, [kind], rules, target);
  const filmed = reps.filter((rep) => rep.film?.length > 5);
  if (filmed.length < 2) return null;
  const worst = filmed.reduce((a, b) => (sum(b) > sum(a) ? b : a)), best = bestOf(filmed, kinds, rules, target);
  if (sum(worst) - sum(best) < 0.05) return null; // all alike
  const kind = kinds.reduce((a, b) => (one(worst, b) - one(best, b) > one(worst, a) - one(best, a) ? b : a));
  return { best, worst, kind };
}

/** What was wrong with this rep, one line each. */
export function describe(rep, kinds, rules, target) {
  const lines = kinds.filter((kind) => FAULTS[kind].found(rep, rules, target)).map((kind) => FAULTS[kind].detail(rep));
  return lines.length ? lines : ["Nothing to fix"];
}

/** Plays the reps in a loop, each on its canvas, all at the same scale. Returns a function that stops it. */
export function play(shows, { kind, side }) {
  const box = shows.map(({ rep }) => {
    const seen = rep.film.flatMap(({ points }) => BONES.flat().map((n) => points[n]).filter((p) => p.visibility > 0.5));
    const [xs, ys] = [seen.map((p) => p.x), seen.map((p) => p.y)];
    return { left: Math.min(...xs), top: Math.min(...ys), wide: Math.max(...xs) - Math.min(...xs), high: Math.max(...ys) - Math.min(...ys) };
  });
  const scale = Math.min(...shows.map(({ canvas }, n) => Math.min((0.84 * canvas.width) / box[n].wide, (0.84 * canvas.height) / box[n].high)));
  const length = Math.max(...shows.map(({ rep }) => rep.film.at(-1).t - rep.film[0].t)) + 2 * LEAD;
  let running = true, began = null;
  const step = (now) => {
    if (!running) return;
    began ??= now;
    const t = (((now - began) / 1000) % length) - LEAD;
    shows.forEach(({ canvas, rep, bad }, n) => {
      const at = rep.film.findLast((shot) => shot.t - rep.film[0].t <= t) ?? rep.film[0], { left, top, wide, high } = box[n];
      const place = (p) => [(p.x - left - wide / 2) * scale + canvas.width / 2, (p.y - top - high / 2) * scale + canvas.height / 2];
      paint(canvas, at.points, rep.film[0].points, place, { kind, side, bad });
    });
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  return () => (running = false);
}

function paint(canvas, points, first, place, { kind, side, bad }) {
  const pen = canvas.getContext("2d");
  pen.clearRect(0, 0, canvas.width, canvas.height);
  pen.lineCap = "round";
  const line = (from, a, b, color, width) => {
    if (Math.min(from[a].visibility, from[b].visibility) < 0.5) return;
    pen.strokeStyle = color;
    pen.lineWidth = width;
    pen.beginPath();
    pen.moveTo(...place(from[a]));
    pen.lineTo(...place(from[b]));
    pen.stroke();
  };
  const thick = canvas.width / 45, marked = FAULTS[kind].bones.map(([a, b]) => [a + side, b + side]);
  // Grey: where it should have stayed.
  if (kind === "swing" || kind === "elbow") for (const [a, b] of marked) line(first, a, b, "#5b6473", thick);
  if (kind === "hips") line(points, 11 + side, 27 + side, "#5b6473", thick);
  for (const [a, b] of BONES) line(points, a, b, "#46dc6e", thick);
  if (bad) for (const [a, b] of marked) line(points, a, b, "#ffa028", 1.6 * thick);
}
