# formcoach live

A small web page that will count reps and time the lowering during a set, using the phone's camera. **For now it is only a test page**: it
shows whether a phone can follow a body fast enough, for long enough.

- Runs in the browser. Nothing to install, and it can be added to the Home Screen.
- The camera picture stays on the phone and nothing is recorded. The page blocks connections to any address but its own, including the
  usage statistics that MediaPipe would otherwise send to Google.
- Not medical advice: if something hurts, stop and see a professional.

To try it on a computer: `python -m http.server` in this folder, then open `http://localhost:8000`. There is nothing to build.

## Credits
The lowering targets come from a workout-coach prompt by [Arshman Khalid](https://arshmankhalid.com)
([@arshman on Instagram](https://www.instagram.com/arshman)). Pose tracking by
[MediaPipe](https://github.com/google-ai-edge/mediapipe) 1.5.0 (Apache 2.0): the files in `vendor`, with their [license](vendor/LICENSE)
and [notices](vendor/NOTICE). Own code: [MIT](LICENSE).
