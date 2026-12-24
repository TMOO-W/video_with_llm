# Setup: make this computer ready

Read when: onboarding stage 0 or 1, the doctor reports something missing, or the folder moved to another computer.

You install; the director approves. Before each install say in one sentence what it is and why it is needed. After each, run `node tools/doctor.mjs` again. Programs installed on the computer (Node.js, FFmpeg, Docker) need the director's yes. `npm ci` only fills this folder's `node_modules` and needs a one-line heads-up, not a yes. The doctor is the source of truth: it prints the exact next command for this operating system.

## Find out where you are

Check these before anything else, and record the answers in `STATUS.md`.

1. **Local or cloud?** You must be running on the director's own computer, with this folder on its disk. If you are in a cloud or remote session (no access to their files, a fresh Linux box instead of their PC), stop: have them switch to a local session and open this folder. In the Claude desktop app this is chosen where the session's environment is selected; a local session "runs on your machine with direct access to your files".
2. **Which OS and shell?** Run `node -v` and look at what answered. On Windows you may be in PowerShell or Git Bash; both work. Every tool here is started as `node tools/<name>.mjs …`, which is the same line in every shell.
3. **Which app?** If you cannot tell whether the director is in a desktop app or a terminal, ask them once. It decides how you show results.
4. **Can you see images?** As soon as the first stills exist, try reading one. If you cannot, say so and rely on the director's eyes for every visual check.
5. **How will the director see results?** Give the full path of each still or clip in the form their file manager understands. Under WSL that is the Windows form: `/mnt/c/Users/me/…` is `C:\Users\me\…`, and `explorer.exe .` run inside a folder opens it for them. If your app can open files or has a preview or browser pane, use it. Otherwise ask them to open the file themselves.

6. **Is this folder in a good place?** It holds everything the director will make, so it must not be a temporary folder, and preferably not one that syncs to the cloud (OneDrive, iCloud, Dropbox: `node_modules` is thousands of small files). A folder of its own in their home folder is a good default. If it is in a bad place, move it before going on. Tell them where it is: next time they open that folder.

## What is needed

| Thing | Why | Needed for |
|---|---|---|
| Node.js 22 or newer | Runs every tool | Everything |
| The packages (`npm ci`) | HyperFrames (films the page) and GSAP (animation) | Everything |
| FFmpeg | Turns the filmed frames into a video file | Rendering video (stills work without it) |
| Docker | Alternative to FFmpeg; brings its own | Only if FFmpeg cannot be installed |

The headless browser is downloaded by HyperFrames the first time a still is taken, and with Docker the first render builds an image of about 3 GB. Both land outside this folder: say so in one line before it happens. The browser download and `npm ci` need network access; if your sandbox blocks the network, ask the director to allow it for these commands. Fetching these tools sends nothing of the director's anywhere, so it is not an "outside service" in the sense of `AGENTS.md` rule 3.

## Windows

Most directors are here, in a desktop app. WSL is not required.

1. Node.js: `winget install OpenJS.NodeJS.LTS`
2. FFmpeg: `winget install Gyan.FFmpeg`
3. **Restart the app (or terminal) after installing Node.js.** New programs are found through `PATH`, and a running app keeps the old one. FFmpeg from winget needs no restart: the tools look where winget puts it. The Claude desktop app reads `PATH` from the Windows environment variables, not from PowerShell profiles.
4. `npm ci` in this folder, then `node tools/doctor.mjs`.

- To remove FFmpeg again: `winget uninstall Gyan.FFmpeg`. winget may leave its entry in the user's `PATH` and says so; an entry that points to a missing folder does no harm.
- winget shows a permission window for some installs. Tell the director it is coming and ask them to accept.
- The Claude Code CLI works without Git for Windows (it then uses PowerShell), and the Codex app runs natively on Windows. Neither needs WSL. Whether the Claude desktop app needs Git for Windows for an ordinary local session is not stated in its documentation: find out by running `node -v`, and install Git (`winget install Git.Git`) only if commands cannot run.
- If the director's app is the WSL flavour, treat it as Linux below, and keep this folder in one world: do not run the same folder from both Windows and WSL (`node_modules` differs per OS).

## macOS

1. Node.js: the installer from nodejs.org, or `brew install node` if Homebrew is present.
2. FFmpeg: `brew install ffmpeg`. Without Homebrew, installing it is the simplest path; ask before installing Homebrew itself.
3. `npm ci`, then `node tools/doctor.mjs`.

## Linux and WSL

1. Node.js 22+ (nodejs.org or nvm).
2. FFmpeg: `sudo apt-get install -y ffmpeg`. You cannot type the password: ask the director to run this one line themselves and tell you when it is done.
3. `npm ci`, then `node tools/doctor.mjs`.

## If FFmpeg cannot be installed

Use Docker: install Docker Desktop (Windows, macOS) or Docker Engine (Linux), start it once, and render with `--docker`. The first render builds an image and takes a few minutes. Tell the director that Docker Desktop needs a restart on Windows and a paid plan in larger companies; the choice is theirs.

## Only the director can

Accept install and permission windows. Type passwords. Sign in to services. Restart the app or the computer. Decide whether to accept a licence.

## Tested so far

| Environment | Build | Stills | Render |
|---|---|---|---|
| WSL 2 (Ubuntu), Node 22, Docker | ✓ | ✓ | ✓ with `--docker`, with voice, effects and music |
| Windows native (Node 26, FFmpeg 9.1 from winget, no Docker, no WSL), also in a folder with spaces and Japanese in its name, and without Chrome installed | ✓ | ✓ | ✓ (a 44-second film in 27 seconds) |
| macOS, plain Linux | not yet | not yet | not yet |
| Local FFmpeg render on macOS or Linux | — | — | not yet |

| Voice and sound | State |
|---|---|
| Built-in voice (`system`) on WSL (using the Windows voices) and on Windows native, English and Japanese | ✓ |
| Built-in voice on macOS (`say`) and Linux (`espeak-ng`) | not yet |
| Supplied sound (`supplied`), one file per line: wav, mp3, m4a | ✓ |
| Supplied sound, one recording cut into lines: wav, and mp3 through the Docker image; synthetic voice only | ✓ |
| The same, by the words heard in it (`listen`, optional): synthetic voice and unscripted human talk in Japanese, WSL with Docker | ✓ |
| One human recording cut into lines (`--take`) | not yet |
| The director's video and pictures (`docs/footage.md`): H.264 MP4 and PNG, generated test files, through Docker on WSL | ✓ |
| The same with local FFmpeg on Windows, and a generated phone-like clip: HEVC 10-bit `.MOV`, rotated, variable frame rate, name with a space | ✓ |
| The same with two real handheld clips, landscape and portrait (H.264, 720p), through Docker on WSL | ✓ |
| The same with a phone's own HEVC or HDR files | not yet |
| Loudness measuring and the loudness copy, through the Docker image | ✓ |
| The look check (`look`), WSL | ✓ |
| The review screen: started from WSL and from Windows, shown in Chrome on Windows | ✓ |
| The review screen on macOS and Linux, and in Safari or Firefox | not yet |
| Loudness with local FFmpeg, Windows | ✓ |

When you get one of the untested rows working, or find it broken, tell the director and note it in `STATUS.md` (this table is the kit's, and an update replaces it).
