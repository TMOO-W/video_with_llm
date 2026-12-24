#!/usr/bin/env node
// Take still pictures of an episode at given seconds. Free and fast: this is how a look is checked before anything else.
//
//   node tools/still.mjs episodes/<name> --at 3,12.5 [--name <label>]
//
// Writes episodes/<name>/stills/<label>/at-<seconds>s.png and prints each path. Build the episode first.
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { hyperframes, renderWays, soundTool } from './platform.mjs';
import { die } from './lib.mjs';

const args = process.argv.slice(2);
const epArg = args.shift();
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const at = opt('--at');
if (!epArg || epArg.startsWith('-') || !at) die('usage: node tools/still.mjs episodes/<name> --at 3,12.5 [--name <label>]');
const ep = resolve(epArg);
if (!existsSync(join(ep, 'index.html'))) die(`no index.html in ${ep}. Build first: node tools/build.mjs ${epArg}`);
const out = join(ep, 'stills', opt('--name') ?? 'latest');

const r = hyperframes(['snapshot', '--at', at, '--no-end', '--keep', '--output', out], { cwd: ep, stdio: ['ignore', 'pipe', 'pipe'] });
const said = `${r.stdout ?? ''}${r.stderr ?? ''}`;
const times = at.split(',').map(Number);
if (r.status !== 0 && /FFmpeg is required/i.test(said) && renderWays().docker) {
  // The episode holds footage, and taking a frame of footage needs FFmpeg. Without it on this computer, render a
  // fifth of a second through Docker for each still and keep its first frame. Slower, same picture.
  console.log('this episode holds footage and FFmpeg is not installed here, so each still is rendered through Docker (slower) …');
  mkdirSync(out, { recursive: true });
  for (const t of times) {
    const tmp = join(out, `.frame-${t}.mp4`), png = join(out, `at-${t}s.png`);
    rmSync(tmp, { force: true });
    const v = hyperframes(['render', '--docker', '--start', String(t), '--end', String(Math.round((t + 0.2) * 1000) / 1000), '--output', tmp], { cwd: ep, stdio: ['ignore', 'pipe', 'pipe'] });
    const tool = v.status === 0 && existsSync(tmp) ? soundTool() : null;
    const f = tool?.run(['-y', '-loglevel', 'error', '-i', tool.at(tmp), '-frames:v', '1', tool.at(png)], out, true);
    rmSync(tmp, { force: true });
    if (!f || f.status !== 0 || !existsSync(png)) { process.stdout.write(`${v.stdout ?? ''}${v.stderr ?? ''}${f?.stderr ?? ''}`.slice(-1500)); die(`could not take the still at ${t}s`); }
  }
} else if (r.status !== 0) { process.stdout.write(said.split('\n').filter((l) => !/MaxListeners|browserGpuMode|WSL: the GPU|renderD128|usermod|native Windows|no-browser-gpu/.test(l)).join('\n')); die('could not take the stills (run "node tools/doctor.mjs" to see what is missing)'); }
const want = times.map((t) => `at-${t}s.png`);
for (const f of readdirSync(out).filter((f) => want.includes(f)).sort((a, b) => parseFloat(a.slice(3)) - parseFloat(b.slice(3)))) console.log(join(out, f));
