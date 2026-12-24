#!/usr/bin/env node
// Check that this computer can make videos, and say exactly what to do about each thing that is missing.
//
//   node tools/doctor.mjs
//
// Installs nothing and costs nothing. Exit code 0 = ready to build, take stills and render.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, WIN, MAC, WSL, HF_BIN, probe, renderWays } from './platform.mjs';

const os = WIN ? 'Windows' : MAC ? 'macOS' : WSL ? 'Linux (WSL)' : 'Linux';
const rows = [];
const ok = (name, detail) => rows.push(['ok', name, detail]);
const todo = (name, detail, fix) => rows.push(['todo', name, detail, fix]);
const optional = (name, detail, fix) => rows.push(['optional', name, detail, fix]);

// 1. Node.js
const major = Number(process.versions.node.split('.')[0]);
if (major >= 22) ok('Node.js', process.version);
else todo('Node.js', `${process.version} is too old (22 or newer is needed)`, WIN ? 'winget install OpenJS.NodeJS.LTS   then reopen the app or terminal' : MAC ? 'brew install node   (or the installer from nodejs.org)' : 'install Node.js 22+ (nodejs.org, or nvm)');

// 2. Packages of this repo
if (existsSync(HF_BIN) && existsSync(join(ROOT, 'node_modules', 'gsap', 'dist', 'gsap.min.js'))) ok('Packages', 'hyperframes and gsap are installed');
else todo('Packages', 'not installed yet', `npm ci   (run in ${ROOT})`);

// 3. A way to encode video
const ways = renderWays();
const ffmpegFix = WIN ? 'winget install Gyan.FFmpeg   then run this again (no restart needed)' : MAC ? 'brew install ffmpeg' : 'sudo apt-get install -y ffmpeg   (the user runs this: it asks for their password)';
if (ways.local) ok('FFmpeg', probe('ffmpeg', ['-version']).slice(0, 60));
else if (ways.docker) optional('FFmpeg', 'not installed (Docker will be used instead)', ffmpegFix);
else todo('FFmpeg', 'not installed, and Docker is not running. One of the two is needed to render video', ffmpegFix);
if (ways.docker) ok('Docker', 'running (optional)');
else optional('Docker', 'not running. Only needed if FFmpeg cannot be installed', WIN || MAC ? 'install Docker Desktop and start it once (it may need a paid plan in larger companies)' : 'install Docker Engine');

// Optional: speech recognition (docs/optional.md)
if (ways.docker && probe('docker', ['image', 'inspect', '--format', '{{.Id}}', 'video-with-llm-speech:whisper-1.9.6'])) ok('Listening', 'speech recognition is installed (optional)');
else optional('Listening', 'speech recognition is not installed. Only needed to read what is said in a video or a recording', 'see docs/optional.md first (about 600 MB)');

// 4. The browser that films the page (downloaded by hyperframes on first use)
ok('Browser', 'hyperframes downloads its own headless Chrome the first time a still is taken');

const mark = { ok: '✓', todo: '✗', optional: '–' };
console.log(`\nvideo-with-llm doctor — ${os}\n`);
for (const [state, name, detail, fix] of rows) {
  console.log(`  ${mark[state]} ${name.padEnd(10)} ${detail}`);
  if (fix && state !== 'ok') console.log(`      ${state === 'todo' ? 'do:' : 'optional:'} ${fix}`);
}
const open = rows.filter((r) => r[0] === 'todo');
const canStill = rows.filter((r) => r[0] === 'todo' && r[1] !== 'FFmpeg').length === 0;
console.log(open.length ? `\n${open.length} thing(s) to do.${canStill ? ' Building and stills already work; only rendering video is blocked.' : ''}` : '\nReady: build, stills and video rendering all work.');
process.exit(open.length ? 1 : 0);
