# formcoach live

A gym coach in the browser of your phone. It follows your body with the camera, counts your reps out loud and corrects you while you lift:
"Six. Too fast."

**Try it: https://satharun.github.io/formcoach-live/** On an iPhone, use Share, then Add to Home Screen. Nothing to install from the App
Store. After the first set it also works without a connection.

| Pick an exercise | Learn the sounds | During the set | After the set |
|---|---|---|---|
| <img src="docs/start.png" width="210" alt="Start screen: goblet squat, lowering time, Start button and what is tracked"> | <img src="docs/sounds.png" width="210" alt="The list of sounds and what each means"> | <img src="docs/set.png" width="210" alt="During a set: rep 7, Too fast: 1.1 s, Keep elbow still, and the camera picture below"> | <img src="docs/summary.png" width="210" alt="Summary: the best and worst rep as stick figures, and the lowering time and faults of all 8 reps"> |

The person in these pictures is simulated.

> **Beta.** Checked on seventeen videos, fifteen of them of one person. Not medical advice: if something hurts, stop and see a professional.

## What it tracks

For all seven exercises it counts your reps, times the lowering against a target you set, and notices reps that stop short of your first
three. On top of that:

| | Swinging | Elbow moving | Stopping at the top | Hips sagging | Depth |
|---|---|---|---|---|---|
| Bicep curl | yes | yes | yes | | |
| One-arm row | yes | | yes | | |
| Triceps extension | yes | | | | |
| Romanian deadlift | | | | | |
| Push-up | | | | yes | |
| Goblet squat | | | | | yes |
| Incline dumbbell press | | | | | |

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
| Three beeps, then "Ready" | Start lifting |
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

Ticks, depth, swing, elbow, hold and hips can be turned off in the settings, where you also find the loudness, the camera, and what happens to your music.

## Good to know

- **Film from the side,** phone still, around hip height, with your whole upper body and hands in the picture (all of you for deadlifts,
  push-ups and squats). It says so when it cannot see you well.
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

## Development

There is nothing to build. `python -m http.server` in this folder, then open `http://localhost:8000`. `npm test` runs the tests, which use a
drawn person. Please do not add videos or tracking data of real people.

`counter.js` finds the reps, `coach.js` decides what to say, `faults.js` lists everything that can be wrong with a rep, `replay.js`
shows the best and worst rep, `record.js` films the set, `highlight.js` makes the clip, `phone.js` does camera, sound and screen, `app.js` ties them together.

## Credits
The lowering targets come from a workout-coach prompt by [Arshman Khalid](https://arshmankhalid.com)
([@arshman on Instagram](https://www.instagram.com/arshman)). Pose tracking by
[MediaPipe](https://github.com/google-ai-edge/mediapipe) 1.5.0 (Apache 2.0): the files in `vendor`, with their [license](vendor/LICENSE)
and [notices](vendor/NOTICE). Own code: [MIT](LICENSE).
