#!/usr/bin/env node
// Measure how loud a rendered video (or any sound file) is, and optionally write a copy at a chosen loudness.
// The agent cannot hear; this gives it numbers to report. Whether it sounds right is still the director's call.
//
//   node tools/loudness.mjs <file>                                   measure only
//   node tools/loudness.mjs <file> --to -14 --output <new file>      write a copy turned up or down to that loudness (LUFS)
//
// - Prints: integrated loudness (LUFS, the average over the whole file), loudness range (LU), true peak (dBTP).
// - --to changes the volume of the whole file by one fixed amount, so the balance between voice, effects and music is untouched.
//   It never lets the peak pass -1 dBTP: if the target would clip, it stops lower and says so. The picture is copied as it is.
// - Never overwrites: --output must be a new name.
// - Uses FFmpeg on this computer, or the one inside the Docker image that the first Docker render builds.
import { existsSync } from 'node:fs';
import { resolve, dirname, basename } from 'node:path';
import { soundTool } from './platform.mjs';
import { die } from './lib.mjs';

const args = process.argv.slice(2);
const take = (flag) => { const i = args.indexOf(flag); return i < 0 ? undefined : args.splice(i, 2)[1]; };
const to = take('--to'), output = take('--output');
const fileArg = args[0];
if (!fileArg || fileArg.startsWith('-')) die('usage: node tools/loudness.mjs <file> [--to <LUFS> --output <new file>]');
const file = resolve(fileArg);
if (!existsSync(file)) die(`no such file: ${file}`);
if ((to === undefined) !== (output === undefined)) die('--to and --output go together, e.g. --to -14 --output renders/film-v1-loud.mp4');
const out = output && resolve(output);
if (out && existsSync(out)) die(`${out} already exists. Nothing is overwritten: use a new name.`);
if (out && dirname(out) !== dirname(file)) die('put --output in the same folder as the input file.');
if (to !== undefined && !(Number(to) < 0 && Number(to) > -40)) die('--to is a loudness in LUFS, a negative number such as -14 or -23.');

const tool = soundTool();
if (!tool) die('cannot measure yet: FFmpeg is not installed, and the Docker image appears only after the first Docker render. Run "node tools/doctor.mjs".');
const inside = tool.at;
function ffmpeg(list, writes, soft) {
  const r = tool.run(list, dirname(file), writes);
  if ((r.error || r.status !== 0) && soft) return '';
  if (r.error || r.status !== 0) die(`FFmpeg failed: ${(r.stderr || r.error?.message || '').trim().split('\n').slice(-2).join(' / ')}`);
  return r.stderr;
}
function measure(f) {
  const log = ffmpeg(['-i', inside(f), '-vn', '-af', 'ebur128=peak=true', '-f', 'null', '-'], false, true);
  const end = log.slice(log.lastIndexOf('Summary:'));
  const num = (re) => { const m = end.match(re); return m ? Number(m[1]) : null; };
  const m = { lufs: num(/I:\s+(-?[\d.]+) LUFS/), range: num(/LRA:\s+(-?[\d.]+) LU/), peak: num(/Peak:\s+(-?[\d.]+) dBFS/) };
  if (m.lufs === null) die(`${basename(f)} has no sound in it (a silent film, or not a media file).`);
  return m;
}
const show = (name, m) => console.log(`${name}: ${m.lufs} LUFS integrated, range ${m.range} LU, true peak ${m.peak} dBTP${m.lufs < -50 ? '   ← practically silent' : ''}`);

const now = measure(file);
show(basename(file), now);
if (to === undefined) {
  console.log('For reference (knowledge/captions-and-sound.md, B-024): European broadcast aims at -23 LUFS; editors commonly aim near -14 for web video. The destination decides; the director listens.');
  process.exit(0);
}
const want = Number(to) - now.lufs, room = -1 - now.peak;
const gain = Math.round(Math.min(want, room) * 10) / 10;
if (gain < want) console.log(`reaching ${to} LUFS would push the peak past -1 dBTP, so the volume is raised by ${gain} dB instead of ${want.toFixed(1)} dB.`);
ffmpeg(['-i', inside(file), '-c:v', 'copy', '-af', `volume=${gain}dB`, inside(out)], true);
show(basename(out), measure(out));
console.log(`written: ${out} (volume ${gain >= 0 ? '+' : ''}${gain} dB; the original is untouched)`);
