// A drawn person who moves exactly as told, seen from the side.

const rad = (deg) => (deg * Math.PI) / 180;

/** 33 points in pixels. `lean` of the torso and `bend` of the elbow in degrees. `arm`: where the upper arm points, 0 = down. */
export function person({ lean = 0, bend = 0, arm = 0 }) {
  const hip = { x: 360, y: 700 }, points = Array.from({ length: 33 }, () => ({ ...hip, visibility: 0.9 }));
  const shoulder = { x: hip.x + 200 * Math.sin(rad(lean)), y: hip.y - 200 * Math.cos(rad(lean)) };
  const elbow = { x: shoulder.x + 120 * Math.sin(rad(arm)), y: shoulder.y + 120 * Math.cos(rad(arm)) };
  const wrist = { x: elbow.x + 110 * Math.sin(rad(arm + bend)), y: elbow.y + 110 * Math.cos(rad(arm + bend)) };
  for (const [n, p] of [[11, shoulder], [13, elbow], [15, wrist], [17, wrist], [19, wrist]]) for (const side of [0, 1]) points[n + side] = { ...p, visibility: 0.9 - 0.3 * side };
  return points;
}

/** Pictures of a set. `parts` are [seconds, value at the end]; `pose(value)` gives the person. Returns [[t, points]...]. */
export function film(parts, pose, { fps = 30, start = 0, from = 0 } = {}) {
  const out = [];
  let t = start, value = from;
  for (const [seconds, end] of parts) {
    const n = Math.round(seconds * fps);
    for (let i = 1; i <= n; i++) out.push([t + i / fps, pose(value + (end - value) * (0.5 - 0.5 * Math.cos((Math.PI * i) / n)))]);
    t += n / fps;
    value = end;
  }
  return out;
}

export const times = (n, parts) => Array.from({ length: n }, () => parts).flat();

/** The same person squatting with a weight at the chest, facing right. `down` bends the knee; `low` puts the hands at the feet. */
export function squatter({ down = 0, low = false }) {
  const points = person({ lean: 0.25 * down, arm: 20, bend: 130 }), hip = { x: 360, y: 0 }, thigh = rad(0.7 * down), shin = rad(0.3 * down);
  const knee = { x: hip.x + 170 * Math.sin(thigh), y: hip.y + 170 * Math.cos(thigh) }, ankle = { x: knee.x - 170 * Math.sin(shin), y: knee.y + 170 * Math.cos(shin) };
  const drop = 1100 - ankle.y, moved = (p) => ({ ...p, y: p.y - 700 + drop }); // the feet stay on the floor
  return points.map((p, n) => {
    if (low && n >= 15 && n <= 20) return { x: ankle.x + 60, y: 1080, visibility: 0.9 };
    if (n === 25 || n === 26) return { ...knee, y: knee.y + drop, visibility: 0.9 };
    if (n >= 27) return { ...ankle, y: ankle.y + drop, visibility: 0.9 };
    return moved(p);
  });
}

/** The same person on an incline bench, pressing. `down` bends the elbow and lowers the upper arm with it. */
export const presser = (down) => person({ lean: 60, bend: down, arm: 180 - 1.3 * down });

/** The same person in a push-up, facing right. `down` bends the elbow, `sag` lowers the hips by this many percent of the body. */
export function plank({ down = 0, sag = 0 }) {
  const points = person({ lean: 80, bend: down }), shoulder = points[11], hip = points[23];
  const dx = hip.x - shoulder.x, dy = hip.y - shoulder.y, knee = { x: hip.x + 0.9 * dx, y: hip.y + 0.9 * dy }, ankle = { x: hip.x + 1.8 * dx, y: hip.y + 1.8 * dy };
  const drop = (sag / 100) * 2.8 * Math.hypot(dx, dy);
  for (const side of [0, 1]) {
    points[23 + side] = { ...hip, y: hip.y + drop };
    points[25 + side] = { ...knee, y: knee.y + 0.5 * drop, visibility: 0.9 };
    points[27 + side] = { ...ankle, visibility: 0.9 };
  }
  return points;
}
