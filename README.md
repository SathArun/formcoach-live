# formcoach live

A gym coach in the browser of your phone. It follows your body with the camera, counts your reps out loud and corrects you while you lift:
"Six. Too fast."

**Try it: https://satharun.github.io/formcoach-live/** On an iPhone, use Share, then Add to Home Screen. Nothing to install from the App
Store. After the first set it also works without a connection. A new version is fetched while you use the old one, and used the next time you
open the app.

| Pick an exercise | Learn the sounds | During the set | After the set |
|---|---|---|---|
| <img src="docs/start.png" width="210" alt="Start screen: goblet squat, lowering time, Start button and what is tracked"> | <img src="docs/sounds.png" width="210" alt="The list of sounds and what each means"> | <img src="docs/set.png" width="210" alt="During a set: rep 7, Too fast: 1.1 s, Keep elbow still, and the camera picture below"> | <img src="docs/summary.png" width="210" alt="Summary: the best and worst rep as stick figures, and the lowering time and faults of all 8 reps"> |

The person in these pictures is simulated.

> **Beta.** Checked on seventeen videos, fifteen of them of one person. Not medical advice: if something hurts, stop and see a professional.

## What it tracks

For all seven exercises it counts your reps, times the lowering against a target you set, and from rep 4 on notices reps that are clearly
shorter than your first three. Some exercises have more checks:

| | Reps, lowering time, full movement | Swinging | Elbow moving | Stopping at the top | Hips sagging | Depth |
|---|---|---|---|---|---|---|
| Bicep curl | yes | yes | yes | yes | | |
| One-arm row | yes | yes | | yes | | |
| Triceps extension | yes | yes | | | | |
| Romanian deadlift | yes | | | | | |
| Push-up | yes | | | | yes | |
| Goblet squat | yes | | | | | yes |
| Incline dumbbell press | yes | | | | | |

"Clearly shorter" means that about 20% of the movement is missing, or 30% on the incline press. On the row, swinging means your upper body
coming up; on curls and triceps extensions, movement either way counts.

## Work on one thing

Choose what to work on, for example only swing, and you only hear about that during the set. The summary still shows everything.

## Best and worst rep

After the set, your best and worst rep play next to each other as moving stick figures, with what was wrong in orange. Only the positions of
your joints are kept for this, until the next set.

## Record the set

Switch on **Record this set** to also film it, at 30 or 60 pictures a second, 720p and without sound. After the set, **Save video** opens the
share menu of the phone: choose Save Video to put it in Photos, then give it to
[formcoach](https://github.com/SathArun/formcoach) on your computer for the full analysis. An unsaved video is gone once you start the next
set, and only the first 5 minutes are filmed.

## Highlight clip

After a recorded set, **Make highlight clip** turns your best rep into a video of about 10 seconds to show around: once at full speed, once in
slow motion with a glowing skeleton and the path of the weight as a trail of light, and then your numbers. It is made on the phone, and
nobody sees it unless you share it.

## What you hear

You get one correction per rep. If several things are wrong, they take turns. On the start screen you can tap each sound to hear it.

| Sound | Meaning |
|---|---|
| Three beeps, then "Ready" | Hold still in the starting position. Start lifting at "Ready": nothing is counted before it |
| Soft tick | Half a second of lowering has passed |
| Rising chime | You have lowered long enough |
| "Six." | Only the number: that rep was good |
| "Too fast." | You lowered the weight too fast |
| "Not all the way down." (or up) | The rep was clearly shorter than your first three |
| "Go deeper." | Your thighs stayed clearly above level at the bottom of a squat |
| "Don't swing." | Your upper body moved too much |
| "Keep your elbow still." | Your upper arm moved, not only your forearm |
| "Hold the top." | You turned around at once. You only hear this when the rest was right |
| "Hips up." | Your hips sagged in a push-up |

**Time to get in place** on the start screen sets the countdown, from none to 60 seconds. It stays that way for every exercise.

Ticks, depth, swing, elbow, hold and hips can be turned off in the settings, where you also find the loudness, the camera, and what happens to your music.

## Good to know

- **Film from the side,** phone still, around hip height, with your whole upper body and hands in the picture (all of you for deadlifts,
  push-ups and squats). It says so when it cannot see you well.
- **It follows one person.** If the tracker jumps to someone in the background, those movements do not count, but it cannot see your reps
  until it has you back. If you come back in another place, hold still in the starting position until you hear "Ready"; it counts on from there.
  A spot with nobody close behind you works best.
- **It ends the set by itself** when you stand still, or are out of view, for 8 seconds.
- **Private:** the picture stays on the phone, and there is no video unless you ask for one. The page blocks connections to any address but its own, including the
  usage statistics that MediaPipe would otherwise send to Google.
- **How exact:** the lowering time is typically within 0.2 s. Swing and elbow were compared with formcoach on 60 and 28 reps: no false
  alarms, and 2 clear swings missed. Holding the top: 1 false alarm in 4 real holds, so take that one as a hint. Hips: right on all 14 push-ups
  compared. Goblet squat and incline press: all 74 reps of 7 videos counted and none too many, but the rules were tuned on those same videos, all
  of one person. On the press the dumbbell hides the hand, so a single lowering time can be off by half a second or more. Depth: all 24 squats it
  called too high were at least 10° above level in formcoach; it let 5 others pass that were 11° or 12°.
- **Limits:** reps of less than about half the movement (on the press about 60%) are not counted. "Not all the way", and swinging on triceps extensions, have only been
  tested with a simulated person.

## The full analysis: formcoach

This app only checks what can be judged reliably while you lift. For everything else, record your set and give the video to
**[formcoach](https://github.com/SathArun/formcoach)**, which runs offline on your computer:

| | formcoach live | [formcoach](https://github.com/SathArun/formcoach) |
|---|---|---|
| When | while you lift | afterwards, from a video |
| Runs on | your phone's browser | Windows, Mac or Linux |
| Exercises | 7 | 11, adding seated and standing shoulder press, pull-ups and chest-supported incline row |
| Checks | tempo, full movement, depth, swing, elbow, hold, hips | 5 to 7 per exercise, such as depth, lockout, squeeze, hips and head |
| Result | spoken corrections and a short summary | a score out of 100 per rep, what to fix first, and a coached video |
| Remembers | nothing | your progress over time |

## How it works

The tracking is done by [MediaPipe Pose](https://github.com/google-ai-edge/mediapipe), an open-source library from Google. It only says where
your joints are in each picture. Counting reps, timing them and deciding what to say is this app's own code.

```
picture → MediaPipe → 33 body points → angles → movement curve → reps → checks → advice
```

1. **Finding the body.** Two small neural networks work together. A *detector* finds where the person is; it is only needed at the start, or
   when the person was lost. A *landmark model* then places 33 points, such as shoulder, elbow, hip and knee, each with a position and how
   visible it is. Where to look in the next picture follows from the points in the last one, which is what makes it fast. Both networks come
   trained from Google; nothing was trained for this project.
2. **Points become angles.** Plain geometry: the elbow angle comes from shoulder, elbow and wrist, the depth of a squat from the slope of
   the line from hip to knee.
3. **Angles become reps.** Over time a set looks like a row of waves, and each wave is a rep. Waves that are too small, or in the wrong
   position, are ignored, such as putting the weight down.
4. **Reps become advice.** Each rep is measured against limits, such as "thighs level" or "lower for at least 1 second".

[formcoach](https://github.com/SathArun/formcoach) does the same in Python on your computer. MediaPipe's core is written in C++ and its
networks are data files, so Python and JavaScript get the same 33 points in the same order. The ideas carry over; the code is written
separately for each. The big difference is that formcoach sees the whole video, while the phone only knows the past:

| | formcoach (Python) | formcoach live (JavaScript) |
|---|---|---|
| MediaPipe runs as | compiled C++ code inside a Python package | WebAssembly in the browser, with the network on the graphics chip |
| Model | heavy: slower, most accurate | full: lighter, fast enough to use live |
| Speed | minutes per video, split over processor cores | about 29 pictures a second on an iPhone 16 Pro Max |
| Removing jitter | uses the pictures before and after each moment | only knows the past, so it lags very slightly |
| Finding reps | looks at the whole curve, then picks the turning points | follows start, out and back, and decides while you move |
| Result | a score per rep, distances in cm, a coached video | one short spoken correction per rep |
| Also uses | NumPy and SciPy for the maths, OpenCV and FFmpeg for video | the browser's camera, voice, sound and recording; no framework |

What took the most care here:

- **Deciding live.** The app has to be sure a rep is over before it speaks, but quick enough to help with the next one.
- **Hidden joints.** On the incline press the dumbbell covers the wrist and the elbow angle jumps around, so the app follows the height of the
  hand instead.
- **No connection, no leaks.** The phone keeps a copy of the model and the code, so it works offline, and the page may not connect to any
  other address. An update is only used once every file of it has arrived, so weak signal in a gym cannot leave half of it.
- **Checking.** The phone's model was run on real videos, and the reps and times were compared with formcoach's. That shows how well the two
  agree, not that either agrees with a trainer.

## Development

There is nothing to build. `python -m http.server` in this folder, then open `http://localhost:8000`. `npm test` runs the tests, which use a
drawn person. After every change run `npm run stamp`: it writes a new version into `offline.js`, and without it phones keep the old one (a
test checks this). Please do not add videos or tracking data of real people.

`counter.js` finds the reps, `coach.js` decides what to say, `faults.js` lists everything that can be wrong with a rep, `replay.js`
shows the best and worst rep, `record.js` films the set, `highlight.js` makes the clip, `phone.js` does camera, sound and screen, `offline.js` keeps the copy on
the phone, `app.js` ties them together.

## Credits
The lowering targets come from a workout-coach prompt by [Arshman Khalid](https://arshmankhalid.com)
([@arshman on Instagram](https://www.instagram.com/arshman)). Pose tracking by
[MediaPipe](https://github.com/google-ai-edge/mediapipe) 1.5.0 (Apache 2.0): the files in `vendor`, with their [license](vendor/LICENSE)
and [notices](vendor/NOTICE). Own code: [MIT](LICENSE).
