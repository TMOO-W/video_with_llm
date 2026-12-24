# video with llm

Make narrated explainer videos by directing an AI coding agent. You say what you want, look at what it makes, and say what to change. The agent writes the scenes, runs the tools, and writes down every decision you make, so you never have to say it twice.

You do not need to know how to code, edit video, or use a terminal.

## Start

1. Get this folder onto your computer (download it as a ZIP and unpack it, or clone it).
2. Open the folder in a coding agent that can run commands on your computer, such as Claude Code or Codex (desktop app or terminal).
3. Type: **Let's start.**

The agent takes it from there. It checks your computer, installs what is missing with your permission, builds a short demo video on your machine, and then helps you shape your own channel one question at a time.

## What you will be asked for

- Permission to install a few free tools.
- What your videos are about and who they are for. Rough answers are fine, and "I don't know yet" is fine.
- Optional: screenshots of videos or sites whose look you like.
- Your reactions. "Too busy", "hard to read", "I like the second one" are all the direction the agent needs.

## Status

Early. Scenes, stills and video with sound work today. You bring the voice, as your own recording or a file from any voice tool, and the film is cut and timed to it; music and sound effects are optional. A video you already shot works too: captions, text and graphics are laid over it. You watch each version in your browser, stop it where something bothers you, and write what should change right there. Before/after comparison and most of the design baseline are next: see [docs/roadmap.md](docs/roadmap.md).

Everything else in this repository is written for the agent. Start with [AGENTS.md](AGENTS.md) if you want to read along.

## Taking part

Problems, ideas and fixes are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

[MIT](LICENSE): use it, change it and pass it on, for paid work too. It puts no conditions on the videos you make.

Two parts have their own terms:

- The bundled font, Noto Sans JP: [SIL Open Font License](channels/starter/fonts/OFL.txt).
- GSAP, the animation library, is not in this repository; `npm ci` downloads it. It is free, for paid work too, but it is not open source: it may not be used in a no-code animation builder that competes with Webflow. See [its licence](https://gsap.com/standard-license/) before you turn this kit into a product of that kind.
