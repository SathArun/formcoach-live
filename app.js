import { FilesetResolver, PoseLandmarker } from "./vendor/vision_bundle.mjs";
import { Coach, EXERCISES, grade } from "./coach.js";
import { FAULTS, faultsOf } from "./faults.js";
import { choose, describe, play } from "./replay.js";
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
const CHOICES = ["swing", "elbow", "hips", "hold"]; // faults that can be switched off
const looking = () => faultsOf(rules()).filter((kind) => !CHOICES.includes(kind) || $(kind).checked);
const focus = () => $("focus").value || null; // the one fault to work on
const heard = () => (focus() ? [focus()] : looking());
// What the front page explains about the sounds: [name, meaning, how it sounds].
const quoted = (words) => `\u201c${words.replace("'", "\u2019")}\u201d`;
function sounds() {
  const tempo = heard().includes("fast");
  return [
    ["Three beeps", "Get ready. Start lifting when you hear \u201cReady\u201d.", () => [0, 1, 2].forEach((n) => setTimeout(() => chime(...TONES.tick), 600 * n))],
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
let stopReplay = () => {};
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
  for (const id of ["exercise", "camera", "music", "loudness", "aloud"]) {
    const known = [...$(id).options].map((option) => option.value), last = kept.get(id, known[0]);
    $(id).value = known.includes(last) ? last : known[0];
    $(id).addEventListener("change", () => { kept.set(id, $(id).value); refresh(); });
  }
  for (const id of CHOICES) {
    $(id).checked = kept.get(id, "on") === "on";
    $(id).addEventListener("change", () => { kept.set(id, $(id).checked ? "on" : "off"); refresh(); });
  }
  $("focus").addEventListener("change", () => { kept.set(`focus-${$("exercise").value}`, focus() ?? ""); refresh(); });
  refresh();
}

function refresh() {
  const last = kept.get(`focus-${$("exercise").value}`, "");
  $("focus").replaceChildren(new Option("Everything", ""), ...looking().map((kind) => new Option(`Only: ${FAULTS[kind].name.toLowerCase()}`, kind)));
  $("focus").value = looking().includes(last) ? last : "";
  $("focusNote").textContent = focus() ? `During the set you only hear about: ${FAULTS[focus()].name.toLowerCase()}. The summary shows everything.` : "";
  $("target").textContent = `${target().toFixed(1)} s`;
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
  stopReplay();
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
    mine.coach = new Coach(exercise, target(), { say, chime: (kind) => chime(...TONES[kind]), show: display }, { aloud: $("aloud").value === "on", report: looking(), focus: focus() });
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
  show("done");
  say(`${total}. ${said}`);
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
$("start").addEventListener("click", start);
$("again").addEventListener("click", start);
$("stop").addEventListener("click", () => finish(performance.now() / 1000));
$("other").addEventListener("click", () => { stopReplay(); show("setup"); });
navigator.serviceWorker?.register("./offline.js").catch(() => { /* works, but only with a connection */ });
