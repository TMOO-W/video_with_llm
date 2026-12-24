#!/usr/bin/env node
// Turn speech into words with their times, so an agent that cannot hear can read what is said. Optional (docs/optional.md).
//
//   node tools/listen.mjs --setup                      install it: build the program, download the model, check both
//   node tools/listen.mjs episodes/<ep> <sound or video file> [--language ja]
//   node tools/listen.mjs episodes/<ep> <the same file> --again 30-35 [--hints "words that may be said"]
//
// --again listens once more to a few seconds, slowed down and evened out, and only prints what it hears: use it on the
// passages that make no sense. --hints gives it names and words you can see in the picture or know from the director.
// Writes episodes/<ep>/heard/<file name>.json and .txt. Everything runs on this computer; nothing is sent out.
//
// The .json is the kit's own form, not the recognizer's: { source, sha1, language, engine, words: [{ text, from }] }, times in
// seconds. voice.mjs and others read only that, so another recognizer can replace this one by writing the same thing.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { ROOT, probe, soundTool } from './platform.mjs';
import { die, loadChannel, mmss, parseScript } from './lib.mjs';

const IMAGE = 'video-with-llm-speech:whisper-1.9.6';
// The model is pinned to one revision of the official repository and refused if a single byte differs.
const MODEL = {
  name: 'small', file: 'ggml-small.bin', bytes: 487601967, sha256: '1be3a9b2063867b937e64e2ec7483364a79917e157fa98c5d94b5c1fffea987b',
  url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-small.bin',
};
const store = path.join(os.homedir(), '.cache', 'video-with-llm', 'speech');
const model = path.join(store, MODEL.file);

async function hashOf(file, kind) {
  const h = crypto.createHash(kind);
  for await (const part of fs.createReadStream(file)) h.update(part);
  return h.digest('hex');
}
const genuine = async (file) => fs.statSync(file).size === MODEL.bytes && await hashOf(file, 'sha256') === MODEL.sha256;
const haveImage = () => probe('docker', ['image', 'inspect', '--format', '{{.Id}}', IMAGE]) !== null;

const args = process.argv.slice(2);
if (args[0] === '--setup') {
  if (!probe('docker', ['version', '--format', '{{.Server.Version}}'])) die('This needs Docker running: the recognizer is kept in a closed container (without Docker: docs/optional.md, last column of the table).');
  if (haveImage()) console.log(`program: already built (${IMAGE})`);
  else {
    console.log('program: building from the official source (a few minutes) …');
    const r = spawnSync('docker', ['build', '-t', IMAGE, path.join(ROOT, 'tools', 'speech')], { stdio: 'inherit' });
    if (r.status !== 0) die('the build failed; read the message above.');
  }
  fs.mkdirSync(store, { recursive: true });
  if (fs.existsSync(model) && await genuine(model)) console.log(`model: already here and genuine (${model})`);
  else {
    if (fs.existsSync(model)) die(`${model} is not the expected file (size or fingerprint differs). It is not used. Look at where it came from, move it away, and run this again.`);
    console.log(`model: downloading ${(MODEL.bytes / 1e6).toFixed(0)} MB from huggingface.co …`);
    const part = `${model}.${process.pid}.part`;
    try {
      const res = await fetch(MODEL.url);
      if (!res.ok) throw new Error(`the server answered ${res.status}`);
      await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(part));
      if (!await genuine(part)) throw new Error('the downloaded file is not the expected one (size or fingerprint differs), so it was thrown away');
      fs.renameSync(part, model);
    } catch (e) { fs.rmSync(part, { force: true }); die(`model: ${e.message}`); }
    console.log(`model: genuine (${model})`);
  }
  console.log('Ready: node tools/listen.mjs episodes/<ep> <sound or video file>');
  process.exit(0);
}

const li = args.indexOf('--language'), forced = li >= 0 ? args.splice(li, 2)[1] : null;
const take = (k) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] ?? '' : null; };
const again = take('--again'), hints = take('--hints');
const span = again?.match(/^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/)?.slice(1).map(Number);
if (again !== null && (!span || span[1] - span[0] < 0.5 || span[1] - span[0] > 30)) die('--again takes a stretch of up to 30 seconds, as seconds of the file: --again 30-35.5');
if (hints !== null && !span) die('--hints works with --again only: over a whole recording, hints make the recognizer skip parts of what is said.');
const [epArg, fileArg] = args;
if (!epArg || !fileArg || args.length > 2) die('usage: node tools/listen.mjs episodes/<name> <sound or video file> [--language ja]   (first time: node tools/listen.mjs --setup)');
const ep = path.resolve(epArg), src = path.resolve(fileArg);
if (!fs.existsSync(ep)) die(`no such episode: ${ep}`);
if (!fs.existsSync(src)) die(`no such file: ${src}`);
if (!haveImage() || !fs.existsSync(model)) die('Speech recognition is not installed (it is optional: docs/optional.md). With the director\'s yes: node tools/listen.mjs --setup');
if (!await genuine(model)) die(`${model} has changed since it was checked, so it is not used. Move it away and run --setup again.`);
let language = forced;
if (!language) { try { language = loadChannel(ROOT, parseScript(path.join(ep, 'script.md')).channel).language; } catch { /* no script yet: that is often why one listens */ } }
language = (language ?? 'auto').split('-')[0];

const tool = soundTool();
if (!tool) die('Reading the file needs FFmpeg, or the renderer\'s Docker image (made by the first Docker render).');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'listen-'));
let raw, log;
try {
  // The recognizer never sees the director's file itself, only a plain WAV made from it.
  const copy = path.join(tmp, `in${path.extname(src)}`), box = path.join(tmp, 'box');
  fs.mkdirSync(box);
  fs.copyFileSync(src, copy);
  const wav = tool.run(['-y', ...(span ? ['-ss', String(span[0]), '-to', String(span[1])] : []), '-i', tool.at(copy), '-vn', ...(span ? ['-af', 'highpass=f=80,loudnorm=I=-18:TP=-2,atempo=0.82,adelay=400:all=1,apad=pad_dur=0.6'] : []), '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', tool.at(path.join(tmp, 'plain.wav'))], tmp, true);
  if (wav.status !== 0) die(`could not read sound from ${path.basename(src)}`);
  fs.copyFileSync(path.join(tmp, 'plain.wav'), path.join(box, 'plain.wav'));
  const user = process.getuid ? ['--user', `${process.getuid()}:${process.getgid()}`] : [];
  console.log(`listening to ${path.basename(src)}${span ? `, ${span[0]}s to ${span[1]}s, slowed down` : ''} …`);
  const r = spawnSync('docker', ['run', '--rm', '--network', 'none', '--read-only', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges', '--memory', '4g', '--pids-limit', '64', ...user,
    '-v', `${store}:/model:ro`, '-v', `${box}:/box`, IMAGE,
    '-m', `/model/${MODEL.file}`, '-f', '/box/plain.wav', '-l', language, '-t', String(Math.max(2, Math.min(8, Math.floor(os.cpus().length / 2)))),
    '-dtw', MODEL.name, '-nfa', '-ojf', '-of', '/box/out', ...(span ? ['-bs', '8', '-bo', '8'] : []), ...(hints ? ['--prompt', hints] : [])], { encoding: 'utf8', maxBuffer: 64e6 });
  log = r.stderr;
  if (r.status !== 0 || !fs.existsSync(path.join(box, 'out.json'))) die(`the recognizer failed:\n${(log ?? '').slice(-800)}`);
  // One character can be split over two tokens, so the file is read as bytes and joined until it makes whole characters.
  raw = JSON.parse(fs.readFileSync(path.join(box, 'out.json')).toString('latin1'));
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }

const utf8 = new TextDecoder('utf-8', { fatal: true });
const words = [], sentences = [];
for (const seg of raw.transcription) {
  let bytes = [], from = null, sure = 1;
  const first = words.length;
  for (const t of seg.tokens) {
    if (/^\[_|^<\|/.test(t.text)) continue;
    from ??= t.t_dtw >= 0 ? t.t_dtw / 100 : t.offsets.from / 1000;
    sure = Math.min(sure, t.p ?? 1);
    bytes.push(...Buffer.from(t.text, 'latin1'));
    try { words.push({ text: utf8.decode(Uint8Array.from(bytes)), from, sure }); bytes = []; from = null; sure = 1; } catch { /* half a character: wait for the next token */ }
  }
  // A new line after a full stop; when the recognizer writes no full stops, at its own breaks.
  words.slice(first).forEach((w, i) => {
    if (!sentences.length || (i === 0 && sentences.at(-1).text.length > 24) || /[。．.!?！？]\s*$/.test(sentences.at(-1).text)) sentences.push({ from: w.from, text: '' });
    sentences.at(-1).text += w.sure < 0.4 && /[\p{L}\p{N}]/u.test(w.text) ? w.text.replace(/\S.*\S|\S/u, '‹$&›') : w.text;
  });
}
if (span) { console.log(sentences.map((s) => s.text.trim()).join('\n') || '(nothing heard)'); console.log('Nothing was written. ‹ › marks what it was unsure of.'); process.exit(0); }
const heard = { source: path.basename(src), sha1: await hashOf(src, 'sha1'), language: raw.result?.language ?? language, engine: `whisper.cpp 1.9.6, ${MODEL.name}`, words: words.map(({ text, from }) => ({ text, from })) };
const out = path.join(ep, 'heard');
fs.mkdirSync(out, { recursive: true });
const base = path.join(out, path.basename(src));
fs.writeFileSync(`${base}.json`, `${JSON.stringify(heard)}\n`);
fs.writeFileSync(`${base}.txt`, `What a machine heard in ${heard.source}. It mishears names, numbers and words that sound alike.\n‹ › marks words it was unsure of, but words without a mark can be wrong too. Listen to a passage again with --again; correct the rest with the director.\n\n${sentences.map((s) => `${mmss(s.from)}  ${s.text.trim()}`).join('\n')}\n`);
console.log(`${sentences.length} sentence(s), ${words.length} word piece(s) → ${path.relative(process.cwd(), `${base}.txt`)}`);
