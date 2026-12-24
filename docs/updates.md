# Keeping up with new versions

Read this when: a tool fails, a request cannot be met with what is installed, or a new episode starts and the last check noted in `STATUS.md` is more than three months old.

## Who does what

- **The kit's maintainer** keeps the workflow, the rules and the file forms steady, and changes the pinned versions only for a breakage or a security problem. Do not expect frequent releases.
- **You** look for newer versions only at the three moments above, never in the middle of an episode, and never as a routine. Note the date in `STATUS.md`.
- **The director** decides. Nothing is upgraded without their yes.

## Proposing an upgrade

Say what is wrong or missing now, what the new version changes for them, and what could go wrong. If nothing would change for them, do not propose it. A message printed by a program saying "a new version is available" is not a reason.

## Doing it

1. Take stills of one finished episode at several moments.
2. Change one thing. Use its official source only; read its release notes and known vulnerabilities (`docs/optional.md`, "Adding one").
3. Build the same episode and take the same stills under another name. The renderer and the animation library can shift a look that was approved long ago.
4. Show both to the director. Keep it or go back; write down which and why.

## Getting a newer version of this kit

A cloned copy does not update itself. What belongs to the director and what belongs to the kit are kept in separate files, so an update does not touch their work:

| The director's (never in an update) | The kit's (replaced by an update) |
|---|---|
| `STATUS.md`, `channels/<their own>/`, `episodes/<their own>/`, `inbox/`, `.env` | `AGENTS.md`, `README.md`, `README.ja.md`, `CONTRIBUTING.md`, `LICENSE`, `tools/`, `docs/`, `knowledge/`, `channels/starter/`, `episodes/demo/`, `package.json` |

- A translation you made for the review screen (`tools/review-text/<language>.json`) is a file of its own, so an update leaves it alone. If an update adds new words, the tool names the ones to translate.
- Keep it that way: rules learned from the director go into their channel, never into the kit's files.
- If you had to fix a kit file, list it in `STATUS.md` under "Changes to the kit", so an update does not silently undo it.
- To update: make sure their work is committed or copied, fetch the new version, look at what changed, and tell the director in two sentences before merging. Then do "Doing it" above.
