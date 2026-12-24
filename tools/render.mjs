#!/usr/bin/env node
// Turn an episode into a video file.
//
//   node tools/render.mjs episodes/<name> --output clips/<file>.mp4 [--start <s> --end <s>] [--docker | --local]
//
// - --output is relative to the episode folder. An existing file is never overwritten: pick a new name (…-v2.mp4).
// - A short span (--start/--end) is for checking one fix. Render the whole film once, when everything has been approved.
// - Uses FFmpeg on this computer when it is installed, otherwise Docker. Force one with --local or --docker.
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { hyperframes, renderWays } from './platform.mjs';
import { die } from './lib.mjs';

const args = process.argv.slice(2);
const epArg = args.shift();
if (!epArg || epArg.startsWith('-')) die('usage: node tools/render.mjs episodes/<name> --output clips/<file>.mp4 [--start <s> --end <s>]');
const ep = resolve(epArg);
if (!existsSync(join(ep, 'index.html'))) die(`no index.html in ${ep}. Build first: node tools/build.mjs ${epArg}`);

const take = (flag, hasValue) => { const i = args.indexOf(flag); if (i < 0) return undefined; return hasValue ? args.splice(i, 2)[1] : (args.splice(i, 1), true); };
const output = take('--output', true);
if (!output) die('give --output <path relative to the episode folder>, e.g. --output clips/intro-v1.mp4');
const out = resolve(ep, output);
if (existsSync(out)) die(`${out} already exists. Videos are never overwritten: use a new name.`);

const forceDocker = take('--docker'), forceLocal = take('--local');
const ways = renderWays();
const useDocker = forceDocker || (!forceLocal && !ways.local && ways.docker);
if (!useDocker && !ways.local) die('cannot render yet: FFmpeg is not installed and Docker is not running. Run "node tools/doctor.mjs" for the next step.');
if (useDocker && !ways.docker) die('Docker was asked for but is not running. Start it, or drop --docker to use FFmpeg on this computer.');

// Which part of the film this is, for the review screen: a note is written at a second of the clip and read at a second of the film.
const val = (flag) => { const i = args.indexOf(flag); return i < 0 ? undefined : Number(args[i + 1]); };
let film = null;
try { film = JSON.parse(readFileSync(join(ep, 'episode.json'), 'utf8')).duration; } catch { /* built by hand: no length known */ }
const part = { start: val('--start') ?? 0, end: val('--end') ?? film, film };

mkdirSync(dirname(out), { recursive: true });
const t0 = Date.now();
console.log(`rendering with ${useDocker ? 'Docker (the first run builds an image and takes a few minutes)' : 'FFmpeg on this computer'} …`);
const r = hyperframes(['render', ...(useDocker ? ['--docker'] : []), ...args, '--output', out], { cwd: ep });
if (r.status !== 0 || !existsSync(out)) die('the render failed. Read the message above; "node tools/doctor.mjs" shows what is missing.');
console.log(`video: ${out} (${(statSync(out).size / 1e6).toFixed(1)} MB, ${((Date.now() - t0) / 1000).toFixed(0)}s)`);
if (/\.mp4$/i.test(out)) {
  writeFileSync(`${out}.json`, `${JSON.stringify(part)}\n`);
  console.log(`Look at it yourself first. Then show it to the director: node tools/review.mjs ${epArg}`);
}
