# Skills

Skills for Claude Code.

| Skill | What it does |
| --- | --- |
| [standup-video](standup-video/SKILL.md) | Makes a short animated video of what you did: pull requests become scenes with pictures, numbers and a spoken voice |

## Install

### With a prompt

Paste this into Claude Code:

```text
Install the standup-video skill for me from https://github.com/jamesinsomnia/skills.

1. Clone the repo to ~/skills. If it is already there, pull the newest version.
2. Link ~/skills/standup-video to ~/.claude/skills/standup-video. On Windows, copy the folder instead. If something is already at that place, stop and ask me.
3. Check that I have Node 20.11 or newer, ffmpeg, and Playwright with Chromium. Tell me what is missing, and ask me before you install anything.
4. Test it: run scripts/render.mjs of the skill on assets/example/video.json with --check, and show me the picture it makes.
5. Install the voice (about 500 MB, once): npm install --prefix ~/.cache/update-video-voice --ignore-scripts kokoro-js@1.2.1
6. Test the voice: make a video with one title scene that has a "say" text, and give me the file to listen to. The first run downloads the voice itself (about 90 MB).

At the end, tell me in two lines how to make my first video.
```

### By hand

```bash
git clone https://github.com/jamesinsomnia/skills.git ~/skills
mkdir -p ~/.claude/skills
ln -s ~/skills/standup-video ~/.claude/skills/standup-video
```

The tools it needs, once (on a Mac):

```bash
brew install node ffmpeg
npm install --prefix ~/.cache/update-video playwright
npx --prefix ~/.cache/update-video playwright install chromium
```

The voice, once (about 500 MB, any computer). It runs on your own computer, free and without an account:

```bash
npm install --prefix ~/.cache/update-video-voice --ignore-scripts kokoro-js@1.2.1
```

The first video with a voice also downloads the voice itself, so it takes a little longer. Leave this step out if you only want silent videos.

Start a new Claude Code session. To get a newer version later: `git -C ~/skills pull`.

On Windows, copy the `standup-video` folder to `%USERPROFILE%\.claude\skills\` instead of the `ln` line.

## standup-video

In a project folder, type for example:

```text
/standup-video
/standup-video this week, only my work, with a voice
/standup-video for the client, since Monday
```

Claude collects the changes from GitHub and your notes, chooses the scenes, checks every picture and gives you an `.mp4` file. Nothing is sent to anybody.

It needs:

- Node 20.11 or newer, `ffmpeg`, and Playwright with Chromium
- For the voice: `kokoro-js`, see Install. To hear one, say "with a voice". The default is Heart, an American woman; five more are in [scenes.md](standup-video/references/scenes.md#sound)

The first time in a project, Claude makes a small brand file with your logo, fonts and colors. After that, all videos of the project look the same.

**Before you share a video:** listen to it once, because Claude cannot hear the voice. Look for customer data in the pictures too.

The scenes of the example in `standup-video/assets/example`:

![Six example scenes: a title, a flow, a count, a list, bars and big numbers](docs/standup-video.png)

## Licence

[MIT](LICENSE). The voice (Kokoro) is a separate download with its own licence, Apache 2.0.
