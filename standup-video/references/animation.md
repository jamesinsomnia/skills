# Animations that are smooth and say something

The `icons` scene is the model: the old icons fall in, shrink away, the new ones draw themselves, fly to their places in the real screen, and the camera goes in to look. It works for one reason: **the viewer follows one thing from the problem to the place where it is used.** The same idea fits any change.

## 1. Find the thing and its way

Write one sentence before any code: *"The [thing] goes from [before] to [now], and lands in [the place where people meet it]."* Then cut it into 3 to 5 beats:

| Beat | What the viewer sees | In the icon scene |
|---|---|---|
| Before | the old state, with its problem visible | 77 icons, all different, a bit crooked |
| It leaves | the old state goes away for a reason | they are pulled into the middle |
| New | the new state is built in front of the eyes | 32 icons draw themselves in a straight grid |
| It lands | the same things travel to their real place | they fly into the phone |
| Look | the camera goes there and rests | zoom on the header, then on the + buttons |

Ideas for other changes:

| Change | Thing that moves |
|---|---|
| Several places became one | the cards fly from their corners into one list |
| Something is faster | two dots start together on two lines, one arrives early |
| A step is gone | the boxes stand in a row, one drops out, the others close the gap |
| Wrong before, right now | the value itself: struck out, the new one comes up in its place (`story`) |
| A job runs by itself | a ball goes from station to station, and each one lights up |
| A button moved, a bar is gone | the piece of the real screenshot, cut out, travels to its new place |

Can't write the sentence? Then use a `shot` or a `story`. Movement that explains nothing is noise.

## 2. What makes it smooth

- **Move only `transform`, `opacity` and `clip-path`.** Never `left`, `width` or `font-size`: text and edges shake.
- **Put a thing where it ends, and start it from where it was** (`k.fly` does it). The end is then exactly right.
- **One thing stays the same thing.** Don't fade it out here and in there: let it travel. That is most of the magic.
- **The easing follows the job.** Arrive: fast, then a soft stop (`k.ARRIVE`). From one place to another: soft on both ends (`k.TRAVEL`). Leave: slow, then gone (`k.LEAVE`). Linear only for a very slow camera or a light beam.
- **Times, in seconds:** arrive 0.5 to 0.8, travel 0.7 to 1, leave 0.3 to 0.5, camera 1.
- **Not all at once.** Many small things: 0.02 to 0.04 between them, the whole group in about one second. A few things that people must follow: 0.2 to 0.3.
- **Beats overlap a little:** the next starts 0.2 to 0.3 before the last one ends. No empty screen between them.
- **Then rest.** After a landing or a zoom nothing moves for a second. Without the rest nobody sees what happened.
- **One thing to look at.** While something flies, no text comes in and the camera stands still. Text comes when the way is free, and nothing flies over it.
- **Sound at the landing,** not at the start: `pop` for each thing (a little higher each time), `whoosh` for a big move, one `chime` for the best moment.
- **Small life, not chaos:** a turn of 5 to 15 degrees on the way in, a ring at the landing. One color and one style for things that belong together.

## 3. Make it fit the voice

`k.len` is the length of the scene, which follows the voice. Place the beats as parts of it, with a lower limit: `const two = Math.max(1.8, k.len * .3)`. The voice names the problem while the old state is on the screen, and the new state comes with the word "now".

## 4. The file

A `custom` scene runs a file next to the JSON. The stage is 1920 x 1080; `k.text` takes the left side (up to x = 870), so let the picture live from x = 910 on, or use the full stage first and bring the text in later. All times count from the start of the scene.

| | |
|---|---|
| `k.add(html)` | puts an element on the stage and returns it. Give it `position:absolute` and its final place |
| `k.move(el, frames, start, seconds, easing)` | keyframes, like `element.animate`. The first move of an element also holds before it starts. For a second move of the same element add `'forwards'` as the last value |
| `k.fly(el, [x, y, scale], start, seconds)` | the element comes from that point to its own place |
| `k.zoom(x, y, scale, start)` | the camera brings that point to the middle of the right side |
| `k.draw(el, start, seconds)` | the lines of an SVG draw themselves |
| `k.count(start, value, seconds, v => ...)` | a number counts up |
| `k.text(start)`, `k.head(start)` | the title, text and tag of the scene: on the left, or as one line on top |
| `k.sound(name, start, value)` | `pop` (0 to 11, the height), `whoosh` (seconds), `tick`, `chime` |
| `k.every(t => ...)` | for what keyframes cannot do: called for each frame |
| `k.pictures`, `k.drawings`, `k.scene`, `k.len` | what the JSON gave, and the length |
| `k.warn(text)` | a `FIX` line in the check |

Colors come from the brand: `var(--ac)` strong, `var(--on)` text on it, `var(--ink)` text, `var(--panel)` a box, `var(--edge)` its line, `var(--T)` the title font.

**The frames are made out of order, on several pages.** So everything must follow from the time alone: no `Math.random()`, no `setTimeout`, no CSS `transition`, no counting inside `k.every`. For things that should look random, use the index: `(i * 37 % 17 - 8) * 2` degrees.

`assets/example/one-list.js` is a small complete one: three inboxes become one list.

## 5. Look at the movement

`--check` makes the `-motion.png` picture, two frames a second. Go through it like a film: can you tell the story from the pictures alone? Is a frame empty, does something cover the text, is the camera off its target, is there a rest after each landing? Something wrong at one moment: change that time, check again. Don't render before it is right.
