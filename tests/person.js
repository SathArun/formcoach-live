// A drawn person who moves exactly as told, seen from the side.

const rad = (deg) => (deg * Math.PI) / 180;

/** 33 points in pixels. `lean` of the torso and `bend` of the elbow in degrees. `arm`: where the upper arm points, 0 = down. */
export function person({ lean = 0, bend = 0, arm = 0 }) {
  const hip = { x: 360, y: 700 }, points = Array.from({ length: 33 }, () => ({ ...hip, visibility: 0.9 }));
  const shoulder = { x: hip.x + 200 * Math.sin(rad(lean)), y: hip.y - 200 * Math.cos(rad(lean)) };
  const elbow = { x: shoulder.x + 120 * Math.sin(rad(arm)), y: shoulder.y + 120 * Math.cos(rad(arm)) };
  const wrist = { x: elbow.x + 110 * Math.sin(rad(arm + bend)), y: elbow.y + 110 * Math.cos(rad(arm + bend)) };
  for (const [n, p] of [[11, shoulder], [13, elbow], [15, wrist]]) for (const side of [0, 1]) points[n + side] = { ...p, visibility: 0.9 - 0.3 * side };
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
