// What the phone does: sound, voice, the camera and keeping the screen on.

let sound = null;
let loudness = 0.5;

/** iPhones only allow sound after a tap, so call this from one. `music` is "ambient" (alongside) or "transient" (turned down). `loud`: 0 to 1. */
export function openSound(music, loud) {
  loudness = loud;
  try {
    if (navigator.audioSession) navigator.audioSession.type = music;
  } catch { /* an older phone decides for itself */ }
  sound ??= new (window.AudioContext || window.webkitAudioContext)();
  sound.resume();
}

/** Short tones, one after the other. `softly`: 0 to 1, compared to the voice. */
export function chime(pitches, softly = 1) {
  if (!sound) return;
  pitches.forEach((pitch, n) => {
    const tone = sound.createOscillator(), volume = sound.createGain(), t = sound.currentTime + 0.11 * n;
    tone.frequency.value = pitch;
    volume.gain.setValueAtTime(0.0001, t);
    volume.gain.exponentialRampToValueAtTime(0.5 * loudness * softly, t + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    tone.connect(volume).connect(sound.destination);
    tone.start(t);
    tone.stop(t + 0.24);
  });
}

/** Say this now. Whatever was still being said is out of date. */
export function speak(words) {
  if (!window.speechSynthesis) return;
  if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();
  const said = new SpeechSynthesisUtterance(words);
  said.lang = "en-US";
  said.rate = 1;
  said.volume = loudness;
  speechSynthesis.speak(said);
}

export function openCamera(facing) {
  if (!navigator.mediaDevices) throw new Error("this browser gives no access to the camera.");
  return navigator.mediaDevices.getUserMedia({
    audio: false, video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
  });
}

/** Keeps the screen on until the returned function is called. */
export function keepAwake() {
  let lock = null, over = false;
  const ask = async () => {
    if (over || document.hidden) return;
    try {
      const got = await navigator.wakeLock.request("screen");
      if (over) got.release();
      else lock = got;
    } catch { /* not possible here: the phone follows its own settings */ }
  };
  document.addEventListener("visibilitychange", ask); // the phone drops it when the app is left for a moment
  ask();
  return () => {
    over = true;
    document.removeEventListener("visibilitychange", ask);
    lock?.release();
  };
}

export function explain(error) {
  if (error?.name === "NotAllowedError") return "The camera is not allowed. Allow it for this app in the iPhone settings, then try again.";
  if (error?.name === "NotFoundError" || error?.name === "OverconstrainedError") return "I could not find that camera. Try the other one.";
  return `It did not work: ${error?.message ?? error}`;
}

const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];

export function draw(canvas, video, points) {
  const pen = canvas.getContext("2d");
  if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
  }
  pen.clearRect(0, 0, canvas.width, canvas.height);
  if (!points) return;
  pen.lineWidth = canvas.width / 130;
  pen.lineCap = "round";
  pen.strokeStyle = "#46dc6e";
  for (const [a, b] of BONES) {
    if (Math.min(points[a].visibility, points[b].visibility) < 0.5) continue;
    pen.beginPath();
    pen.moveTo(points[a].x, points[a].y);
    pen.lineTo(points[b].x, points[b].y);
    pen.stroke();
  }
}
