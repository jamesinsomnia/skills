# The JSON file of a video

Paths count from the folder of the JSON file. `\n` in a title starts a new line (not in `list` and `bars`: their title is one line). Text is shown as it is written: no HTML.

```json
{
  "title": "What is new, 29 December",
  "note": "Shown under the title on the web page. Optional.",
  "out": "update-2026-12-29.mp4",
  "brand": "brand.json",
  "tempo": 1.25,
  "pause": 0.5,
  "voice": { "name": "af_heart", "speed": 1.12 },
  "scenes": [ { "type": "title", "title": "What is new", "text": "Project · 29 December" } ]
}
```

## Brand

An object, or the path of a JSON file that several videos share (paths in that file count from that file).

| Field | What | Without it |
|---|---|---|
| `logo` | SVG or PNG that is readable on `bg` | no logo |
| `bg`, `ink` | background and text | dark, near white |
| `accent`, `onAccent` | the one strong color, and text on it | yellow, black |
| `title` | color of titles, if `accent` is hard to read on `bg` (often on a light background) | `accent` |
| `titleFont`, `textFont` | a font file (`.woff2`, `.ttf`, `.otf`), or the name of a Google font (needs internet; a `FIX` line says when it did not load) | Archivo, which also has Vietnamese letters |

## Sound

| Field | Where | What |
|---|---|---|
| `say` | in a scene | what the voice says; the scene becomes long enough for it |
| `recording` | in a scene | a sound file of a person speaking, in place of `say` |
| `voice` | top level | `{ "name": "af_heart", "speed": 1.12 }` (1 is calm, above 1.2 is hard to follow). Natural voices, on every computer after one install (the script prints the command; ask first, about 500 MB): `af_heart` and `af_bella` (American women, the best two), `bf_emma` (British woman), `am_michael`, `am_fenrir` (American men), `bm_george` (British man). Or a voice of the Mac: `{ "name": "Samantha", "rate": 175 }`, names with `say -v '?'` |
| `pause` | top level | seconds between the end of the voice and the next scene, the same in all scenes. 0.5 is lively, 2 is calm. Without it a scene stays until its text can be read |
| `tempo` | top level | how fast everything moves: 1 without it, 1.25 is lively. The voice has its own `speed` |
| `sound` | top level | `true`: sound effects, also without a voice. `false`: a voice without effects |

## Scenes

Every scene also takes `seconds` (the default follows the amount of text; set it when a scene feels too fast) and `out`: `push`, `wipe` or `none`, how it leaves.

| `type` | For | Fields |
|---|---|---|
| `title` | the opening | `title`, `text` |
| `shot` | something people can see | below |
| `flow` | how something works, work without a screen: one straight line, no branches | `title`, `text`, `tag`, `items`: 2 to 5 boxes, a string or `{ "text", "on": true }` for the box that matters |
| `count` | a number of real things, one square each, 60 at most | `title`, `text`, `to`, and one of: `of` (the whole: `to: 20, of: 22`), `from` (what it was before, smaller than `to`) |
| `list` | small changes | `title`, `text`, `items`: 6 at most, a string (gets a check mark) or `{ "text", "tag": "Merged", "on": true }` |
| `bars` | progress, or before against after (over time: `columns`) | `title`, `text`, `items`: `{ "label", "value" }`, `unit` (default `%`), `max` (a full bar; default 100 for `%`, else the biggest value), `note` |
| `columns` | how one number changes over days, weeks or months, 3 to 12 columns | like `bars`; `max` is by default the biggest value, and every column starts at 0. `"light": true` on an item that is not finished yet (say so in `note`) |
| `numbers` | the end, 1 to 3 big numbers | `items`: `{ "value", "label", "unit", "before" }` (`before` is a sign in front, such as `$`; a `value` in quotes is shown as it is and does not count up), `text` |
| `recap` | the end: everything on one screen, like the last slide of an Apple event | `items`: 8 to 15 tiles, see below |
| `story` | a problem, so that nobody has to ask: what happened, why, now | `title`, `items`: 2 or 3 cards `{ "label", "text", "icon": "x.svg" }`, or `"big": "$48"` in place of the icon (`"was": "$55"` is struck out first), `"on": true` on the last. `tag`, `note` |
| `icons` | a new icon set | `title`, `text`, `tag`, `old` and `icons` (folders of plain `.svg` files, one color, no company logos), `labels` (two lines: about the old ones, about the new ones), `before` and `after` (the same phone screen), `land`: icons that fly to their place, `{ "icon": "Search", "at": [x, y], "size": 0.06, "white": true }` in parts of the screen, `zooms`: `[[x, y, 2]]` |
| `custom` | an animation of its own, for the one or two changes that deserve it | `file`: a `.js` file next to the JSON, `title`, `text`, `tag`, `pictures`: `{ "name": "x.png" }`, `drawings`: a folder of `.svg` files. How to make one that is smooth: [animation.md](animation.md) |
| `pages` | paper: which page is missing | `title`, `text`, `items`: `"Page 1"` or `{ "text": "Page 2 is missing", "missing": true }` |

`shot`, `flow` and `count` also take `tag` (the state), `tagOn: true` (strong color) and `chips` (2 to 4 short words).

### shot

- `film`: a piece of a screen recording that plays in the frame: `{ "file": "rec.mp4", "from": 1, "to": 6, "speed": 1 }` (seconds). The scene lasts as long as the piece. The best way to show something that moves: cut one idea out for each scene.
- Or pictures, one of the three: `image` · `before` and `after` (a line wipes from one to the other; same size and same scroll position) · `images` (2 to 4 steps, one after the other).
- `frame`: `phone` (default) for a phone screenshot, `wide` for everything else.
- `focus`: `[x, y]`, the point the camera moves to, as parts of the frame: `[0.5, 0.5]` is the middle, `[0, 0]` the top left. `zoom`: 1.45 without it.
- `mark`: `[x, y, width, height]`, a box around the thing to see, also in parts of the frame.
- `top`: how far a tall picture is scrolled, in frame heights (`0.5` = half a frame down).
- `hold`: seconds before the line wipes from `before` to `after`, so that the voice can name the problem first. With `focus` the camera goes there first.
- `beforeLabel`, `afterLabel`: in place of "Before" and "Now". Use "New" when it is not live yet.

Pictures at two or three times the screen size stay sharp when the camera zooms. The frame shows the top part of a picture that is taller than the frame.

### recap

The last scene of most videos. A grid of 6 columns and 4 rows; the tiles must fill all 24 places (the check says how many are filled). They pop in one after the other, in the order of `items`, so put the middle one first.

```json
{ "type": "recap", "say": "That's our day, all in one picture.", "items": [
  { "at": [3, 2], "size": "2x2", "look": "accent", "big": "30 Dec", "text": "What we did today" },
  { "at": [1, 1], "size": "1x2", "phone": true, "image": "search.png", "text": "Search while you type", "tag": "Draft" },
  { "at": [2, 1], "big": 10, "text": "changes merged" } ] }
```

| Field | What |
|---|---|
| `size`, `at` | columns x rows (`1x1` without it), and the place of its top left corner: `[column, row]`, from 1. Without `at` the tiles fill the gaps by themselves |
| `big`, `unit` | a number that counts up, or one short word |
| `text`, `tag` | 2 to 5 words, and the state. A tile that is not live yet needs its `tag`: people take a picture of this slide |
| `image`, `focus` | a picture below the text. It fills the tile, so cut out the one detail that matters: about 4:1 for `2x1`, 7:4 for `1x1`. `focus` is the part that stays in view, `[0.5, 0]` (top) without it |
| `phone` | `true`: a tall phone screenshot, cut off at the bottom. For `1x2` |
| `look` | `accent` (one tile, the middle), `light` (3 to 5 tiles, spread out), or nothing |
| `logo` | `true`: the logo of the brand in the tile. Check that it is readable on that color |

Mix pictures, big numbers and short lines: about a third of each. Only things that the video showed, or that are true without a word more.
