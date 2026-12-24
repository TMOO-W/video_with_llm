# How it works

Read when: the director asks how a folder of text files becomes a video, or at onboarding stage 0.

Explain it with what they have just seen, in their language, in three sentences at most. Go deeper only if they ask.

## The short version

1. A video starts as a **script**: a text file with the lines to be spoken, grouped into scenes.
2. Each scene is a small **web page**. The same technology that draws websites draws the titles, lists and charts, and moves them.
3. A hidden **browser films the page**, thirty pictures for every second, and the pictures are joined into a video file.

Because everything is text, changing a video means changing a line and building again. Nothing is dragged around in an editor, and the agent can do all of it.

## The parts

| Part | What it is | Where |
|---|---|---|
| Script | What is said, scene by scene | `episodes/<name>/script.md` |
| Channel | Everything that makes one show itself: colors, fonts, scenes, voice, sounds, rules | `channels/<name>/` |
| Scene | A reusable kind of picture (title, list, number, comparison, …) | `channels/<name>/scenes.mjs` |
| Build | Decides the time of every line and every movement, and writes the page | `tools/build.mjs` |
| Footage | The director's own video and pictures, shown in a scene or as the whole film under captions and graphics | `episodes/<name>/media/`, `docs/footage.md` |
| Voice | The director's narration, cut into one sound file per spoken line. The film takes its timing from it | `tools/voice.mjs`, `episodes/<name>/voice/` |
| Still | A picture of one moment. Free and instant | `tools/still.mjs` |
| Render | The filmed video | `tools/render.mjs` |
| Review screen | A page in the director's browser: watch, stop, point, write what to change | `tools/review.mjs`, `docs/review.md` |
| Knowledge | The director's decisions, written down as rules | `channels/<name>/knowledge/` |

## Why it gets better with use

Each time the director corrects something, the agent writes the correction down as a rule for that channel. Rules a machine can check become automatic checks. The next video starts with all of them already applied, so the same note is never needed twice.

## What it is not

It does not invent a show on its own. The director decides what is said and how it should feel; the agent does the labor and keeps the memory.
