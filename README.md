# Skills

Skills for Claude Code that the team shares.

| Skill | What it does |
| --- | --- |
| [standup-video](standup-video/SKILL.md) | Makes a short animated video of what you did: pull requests become scenes with pictures, numbers and a spoken voice |

## Install

You need access to this repo first: ask James.

### With a prompt

Paste this into Claude Code:

```text
Install the standup-video skill for me from https://github.com/jamesinsomnia/skills (a private repo, I have access).

1. Clone the repo to ~/skills. If it is already there, pull the newest version.
2. Link ~/skills/standup-video to ~/.claude/skills/standup-video. On Windows, copy the folder instead. If something is already at that place, stop and ask me.
3. Check that I have Node 20.11 or newer, ffmpeg, and Playwright with Chromium. Tell me what is missing, and ask me before you install anything.
4. Test it: run scripts/render.mjs of the skill on assets/example/video.json with --check, and show me the picture it makes.
5. The voice needs about 500 MB more. Ask me if I want it.

At the end, tell me in two lines how to make my first video.
```

### By hand

```bash
git clone https://github.com/jamesinsomnia/skills.git ~/skills
mkdir -p ~/.claude/skills
ln -s ~/skills/standup-video ~/.claude/skills/standup-video
```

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

- Node 20.11 or newer
- `ffmpeg` (Mac: `brew install ffmpeg`)
- Playwright with Chromium. The first run prints the command that installs it
- Only for the voice: about 500 MB, once. The first run with a voice prints the command

The first time in a project, Claude makes a small brand file with your logo, fonts and colors. After that, all videos of the project look the same.

**Before you share a video:** listen to it once, because Claude cannot hear the voice. Look for customer data in the pictures too.

The scenes of the example in `standup-video/assets/example`:

![Six example scenes: a title, a flow, a count, a list, bars and big numbers](docs/standup-video.png)
