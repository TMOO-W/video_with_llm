#!/usr/bin/env node
// Write the text files that go with a finished video, from the episode's timing.
//
//   node tools/export.mjs episodes/<name>
//
// Into episodes/<name>/publish/ (rebuilt on every run, like index.html):
//   captions.srt, captions.vtt   every spoken line with its time, for a platform's subtitle upload
//   chapters.txt                 one "m:ss Name" line per scene that carries {"chapter": "Name"}
//   description.txt              a DRAFT to hand to the director: title, chapters, and where each sound came from
// Build first, and export after the last build: the times are only right for the video rendered from that same build.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './platform.mjs';
import { countsChars, die } from './lib.mjs';

const epArg = process.argv[2];
if (!epArg || epArg.startsWith('-')) die('usage: node tools/export.mjs episodes/<name>');
const ep = path.resolve(epArg);
const file = path.join(ep, 'episode.json');
if (!fs.existsSync(file)) die(`no episode.json in ${ep}. Build first: node tools/build.mjs ${epArg}`);
const E = JSON.parse(fs.readFileSync(file, 'utf8'));
const out = path.join(ep, 'publish');
fs.mkdirSync(out, { recursive: true });

// ── Subtitles ──
const stamp = (s, sep) => {
  const ms = Math.round(s * 1000), p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)}${sep}${p(ms % 1000, 3)}`;
};
// Subtitle guides for spaced languages allow about 42 characters a line (knowledge/captions-and-sound.md, B-012).
// Languages written without spaces are left on one line: the player wraps them.
function wrap(text) {
  if (countsChars(E.language)) return text;
  const rows = [''];
  for (const w of text.split(/\s+/)) {
    if (rows.at(-1) && `${rows.at(-1)} ${w}`.length > 42) rows.push(w);
    else rows[rows.length - 1] = rows.at(-1) ? `${rows.at(-1)} ${w}` : w;
  }
  return rows.join('\n');
}
const lines = E.scenes.flatMap((s) => s.lines).map((l) => ({ from: l.caption?.[0] ?? l.start, to: l.caption?.[1] ?? l.end + 0.25, text: wrap(l.text.replace(/\*\*/g, '')) }));
fs.writeFileSync(path.join(out, 'captions.srt'), lines.map((l, i) => `${i + 1}\n${stamp(l.from, ',')} --> ${stamp(l.to, ',')}\n${l.text}\n`).join('\n'));
fs.writeFileSync(path.join(out, 'captions.vtt'), `WEBVTT\n\n${lines.map((l) => `${stamp(l.from, '.')} --> ${stamp(l.to, '.')}\n${l.text}\n`).join('\n')}`);

// ── Chapters ──
const clock = (s) => { const t = Math.floor(s); return t >= 3600 ? `${Math.floor(t / 3600)}:${String(Math.floor(t / 60) % 60).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}` : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const chapters = E.scenes.filter((s) => s.chapter).map((s) => ({ at: s.start, name: s.chapter }));
const chapterText = chapters.map((c) => `${clock(c.at)} ${c.name}`).join('\n');
fs.writeFileSync(path.join(out, 'chapters.txt'), chapterText ? `${chapterText}\n` : '');
const advice = [];
if (chapters.length) {
  // What YouTube asks for before it shows chapters (support.google.com/youtube/answer/9884579, read December 2026).
  // Other platforms differ: check the one you publish on.
  if (Math.floor(chapters[0].at) !== 0) advice.push('the first chapter does not start at 0:00');
  if (chapters.length < 3) advice.push('there are fewer than three chapters');
  if (chapters.some((c, i) => (chapters[i + 1]?.at ?? E.duration) - c.at < 10)) advice.push('a chapter is shorter than 10 seconds');
}

// ── Description draft ──
const soundFile = path.join(ROOT, 'channels', E.channel, 'sound.json');
const sound = fs.existsSync(soundFile) ? JSON.parse(fs.readFileSync(soundFile, 'utf8')) : {};
const used = [...new Set((E.sfx ?? []).map((c) => c.name))].map((n) => sound.sfx?.[n]).filter((d) => d?.file);
if (sound.bgm?.file) used.push(sound.bgm);
const credits = [...new Set(used.map((d) => (d.source ? `${d.file}: ${d.source}` : `${d.file}: SOURCE NOT RECORDED — fill in "source" in channels/${E.channel}/sound.json before publishing`)))];
fs.writeFileSync(path.join(out, 'description.txt'), [
  'DRAFT — written by the kit from the script. The director rewrites and approves it before it is published.',
  '', E.title, '', '(what this video is about, in the director\'s words)',
  ...(chapterText ? ['', chapterText] : []),
  ...(credits.length ? ['', 'Sound:', ...credits] : []),
  '',
].join('\n'));

console.log(`${path.relative(ROOT, out)}: captions.srt, captions.vtt (${lines.length} lines), chapters.txt (${chapters.length}), description.txt (draft)`);
if (!['voice', 'footage'].includes(E.timedBy) && E.voice !== 'none') console.log(`careful: only some lines have a voice yet (timed by: ${E.timedBy}). Export again after the final build.`);
if (!chapters.length) console.log('no chapters: add {"chapter": "Name"} to the scenes where a chapter starts.');
if (advice.length) console.log(`chapters: ${advice.join('; ')}. YouTube lists chapters only when the first is at 0:00, there are at least three, and each lasts 10 seconds or more.`);
if (credits.some((c) => c.includes('SOURCE NOT RECORDED'))) console.log('a sound in use has no recorded source. Record where it came from and its terms before the video is published.');
