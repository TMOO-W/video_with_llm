# Optional tools: added when a request needs them

Read this when: the director asks for something the kit cannot do as installed, or a tool here fails or looks outdated.

A first film needs only what `docs/setup.md` lists. Everything here is extra: nobody installs it "just in case". When a request matches a row, say in two sentences what it would make possible, how big it is and what it costs, and ask for a yes. If the answer is no, use the last column.

| When the director asks for | Tool | Size, cost | Sends out | Without it |
|---|---|---|---|---|
| Captions on a video already shot, a script from what is said in it, cutting it by its words, or a recording with hardly any pauses between lines | Speech recognition, `tools/listen.mjs` (below) | about 600 MB, free; needs Docker | Nothing | The director supplies the words; lines are placed by the pauses |
| A voice made by the kit | An adapter for a service they choose (`docs/voice.md`) | Depends on the service | The script | They hand over a recording |

Not looked into yet, so nothing is recommended: separating a voice from music, cutting a person out of the background, generating pictures. If one is asked for, choose a tool by "Adding one" and add a row.

## Speech recognition

`node tools/listen.mjs --setup` once, then `node tools/listen.mjs episodes/<ep> <sound or video file>`. It writes `heard/<file>.txt` for you to read and `heard/<file>.json` for the tools. After that, `voice --take` and `voice --place` on the same file find each line by its words, and a picture tied to a word (`cue`) appears when that word is said.

- **It mishears.** Names, numbers and words that sound alike come out wrong, and music or silence can produce words nobody said. In ordinary talk expect several wrong words a minute. Repair the text before anyone sees it, in this order:
  1. Read it for sense. ‹ › marks words it was unsure of; a word without a mark can be wrong too.
  2. Look at stills of the moment. What is being shown or written there often settles a word.
  3. Listen again to the few seconds that make no sense: `--again 30-35`. It is slowed down for this. `--hints "names, words"` adds what you saw in the picture. Try a second stretch that starts or ends a little differently: a wrong word changes, a right one stays.
  4. Ask the director about what is left, with the second and your best reading. Never show it as captions unread, and never fill a gap with a guess you do not mention.
- **Check the language first.** It takes the channel's `language`. If the talk is in another one, it writes a translation, not what was said: set the channel's language, or pass `--language ja`.
- To remove it again: `docker rmi video-with-llm-speech:whisper-1.9.6` and delete `~/.cache/video-with-llm/speech`. `--setup` brings both back.
- Run one or two at a time. More at once compete for the processor and can stall.
- Tested on WSL with Docker. Two handheld clips of unscripted Japanese talk (47 and 67 seconds, a human voice): read in about 10 seconds each. All 30 lines were placed on their words, 12 of them where the speaker ran two sentences together without a pause; listening again to each line by itself gave the words of that line for 29 of them. The pauses alone would have got 8 of the 30 right. Four generated recordings of 32 lines with known times (long pauses, short ones, none at all, mixed with noise): every line within 0.2 seconds.
- Not tried: other languages, several people talking at once, loud surroundings, music under the talk.

The program (whisper.cpp 1.9.6) and the model (`small`) come from their official sources at fixed versions. `listen.mjs` refuses a model file that differs, and runs the program without network access. Keep both as they are; to use another model, go through "Adding one".

## Adding one

1. Use the maker's own repository or registry. Check that it is maintained, its licence, and that no serious security problem is open.
2. Pin it: an exact version, and a fingerprint for every file downloaded.
3. If it opens files from others or runs a model, keep it in a container without network. If it must go online, say what it sends and to whom, and get a yes (`AGENTS.md`).
4. Put it behind a small tool of ours that writes a plain form of our own, as `listen.mjs` does. A better product can then replace it without touching anything else.
5. Try it on something with a known right answer, and write down the date, the version, what was tried and what was not.
