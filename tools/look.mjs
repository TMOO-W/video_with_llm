#!/usr/bin/env node
// Measure the built page in a real browser and report what a viewer could not read.
// Looking at stills yourself stays the first check; this one finds what eyes skip past in a long film.
//
//   node tools/look.mjs episodes/<name>                    every scene, at its fullest moment and under its longest caption
//   node tools/look.mjs episodes/<name> --at 3,12.5        only these seconds
//   node tools/look.mjs episodes/<name> --from 20 --to 40  only scenes in this span
//   node tools/look.mjs episodes/<name> --all              also list the minor findings
//
// Prints one "NOTE:" for each thing to fix: text running off the screen, two texts on top of each other, text hidden behind
// something, text too close in color to what is behind it (WCAG AA), and anything broken when the page loads.
// Prints "ADVICE:" for text inside a scene that leaves before it can be read; decide, do not obey blindly.
// The measuring is done by HyperFrames ("check"); this tool chooses the moments and keeps only what matters for this kit.
import { existsSync, readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { hyperframes } from './platform.mjs';
import { die, r3 } from './lib.mjs';

const args = process.argv.slice(2);
const epArg = args.shift();
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
if (!epArg || epArg.startsWith('-')) die('usage: node tools/look.mjs episodes/<name> [--at 3,12.5] [--from <s> --to <s>] [--all]');
const ep = resolve(epArg);
if (!existsSync(join(ep, 'episode.json'))) die(`no episode.json in ${ep}. Build first: node tools/build.mjs ${epArg}`);
const E = JSON.parse(readFileSync(join(ep, 'episode.json'), 'utf8'));
const from = Number(opt('--from') ?? 0), to = Number(opt('--to') ?? E.duration);
const all = args.includes('--all');

// Two moments per scene: just before it leaves (everything it reveals is up), and the middle of its longest caption.
let times;
if (opt('--at')) times = opt('--at').split(',').map(Number);
else {
  times = [];
  for (const s of E.scenes.filter((x) => x.end > from && x.start < to)) {
    times.push(r3(Math.max(s.start + 0.2, s.end - 0.45)));
    const longest = s.lines.filter((l) => l.caption).sort((a, b) => b.text.length - a.text.length)[0];
    if (longest) times.push(r3((longest.caption[0] + longest.caption[1]) / 2));
  }
}
times = [...new Set(times.filter((t) => t >= 0 && t < E.duration))].sort((a, b) => a - b);
if (!times.length) die('no moment to look at in that span.');

const hf = ['check', '--json', '--no-cache', '--at', times.join(',')];
if (opt('--from') || opt('--to')) hf.push('--range', `${from},${to}`);
// CI: without it, hyperframes leaves a browser running for some minutes to answer the next check faster, and on Windows
// the folder cannot be moved or deleted meanwhile.
const r = hyperframes(hf, { cwd: ep, stdio: ['ignore', 'pipe', 'ignore'], env: { CI: '1' } });
let report;
try { report = JSON.parse(r.stdout.toString()); } catch { die('the page could not be measured (run "node tools/doctor.mjs"; the browser is downloaded the first time a still is taken).'); }

const where = (t) => {
  const s = E.scenes.find((x) => t >= x.start && t < x.end) ?? E.scenes.at(-1);
  const l = s.lines.find((x) => x.caption && t >= x.caption[0] && t < x.caption[1]);
  return `${Number(t).toFixed(1)}s ${s.id} ${s.type}${l ? ` (caption ${l.id})` : ''}`;
};
const quote = (f) => (f.text ? ` "${f.text.length > 34 ? `${f.text.slice(0, 33)}…` : f.text}"` : '');
const WHAT = {
  content_overlap: 'two texts sit on top of each other',
  canvas_overflow: 'text runs off the screen',
  container_overflow: 'text runs out of its box',
  text_overflow: 'text runs out of its box',
  text_occluded: 'text is hidden behind something',
};
const notes = [], advice = [], minor = [];
for (const f of report.layout?.findings ?? []) {
  const line = `${where(f.time)} — ${WHAT[f.code] ?? f.message}:${quote(f)} [${f.selector}]`;
  (f.severity === 'info' ? minor : notes).push(line);
}
for (const f of report.contrast?.findings ?? []) notes.push(`${where(f.time ?? 0)} — text too close in color to what is behind it:${quote(f)} ${f.message ?? ''} [${f.selector ?? ''}]`);
// Runtime findings: keep what is broken. Sound files are measured by the kit itself, and a slot longer than its file is harmless.
for (const f of report.runtime?.findings ?? []) if (f.severity === 'error') notes.push(`the page reports an error when it loads: ${f.message}`);
for (const f of report.craft?.findings ?? []) {
  if (f.code === 'line_unread') advice.push(`${where(f.time)} —${quote(f)} is on screen ${Number(f.seconds).toFixed(1)}s; reading it takes about ${Number(f.floorSeconds).toFixed(1)}s. Show it earlier, hold the scene longer ("tail"), or cut the text.`);
  else minor.push(`${where(f.time ?? 0)} — ${f.message}`);
}

const uniq = (list) => [...new Set(list)];
for (const n of uniq(notes)) console.log(`NOTE: ${n}`);
for (const a of uniq(advice)) console.log(`ADVICE: ${a}`);
if (all) for (const m of uniq(minor)) console.log(`minor: ${m}`);
console.log(`looked at ${times.length} moment(s) in ${E.scenes.filter((x) => x.end > from && x.start < to).length} scene(s): ${uniq(notes).length} NOTE(s), ${uniq(advice).length} ADVICE${!all && minor.length ? `, ${uniq(minor).length} minor (--all lists them)` : ''}. Text and background contrast: ${report.contrast?.passed ?? 0} of ${report.contrast?.checked ?? 0} passed.`);
if (uniq(notes).length) console.log('Fix each NOTE in the script or the scene, build, and look again. A layering that is meant can be marked in the scene\'s HTML (docs/scenes.md).');
process.exit(uniq(notes).length ? 1 : 0);
