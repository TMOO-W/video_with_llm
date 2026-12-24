# The script

Read when: writing or changing `episodes/<name>/script.md`.

The script is the one file a production edits. Everything else in the episode folder is rebuilt from it.

## Format

```
# How this video was made
@channel starter
@set format portrait

<!-- Notes for whoever works on this next. Not shown anywhere. -->

## title {"title":"This video was built on your computer","sub":"A short tour"}
A: Hi. The video you are watching was just built on your own computer.
B: Built? Not edited?

## points {"heading":"From words to video","rows":["A plain text script","A small web page","A browser films it"]}
A> It starts as a plain text script.
A> Each scene becomes a small web page.
(pause 1.0)
A> Then a hidden browser films the page.
```

| Line | Meaning |
|---|---|
| `# Title` | The title of the video |
| `@channel <name>` | Which folder under `channels/` to use. Required |
| `@set <key> <value>` | A switch. `format` is `landscape` (1920×1080, the default) or `portrait` (1080×1920). `voice <source>` uses another voice source for this episode (`none` keeps a test silent). `music off` leaves the channel's music out `footage <file>` makes the film follow a video of the director's (`docs/footage.md`). |
| `## <scene> {json}` | Starts a scene. The scene name must be in the channel's `catalog.json`; the JSON holds its parameters |
| `A: text` | A line spoken by speaker `A`. It is also the caption |
| `A> text` | The same, and this line reveals the scene's next step (the next row, the second column, …) |
| `(pause 1.5)` | Silence after the previous line, in seconds |
| `<!-- … -->` | A comment |
| `<!-- ok: term (reason) -->` | A deliberate exception: silences the check for that term. For the built-in checks the term is `caption`, `caption-rate`, `caption-seconds` or `sfx` |

Speakers are the keys of `speakers` in the channel's `channel.json`. A channel with one narrator has one key.

## Rules

- **One line is one caption.** Keep a line to one thought. The build prints a `NOTE:` when a line is longer than the channel's limit (`checks.json`).
- **The picture is not the caption.** Text inside a scene carries the point in a few words; it does not repeat the spoken sentence.
- **Anchor to words, not seconds.** Things appear on a `>` line or on a spoken word (a scene's `cue` parameter). Never write a time into a script: adding or removing one line moves everything after it.
- **`**word**` marks emphasis** inside scene text. Use it once per scene at most.
- **Scene parameters are listed in `catalog.json`.** If the scene you need is not there, see `docs/scenes.md` before inventing parameters.
- **Common to every scene:** `"lead"` (seconds before the first line), `"tail"` (extra seconds after the last), `"captions": false` (no captions in this scene), `"sfx": {"name": false}` (mute a sound here) or `{"name": "other"}` (swap it), `"chapter": "Name"` (a chapter starts here; used by `export`).
- **The script is what is said.** If the voice reads a word wrong, fix the reading in the channel's `readings.json` (`docs/voice.md`), not the line.

## The director's words

If the director wrote the script, do not reword it. Put it into this format, and list anything you had to add or split in a comment at the top. If you drafted it, say so at the top and list the facts that still need checking.
