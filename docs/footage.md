# The director's own video and pictures

Read this when: the director has footage, a screen recording or photos; they want captions and text on a video they already shot; they want to narrate over their own pictures.

The kit draws scenes from a script, and it also lays captions, text and graphics over material the director made. Their files go in `episodes/<ep>/media/`. They are only read: never edit, convert in place, rename or delete them.

## Which way

| The director has | The film is | Use |
|---|---|---|
| A video already shot, with the talking in it | That video from its first second to its last, with captions, text and graphics laid over it | `@set footage <file>` (below) |
| Clips, screen recordings or photos to show while a narration runs | Built scene by scene; a scene shows one of their files | The `footage` scene (below) |
| Nothing of their own | Drawn by scenes | The default |

The two can be mixed: a film that follows one long clip can still show another clip or a photo for a scene.

## The film follows a video already shot

```markdown
# Shop tour
@channel mychannel
@set footage tour.mp4

## plain {"chapter":"Arriving"}
A: This is the shop I told you about.
A: It opened in nineteen sixty.

## footage {"text":"Open since **1960**"}
A: The owner has been here every day since.

## number {"value":"3","unit":"tables","label":"That is all there is"}
A: There are only three tables.
```

1. **The script holds what is said in the clip**, in the same order, one line per sentence or phrase. You cannot hear the clip. Either install speech recognition with the director's yes (`docs/optional.md`), read what it heard, repair it as described there, and go over the doubtful words with them; or ask the director for the words: the script they read from, a transcript from any tool they already use, or a subtitle file. Never guess what was said. Spoken sentences are long: break a line where the caption should change, and put very short pieces together. Leaving out filler words is the director's choice.
2. `node tools/voice.mjs episodes/<ep> --place` finds where each line is spoken, from the pauses in the clip and the length of each line. If speech recognition has listened to this clip, the lines are placed by their words. Otherwise it goes by the pauses, as when cutting a recording (`docs/voice.md`): that works for a script read aloud with a clear pause after every line, and **mostly fails for ordinary talk**, where people run sentences together. For ordinary talk, propose speech recognition before you start. A wrong place is fixed with `--pin l007=41.2` (the line, and the second of the clip where it starts).
3. `build`. Each caption now sits where its line is spoken. A scene begins just before its first line and lasts until the next scene begins:
   - `plain`: the footage and the captions, nothing else.
   - `footage` with `"text"` and no `"file"`: one short text over the footage.
   - Any other scene: its graphic covers the footage (how much is `--backdrop` in `tokens.css`) while the sound goes on.
4. Stills, then a clip for the director to watch and hear.

What differs from a drawn film: the length is the clip's length; `(pause)` does nothing, because the pauses are the clip's own; the sound is the clip's own (`"voice": {"volume": 0.8}` in `channel.json` turns it down). Music can still be laid under it if the director asks.

In this mode the clip plays whole, from start to end. To leave parts out or change their order, build the film from `footage` scenes instead (next section): each scene starts the same file at its own `"from"`, with `"sound": 1` to keep what is said. That was tested with three parts of one clip in a new order. What is missing is the convenient form: a scene still lasts as long as the text of its lines suggests, not as long as the part of the clip you want, and the lines are not placed inside each part. Until that exists, a clip the director has already trimmed is the simpler path.

## A clip or a picture inside a scene

```markdown
## footage {"file":"street.mp4","from":12}
A: This is the street in the morning.

## footage {"file":"menu.jpg","text":"Three dishes, **no more**","fit":"contain"}
A: The menu has not changed.
```

| Parameter | |
|---|---|
| `file` | A video or a picture (png, jpg, webp, gif, avif) in `media/` |
| `from` | The second of the clip to start at (default 0) |
| `sound` | 0 to 1: how much of the clip's own sound to keep under the narration (default 0, off) |
| `fit` | `cover` fills the frame and crops the edges (default); `contain` shows the whole picture with bars |
| `text`, `cue`, `dim` | One short text over the picture, the spoken word it appears on, and how much to darken the picture behind it |

- The scene lasts as long as the lines spoken over it. If the clip has less left than that, the build prints a `NOTE:`; start earlier, use a longer clip, or say less.
- In a scene of your own, `c.media(file, {from, sound, fit, start, end})` puts a file under the scene the same way (`docs/scenes.md`).
- The `footage` and `plain` scenes of the starter channel are plain on purpose. Their look (the text, the caption box over a moving picture) is the channel's to decide, like every other scene.

## Stills and checks

- A still of a moment with video in it needs FFmpeg. Without FFmpeg on the computer, `still` renders a fraction of a second through Docker for each picture instead: the same picture, about 25 seconds each. Ask for only the moments you need.
- `look` still checks text that runs off the screen or overlaps. Whether its contrast figure takes the moving picture behind a text into account has not been verified: judge text over footage with your own eyes, from stills at more than one moment.

## Tested, and not

Tested: H.264 video with AAC sound in an MP4 file, as the base of a film and inside a scene, with pictures in PNG, rendered through Docker on WSL. The test clips were generated, not filmed.

Also tested, on Windows with local FFmpeg: a generated clip made like a phone's (HEVC 10-bit `.MOV`, rotated to portrait, variable frame rate). It came out upright and in time.

Also tested, through Docker on WSL: two real handheld clips with talk, one landscape and one portrait (H.264, 720p, about a minute each), with captions and texts laid over them.

Not tried: files straight from a phone in its own format (HEVC, HDR), and long clips (ten minutes and more). If a clip shows black, plays at the wrong speed or fails to render, make a converted **copy** with FFmpeg under a new name (`ffmpeg -i in.mov -c:v libx264 -pix_fmt yuv420p -r 30 -c:a aac out.mp4`) and tell the director what you did. Record what you learn in the ledger.

If a file is not the director's own (stock footage, someone else's photo), ask what allows its use before it goes into a film, and note the answer in `channel.md`.
