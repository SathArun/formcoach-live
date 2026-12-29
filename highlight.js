// Makes a short clip of the best rep to show around: once at full speed, once slowly with a glowing skeleton and the path of
// the weight, then the numbers of the set. It is drawn on a canvas and filmed from there, all on the phone.

import { BONES } from "./phone.js";
import { grade } from "./faults.js";
import { canRecord, record } from "./record.js";

const LEAD = 0.4, TAIL = 0.3; // seconds shown before and after the rep
const CARD = 2.6; // seconds the numbers are shown
const FONT = "-apple-system, system-ui, sans-serif";
const GREEN = "70, 220, 110", BLUE = "90, 200, 255";

export const canHighlight = () => canRecord() && "requestVideoFrameCallback" in HTMLVideoElement.prototype && "captureStream" in HTMLCanvasElement.prototype;

/** When to play what: the part of the video with the rep, and how fast. `filmed`: when filming began, on the clock of the reps. */
export function plan(rep, filmed) {
  const from = Math.max(0, rep.began - filmed - LEAD), to = rep.ended - filmed + TAIL, length = to - from;
  return { from, to, slow: Math.min(1, Math.max(0.5, length / 8)), twice: length < 5 }; // a very slow rep is long enough as it is
}

/** The numbers on the last picture: only what went well, and only if it did. */
export function numbers(reps, clean, best, target) {
  const average = reps.reduce((sum, rep) => sum + rep.lowering, 0) / reps.length;
  const all = clean === reps.length && clean > 1, slow = (seconds) => grade(seconds, target) === "good";
  return {
    big: `${reps.length} rep${reps.length === 1 ? "" : "s"}`,
    lines: [all ? "Every one clean" : clean && `${clean} clean`, slow(average) && `${average.toFixed(1)} s lowering on average`, slow(best.lowering) && `Best rep: ${best.lowering.toFixed(1)} s down`].filter(Boolean),
  };
}

/**
 * Makes the clip while showing it on `canvas`. `video` is an empty video element, `detect(canvas)` returns the joints (0 to 1) or undefined.
 * Resolves to a Blob, or null when `signal` was aborted.
 */
export async function highlight({ blob, video, canvas, detect, part, hand, title, card, progress, signal }) {
  const url = URL.createObjectURL(blob), pen = canvas.getContext("2d");
  let stop = null, stream = null;
  try {
    video.src = url;
    await event(video, "loadeddata", signal);
    const shrink = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = 2 * Math.round((video.videoWidth * shrink) / 2);
    canvas.height = 2 * Math.round((video.videoHeight * shrink) / 2);
    const unit = Math.min(canvas.width, canvas.height) / 720;
    const length = part.to - part.from, total = (part.twice ? length : 0) + length / part.slow + CARD;
    const picture = () => pen.drawImage(video, 0, 0, canvas.width, canvas.height);
    await jump(video, part.from, signal);
    picture();
    stream = canvas.captureStream(30);
    stop = record(stream, 30);
    if (part.twice) {
      await run(video, part, 1, signal, (at) => {
        picture();
        label(pen, unit, "Best rep", title);
        progress((at - part.from) / total);
      });
      await jump(video, part.from, signal);
    }
    const path = [], before = part.twice ? length : 0;
    await run(video, part, part.slow, signal, (at) => {
      picture();
      const points = detect(canvas)?.map((p) => ({ x: p.x * canvas.width, y: p.y * canvas.height, visibility: p.visibility }));
      if (points) {
        const seen = hand.map((n) => points[n]), middle = (axis) => seen.reduce((sum, p) => sum + p[axis], 0) / seen.length;
        path.push([middle("x"), middle("y")]);
      }
      pen.fillStyle = "rgba(8, 10, 16, 0.35)"; // darker, so that the light stands out
      pen.fillRect(0, 0, canvas.width, canvas.height);
      if (points) skeleton(pen, points, unit);
      trail(pen, smooth(path), unit);
      label(pen, unit, part.slow < 1 ? "Slow motion" : "Best rep", title);
      progress((before + (at - part.from) / part.slow) / total);
    });
    const still = document.createElement("canvas");
    still.width = canvas.width;
    still.height = canvas.height;
    still.getContext("2d").drawImage(canvas, 0, 0);
    await during(CARD, signal, (t) => {
      pen.drawImage(still, 0, 0);
      numbersOn(pen, canvas, unit, title, card, t);
      progress((total - CARD + t) / total);
    });
    return await stop();
  } catch (error) {
    if (signal.aborted) return null;
    throw error;
  } finally {
    video.pause();
    video.removeAttribute("src");
    video.load();
    if (stop) stop().catch(() => {}); // does nothing if it has already stopped
    stream?.getTracks().forEach((track) => track.stop());
    URL.revokeObjectURL(url);
  }
}

/** Waits for an event of the video, at most 8 seconds. */
function event(video, name, signal) {
  return new Promise((done, failed) => {
    signal.throwIfAborted();
    const timer = setTimeout(() => failed(new Error("the video could not be read")), 8000);
    const end = (then) => (value) => { clearTimeout(timer); then(value); };
    video.addEventListener(name, end(done), { once: true });
    video.addEventListener("error", end(() => failed(new Error("the video could not be opened"))), { once: true });
    signal.addEventListener("abort", end(() => failed(signal.reason)), { once: true });
  });
}

async function jump(video, to, signal) {
  video.pause();
  if (Math.abs(video.currentTime - to) < 0.01) return;
  const there = event(video, "seeked", signal);
  video.currentTime = to;
  await there;
  if (Math.abs(video.currentTime - to) > 1) throw new Error("the rep could not be found in the video");
}

/** Plays a part of the video and calls `each(time)` for every new picture. */
function run(video, { to }, speed, signal, each) {
  return new Promise((done, failed) => {
    let over = false, timer;
    const end = (then, value) => {
      if (over) return;
      over = true;
      clearTimeout(timer);
      video.pause();
      then(value);
    };
    const wait = () => {
      clearTimeout(timer);
      timer = setTimeout(() => end(failed, new Error("the video stopped playing")), 5000);
    };
    const look = (now, { mediaTime }) => {
      if (over) return;
      wait();
      try {
        each(Math.min(to, mediaTime));
      } catch (error) {
        return end(failed, error);
      }
      if (mediaTime >= to) return end(done);
      video.requestVideoFrameCallback(look);
    };
    signal.addEventListener("abort", () => end(failed, signal.reason), { once: true });
    video.addEventListener("ended", () => end(done), { once: true });
    video.requestVideoFrameCallback(look);
    wait();
    video.playbackRate = speed;
    video.play().catch((error) => end(failed, error));
  });
}

/** Calls `each(seconds)` for every picture of the screen, for this long. */
function during(seconds, signal, each) {
  return new Promise((done, failed) => {
    let began = null;
    const step = (now) => {
      if (signal.aborted) return failed(signal.reason);
      began ??= now;
      const t = (now - began) / 1000;
      each(Math.min(t, seconds));
      if (t >= seconds) done();
      else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

/** Takes the shaking out of the path: the mean over two pictures to both sides. */
export function smooth(path) {
  return path.map((_, n) => {
    const reach = Math.min(2, n, path.length - 1 - n), near = path.slice(n - reach, n + reach + 1);
    return [0, 1].map((k) => near.reduce((sum, p) => sum + p[k], 0) / near.length);
  });
}

/** A line that seems to glow: wide and faint first, thin and bright last. */
function glow(pen, color, width, line) {
  pen.lineCap = pen.lineJoin = "round";
  for (const [times, light] of [[5, 0.12], [2.8, 0.22], [1.3, 0.9]]) {
    pen.strokeStyle = `rgba(${color}, ${light})`;
    pen.lineWidth = times * width;
    pen.beginPath();
    line();
    pen.stroke();
  }
  pen.strokeStyle = "rgba(255, 255, 255, 0.85)";
  pen.lineWidth = 0.45 * width;
  pen.beginPath();
  line();
  pen.stroke();
}

function skeleton(pen, points, unit) {
  glow(pen, GREEN, 6 * unit, () => {
    for (const [a, b] of BONES) {
      if (Math.min(points[a].visibility, points[b].visibility) < 0.5) continue;
      pen.moveTo(points[a].x, points[a].y);
      pen.lineTo(points[b].x, points[b].y);
    }
  });
}

function trail(pen, path, unit) {
  if (path.length < 2) return;
  glow(pen, BLUE, 7 * unit, () => {
    pen.moveTo(...path[0]);
    for (const p of path.slice(1)) pen.lineTo(...p);
  });
  const [x, y] = path.at(-1), light = pen.createRadialGradient(x, y, 0, x, y, 34 * unit);
  light.addColorStop(0, "rgba(255, 255, 255, 0.95)");
  light.addColorStop(0.3, `rgba(${BLUE}, 0.7)`);
  light.addColorStop(1, `rgba(${BLUE}, 0)`);
  pen.fillStyle = light;
  pen.fillRect(x - 34 * unit, y - 34 * unit, 68 * unit, 68 * unit);
}

function label(pen, unit, words, title) {
  pen.textAlign = "left";
  pen.textBaseline = "alphabetic";
  pen.shadowColor = "rgba(0, 0, 0, 0.8)";
  pen.shadowBlur = 10 * unit;
  pen.fillStyle = "#fff";
  pen.font = `800 ${50 * unit}px ${FONT}`;
  pen.fillText(words, 36 * unit, 84 * unit);
  pen.fillStyle = "#d5dae3";
  pen.font = `600 ${30 * unit}px ${FONT}`;
  pen.fillText(title, 36 * unit, 126 * unit);
  pen.shadowBlur = 0;
}

function numbersOn(pen, { width, height }, unit, title, { big, lines }, t) {
  const ease = (from) => 1 - (1 - Math.min(1, Math.max(0, (t - from) / 0.35))) ** 3;
  pen.fillStyle = `rgba(8, 10, 16, ${0.72 * ease(0)})`;
  pen.fillRect(0, 0, width, height);
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  const text = (words, y, size, weight, color, from) => {
    pen.globalAlpha = ease(from);
    pen.fillStyle = color;
    pen.font = `${weight} ${size * unit}px ${FONT}`;
    pen.fillText(words, width / 2, height / 2 + (y + 24 * (1 - ease(from))) * unit, width - 40 * unit);
  };
  text(title, -170, 38, 600, "#d5dae3", 0.1);
  text(big, -76, 128, 800, "#fff", 0.2);
  lines.forEach((words, n) => text(words, 30 + 58 * n, 40, 700, n ? "#fff" : "#46dc6e", 0.45 + 0.15 * n));
  text("formcoach live", 250, 26, 600, "#8d96a5", 0.9);
  pen.globalAlpha = 1;
}
