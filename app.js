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

const rules = () => EXERCISES[$("exercise").value];
const swings = () => rules().swing && $("swing").value === "on", drifts = () => rules().elbow && $("elbow").value === "on";
// What the front page explains: [name, text, only shown when].
const TRACKED = [
  ["Reps:", () => "counted aloud."],
  ["Lowering time:", () => `at least ${target().toFixed(1)} seconds.`],
  ["Full movement:", () => "from rep 4, compared with your first three."],
  ["Swing:", () => ($("exercise").value === "row" ? "your upper body should not come up." : "your upper body should stay still."), swings],
  ["Elbow:", () => "it should stay in place at your side.", drifts],
];
// [name, meaning, how it sounds, only shown when].
const SOUNDS = [
  ["Three beeps", "Get ready. Start lifting when you hear \u201cReady\u201d.", () => [0, 1, 2].forEach((n) => setTimeout(() => chime(...TONES.tick), 600 * n))],
  ["Soft tick", "Half a second of lowering has passed.", () => chime(...TONES.beat), () => $("aloud").value === "on"],
  ["Rising chime", "You have lowered long enough.", () => chime(...TONES.enough)],
  ["\u201cSix.\u201d", "Only the number: that rep was good.", () => say("Six.")],
  ["\u201cToo fast.\u201d", "You lowered the weight too fast. Take longer.", () => say("Six. Too fast.")],
  ["\u201cNot all the way.\u201d", "The rep was shorter than your first three.", () => say("Six. Not all the way down.")],
  ["\u201cDon\u2019t swing.\u201d", "Your upper body moved. Keep your back still.", () => say("Six. Don't swing."), swings],
  ["\u201cKeep your elbow still.\u201d", "Your elbow moved. Only your forearm should.", () => say("Six. Keep your elbow still."), drifts],
];

/** Says it, and tells on the start screen whether the phone's voice works. */
async function say(words) {
  const started = await speak(words);
  if (started === null) return; // something newer was said
  $("voice").textContent = started
    ? "The voice started. If you heard nothing, turn up the volume while it talks and check that Silent Mode is off."
    : "The phone's voice did not start. Close the app completely, open it again and tap once more.";
  $("voice").classList.toggle("bad", !started);
}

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
  for (const id of ["exercise", "camera", "music", "loudness", "aloud", "swing", "elbow"]) {
    const known = [...$(id).options].map((option) => option.value), last = kept.get(id, known[0]);
    $(id).value = known.includes(last) ? last : known[0];
    $(id).addEventListener("change", () => { kept.set(id, $(id).value); refresh(); });
  }
  refresh();
}

function refresh() {
  $("target").textContent = `${target().toFixed(1)} s`;
  $("tip").textContent = `${TIPS[$("exercise").value]} Phone still, around hip height.`;
  $("tracked").replaceChildren(...TRACKED.filter(([, , when]) => !when || when()).map(([name, what]) => {
    const row = document.createElement("li"), title = document.createElement("b");
    title.textContent = name;
    row.append(title, " ", what());
    return row;
  }));
  $("sounds").replaceChildren(...SOUNDS.filter(([, , , when]) => !when || when()).map(([name, meaning, play]) => {
    const row = document.createElement("button"), title = document.createElement("b"), text = document.createElement("span");
    title.textContent = name;
    text.textContent = meaning;
    row.append(title, text);
    row.addEventListener("click", () => {
      openSound($("music").value, Number($("loudness").value));
      play();
    });
    return row;
  }));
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
  say("Get into place"); // has to come straight from the tap, or the iPhone stays silent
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
    mine.coach = new Coach(exercise, target(), { say, chime: (kind) => chime(...TONES[kind]), show: display }, { aloud: $("aloud").value === "on", swing: $("swing").value === "on", elbow: $("elbow").value === "on" });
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
    note.textContent = [rep.missing && "short", rep.swung && coach.swing && "swing", rep.drifted && coach.elbow && "elbow"].filter(Boolean).join(", ");
    row.append(String(n + 1), bar, note, time);
    return row;
  }));
  show("done");
  say(`${total}. ${said}`);
}

fill();
$("less").addEventListener("click", () => adjust(-0.1));
$("more").addEventListener("click", () => adjust(0.1));
$("start").addEventListener("click", start);
$("again").addEventListener("click", start);
$("stop").addEventListener("click", () => finish(performance.now() / 1000));
$("other").addEventListener("click", () => show("setup"));
navigator.serviceWorker?.register("./offline.js").catch(() => { /* works, but only with a connection */ });
