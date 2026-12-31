import { FilesetResolver, PoseLandmarker } from "./vendor/vision_bundle.mjs";
import { Coach, EXERCISES, grade } from "./coach.js";
import { FAULTS, faultsOf } from "./faults.js";
import { canHighlight, highlight, numbers, plan } from "./highlight.js";
import { canRecord, LONGEST, fileName, record, save } from "./record.js";
import { bestOf, choose, describe, play } from "./replay.js";
import { chime, draw, explain, keepAwake, openCamera, openSound, speak } from "./phone.js";

const $ = (id) => document.getElementById(id);
// The tones of each signal and how loud they are.
const TONES = { tick: [[660]], beat: [[440], 0.6], enough: [[880, 1175]], good: [[880, 1175]] };
const TIPS = {
  curl: "Side view, working arm nearest the phone.", row: "Side view, working arm nearest the phone.",
  rdl: "Side view, whole body in the picture.", triceps: "Side view, elbow and hands in the picture at the top.",
  pushup: "Side view, phone low, whole body in the picture.",
  "squat-goblet": "Side view, from head to feet in the picture. Hold the weight at your chest.",
  "press-incline": "Side view, with the bench and your hands at the top in the picture.",
};

const rules = () => EXERCISES[$("exercise").value];
const CHOICES = ["depth", "swing", "elbow", "hips", "hold"]; // faults that can be switched off
const looking = () => faultsOf(rules()).filter((kind) => !CHOICES.includes(kind) || $(kind).checked);
const focus = () => $("focus").value || null; // the one fault to work on
const heard = () => (focus() ? [focus()] : looking());
// What the front page explains about the sounds: [name, meaning, how it sounds].
const quoted = (words) => `\u201c${words.replace("'", "\u2019")}\u201d`;
function sounds() {
  const tempo = heard().includes("fast");
  return [
    countdown()
      ? ["Three beeps", "Get into the starting position and hold still. Start lifting when you hear \u201cReady\u201d.", () => [0, 1, 2].forEach((n) => setTimeout(() => chime(...TONES.tick), 600 * n))]
      : ["\u201cReady\u201d", "You held still in the starting position. Start lifting.", () => say("Ready.")],
    tempo && $("aloud").value === "on" && ["Soft tick", "Half a second of lowering has passed.", () => chime(...TONES.beat)],
    ["Rising chime", tempo ? "You have lowered long enough." : "That rep was good.", () => chime(...TONES.enough)],
    ["\u201cSix.\u201d", "Only the number: that rep was good.", () => say("Six.")],
    ...heard().map((kind) => [quoted(FAULTS[kind].example), FAULTS[kind].meaning, () => say(`Six. ${FAULTS[kind].sample ?? FAULTS[kind].example}`)]),
  ].filter(Boolean);
}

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
let film = null; // the video of the last set: { blob, name, saved, about, clip }
let stopReplay = () => {};
let making = null; // stops the highlight clip that is being made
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
const COUNTDOWNS = [0, 3, 5, 10, 15, 20, 30, 45, 60]; // seconds to get in place; one choice for all exercises
const countdown = () => {
  const last = Number(kept.get("countdown", 10));
  return COUNTDOWNS.includes(last) ? last : 10;
};
const target = () => Number(kept.get(`target-${$("exercise").value}`, EXERCISES[$("exercise").value].target));

function fill() {
  for (const [key, { name }] of Object.entries(EXERCISES)) $("exercise").add(new Option(name, key));
  for (const id of ["exercise", "camera", "music", "loudness", "aloud", "fps"]) {
    const known = [...$(id).options].map((option) => option.value), last = kept.get(id, known[0]);
    $(id).value = known.includes(last) ? last : known[0];
    $(id).addEventListener("change", () => { kept.set(id, $(id).value); refresh(); });
  }
  for (const id of CHOICES) {
    $(id).checked = kept.get(id, "on") === "on";
    $(id).addEventListener("change", () => { kept.set(id, $(id).checked ? "on" : "off"); refresh(); });
  }
  $("recording").hidden = !canRecord();
  $("record").checked = kept.get("record", "off") === "on";
  $("record").addEventListener("change", () => { kept.set("record", $("record").checked ? "on" : "off"); refresh(); });
  $("focus").addEventListener("change", () => { kept.set(`focus-${$("exercise").value}`, focus() ?? ""); refresh(); });
  refresh();
}

function refresh() {
  const last = kept.get(`focus-${$("exercise").value}`, "");
  $("focus").replaceChildren(new Option("Everything", ""), ...looking().map((kind) => new Option(`Only: ${FAULTS[kind].name.toLowerCase()}`, kind)));
  $("focus").value = looking().includes(last) ? last : "";
  $("focusNote").textContent = focus() ? `During the set you only hear about: ${FAULTS[focus()].name.toLowerCase()}. The summary shows everything.` : "";
  $("recordMore").hidden = !$("record").checked;
  $("target").textContent = `${target().toFixed(1)} s`;
  $("countdown").textContent = countdown() ? `${countdown()} s` : "None";
  $("sooner").disabled = countdown() === COUNTDOWNS[0];
  $("later").disabled = countdown() === COUNTDOWNS.at(-1);
  $("tip").textContent = `${TIPS[$("exercise").value]} Phone still, around hip height.`;
  $("tracked").replaceChildren(...[["Reps", "counted aloud."], ...looking().map((kind) => [FAULTS[kind].name, FAULTS[kind].tracked(rules(), target())])].map(([name, what]) => {
    const row = document.createElement("li"), title = document.createElement("b");
    title.textContent = `${name}:`;
    row.append(title, " ", what);
    return row;
  }));
  $("sounds").replaceChildren(...sounds().map(([name, meaning, play]) => {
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

function wait(step) {
  kept.set("countdown", COUNTDOWNS[COUNTDOWNS.indexOf(countdown()) + step] ?? countdown());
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
  const words = kind === "words"; // a message instead of a number
  $("big").textContent = words ? "" : big;
  $("big").className = kind;
  $("cue").textContent = words ? big : cue;
  $("cue").className = kind;
}

async function start() {
  if (set) return;
  const video = $("video"), exercise = $("exercise").value;
  const filming = canRecord() && $("record").checked, fps = filming ? Number($("fps").value) : 30;
  const mine = set = { sleep: keepAwake(), looks: 0 };
  film = null;
  clearClip();
  stopReplay();
  $("problem").textContent = "";
  openSound($("music").value, Number($("loudness").value));
  say("Get into place"); // has to come straight from the tap, or the iPhone stays silent
  $("name").textContent = EXERCISES[exercise].name;
  display("Getting ready", "", "words");
  show("run");
  try {
    mine.stream = await openCamera($("camera").value, fps);
    if (set !== mine) return release(mine); // stopped in the meantime
    video.srcObject = mine.stream;
    $("stage").classList.toggle("mirror", $("camera").value === "user");
    await video.play();
    await load();
    if (set !== mine) return release(mine);
    pose.detectForVideo(video, performance.now()); // the first one is slow: get it over with
    mine.stream.getVideoTracks()[0].addEventListener("ended", () => set === mine && finish(null));
    mine.coach = new Coach(exercise, target(), { say, chime: (kind) => chime(...TONES[kind]), show: display }, { aloud: $("aloud").value === "on", report: looking(), focus: focus(), countdown: countdown() });
    if (filming) mine.film = () => record(mine.stream, fps);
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
      const over = mine.coach.see(t / 1000, points, video.videoWidth, video.videoHeight);
      if (mine.film && mine.coach.stage !== "countdown") startFilm(mine);
      if (mine.stopFilm) mine.looks++;
      if (over) return finish(null);
    }
  } catch (error) {
    return fail(error);
  }
  next(mine);
}

/** Filming starts after the countdown. If it fails, the set goes on without it. */
function startFilm(mine) {
  try {
    mine.stopFilm = mine.film();
    mine.filmed = performance.now();
  } catch (error) {
    mine.filmError = error;
  }
  mine.film = null;
}

function release(mine) {
  const { width, height, frameRate } = mine.stream?.getVideoTracks()[0]?.getSettings() ?? {};
  mine.size = `${width} \u00d7 ${height}, ${Math.round(frameRate)} pictures a second`;
  const end = () => mine.stream?.getTracks().forEach((track) => track.stop());
  if (mine.stopFilm) mine.video = mine.stopFilm().finally(end); // the camera has to run until the video is complete
  else end();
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
  pose = null; // it may be what broke
  if (set?.coach?.reps.length) { // keep what there is of the set
    finish(null);
    $("verdict").textContent += ` The set ended early. ${explain(error)}`;
    return;
  }
  close();
  show("setup");
  $("problem").textContent = explain(error);
}

function finish(pressed) {
  if (!set) return;
  const mine = close(), { coach } = mine;
  if (!coach || (!coach.reps.length && pressed !== null)) return show("setup"); // stopped before it began
  const { reps, total, said, shown } = coach.finish(pressed);
  $("total").textContent = total;
  $("verdict").textContent = shown;
  const longest = Math.max(coach.target, ...reps.map((rep) => rep.lowering));
  $("reps").replaceChildren(...reps.map((rep, n) => {
    const row = document.createElement("li"), bar = document.createElement("i"), time = document.createElement("b"), note = document.createElement("span");
    row.className = grade(rep.lowering, coach.target);
    bar.style.width = `${(100 * rep.lowering) / longest}%`;
    time.textContent = `${rep.lowering.toFixed(1)} s`;
    note.textContent = coach.found(rep, coach.report).map((kind) => FAULTS[kind].note).filter(Boolean).join(", ");
    row.append(String(n + 1), bar, note, time);
    return row;
  }));
  replay(coach, reps);
  offer(mine, reps);
  show("done");
  say(`${total}. ${said}`);
}

/** Offers the video of this set, if there is one. */
async function offer(mine, reps) {
  $("film").hidden = !mine.video && !mine.filmError;
  $("save").hidden = $("make").hidden = true;
  clearClip();
  ready();
  if (mine.filmError) $("filmText").textContent = `There is no video of this set: ${mine.filmError.message}`;
  if (!mine.video) return;
  $("filmText").textContent = "Finishing the video...";
  $("again").disabled = $("other").disabled = true; // leaving now would lose the video without asking
  const seconds = (performance.now() - mine.filmed) / 1000, blob = await mine.video.catch(() => null);
  $("again").disabled = $("other").disabled = false;
  if (!blob) return void ($("filmText").textContent = "The video of this set did not work out.");
  film = { blob, name: fileName(mine.coach.counter.exercise, new Date(), blob.type), saved: false, about: { coach: mine.coach, reps, filmed: mine.filmed / 1000 } };
  $("make").hidden = !canHighlight() || !filmedReps().length;
  $("save").textContent = `Save video (${Math.max(1, Math.round(blob.size / 1e6))} MB)`;
  $("save").hidden = false;
  $("filmText").textContent = `It is gone once you start the next set. ${mine.size}; coached at ${Math.round(mine.looks / seconds)} a second.`;
}

async function saveFilm() {
  if (!film) return;
  const mine = film;
  try {
    if (await save(mine.blob, mine.name)) mine.saved = true;
    ready();
  } catch (error) {
    $("filmText").textContent = `Saving did not work: ${error.message}`;
  }
}

/** The reps that are on the video as a whole. */
function filmedReps() {
  const { reps, filmed } = film.about;
  return reps.filter((rep) => rep.began > filmed && rep.ended - filmed < LONGEST - 1);
}

function clearClip() {
  making?.abort();
  making = null;
  if ($("clip").src) URL.revokeObjectURL($("clip").src);
  $("clip").removeAttribute("src");
  $("clip").load();
  $("clip").hidden = $("clipStage").hidden = $("saveClip").hidden = true;
  $("clipText").textContent = "";
}

async function makeClip() {
  if (!film || making) return;
  clearClip();
  const mine = film, { coach, reps } = mine.about, { rules, side, exercise } = coach.counter;
  const best = bestOf(filmedReps(), coach.watch, rules, coach.target);
  const clean = reps.filter((rep) => !coach.found(rep, coach.report).length).length;
  const work = making = new AbortController(), away = () => document.hidden && work.abort();
  const sleep = keepAwake();
  document.addEventListener("visibilitychange", away); // the phone stops the video when the app is left
  $("make").hidden = true;
  $("clipStage").hidden = false;
  $("clipText").textContent = "Making your clip...";
  try {
    await load();
    const blob = await highlight({
      blob: mine.blob, video: $("clipSource"), canvas: $("clipCanvas"), part: plan(best, mine.about.filmed), signal: work.signal,
      detect: (picture) => pose.detectForVideo(picture, performance.now()).landmarks[0],
      hand: exercise === "pushup" ? [11 + side] : [15, 17, 19].map((n) => n + side), // in a push-up the hands stay where they are
      title: EXERCISES[exercise].name, card: numbers(reps, clean, best, coach.target),
      progress: (done) => ($("clipText").textContent = `Making your clip... ${Math.min(99, Math.round(100 * done))}%. Keep the app open.`),
    });
    if (film !== mine) return;
    if (!blob) throw new Error("the app was left in the meantime. Try again and keep it open");
    mine.clip = { blob, name: mine.name.replace(/\.(\w+)$/, `-highlight.${blob.type.split("/")[1]}`), saved: false };
    $("clip").src = URL.createObjectURL(blob);
    $("clip").hidden = $("saveClip").hidden = false;
    $("clip").play().catch(() => { /* the person can press play */ });
    $("saveClip").textContent = `Save clip (${Math.max(1, Math.round(blob.size / 1e6))} MB)`;
    $("clipText").textContent = `Rep ${reps.indexOf(best) + 1}, your best one. It stays on this phone unless you share it.`;
  } catch (error) {
    if (film !== mine) return;
    $("clipText").textContent = `The clip did not work: ${error.message}.`;
    $("make").hidden = false;
  } finally {
    sleep();
    document.removeEventListener("visibilitychange", away);
    if (making === work) making = null;
    if (film === mine) $("clipStage").hidden = true;
  }
}

async function saveClip() {
  const clip = film?.clip;
  if (!clip) return;
  try {
    if (await save(clip.blob, clip.name)) clip.saved = true;
    ready();
  } catch (error) {
    $("clipText").textContent = `Saving did not work: ${error.message}`;
  }
}

/** The buttons that leave this screen. With an unsaved video they ask for a second tap. */
function ready() {
  $("again").textContent = "Next set";
  $("other").textContent = "Another exercise";
}

function leave(button, then) {
  const words = film?.saved ? "Tap again to drop the clip" : "Tap again to drop the video";
  if (film && (!film.saved || making || film.clip?.saved === false) && button.textContent !== words) {
    ready();
    button.textContent = words;
    return;
  }
  film = null;
  clearClip();
  then();
}

/** Shows the best and the worst rep next to each other, judged by what this set was about. */
function replay(coach, reps) {
  const { rules, side } = coach.counter, picked = choose(reps, coach.watch, rules, coach.target);
  $("replay").hidden = !picked;
  if (!picked) return;
  const { best, worst, kind } = picked, text = (rep, name) => [`${name}: rep ${reps.indexOf(rep) + 1}`, ...describe(rep, coach.report, rules, coach.target)].join("\n");
  $("bestText").textContent = text(best, "Best");
  $("worstText").textContent = text(worst, "Worst");
  for (const id of ["best", "worst"]) $(id).classList.toggle("mirror", $("camera").value === "user");
  $("legend").textContent = `Biggest difference: ${FAULTS[kind].name.toLowerCase()}.` +
    (["swing", "elbow"].includes(kind) ? " Grey shows where it started." : kind === "hips" ? " Grey is the straight line." : "");
  const bad = (rep) => FAULTS[kind].found(rep, rules, coach.target);
  stopReplay = play([{ canvas: $("best"), rep: best, bad: bad(best) }, { canvas: $("worst"), rep: worst, bad: bad(worst) }], { kind, side });
}

fill();
$("less").addEventListener("click", () => adjust(-0.1));
$("more").addEventListener("click", () => adjust(0.1));
$("sooner").addEventListener("click", () => wait(-1));
$("later").addEventListener("click", () => wait(1));
$("start").addEventListener("click", start);
$("again").addEventListener("click", () => leave($("again"), start));
$("save").addEventListener("click", saveFilm);
$("make").addEventListener("click", makeClip);
$("saveClip").addEventListener("click", saveClip);
$("stop").addEventListener("click", () => finish(performance.now() / 1000));
$("other").addEventListener("click", () => leave($("other"), () => { stopReplay(); show("setup"); }));

/** Keeps a copy for the gym. A new version that arrived since the last time is switched on now, before anything is started. */
async function keepCopy() {
  const worker = navigator.serviceWorker, { waiting } = await worker.register("./offline.js");
  if (!waiting) return;
  worker.addEventListener("controllerchange", () => { if (!$("setup").hidden) location.reload(); }, { once: true });
  waiting.postMessage("switch");
}
if (navigator.serviceWorker) keepCopy().catch(() => { /* works, but only with a connection */ });
