# Voice, music and loudness

Read when: onboarding stage 5, the director asks for a voice or wants it changed, a word is read wrong, or you are about to make any sound that costs.

You cannot hear. Everything here ends with the director listening. Say so each time you hand over a clip.

## How it works

- One sound file per spoken line, in `episodes/<ep>/voice/`. A line with a file lasts exactly as long as that file; a line without one is timed from its length. So the same `build` gives a silent draft, a half-voiced work in progress, and the finished film.
- A file is named after the speaker and a fingerprint of three things: the voice source, that speaker's voice settings, and the text to say. Change any of them and the line simply has no sound yet. An unchanged line is never made or cut twice.
- `voice/<name>.json` records what was made. Its `"file"` names the take in use; `"takes"` lists all of them. To go back to an earlier take, set `"file"` to it. Nothing in `voice/` is ever deleted.
- Picture first. Voice is made after the stills of a scene are approved (`AGENTS.md`, rule 6).

## Where the sound comes from

**The director brings the sound.** Their own narration, or a file made with whatever voice tool they already use. The kit's job is to fit the film to it: cut it into lines, time every caption and movement from it, and mix it in. Do not present a voice the kit made as the voice of their film.

The source is `"voice": {"provider": …}` in the channel's `channel.json`. One episode can differ with `@set voice <source>` in its script.

| Source | What it is | The director must |
|---|---|---|
| `supplied` | Sound the director hands over: one recording of the whole script, or one file per line | Record or generate it, and listen to the result |
| `none` | No voice. A silent film with captions | Nothing |
| (footage) | A film that follows the director's video (`@set footage`) uses that video's own sound; no source is set (`docs/footage.md`) | Supply the words said in it |
| `system` | The computer's built-in voice. A stand-in for you, not for them (below) | Nothing, unless they ask to hear it |
| a service | A text-to-speech service the kit calls through an adapter you write (below). Only when the director asks for the kit to generate the voice | Open an account, put the key in `.env`, agree to each amount, listen |

### `supplied`

1. `node tools/voice.mjs episodes/<ep>` writes `voice/to-record.txt`: every line that has no sound yet, in order, with its number. Give the director that text in their language of working (it is their script; do not reword it).
2. They make the sound one of two ways:
   - **One file for everything** (easiest): read the lines in order into a single recording, leaving a clear pause, about a second, after every line. A phone recorder is fine. A file from a voice tool works the same way if the tool leaves pauses between sentences.
   - **One file per line**, named after the line's number (`l001.wav`, `l002.m4a`, …), all in one folder.
3. `node tools/voice.mjs episodes/<ep> --take <file or folder>` brings it in. Their files are only read, never moved or changed.
4. Build, render a clip, and ask them to listen.

If speech recognition is installed (`docs/optional.md`), run `node tools/listen.mjs episodes/<ep> <file>` first: the lines are then found by their words, which also works when the pauses are short. Without it, this is how one recording is cut: the tool finds the pauses and decides which of them separate script lines, from how much text each line holds and how long each pause is. It is a best guess, not a transcript.

- With a pause of half a second or more after each line, every line of a 26-line test was cut right. With pauses no longer than a comma's, about half were wrong, and the tool printed an `ADVICE:` saying so. Those tests used a synthetic voice; a human recording has not been tried yet (`docs/setup.md`).
- A wrong cut shows as a caption that changes before or after its words. Ask the director at about what second of their recording that line starts, and run again with `--pin l007=41.2` (several: `--pin l007=41.2,l012=75`). Unchanged lines are left alone; changed ones become new takes.
- Formats: WAV is read directly; other formats need FFmpeg, on the computer or in the Docker image the first Docker render builds.
- A second voice recorded separately: `--take <file> --speaker B` cuts a file that holds only B's lines. A re-recording of a few lines: `--take <file> --only l003,l004`.
- If the script line changes afterwards, that line has no sound again; the list in step 1 shows it. Say this before they record: settle the words first.

### `system`: a stand-in for you

The computer's built-in voice is free, works offline and sends nothing out, and it sounds like a machine. Its use is to get real timing while the director's sound does not exist yet: pictures tied to a word land on that word, and the timed checks run. Keep such clips to yourself. A director who hears it as "their video" will be disappointed, with reason. Play it to them only if they ask for a placeholder, and say what it is first.

```json
"voice": { "provider": "system", "speakers": { "A": { "name": "…", "rate": 0 }, "B": { "rate": 2 } } }
```

- `node tools/voice.mjs --voices <channel> --source system` lists the voices on this computer. Without `"name"`, the first voice of the channel's language is used; if there is none, the tool says which languages exist.
- `"rate"`: on Windows −10 to 10 (0 is normal); on macOS and Linux, words per minute.
- Windows and WSL use the Windows desktop voices; macOS uses `say`; Linux needs `espeak-ng`. Only the Windows voices have been run (`docs/setup.md`, "Tested so far").
- `node tools/voice.mjs episodes/<ep> --make` makes the lines. When the director's sound arrives, switch the source to `supplied`; nothing is lost and nothing is reused.

### A service the kit calls

Only if the director asks for the kit itself to generate the voice. The kit ships no adapter for a paid service: none has been run with a real key, and an untested one would be a promise it cannot keep. A director who already uses a voice tool can simply export a file from it and hand it over as `supplied`, with no adapter at all.

To write one, from that service's own documentation: `tools/voices/<name>.mjs` exports

```js
export const info = {
  paid: true,                      // true: nothing is made without --approved
  unit: 'characters',              // what the service counts
  env: ['EXAMPLE_API_KEY'],        // names that must be in .env
  sends: 'example.com (text of each line)',   // shown before anything is sent
};
export function units(text) { return [...text].length; }          // optional: how much one line uses
export async function listVoices(ctx) { return [{ name, language, note }]; }
export async function speak(jobs, ctx, done) { … }
```

- `jobs`: `[{ id, sp, text, voice, out }]`. `voice` is that speaker's block from `channel.json` (whatever settings the service takes). `out` is a full path without an extension.
- For each finished line, write the sound to `out` plus an extension and call `done({ id, file, units?, marks? })` at once, so a failure half way loses nothing. `marks` is optional: `[{ at, t }]`, the character of `text` where a word starts and its second in the file.
- Read the key from `process.env`. Never print it, never write it anywhere but `.env`.
- `tools/voices/system.mjs` is a working example.
- Run it with `node tools/voice.mjs episodes/<ep>` (report), then `--make --approved <amount>`. It refuses to run unless `--approved` covers the amount the report printed: tell the director that number first, pass it only after a yes or when it is within what they allowed in `STATUS.md`, and say afterwards what was used. `--only l003,l007` makes some lines; `--again l003` makes a new take.

Before the first run: the script text leaves the computer, so rule 3 of `AGENTS.md` applies. Name the service, say what is sent, and get a yes. Check the service's terms for the use the director intends (commercial use, voice rights) and record what you found in `channel.md`.

## After the sound is in

- `build` again. The film is now timed from the voice, so every time moved: take new stills of anything approved earlier that depends on timing, and render the clip for the director to hear.
- New `NOTE:` lines can appear once real timings exist (a caption that must be read too fast, or stays too short or too long). Fix them in the script, usually by splitting a line or adding `(pause)`; a split line needs its sound again.
- The pauses between lines in the film are the kit's own (`timing` in `channel.json`), not the ones in the recording.

## A word is read wrong

This applies to a voice the kit makes (`system`, or a service). Do not change the script or the caption. Add the word to `channels/<name>/readings.json`:

```json
[ { "write": "LLM", "say": "el el em", "ref": "F-014" } ]
```

`write` is the text as it appears in the script; `say` is what is handed to the voice instead. The line then has no file (its text to say changed), so make it again. Record the correction in the ledger like any other (`docs/learning.md`).

## Music and sound effects

Optional, and only with files the director brings or approves. The default is none (`knowledge/captions-and-sound.md`, B-025), and the kit ships no sound files.

- Music: `sound.json` → `"bgm": { "file": "…", "volume": 0.1, "source": "…" }`, with the file in `channels/<name>/bgm/`. It plays under the whole film and starts again if it is shorter; `@set music off` in a script leaves it out of that episode. It is cut, not faded, at the end.
- Effects: scenes ask for a sound by name; `sound.json` says which file in `channels/<name>/sfx/` plays. A name with no file stays silent.
- Record where each file came from and its terms in `"source"`: `export` points out any sound in use that has no recorded source.
- Never put a test tone or a made-up sound into something the director will hear.

## Loudness

`node tools/loudness.mjs <video>` prints the integrated loudness (LUFS), the range and the true peak of a rendered file. Report the numbers; do not call them good or bad by ear you do not have.

`node tools/loudness.mjs <video> --to -14 --output <new name>` writes a copy turned up or down by one fixed amount. The balance between voice, effects and music is not touched, and the peak is kept under −1 dBTP. Which target to use depends on where the video goes (B-024); ask.

Balance between voice, effects and music is set by `volume` in `sound.json` and `"voice": {"volume": …}` in `channel.json`, and judged by the director.
