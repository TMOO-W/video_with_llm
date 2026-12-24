# The review screen

Read this when: you have a video for the director to look at; they say "I wrote my notes" (in any words); they want to compare a new version with what they asked for.

The director watches in their own browser, stops where something bothers them, points at the spot or draws a box, and writes what they want. Each note is kept with its second and its place, so nothing has to be described in the chat. The screen runs on this computer only and sends nothing out.

## Showing a video

1. Render, and look at the result yourself first.
2. `node tools/review.mjs episodes/<ep>`. It opens in the director's browser and returns at once; the screen keeps running by itself. If a tab is already open, that tab changes to the newest video (unless they are in the middle of a note: then it only tells them).
3. Tell them in one or two sentences what to look at, and to say so in the chat when they have written everything. The first time, add: click the picture to point, drag to draw a box, and the video goes on by itself when a note is saved.

- They can open it without you: `review.bat` in the top folder (Windows, double-click). It stops by itself some hours after the last tab is closed; `--stop` stops it now.
- A sandbox may block a local server or opening the browser. Ask the director to allow it for this command, or give them the address it prints. If neither works, give the path of the video and take their notes in the chat.
- The screen speaks the director's language, as noted in `STATUS.md` with its code. If the words for it are not in `tools/review-text/` yet, the tool stops before anything opens and says which file to write: translate it yourself, right away, in plain everyday words, and run it again. Do not show the English screen first and ask whether they want another language.
- Not every remark needs the screen. One sentence in the chat is as good as a note; record it the same way.

## Reading the notes

`node tools/review.mjs episodes/<ep> --notes` prints the notes that are still open: the second of the film (as in `episode.json`), the place in the picture, the scene and the line being spoken.

1. Look at the moment before you change anything: a still at that second. A note marks where the director stopped, which is often a second after the thing they mean.
2. Fix what was pointed at, and only that. A note without a place is about the whole picture; one with an end is about everything between.
3. If you cannot tell what a note asks for, ask. Leave it open until you know.
4. Every note is direction: go through `docs/learning.md` for each one, before you finish your reply. The same note a second time means a rule was missing or did not work.

## Answering

After the fix is built and the corrected part is rendered (as a new version, `-v2`), answer each note:

`node tools/review.mjs episodes/<ep> --answer <id> "what was done" --ledger F-<number> --at <second of the film>`

- The answer is shown to the director under their note, on the new version, at the second you give. Write it in their language, in terms of what they will see: "The heading is a third larger", not the name of a file.
- `--ledger` is the number of the entry you wrote for it in the channel's `FEEDBACK.md` (`docs/learning.md`). One entry may cover several notes. Without it the answer is still saved, and the tool prints a `NOTE:` until the number is given. The director never sees this.
- Take the second from the new `episode.json`: after a change in the script, everything behind it has moved. `--at` finds the newest video that shows that second; `--in <file>` names one.
- Answer without `--at` when there is nothing to see any more (something was removed).
- Then `node tools/review.mjs episodes/<ep>` again. The director sees the new version with their earlier notes on it, and can tick a note open again or write a new one.

Do not change the director's words in the files, and do not delete the files in `episodes/<ep>/review/`: they are the record of what was asked.
