// Everything that can be wrong with a rep: how to tell, and what the app says about it. The order is the order on the screen.

const UNSURE = 0.1; // seconds the timing can be off: do not complain about less

export function grade(lowering, target) {
  return lowering + UNSURE >= target ? "good" : lowering >= 0.6 * target ? "off" : "bad";
}

// `needs`: only for exercises that have this limit in EXERCISES. `excess`: how bad it is, 0 or less is fine; this compares reps, so 1 is
// about equally bad for each. `bones`: what to mark in the replay.
export const FAULTS = {
  fast: {
    name: "Lowering time", tracked: (rules, target) => `at least ${target.toFixed(1)} seconds.`,
    found: (rep, rules, target) => grade(rep.lowering, target) !== "good", excess: (rep, rules, target) => (2 * (target - UNSURE - rep.lowering)) / target,
    say: (rep, target) => (grade(rep.lowering, target) === "bad" ? "Much too fast." : "Too fast."), explain: "Take longer to lower.",
    detail: (rep) => `Too fast: ${rep.lowering.toFixed(1)} s`,
    example: "Too fast.", meaning: "You lowered the weight too fast. Take longer.", bones: [],
  },
  short: {
    name: "Full movement", tracked: () => "from rep 4, compared with your first three.",
    found: (rep) => Boolean(rep.missing), excess: (rep) => (rep.missing ? 1 : 0),
    say: (rep) => `Not all the way ${rep.missing}.`, explain: "",
    screen: (rep) => `Not all the way ${rep.missing}`, detail: (rep) => `Not all the way ${rep.missing}`, note: "short",
    count: (n) => `${n} did not go all the way.`, none: "Every rep went all the way.",
    example: "Not all the way.", sample: "Not all the way down.", meaning: "The rep was shorter than your first three.", bones: [[13, 15]],
  },
  depth: {
    needs: "depth", name: "Depth", tracked: () => "your thighs should come down to about level.",
    found: (rep) => rep.shallow, excess: (rep, rules) => (rep.thigh - rules.depth) / 10,
    say: () => "Go deeper.", explain: "Bring your thighs down to level.",
    screen: () => "Go deeper", detail: (rep) => `Thighs ${Math.round(rep.thigh)}\u00b0 above level`, note: "depth",
    count: (n) => `You could go deeper on ${n}.`, none: "Every squat was deep enough.",
    example: "Go deeper.", meaning: "Your thighs stayed clearly above level at the bottom.", bones: [[23, 25]],
  },
  swing: {
    needs: "swing", name: "Swing", tracked: (rules) => (rules.lean ? "your upper body should not come up." : "your upper body should stay still."),
    found: (rep) => rep.swung, excess: (rep, rules) => rep.swing / rules.swing - 1,
    say: () => "Don't swing.", explain: "Keep your back still.",
    screen: () => "Don't swing", detail: (rep) => `Upper body moved ${Math.round(rep.swing)}°`, note: "swing",
    count: (n) => `You swung on ${n}.`, none: "No swinging.",
    example: "Don't swing.", meaning: "Your upper body moved. Keep your back still.", bones: [[11, 23]],
  },
  elbow: {
    needs: "elbow", name: "Elbow", tracked: () => "it should stay in place at your side.",
    found: (rep) => rep.drifted, excess: (rep, rules) => rep.elbow / rules.elbow - 1,
    say: () => "Keep your elbow still.", explain: "Only your forearm should move.",
    screen: () => "Keep elbow still", detail: (rep) => `Upper arm moved ${Math.round(rep.elbow)}°`, note: "elbow",
    count: (n) => `Your elbow moved on ${n}.`, none: "Your elbow stayed still.",
    example: "Keep your elbow still.", meaning: "Your elbow moved. Only your forearm should.", bones: [[11, 13]],
  },
  hips: {
    needs: "hips", name: "Hips", tracked: () => "they should not sag.",
    found: (rep) => rep.sagged, excess: (rep, rules) => rep.hips / rules.hips - 1,
    say: () => "Hips up.", explain: "Keep your body in one line.",
    screen: () => "Hips up", detail: () => "Hips sagged", note: "hips",
    count: (n) => `Your hips sagged on ${n}.`, none: "Your hips stayed in line.",
    example: "Hips up.", meaning: "Your hips sagged. Keep your body in one line.", bones: [[11, 23], [23, 25], [25, 27]],
  },
  hold: {
    needs: "hold", name: "Hold at the top", tracked: () => "a short stop, about half a second.",
    found: (rep) => rep.rushed, excess: (rep, rules) => 0.5 * (1 - rep.hold / rules.hold),
    say: () => "Hold the top.", explain: "Stop there for a moment.",
    screen: () => "Hold the top", detail: () => "No stop at the top", note: "hold",
    count: (n) => `You did not hold the top on ${n}.`, none: "You held the top every time.",
    example: "Hold the top.", meaning: "You turned around at once. Stop there for a moment.", bones: [[13, 15]],
  },
};

/** The faults that are looked for in this exercise. */
export const faultsOf = (rules) => Object.keys(FAULTS).filter((kind) => !FAULTS[kind].needs || rules[FAULTS[kind].needs]);
