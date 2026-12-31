---
name: standup-video
description: "Turn finished work into a short animated update video (about 30 to 100 seconds, silent or with a spoken voice and soft sound effects) with the project's own logo, fonts and colors: before/after screenshots, big numbers, lists, progress bars, simple flow drawings. Works for any project, with or without screens. Use whenever someone asks for a standup video, an update video, a video of what is new, what I worked on, a release or sprint recap, a progress video, 'show the team what we did', or wants to add today's changes to such a video. Not for editing filmed clips and not for slides. Trigger: /standup-video [project] [period] [mine|team]"
---

# Standup video

Someone who does not know the project watches it once and knows what changed, also with the sound off. The renderer does the motion and the layout. Your work is choosing what to show and telling the truth about it.

## Steps

1. **Settle four things** from the request and the project, and ask only if a wrong guess would ruin the video:
   - **Whose work.** "What I worked on" is the person who asks (`gh api user` gives the GitHub name): leave other people's work out. "What the team did" is everyone. "What we did" can be both: look at who made the changes, choose, and say which one you chose.
   - **Which days.** Run `date` first. No period: today. "This week": from Monday. "Since" a day: that day included. Use the asker's time zone.
   - **Who watches:** the team, a client, or the public. It decides the words and what must stay out.
   - **Where it goes:** a file, or a page with a link.

2. **In a daily or weekly video, open the JSON of the last one first.** Leave out every topic it had, in scenes, list rows, open points and the recap, also when only its state changed (draft to merged). The same people watch each time. Fill the place with something new.

   **Collect the changes from evidence**, not from memory: merged and open pull requests, commits, release notes, the project's day notes or board. For each change write down what is different *for a person*, its real state (live, merged, approved, built but off, being tested), and for a problem also **what happened, why it happened, and what is different now**. Take the cause from the change's own description.

3. **Choose 5 to 10 scenes with the title, 30 to 100 seconds in all.** The biggest change for people comes first; between equals, the newest. One idea in a scene. Put small things in one or two lists. End with a `recap`: all changes and the big numbers on one screen, like the last slide of an Apple event (`numbers` when there are fewer than about 6 changes). When the user names a change, it is in.

4. **Find pictures.** A real before/after screenshot is the strongest scene. Look for pictures in the pull requests and notes, or take new ones of the running app with made-up data. In a project with health, payment or other private data, draw instead, unless a picture was made with made-up data. Crop to the part that matters. Work that has no screen (a server, a bot, a data job) gets a `flow`, `count`, `bars`, `columns` or `numbers` scene instead. Something that moves is best shown as a `film`: a piece of a screen recording. Never draw a screen that does not exist and show it as real.

   **Show the thing itself, moving.** A new icon set: the icons, flying into the screen (`icons`). A price that was wrong: the price that changes (`story` with `was` and `big`). A missing page: the papers (`pages`). A button that was covered: zoom in on it, `hold` until the voice has named the problem, then wipe to the new one. Nothing fits? Make one yourself with a `custom` scene: read [references/animation.md](references/animation.md) first. One or two of these in a video, for the changes that matter most. Text alone is for small things. Drawings that stand together have one color and one style; leave out logos of other companies (payment cards), they are not part of an icon set.

5. **Set the brand once per project.** It lives in `update-video/brand.json`, in the project's notes or docs folder. If it is not there, make it: logo, two fonts and colors from the project's own code or design file. No brand in the project: no logo, the default fonts, and one color that people know from its slides or app. Check that the fonts have the letters of the video's language.

6. **Write the video's JSON** in that same `update-video/` folder, one file for each video, named by its date (`2026-12-29.json`): the video, the check picture and the page take their names from it. Don't put them in a code repository. All scene types and fields are in [references/scenes.md](references/scenes.md): read it before you write the file. A small working one is in `assets/example/`.

7. **Check, fix, render.** `<skill>` is this skill's folder.
   ```bash
   node <skill>/scripts/render.mjs 2026-12-29.json --check
   ```
   It takes seconds, prints `FIX` lines for text that does not fit, and makes `2026-12-29-check.png`, one picture for each scene. It also makes `2026-12-29-motion.png`, the whole video as small pictures, two for each second. Open both. In the first: is the important part visible, is every word true, is anything cut off? In the second: does something fly over the text, does the camera miss its place, does the change come before the voice explains it, does a scene stand still for long? Then read all words once as somebody who was not there: would they ask "what is that?" or "why?" Fix and repeat. Then:
   ```bash
   node <skill>/scripts/render.mjs 2026-12-29.json
   ```
   A minute of video takes one to two minutes. Run it in the background when the session allows it. If a tool is missing, the script prints the command that installs it: ask before you install.

8. **Hand it over.** Give the file, its length, what is in it, and what you left out. When the user asks for a link, add `--page`: it makes a folder with a web page and the video. Then put it online as a private page with the tools of the session (for example a Claude artifact with the three files of that folder), or give the user the folder. Send it to other people, or make it public, only when the user says so.

## Voice and sound

Silent is the default. When the user wants audio, add `say` to the scenes that need words and `"sound": true`: the script speaks them, makes each scene long enough, and adds soft sound effects that it creates itself.

- The voice gives the big picture, the screen has the details. Never read the screen aloud: no lists, no dates, hardly a number. One short sentence for a scene, some scenes with none, and the sentences together tell one small story, as a colleague would. "One kind of check used to get stuck." "We taught the bot to read it, and almost all of them went through the next day."
- Write names and numbers the way they sound ("sixty percent").
- The words of the voice follow all rules below. The screen must still work alone, because many people watch without sound.
- With several voices to choose from, let the user hear a few first: a small video with one `title` scene for each voice, all saying the same words. A user can also speak it: one sound file for each scene in `recording`.
- You cannot hear the result. Say so, and let the user listen before anybody else gets it.

## Words on the screen

- Say what a person gets, not what the code does. "Going back keeps your cart", not "fix pageshow restore".
- Titles of 2 to 6 words. One short sentence below. Easy words, no PR numbers, no code names.
- State goes in a tag: "Built, still off", "Approved, online tomorrow". Merged is not the same as live. A viewer who tries something that is not live yet stops trusting the video.
- Numbers come from a count or a measurement you can point to; give the user the source of each one in your message. Say so when it was a test. Compare like with like: name both periods, and don't pick the one that looks best. "All" and "every" only when somebody checked all.
- Nobody should need a follow-up question. A problem gets three things, on the screen and in the voice: what happened, why, and what is different now (a `story` scene). Say "most likely" when nobody proved the cause. Say what a thing is before you say that it had a problem ("every night a job adds up the orders"). Leave out what one line cannot explain.
- The first screen says only what this is: "Project update" and the date. No slogan.
- No blame, and nothing about a person's speed or hours.

## What must stay out

The video travels further than its first link. Look for these in every screenshot too: names, addresses, emails, health or payment data of real people (in a health project not even one patient or claim number, and no sum that belongs to one patient), passwords, keys, private addresses of servers, and faults with security or money that are not fixed yet: tell the user about those in your message. This holds for the team too. For a client or the public also leave out internal discussion and other clients. If a picture has any of this, take a new one with made-up data. Do not blur it.

## Adding to an earlier video

Copy the old JSON under the new date, put the new scenes first, and correct old scenes whose state changed ("almost ready" that is live now) and the numbers at the end. Over about 100 seconds, turn the oldest scenes into one list.
