# formcoach live

A tempo coach for the gym, in the browser of your phone. It follows your body with the camera, counts your reps out loud, and tells you
when you lower the weight too fast: "Six. Too fast." While you lower it ticks every half second and chimes when it took long enough,
and it says when a rep stops short of your first three: "Seven. Not all the way down." On curls, rows and triceps extensions
it also tells you not to swing your upper body.

**Try it: https://satharun.github.io/formcoach-live/** On an iPhone, use Share, then Add to Home Screen. After the first set it also works
without a connection.

> **Beta.** Checked on ten videos of two people. The lowering time is typically 0.1 to 0.25 s off, mostly a little short.
> Not medical advice: if something hurts, stop and see a professional.

- **Exercises:** bicep curl, one-arm row, Romanian deadlift, triceps extension, push-up. All filmed from the side, phone still.
- **Private:** nothing is recorded and the picture stays on the phone. The page blocks connections to any address but its own, including the
  usage statistics that MediaPipe would otherwise send to Google.
- It ends the set by itself when you stand still, or are out of view, for 8 seconds.

## Development

There is nothing to build. `python -m http.server` in this folder, then open `http://localhost:8000`. `npm test` runs the tests, which use a
drawn person. Please do not add videos or tracking data of real people.

`counter.js` finds the reps, `coach.js` decides what to say, `phone.js` does camera, sound and screen, `app.js` ties them together.

## Credits
The lowering targets come from a workout-coach prompt by [Arshman Khalid](https://arshmankhalid.com)
([@arshman on Instagram](https://www.instagram.com/arshman)). Pose tracking by
[MediaPipe](https://github.com/google-ai-edge/mediapipe) 1.5.0 (Apache 2.0): the files in `vendor`, with their [license](vendor/LICENSE)
and [notices](vendor/NOTICE). Own code: [MIT](LICENSE).
