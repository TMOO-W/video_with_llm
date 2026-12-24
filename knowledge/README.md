# Shared baseline

Read when: making a decision the director has not made yet, in any channel.

This folder will hold starting values that are true for most explainer videos, whatever the subject or style: how long a caption can be read, how much text a picture can carry, when a sound helps and when it annoys, which design mistakes make a screen hard to read. They fill the gap before the director has an opinion. The moment the director decides something, the channel's own rule replaces the baseline item (`docs/learning.md`).

| When | Read |
|---|---|
| Captions, text inside the picture, when a picture element or a sound comes in, levels, flashing | `captions-and-sound.md` (B-001 to B-026) |

Not written yet: layout and type (how much a screen can carry, sizes, contrast), colour, motion, pacing and structure of the script. For those, use the placeholders in `channels/starter/` and treat them as guesses.

## Form (for whoever writes it)

One file per kind of work, each small, with up to three parts:

1. **Mistakes to avoid.** Things that are wrong in almost any style. Where a machine can measure one, it becomes a check instead of a sentence.
2. **Decisions and defaults.** Not "do this", but "this has to be decided; start here". One item per decision.
3. **Words and what they may mean.** Feeling words a director uses ("busy", "flat", "cheap") mapped to the concrete things worth trying.

Each item carries:

```
B-012  Decision: how long one caption stays up
       Default: …
       Evidence: research | standard | convention | guess
       Source: link
       Language: any | en | ja | …
```

- Values that depend on the language (reading speed, characters or words per line, line breaking) are given per language.
- Write each item in your own words and link the source. Quote only a short phrase where the exact wording matters, with the source next to it. Do not copy figures, tables or screenshots.
- State weak evidence as weak. Much editing practice is convention, and a convention is a fine default as long as it is labelled.
