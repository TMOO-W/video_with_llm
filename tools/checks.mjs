// Rules a machine can check, read from channels/<name>/checks.json.
// They never stop the build: each hit prints one "NOTE:" line that the agent fixes before showing anything.
// A deliberate exception is written in the script as  <!-- ok: term (reason) -->  and is then not reported.
//
// checks.json:
//   { "caption": { "word": 16, "char": 40 },                       longest caption line, in words (spaced languages) or characters (ja, zh, ko, th)
//     "captionRate": { "en": 17, "ja": 7 },                        fastest a caption may have to be read, in characters a second, by language.
//                                                                  Checked only on lines that have a voice: a draft's timing is invented.
//     "captionSeconds": { "min": 0.83, "max": 7 },                 shortest and longest time one caption stays up
//     "sfx": { "inARow": 2, "perScene": 2 },                       the same sound at most this many times running; at most this many sounds in a scene
//     "terms":   [ { "bad": "old name", "good": "new name", "note": "why", "ref": "F-012" },
//                  { "re": "regex", "bad": "label shown in the note", "good": "..." } ] }
// Labels for <!-- ok: … -->: caption, caption-rate, caption-seconds, sfx, or a term's "bad".
import fs from 'node:fs';
import path from 'node:path';
import { textAmount, countsChars } from './lib.mjs';

export function loadChecks(channelDir) {
  const file = path.join(channelDir, 'checks.json');
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
}

export function checkScript(parsed, checks, channel) {
  const notes = [];
  const waived = new Set(parsed.waivers);
  const unit = countsChars(channel.language) ? 'char' : 'word';
  const max = checks.caption?.[unit];
  // Text the viewer reads: captions, and every string inside scene parameters.
  const strings = (v) => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(strings) : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : []);
  for (const s of parsed.scenes) {
    const shown = [...s.lines.map((l) => ({ text: l.text, where: `line ${l.row}` })), ...strings(s.params).map((text) => ({ text, where: `${s.id} ${s.type} (line ${s.row})` }))];
    for (const l of s.lines) {
      const n = textAmount(l.text, unit);
      if (max && n > max && !waived.has('caption')) notes.push(`line ${l.row}: caption is ${n} ${unit}s, the limit is ${max}. Split the line.`);
    }
    for (const t of checks.terms ?? []) {
      const label = t.bad ?? t.re;
      if (waived.has(label)) continue;
      const re = t.re ? new RegExp(t.re) : null;
      for (const x of shown) {
        if (re ? re.test(x.text) : x.text.includes(t.bad)) notes.push(`${x.where}: "${label}" → use "${t.good}"${t.note ? ` (${t.note})` : ''}${t.ref ? ` [${t.ref}]` : ''}`);
      }
    }
  }
  return notes;
}

// Rules that need the finished timing: run after every line and sound has its second.
export function checkTimed(parsed, checks, channel, cues) {
  const notes = [];
  const waived = new Set(parsed.waivers);
  const chars = countsChars(channel.language);
  const rate = checks.captionRate?.[String(channel.language ?? 'en').slice(0, 2).toLowerCase()];
  const { min, max } = checks.captionSeconds ?? {};
  // Over footage the timing is the speaker's own, and (pause) does nothing.
  const over = Boolean(parsed.vars.footage);
  const room = over ? 'Leave out filler words, or join it to a slower neighbour.' : 'Split the line, or give it room with (pause).';
  const brief = over ? 'Join it to its neighbour.' : 'Join it to its neighbour, or add (pause).';
  for (const s of parsed.scenes) for (const l of s.lines) {
    if (!l.cap) continue;
    const shown = l.cap[1] - l.cap[0];
    const n = chars ? textAmount(l.text, 'char') : l.text.replace(/\*\*/g, '').length;
    if (rate && l.voice && n / shown > rate && !waived.has('caption-rate')) notes.push(`line ${l.row}: the caption must be read at ${(n / shown).toFixed(1)} characters a second (limit ${rate}). ${room}`);
    if (max && shown > max && !waived.has('caption-seconds')) notes.push(`line ${l.row}: the caption stays ${shown.toFixed(1)}s (limit ${max}s). Split the line.`);
    if (min && shown < min && !waived.has('caption-seconds')) notes.push(`line ${l.row}: the caption stays only ${shown.toFixed(2)}s (at least ${min}s). ${brief}`);
  }
  const { inARow, perScene } = checks.sfx ?? {};
  if (!waived.has('sfx')) {
    const sorted = [...cues].sort((a, b) => a.t - b.t);
    let run = 0;
    sorted.forEach((c, i) => {
      run = i && sorted[i - 1].name === c.name ? run + 1 : 1;
      if (inARow && run === inARow + 1) notes.push(`${c.scene}: the sound "${c.name}" plays more than ${inARow} times running (at ${c.t}s). Drop or change one, per scene with {"sfx": {"${c.name}": false}}.`);
    });
    const byScene = new Map();
    for (const c of sorted) byScene.set(c.scene, (byScene.get(c.scene) ?? 0) + 1);
    for (const [scene, n] of byScene) if (perScene && n > perScene) notes.push(`${scene}: ${n} sound effects in one scene (limit ${perScene}).`);
  }
  return notes;
}
