# Learning: how direction becomes rules

Read when: the director corrects, rejects or approves anything (in the chat or on the review screen, `docs/review.md`), or says something you cannot act on directly ("too busy", "more punch"). Do this before you finish your reply.

The promise of this kit is that the director never says the same thing twice. That only holds if every decision is written into the channel folder, where the next session and the next agent will read it.

## Where a decision can live

Use the strongest home that fits. Move decisions up as they prove stable.

| Level | Home | Effect |
|---|---|---|
| 1. Record | `channels/<name>/FEEDBACK.md` (the ledger) | Nothing is lost; the reason can be traced |
| 2. Rule | `channels/<name>/knowledge/<topic>.md` | The agent reads it before doing that kind of work |
| 3. Check | `channels/<name>/checks.json` | The build prints a `NOTE:` every time the rule is broken |
| 4. Default | `tokens.css`, the scene's code, `channel.json` | The mistake can no longer be made |

## When the director gives direction

1. **Fix what was pointed at, and only that.** If you change anything else, say so.
2. **Decide the scope.** This video only, or every video? If unclear, ask once: "Should this apply to future videos too?"
3. **Write the ledger entry** (format below). Always, even for one-off fixes. `tools/review.mjs` prints a `NOTE:` when a note was answered without one, or when a new version is shown and the ledger has not changed since the last. It cannot see what was said in the chat, so do not wait for it.
4. **If it applies to future videos, rewrite the rule** in the matching knowledge file. Replace the old rule; do not stack a second one next to it. If two rules disagree, the newer one stays and the older one is deleted.
5. **If a machine can check it, add the check.** Word choices go into `checks.json` as one `terms` entry. Sizes, limits and speeds go into `checks.json` or `tokens.css`.
6. **Tell the director in one line** what you wrote and where. This is how they learn that their words stick.

Record approvals too ("this opening is good"). They mark what must not change.

## When the direction is vague

Words like "too busy", "boring", "hard to read", "cheap", "more energy" name a feeling, not a change. Do not guess silently and do not ask the director to be more technical.

1. Look at the moment they mean (take a still at that second).
2. Name two or three concrete things that could cause the feeling: number of things on screen, how many things move at once, size, contrast, color count, speed, sound density, empty space.
3. Show each as a still or short clip and let them pick.
4. Write what the word turned out to mean into `channels/<name>/knowledge/director-words.md`: "busy = more than one thing moving at a time (F-014)". Next time they say it, start from there.

## Writing a rule

- One knowledge file per kind of work (captions, scenes, timing, sound, voice, …). Create a file when the first rule for that work appears. Start each file with a "Read when:" line. Keep files short enough to read whole; split one that grows past about 80 lines.
- Write the rule, the reason, and an example. A rule without its reason gets applied where it should not.
- Mark what the director decided and what you inferred. Add "(guess)" to your inferences, and correct them when proven wrong.
- End each rule with its ledger number: `[F-014]`.
- Only write what holds across videos. One-off fixes stay in the ledger.

## The ledger

`FEEDBACK.md` is a record, not a reading list. Open it to trace why a rule exists. Entries are numbered and never deleted; to reverse one, add a new entry that says "replaces F-009".

```
## F-014 (2026-01-12, episode intro-v2)
- Learned: what holds from now on, and why. Or: "This video only."
- What happened: which moment, what was changed, old and new values or wording.
- Written to: knowledge/scenes.md "one motion at a time" / checks.json / nothing (one-off)
```

Write what was decided in neutral words. Do not paste the conversation.

## The shared baseline

`knowledge/` at the repository root holds starting values that apply to any channel until the director decides otherwise. When a director's decision differs from a baseline item, the channel's rule wins: note the baseline id in the ledger entry ("overrides B-…") and carry on. Never edit the baseline during a production.
