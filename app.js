import { FilesetResolver, PoseLandmarker } from "./vendor/vision_bundle.mjs";

const $ = (id) => document.getElementById(id);
const ENOUGH = 15; // pictures a second that the counting was tested with
const LONG = 10; // minutes until a phone is properly warm
// Shoulders, elbows, wrists, hips, knees, ankles.
const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
const BODY = [...new Set(BONES.flat())];

let now = null; // the test that is running
let sound = null;

const average = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);
const show = (id) => ["setup", "run", "done"].forEach((name) => ($(name).hidden = name !== id));
const homeScreen = () => navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;

function explain(error) {
  if (error?.name === "NotAllowedError") return "The camera is not allowed. Allow it for this page in the iPhone settings, then try again.";
  if (error?.name === "NotFoundError" || error?.name === "OverconstrainedError") return "I could not find that camera. Try the other one.";
  return `It did not work: ${error?.message ?? error}`;
}

// Sound. iPhones only allow it after a tap, so this is called from one.

function openSound() {
  try {
    if (navigator.audioSession) navigator.audioSession.type = $("music").value;
  } catch { /* an older phone: it decides for itself */ }
  sound ??= new (window.AudioContext || window.webkitAudioContext)();
  sound.resume();
}

function beep() {
  const tone = sound.createOscillator(), volume = sound.createGain(), t = sound.currentTime;
  tone.frequency.value = 880;
  volume.gain.setValueAtTime(0.0001, t);
  volume.gain.exponentialRampToValueAtTime(0.5, t + 0.02);
  volume.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
  tone.connect(volume).connect(sound.destination);
  tone.start(t);
  tone.stop(t + 0.32);
}

function speak(words) {
  if (!window.speechSynthesis) return;
  speechSynthesis.cancel();
  const said = new SpeechSynthesisUtterance(words), asked = performance.now(), test = now;
  said.lang = "en-US";
  said.onstart = () => test?.delays.push(performance.now() - asked);
  speechSynthesis.speak(said);
}

// The screen has to stay on without being touched.

async function keepAwake(test) {
  try {
    const lock = await navigator.wakeLock.request("screen");
    if (now !== test) return lock.release();
    test.lock = lock;
    test.awake = "yes";
    lock.addEventListener("release", () => { if (now === test) test.awake = "was lost"; });
  } catch (error) {
    test.awake = `no (${error.name ?? "not supported"})`;
  }
}

document.addEventListener("visibilitychange", () => {
  if (!now) return;
  if (document.hidden) now.left += 1;
  else keepAwake(now);
});

// The test

async function start() {
  const test = {
    began: 0, second: 0, minute: 0, minutes: [], recent: [], costs: [], delays: [], seen: 0, pictures: 0, left: 0, awake: "no",
    model: $("model").value, delegate: $("delegate").value, camera: $("camera").value, music: $("music").value,
  };
  $("problem").textContent = "";
  $("start").disabled = true;
  $("start").textContent = "Getting ready...";
  openSound();
  try {
    test.stream = await navigator.mediaDevices.getUserMedia({
      audio: false, video: { facingMode: test.camera, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
    });
    const files = await FilesetResolver.forVisionTasks("./vendor");
    test.pose = await PoseLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: `./vendor/pose_${test.model}.task`, delegate: test.delegate },
      runningMode: "VIDEO", numPoses: 1, minPoseDetectionConfidence: 0.5, minTrackingConfidence: 0.6,
    });
    const video = $("video");
    video.srcObject = test.stream;
    show("run"); // a hidden video may not play
    await video.play();
    $("stage").classList.toggle("mirror", test.camera === "user");
    now = test;
    test.stream.getVideoTracks()[0].addEventListener("ended", () => now === test && finish("The camera stopped by itself."));
    await keepAwake(test);
    test.pose.detectForVideo(video, performance.now()); // the first one is always slow, so it does not count
    test.began = test.second = test.minute = test.last = performance.now();
    speak("Ready");
    next(test);
  } catch (error) {
    close(test);
    now = null;
    show("setup");
    $("problem").textContent = explain(error);
  }
  $("start").disabled = false;
  $("start").textContent = "Start";
}

function next(test) {
  if (now !== test) return;
  const video = $("video");
  if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(() => look(test));
  else requestAnimationFrame(() => look(test));
}

function look(test) {
  if (now !== test) return;
  const video = $("video");
  try {
    if (video.videoWidth && (video.requestVideoFrameCallback || video.currentTime !== test.shown)) {
      test.shown = video.currentTime;
      const before = performance.now();
      const found = test.pose.detectForVideo(video, before).landmarks[0];
      const after = performance.now();
      test.costs.push(after - before);
      if (test.costs.length > 300) test.costs.shift();
      test.pictures += 1;
      test.recent.push(after);
      if (found) test.seen += 1;
      draw(video, found);
      if (after - test.second >= 1000) report(test, after, found);
    }
  } catch (error) {
    finish(explain(error));
    return;
  }
  next(test);
}

function draw(video, found) {
  const canvas = $("lines"), pen = canvas.getContext("2d");
  if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
  }
  pen.clearRect(0, 0, canvas.width, canvas.height);
  if (!found) return;
  pen.lineWidth = canvas.width / 130;
  pen.lineCap = "round";
  for (const [a, b] of BONES) {
    pen.strokeStyle = Math.min(found[a].visibility, found[b].visibility) > 0.5 ? "#46dc6e" : "#ffa028";
    pen.beginPath();
    pen.moveTo(found[a].x * canvas.width, found[a].y * canvas.height);
    pen.lineTo(found[b].x * canvas.width, found[b].y * canvas.height);
    pen.stroke();
  }
}

const clock = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

/** Once a second: how fast it goes, over the last 5 seconds. */
function report(test, t, found) {
  test.second = t;
  test.recent = test.recent.filter((at) => t - at < 5000);
  const speed = test.recent.length / Math.min(5, (t - test.began) / 1000);
  $("fps").textContent = speed.toFixed(0);
  $("fps").className = speed >= 20 ? "good" : speed >= ENOUGH ? "off" : "bad";
  const inside = found && BODY.every((k) => found[k].x > 0 && found[k].x < 1 && found[k].y > 0 && found[k].y < 1);
  $("line").textContent = `${clock(t - test.began)} of ${LONG}:00. Screen stays on: ${test.awake}. ` +
    (!found ? "I can't see anyone." : inside ? "I see your whole body." : "Part of you is outside the picture.");
  if (t - test.minute >= 60000) {
    test.minutes.push((test.pictures - (test.counted ?? 0)) / ((t - test.minute) / 1000));
    test.counted = test.pictures;
    test.minute = t;
    if (test.minutes.length >= LONG) finish("");
  }
}

function close(test) {
  test.stream?.getTracks().forEach((track) => track.stop());
  test.pose?.close();
  test.lock?.release();
  $("video").srcObject = null;
}

function finish(problem) {
  const test = now;
  if (!test) return;
  now = null;
  const video = $("video"), size = `${video.videoWidth} x ${video.videoHeight}`;
  const lasted = performance.now() - test.began, overall = test.pictures / (lasted / 1000);
  close(test);
  const slowest = Math.min(overall, ...test.minutes);
  $("verdict").textContent = problem || (slowest < ENOUGH ? "Too slow with these settings. Try Lite tracking." :
    test.minutes.length < LONG ? `Fast enough so far. Let it run for ${LONG} minutes to see if it stays that way when the phone is warm.` :
      "Fast enough, also when warm.");
  $("report").textContent = [
    `Pictures a second: ${overall.toFixed(1)}`,
    `Each minute: ${test.minutes.map((n) => n.toFixed(0)).join(", ") || "less than a minute"}`,
    `Time for one picture: ${average(test.costs).toFixed(0)} ms`,
    `Someone seen in: ${Math.round((100 * test.seen) / Math.max(1, test.pictures))}% of pictures`,
    `Ran for: ${clock(lasted)}`,
    `Voice starts after: ${test.delays.length ? `${average(test.delays).toFixed(0)} ms` : "never started"}`,
    `Screen kept on: ${test.awake}`,
    `Left the page: ${test.left} times`,
    `Settings: ${test.model}, ${test.delegate}, camera ${test.camera} ${size}, music ${test.music}`,
    `Opened from: ${homeScreen() ? "Home Screen" : "browser"}`,
    `Phone: ${navigator.userAgent}`,
  ].join("\n");
  show("done");
}

$("start").addEventListener("click", start);
$("stop").addEventListener("click", () => finish(""));
$("voice").addEventListener("click", () => { openSound(); speak("Six. Slower."); });
$("beep").addEventListener("click", () => { openSound(); beep(); });
$("again").addEventListener("click", () => show("setup"));
$("copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText($("report").textContent);
    $("copy").textContent = "Copied";
  } catch {
    $("copy").textContent = "Press and hold the text to copy it";
  }
  setTimeout(() => ($("copy").textContent = "Copy the result"), 2500);
});
