# Scenes

Read when: choosing a scene for a script, changing one, or adding a new one.

A scene is a reusable kind of picture. A channel's scenes are functions in `channels/<name>/scenes.mjs`, styled in `scenes.css`, listed in `catalog.json`. The starter channel has seven: `title`, `statement`, `points`, `number`, `compare`.

## Choosing

1. Read `catalog.json`. Use what exists.
2. If nothing fits, look for the closest scene in earlier episodes of this channel and follow how it was used.
3. Only if the script needs a picture no scene can draw, add one (below). Not every line needs a picture: an empty stage with a caption is allowed.

## Adding or changing

- **Adding** a scene needs no permission. Make two or three visual versions, show them as stills side by side, and let the director pick. Then add it to `catalog.json` with `use` (when to choose it) and `params`.
- **Changing** a scene the director has accepted needs their request, or their yes to a concrete proposal shown as stills. Accepted episodes depend on it.
- Never edit scenes in the middle of producing an episode to make one line fit. Change the script, or propose a new scene.

## The contract

```js
export const scenes = {
  mySceneName(c) {
    c.show('.thing', c.step(1));          // register motion
    return `<div class="stage">…</div>`;   // return the HTML
  },
};
```

`c` gives the scene everything it may use:

| | |
|---|---|
| `c.p` | The scene's parameters from the script |
| `c.start`, `c.end` | When the scene is on screen (seconds) |
| `c.step(k)` | When the k-th line marked `>` begins |
| `c.cue('word')` | When the line containing that word begins. Prints a `NOTE:` if the word is not in the scene |
| `c.pause(k)` | The k-th `(pause)` as `{at, dur}`, or `null` |
| `c.lines`, `c.channel`, `c.vars`, `c.format` | The spoken lines, `channel.json`, `@set` values, `landscape` or `portrait` |
| `c.show(sel, at, {y, x, scale, dur, ease, stagger})` | Fade and move in |
| `c.hide(sel, at)` | Fade out |
| `c.draw(sel, at, dur)` | Draw an SVG line (`pathLength="1"`, `stroke-dasharray="1"`) |
| `c.count(sel, from, to, decimals, at, dur)` | Count a number up |
| `c.tl.to / c.tl.fromTo(selector, …, at)` | Any other GSAP motion. Selectors here must be made unique with `c.q('.thing')` |
| `c.sfx('name', at)` | Ask for a sound by name, on the frame the thing it marks appears. The file and volume are in `sound.json`; the build notes a scene that asks for too many (`checks.json`) |
| `c.media(file, {from, sound, fit, start, end})` | Show a video or a picture from the episode's `media/` folder, full frame, under this scene (`docs/footage.md`) |
| `c.rich(text)`, `c.esc(text)` | Put text into HTML safely. `rich` also turns `**word**` into emphasis |

The channel also exports `frame`: `under` and `over` (HTML below and above every scene), `caption(line, f)` (the inside of a caption; `f.speaking` lists who talks in this film) and `turn(f, {sp, prev, at})` (called when the speaker changes, for speaker pictures and the like).

## Rules for scene code

1. **No seconds.** Times come from `c.start`, `c.step`, `c.cue`, plus small offsets. A scene must survive any edit to the script.
2. **No raw colors or sizes.** Use the variables in `tokens.css`. A look changes there, in one place.
3. **The same moment always draws the same picture.** No random numbers, no clock, no endless loops, nothing that depends on how fast the page loads.
4. **Text is in the HTML the function returns**, passed through `c.rich`. Do not add text with page scripts.
5. **Do not play or stop audio or video from code.** Timing belongs to the renderer.
6. **Fonts are files in the channel's `fonts/` folder**, loaded in `tokens.css`. A font that is only installed on one computer renders differently on the next.
7. **Run `look` after adding or changing a scene** (`docs/tools.md`), with the longest text the scene is likely to get. If it reports a layering you intend (text over a picture, a badge on a card), mark that element in the scene's HTML with `data-layout-allow-overlap`, `data-layout-allow-occlusion` or `data-layout-allow-overflow`, and say why in a comment.
8. **New class names must be new.** Search `scenes.css` first; a clash silently restyles another scene.
9. **Keep the caption zone free** (`--caption-zone`), and check both formats if the channel uses both.

After any change to scene code: build an episode that uses it, take stills at the moments that changed, and look at them before showing anyone.
