# Onboarding: from "I cloned this" to a first video

Read when: `STATUS.md` shows a stage below 7, or the director says "let's start".

You lead. The director may not know what a repository is. Never hand them a list of steps: do one thing, show the result, ask one question. After each stage, write the stage number and what was decided into `STATUS.md`, so a later session, or a different agent, continues from the same place.

Stages 2 to 4 are a loop, not a form. A director with no answers and no references is normal. In that case skip ahead, make something, and let them react. People find out what they want by seeing what they do not want.

## Stage 0 — Show, then explain

Goal: within minutes they watch a video that was made on their own computer.

1. Say in two sentences what is about to happen, in their language. Note that language with its code in `STATUS.md`.
2. Find out where you are running (`docs/setup.md`, "Find out where you are"). If you are in a cloud session without their local files, stop and help them switch to a local one.
3. Run `node tools/doctor.mjs`. If packages are missing, say in one line that you are fetching the kit's own parts into this folder, and run `npm ci` (nothing is installed outside the folder, so no separate yes is needed). If only FFmpeg is missing, continue: stills work without it.
4. Pick the episode to show. If the director's language is English, it is `episodes/demo`. Otherwise make the demo speak their language first (below), and use `episodes/welcome`.
5. `node tools/build.mjs episodes/<demo or welcome>`, then `node tools/still.mjs episodes/<demo or welcome> --at 2,17,40 --name welcome`. Look at the stills yourself, then show them.
6. Explain how it works using what they just saw (`docs/how-it-works.md`, three sentences at most).
7. If the doctor already said "Ready", do not stop here: render the stage 1 clip now and show stills and clip together.

Done when: they have seen stills of the demo.

**The demo in their language.** `node tools/new-channel.mjs welcome`; in `channels/welcome/channel.json` set `language` (for example `ja`) and translate the speaker labels. Copy `episodes/demo/script.md` to `episodes/welcome/script.md`, change the channel line to `@channel welcome`, and translate every spoken line and every text inside the scene parameters. Keep the scenes and the `>` marks as they are. A `"cue"` must be a word that appears in the translated line of that scene. The bundled font covers Latin and Japanese; for other writing systems show the English demo and say that their own channel will get a font for their language.

## Stage 1 — Make the computer ready

Goal: `node tools/doctor.mjs` exits with "Ready".

Follow `docs/setup.md`. Install one thing at a time, say what it is for before each install, and re-run the doctor after each. Then render the first 20 seconds of the demo and have them play it:
`node tools/render.mjs episodes/<demo or welcome> --output clips/welcome-0000-0020-v1.mp4 --start 0 --end 20`

If that file already exists (an earlier session got this far), show the existing one instead of rendering again.

Done when: they have played a clip rendered on their machine. Record the OS, the app and the render method in `STATUS.md`.

## Stage 2 — Find out what they want to make

Goal: enough to make a first guess. Not a complete brief.

Ask one at a time, with examples to pick from. Accept "not sure" and move on.

1. What do they want to make: text and graphics on video they already have, one single video, or a series or channel? And what is it about? (If they have no idea yet, ask what they could talk about for an hour.) Do not assume an explainer or YouTube. "Channel" below is only the folder that keeps their look and rules; a single video or a company's videos get one too.
2. Who is watching, and where (phone, TV, at work)?
3. How long is one video, and is it wide (YouTube) or tall (Shorts, TikTok, Reels)?
4. Who speaks: one narrator, two people talking, or no voice at all (text and music)?
5. Do they have material of their own: video they shot, screen recordings, photos? Or a video that is already finished and only needs captions and text? (`docs/footage.md`. A film can also be drawn entirely from the script, with nothing of theirs.)
6. Is there anything that must appear (logo, character, a face) or must not?
7. May anything cost money? If yes, how much per video may you spend without asking? If no, plan with free options only.

Then create the channel: `node tools/new-channel.mjs <name>`, and write what you learned into `channels/<name>/knowledge/channel.md`. Mark every guess of yours with "(guess)".

## Stage 3 — Gather clues about the look (optional)

Goal: a description of the tone in words they agree with.

Offer three ways in, and take whichever they choose:

- **They have images.** Screenshots of videos they like, sites about their subject, their own logo or thumbnails. Take them however is easiest for the director: attached or pasted into the chat, or saved into `inbox/` (create the folder and give them its path in the form their file manager shows). Read each image and tell them what you see in plain words: colors, how heavy the lettering is, how full the screen is, borders and shadows, calm or loud, serious or playful. Ask "did I read that right?"
- **They have words only.** Ask for two or three adjectives and one thing they dislike in other videos. Turn that into the same kind of description.
- **They have nothing.** Skip this stage. Stage 4 will show them directions to react to.

Write the agreed description into `channel.md`. Rule 10 in `AGENTS.md` applies: take the tone, never the logo, character or layout.

## Stage 4 — Choose a look by looking

Goal: the director picks, or mixes, a direction from stills.

1. Write a 20 to 30 second made-up script about their subject (`episodes/<channel>-look/script.md`). Tell them the content is a placeholder.
2. Make three or four clearly different directions. For each, copy the channel (`node tools/new-channel.mjs <name>-a --from <name>`, then `-b`, …) and change `tokens.css` first, `scenes.css` second. Vary what matters: color, type weight, density, how loud. If there were no clues in stage 3, spread the directions wide; if there were, stay near them and vary one thing each.
3. Build each and take stills at the same moments. Check them yourself against `knowledge/` (where a baseline file exists for that kind of work) and for anything unreadable.
4. Show them side by side with a one-line label each. Ask which is closest, and what they would take from another ("A's colors with C's lettering").
5. Merge into `channels/<name>/`, show the merged stills, repeat until they say yes. Keep the rejected directions until they say they can go.

Done when: they approve stills of the merged look. Record what was chosen and what was rejected, and why, by `docs/learning.md`.

## Stage 5 — Voice and sound

Goal: decide how the video will sound.

Read `docs/voice.md` first. Sound is theirs to bring and theirs to judge: you cannot hear, and a voice the kit makes is not what they came for.

1. Ask how the voice will come, and take what they choose:
   - **They record it.** A phone is enough.
   - **They make it in a voice tool they already use** and hand over the file.
   - **No voice**: a silent film with captions.
2. If there will be a voice, say the one thing that saves them work: settle the words first, because a changed line needs its sound again. The pilot's script is written in stage 6; the sound is asked for there, after the stills are approved.
3. Music and sound effects are optional. Ask once whether they want any. If yes, they bring the files or approve where you get them, and you record each source and its terms in `sound.json`. If no, leave them out.
4. Record the choices in `channel.json` (`voice`) and in `channel.md`, with the reason.

Do not play them the computer's built-in voice as a sample. It is your stand-in for timing (`docs/voice.md`), and as a first impression it disappoints.

Done when: they have said how the voice will come, and whether they want music or effects.

## Stage 6 — The pilot

Goal: a one to two minute video on their real subject.

1. If they have a script, use it unchanged. If not, interview them and draft one; label it a draft and list every fact they must check.
2. Work scene by scene: stills → approval → next scene. Use existing scenes first (`catalog.json`). If none fits, add a scene and show options.
3. When all scenes are approved, give them the list of lines to record (`node tools/voice.mjs episodes/<ep>` writes it), take in the sound they hand over (`--take`), build again, and render short clips for them to hear and to check the parts that move. Show these on the review screen (`docs/review.md`): it is where they write what to change.
4. When they approve those, render the whole film once, measure its loudness, and run `export` for the subtitle file and the description draft.

## Stage 7 — Start learning

Goal: the director sees that their words stick.

From the first correction onward, follow `docs/learning.md` and tell them in one line what you wrote down and where. When the pilot is accepted, set `STATUS.md` to stage 7 and describe how the second video will go: they hand over a script or a topic and say "make it".
