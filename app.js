import { FilesetResolver, PoseLandmarker } from "./vendor/vision_bundle.mjs";
import { Coach, EXERCISES, grade } from "./coach.js";
import { chime, draw, explain, keepAwake, openCamera, openSound, speak } from "./phone.js";

const $ = (id) => document.getElementById(id);
// The tones of each signal and how loud they are.
const TONES = { tick: [[660]], beat: [[440], 0.6], enough: [[880, 1175]], good: [[880, 1175]] };
const TIPS = {
  curl: "Side view, working arm nearest the phone.", row: "Side view, working arm nearest the phone.",
  rdl: "Side view, whole body in the picture.", triceps: "Side view, elbow and hands in the picture at the top.",
  pushup: "Side view, phone low, whole body in the picture.",
};

let set = null; // the set that is running
let pose = null; // the tracker stays loaded between sets

const show = (id) => {
  ["setup", "run", "done"].forEach((name) => ($(name).hidden = name !== id));
  scrollTo(0, 0);
};

// Choices are kept on this phone only.
const kept = {
  get(key, otherwise) { try { return localStorage.getItem(key) ?? otherwise; } catch { return otherwise; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch { /* private browsing */ } },
};
const target = () => Number(kept.get(`target-${$("exercise").value}`, EXERCISES[$("exercise").value].target));

function fill() {
  for (const [key, { name }] of Object.entries(EXERCISES)) $("exercise").add(new Option(name, key));
  for (const id of ["exercise", "camera", "music", "loudness", "aloud", "swing"]) {
    const known = [...$(id).options].map((option) => option.value), last = kept.get(id, known[0]);
    $(id).value = known.includes(last) ? last : known[0];
    $(id).addEventListener("change", () => { kept.set(id, $(id).value); refresh(); });
  }
  refresh();
}

function refresh() {
  $("target").textContent = `${target().toFixed(1)} s`;
  $("tip").textContent = `${TIPS[$("exercise").value]} Phone still, around hip height.`;
}

function adjust(by) {
  const next = Math.min(5, Math.max(0.5, Math.round((target() + by) * 10) / 10));
  kept.set(`target-${$("exercise").value}`, next);
  refresh();
}

async function load() {
  if (pose) return;
  const files = await FilesetResolver.forVisionTasks("./vendor");
  pose = await PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: "./vendor/pose_full.task", delegate: "GPU" },
    runningMode: "VIDEO", numPoses: 1, minPoseDetectionConfidence: 0.5, minTrackingConfidence: 0.6,
  });
}

function display(big, cue, kind = "") {
  $("big").textContent = big;
  $("big").className = kind;
  $("cue").textContent = cue;
  $("cue").className = kind;
}

async function start() {
  if (set) return;
  const video = $("video"), exercise = $("exercise").value;
  const mine = set = { sleep: keepAwake() };
  $("problem").textContent = "";
  openSound($("music").value, Number($("loudness").value));
  speak("Get into place"); // has to come straight from the tap, or the iPhone stays silent
  $("name").textContent = EXERCISES[exercise].name;
  display("Getting ready", "", "words");
  show("run");
  try {
    mine.stream = await openCamera($("camera").value);
    if (set !== mine) return release(mine); // stopped in the meantime
    video.srcObject = mine.stream;
    $("stage").classList.toggle("mirror", $("camera").value === "user");
    await video.play();
    await load();
    if (set !== mine) return release(mine);
    pose.detectForVideo(video, performance.now()); // the first one is slow: get it over with
    mine.stream.getVideoTracks()[0].addEventListener("ended", () => set === mine && finish(null));
    mine.coach = new Coach(exercise, target(), { say: speak, chime: (kind) => chime(...TONES[kind]), show: display }, { aloud: $("aloud").value === "on", swing: $("swing").value === "on" });
    next(mine);
  } catch (error) {
    if (set === mine) fail(error);
    else release(mine);
  }
}

function next(mine) {
  if (set !== mine) return;
  const video = $("video");
  if (video.requestVideoFrameCallback) video.requestVideoFrameCallback((t) => look(mine, t));
  else requestAnimationFrame((t) => look(mine, t));
}

function look(mine, t) {
  if (set !== mine) return;
  const video = $("video");
  try {
    if (video.videoWidth && t > (mine.t ?? 0)) {
      mine.t = t;
      const found = pose.detectForVideo(video, performance.now()).landmarks[0];
      const points = found?.map((p) => ({ x: p.x * video.videoWidth, y: p.y * video.videoHeight, visibility: p.visibility })) ?? null;
      draw($("lines"), video, points);
      if (mine.coach.see(t / 1000, points, video.videoWidth, video.videoHeight)) return finish(null);
    }
  } catch (error) {
    return fail(error);
  }
  next(mine);
}

function release(mine) {
  mine.stream?.getTracks().forEach((track) => track.stop());
  mine.sleep();
}

function close() {
  const mine = set;
  set = null;
  release(mine);
  $("video").srcObject = null;
  return mine;
}

function fail(error) {
  close();
  pose = null; // it may be what broke
  show("setup");
  $("problem").textContent = explain(error);
}

function finish(pressed) {
  if (!set) return;
  const { coach } = close();
  if (!coach || (!coach.reps.length && pressed !== null)) return show("setup"); // stopped before it began
  const { reps, total, said } = coach.finish(pressed);
  $("total").textContent = total;
  $("verdict").textContent = said;
  const longest = Math.max(coach.target, ...reps.map((rep) => rep.lowering));
  $("reps").replaceChildren(...reps.map((rep, n) => {
    const row = document.createElement("li"), bar = document.createElement("i"), time = document.createElement("b"), note = document.createElement("span");
    row.className = grade(rep.lowering, coach.target);
    bar.style.width = `${(100 * rep.lowering) / longest}%`;
    time.textContent = `${rep.lowering.toFixed(1)} s`;
    note.textContent = [rep.missing && "short", rep.swung && coach.swing && "swing"].filter(Boolean).join(", ");
    row.append(String(n + 1), bar, note, time);
    return row;
  }));
  show("done");
  speak(`${total}. ${said}`);
}

fill();
$("less").addEventListener("click", () => adjust(-0.1));
$("more").addEventListener("click", () => adjust(0.1));
$("start").addEventListener("click", start);
$("again").addEventListener("click", start);
$("stop").addEventListener("click", () => finish(performance.now() / 1000));
$("other").addEventListener("click", () => show("setup"));
$("try").addEventListener("click", () => { openSound($("music").value, Number($("loudness").value)); chime(...TONES.good); speak("Six. Too fast."); });
navigator.serviceWorker?.register("./offline.js").catch(() => { /* works, but only with a connection */ });
