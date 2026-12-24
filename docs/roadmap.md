# What exists, and what does not yet

Read when: the director asks for something the kit cannot do, or you are about to promise a feature. Never pretend a missing part works. Say what is missing and offer what can be done today.

## Works today

- Script → page → stills → video with sound, in landscape and portrait.
- A neutral starter channel with seven scenes, and a demo episode.
- The director's own material (`docs/footage.md`): a video or a picture inside a scene, or a whole film that follows a video already shot, with captions, text and graphics laid over it where each line is spoken.
- Optional speech recognition (`docs/optional.md`): what is said in a video or recording becomes text with times; lines are placed by their words, and pictures can appear on a word.
- Voice the director brings (`docs/voice.md`): one recording of the whole script is cut into its lines at the pauses, or one file per line is taken as it is. The film is timed from it. The computer's built-in voice serves the agent as a stand-in for timing.
- Sound effects and a music bed placed by the build; loudness measured, and a copy written at a chosen loudness.
- A review screen in the browser (`docs/review.md`): stop the video, point at a spot, write a note; answers appear on the next version.
- Subtitle files, a chapter list and a description draft (`tools/export.mjs`).
- A look check that measures the built page in a browser: text off the screen, overlapping or hidden text, weak contrast, picture text shown too briefly (`tools/look.mjs`).
- Checks on every build: caption length, reading rate, how long a caption stays, repeated or crowded sound effects, and word choices, all from `checks.json`.
- The onboarding path up to a silent pilot, and the learning loop (ledger, rules, checks).

## Not built yet

| Missing | What it means today | Plan |
|---|---|---|
| Editing footage by its words | Parts of a clip can be shown in any order (`footage` scenes with `"from"`, tested), but a scene's length comes from its lines, not from the part of the clip | A scene that lasts exactly from one second of the clip to another, chosen by reading the transcript: the director says what to keep or drop in words, the agent turns that into cuts |
| Speech recognition without Docker, and fewer misheard words | It runs only in Docker. On a human voice the times are right but several words a minute are wrong | A checked way without a container; compare a larger model |
| Footage from phones and cameras | Two real handheld clips (H.264, 720p) and a generated phone-like clip (HEVC `.MOV`, rotated, variable frame rate) work | Try files in a phone's own format, HDR and long ones, and convert a copy when needed |
| An adapter for a paid voice service | The contract and a working example exist (`docs/voice.md`), but no paid service has been run with a real key, so none is shipped. A director can already hand over a file exported from any voice tool | Write and test one only if a director asks the kit to generate the voice |
| Voice-aware music level | Music fades out at the end but plays at one fixed volume | Lower the music while someone speaks |
| Sound files | The kit ships none (most libraries forbid redistribution), so sound effects and music stay silent until the director supplies files | A short list of sources whose terms allow this use, checked and dated |
| More visual checks | `look` covers overflow, overlap, hidden text and contrast. It does not check the smallest text size against `tokens.css`, or flashing | Add those two |
| Before/after comparison | Changing a scene can silently change finished episodes | Keep approved stills and compare after scene changes |
| Shared baseline (`knowledge/`) | One field is written: captions, on-screen text, sound effects, flashing (`knowledge/captions-and-sound.md`), and the checks a script and its timing allow are built from it. Not checked: a sound's offset from its event, the gap between captions, flashing | The remaining fields: layout and type, colour, motion, script pacing and structure, common design mistakes |
| Tested on macOS and Linux | Windows native and WSL 2 with Docker have been run from build to finished video; macOS and plain Linux have not | See the table in `docs/setup.md` |
