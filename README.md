# video with llm

**Edit and make videos by telling an AI agent what you want.**

Put captions, titles, graphics, narration and music on video you already shot, or have a whole video drawn from a script. No editing software. No AI-generated footage. And it remembers your corrections, so each video starts closer to what you like.

English | [日本語](README.ja.md)

![Four requests typed by a person and the video changing after each one: a plain first draft about sunlight, then a space look, then a huge number. The second video, about the ocean, has both from its first draft.](docs/media/directing.gif)

<sub>What directing looks like. The videos in it, and the animation itself, were made with this kit.</sub>

## Is this for you?

Yes, if one of these sounds like you:

- You want to make videos, but you cannot use editing software and do not want to learn.
- You already have a clip or a voice recording, and want captions, titles and graphics on it.
- You do not want the look of AI-generated footage. You want clean graphics, and text and numbers that come out exactly as written.
- You want your videos to look like *yours*, not like a template.

People can use it for titles and captions on their own footage, a product or shop introduction, a how-to built on a screen recording, a YouTube explainer, or a vertical short.

Look elsewhere if you want realistic scenes or a talking avatar made by AI, or a finished video from one sentence with no say in it.

## Start

You need a coding agent that can run commands on your computer, such as Claude Code or Codex (the desktop apps are fine). Paste this into it:

```text
Get https://github.com/TMOO-W/video_with_llm and put it in a new folder on my computer, somewhere it can stay.
Read its AGENTS.md, and let's start. I have never edited a video.
```

The agent takes it from there. It checks your computer, installs what is missing with your permission (two free programs, Node.js and FFmpeg), makes a short sample video on your machine, and then helps you shape the video you want, one question at a time. "I don't know yet" is a fine answer to any of them.

Next time, open that folder in the agent and say "let's continue".

<details>
<summary>Without a link: download it yourself</summary>

Press **Code**, then **Download ZIP**, unpack it, open the folder in your agent and type "Let's start."
</details>

## How a video gets made

1. **You say what it is about.** Bring your own script, or work one out with the agent. If you have footage or photos, hand them over too.
2. **You see pictures first.** Stills take seconds to make. Pick the one you like, or say what bothers you.
3. **You bring the voice.** A phone recording is enough: read the script in one go with a short pause after each line, and the kit cuts it up for you. A file exported from a voice tool works as well, and so does the voice already in your footage. The pictures are timed to it. A silent video with captions works too.
4. **You watch it and point.** Stop the video, mark the spot, write what you want. Plain words are enough.

   ![The review screen: a paused video with a box drawn around a number, and a note that says "The number is the star. Huge."](docs/media/review.webp)

5. **The agent fixes that spot, and writes down what it learned.**

## Why it gets easier

What you decide is kept in your channel's folder, in plain files. The next session reads them first, even if it is a different agent. For example:

| You say | What is kept | In the next video |
|---|---|---|
| "Too busy." | One thing moves at a time | It is drawn that way from the first draft |
| "Say *viewers*, not *users*." | A check for that word | The kit warns the agent before you see it |
| "This opening is good." | Approved, do not change | It stays as it is unless you ask |

It starts empty on purpose: no house style to fight, only yours. Agents still make mistakes. When the same correction is needed twice, the rule was not good enough, and it gets rewritten.

## Questions

### Is this an AI video generator?

Not the usual kind. No image or video model is involved. An agent writes the code that draws each scene (text, shapes, charts, movement), and a browser films it frame by frame. That is why letters and numbers come out as written, and why one detail can change while everything else stays the same.

### Do I need to code, or use a terminal?

No. The agent does that part. You answer questions, look and listen.

### What does it cost?

The kit is free and open source, and needs no API key or subscription of its own. What you pay for is the coding agent itself, usually a monthly plan with its maker.

### Can I use my own footage or photos?

Yes. Lay captions, titles and graphics over a video you already shot, pick the parts you want and put them in a new order, or show them inside a drawn scene.

### Does it make Shorts?

Yes. Landscape (1920×1080) and portrait (1080×1920), as MP4. It also writes subtitle files, a chapter list and a draft of the description.

### Which languages?

The agent talks to you in yours. The included font covers Latin letters and Japanese; for other scripts the agent adds a font. So far it has been tried in English and Japanese.

### Windows, Mac or Linux?

Run from start to finished video on Windows, and on Linux inside Windows (WSL). It is written for Mac and Linux too, but has not been tried there yet. If you do, [tell us how it went](https://github.com/TMOO-W/video_with_llm/issues).

### How is it different from HyperFrames or Remotion?

Those turn code into video, and are made for people or agents who know what they want to build. This kit uses HyperFrames for that step and adds what a beginner lacks: someone who leads, a screen to point at what is wrong, and a memory for your decisions.

### May I earn money with the videos?

Nothing in this kit's licence limits what you do with them. The rules of the platform you publish on still apply.

## Status

Early, and working. What it can do today and what is missing is listed openly in [docs/roadmap.md](docs/roadmap.md). Everything else in this repository is written for the agent; start with [AGENTS.md](AGENTS.md) if you want to read along.

## Taking part

Problems, ideas and fixes are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). If you made a video with it, show it to us in an issue.

## Licence

[MIT](LICENSE): use it, change it and pass it on, for paid work too. It puts no conditions on the videos you make. The included font and the animation library it downloads have their own terms: [docs/licences.md](docs/licences.md).
