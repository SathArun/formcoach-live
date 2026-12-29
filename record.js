// Films the set, if that was asked for. The video stays in memory until the person saves it or starts the next set.

const TYPES = ["video/mp4;codecs=avc1.640028", "video/mp4;codecs=avc1", "video/mp4", "video/webm"]; // iPhones make mp4
export const LONGEST = 5 * 60; // seconds: a video takes up to 1.1 MB of memory for each

export const canRecord = () => Boolean(window.MediaRecorder && TYPES.some((type) => MediaRecorder.isTypeSupported(type)));

/** Starts filming. Returns `stop()`, which resolves to the video as a Blob, or null if there is none. */
export function record(stream, fps) {
  const parts = [], mimeType = TYPES.find((type) => MediaRecorder.isTypeSupported(type));
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: fps > 30 ? 9e6 : 6e6 });
  const ended = new Promise((done) => {
    recorder.onstop = recorder.onerror = done;
  });
  recorder.ondataavailable = ({ data }) => data.size && parts.push(data);
  recorder.start(1000);
  const limit = setTimeout(() => recorder.state !== "inactive" && recorder.stop(), 1000 * LONGEST);
  return async () => {
    clearTimeout(limit);
    if (recorder.state !== "inactive") recorder.stop();
    await Promise.race([ended, new Promise((done) => setTimeout(done, 3000))]);
    return parts.length ? new Blob(parts, { type: mimeType.split(";")[0] }) : null;
  };
}

/** For example curl-2026-12-29-1830.mp4 */
export function fileName(exercise, when, type) {
  const two = (n) => String(n).padStart(2, "0");
  return `${exercise}-${when.getFullYear()}-${two(when.getMonth() + 1)}-${two(when.getDate())}-${two(when.getHours())}${two(when.getMinutes())}.${type.split("/")[1]}`;
}

/** Hands the video to the phone. Has to be called from a tap. Resolves to false if the person changed their mind. */
export async function save(blob, name) {
  const file = new File([blob], name, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (error) {
      if (error.name === "AbortError") return false;
      throw error;
    }
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  return true;
}
