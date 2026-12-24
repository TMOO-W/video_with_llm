#!/usr/bin/env node
// Give an episode its voice. One sound file per spoken line, kept in episodes/<ep>/voice/.
//
//   node tools/voice.mjs episodes/<ep>                    report only: which lines have a voice, and what making the rest would use
//   node tools/voice.mjs episodes/<ep> --make             make the lines that have none
//        --only l003,l007      just these lines
//        --again l003          a new take of a line that already has one (the old take is kept)
//        --approved <amount>   required when the voice source costs: the amount the director agreed to
//   node tools/voice.mjs episodes/<ep> --take <file>      source "supplied": one recording of the whole script, cut into its lines
//        --speaker A           the file holds only this speaker's lines
//        --only l003,l004      the file holds only these lines, in script order
//        --pin l007=41.2       line l007 starts at second 41.2 of the file (to move a cut the tool got wrong)
//   node tools/voice.mjs episodes/<ep> --take <folder>    source "supplied": one file per line (l001.wav, l002.m4a, …)
//   node tools/voice.mjs episodes/<ep> --place            an episode that follows footage ("@set footage"): find where each line is spoken in it
//        --pin l007=41.2       as above
//   node tools/voice.mjs --voices <channel> [--source <name>]   list the voices the channel's source (or the named one) offers
//
// The source is "voice.provider" in channel.json: none | supplied | system | <a file in tools/voices/>. docs/voice.md explains each.
// Rules built in: without --make nothing is made; a line that has a voice is never made again unless --again names it;
// nothing in voice/ is deleted or overwritten; a source that costs refuses to run above --approved.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { ROOT } from './platform.mjs';
import { parseScript, loadChannel, voicePlan, die } from './lib.mjs';
import { audioSeconds, AUDIO_EXT } from './audio.mjs';
import { readWav, findSpeech, assign, assignHeard, writeSlice } from './split.mjs';

const args = process.argv.slice(2);
const take = (flag, hasValue) => { const i = args.indexOf(flag); if (i < 0) return undefined; return hasValue ? args.splice(i, 2)[1] : (args.splice(i, 1), true); };
const list = (v) => (v ? String(v).split(',').map((s) => s.trim()).filter(Boolean) : []);

async function adapterOf(provider) {
  const file = path.join(ROOT, 'tools', 'voices', `${provider}.mjs`);
  if (!/^[a-z][a-z0-9-]*$/.test(provider) || !fs.existsSync(file)) die(`no voice source called "${provider}" (tools/voices/${provider}.mjs does not exist). docs/voice.md says how to add one.`);
  return import(pathToFileURL(file).href);
}

const voicesOf = take('--voices', true);
if (voicesOf) {
  let channel;
  try { channel = loadChannel(ROOT, voicesOf); } catch (e) { die(e.message); }
  const provider = take('--source', true) ?? channel.voice?.provider ?? 'none';
  if (provider === 'none' || provider === 'supplied') die(`channel "${voicesOf}" uses the voice source "${provider}", which has no voices to list. To see what another source offers: --voices ${voicesOf} --source system`);
  const adapter = await adapterOf(provider);
  try { for (const v of await adapter.listVoices({ language: channel.language, channel })) console.log(`${v.name}   [${v.language ?? ''}]${v.note ? `   ${v.note}` : ''}`); } catch (e) { die(e.message); }
  process.exit(0);
}

const epArg = args[0];
if (!epArg || epArg.startsWith('-')) die('usage: node tools/voice.mjs episodes/<name> [--take <file or folder> [--speaker A] [--only l003,l004] [--pin l007=41.2]] [--make [--only l003,l007] [--again l003] [--approved <amount>]]');
args.shift();
const ep = path.resolve(epArg);
if (!fs.existsSync(path.join(ep, 'script.md'))) die(`no script.md in ${ep}`);
const make = take('--make'), only = list(take('--only', true)), again = list(take('--again', true)), approved = take('--approved', true), from = take('--take', true), speaker = take('--speaker', true), pins = list(take('--pin', true)), place = take('--place');
if (args.length) die(`unknown option: ${args.join(' ')}`);

let parsed, channel;
try { parsed = parseScript(path.join(ep, 'script.md')); channel = loadChannel(ROOT, parsed.channel); } catch (e) { die(`${path.join(epArg, 'script.md')}: ${e.message}`); }
const plan = voicePlan(ep, parsed, channel);
const rows = parsed.scenes.flatMap((s) => s.lines.map((l) => ({ ...l, ...plan.lines.get(l.id) })));
if (place && plan.provider !== 'footage') die('--place is for an episode that follows footage ("@set footage <file>" in its script).');
if (plan.provider === 'none') {
  console.log(`This episode has no voice source ("voice.provider" in channels/${channel.name}/channel.json is "none"), so it is a silent film timed from line length.`);
  console.log('To give it a voice, choose a source with the director (docs/voice.md).');
  process.exit(0);
}
for (const id of [...only, ...again]) if (!rows.some((r) => r.id === id)) die(`no line called ${id} in this script (lines are l001 … l${String(rows.length).padStart(3, '0')})`);

fs.mkdirSync(plan.dir, { recursive: true });
const rel = (f) => path.relative(ROOT, f);
// A new take never replaces a file: the first is <key>.<ext>, later ones <key>-t2.<ext>, <key>-t3.<ext>, …
function freeName(key, ext) {
  const taken = fs.readdirSync(plan.dir).filter((f) => f.startsWith(key) && !f.endsWith('.json')).length;
  return taken ? `${key}-t${taken + 1}${ext}` : `${key}${ext}`;
}
function record(row, file, extra = {}) {
  const before = row.meta;
  const meta = {
    sp: row.sp, text: row.spoken, provider: plan.provider, voice: row.settings, file: file ? path.basename(file) : null,
    seconds: file ? audioSeconds(file) : Math.round((extra.range[1] - extra.range[0]) * 1000) / 1000,
    made: new Date().toISOString(), ...(file ? { takes: [...(before?.takes ?? (before ? [before.file] : [])), path.basename(file)] } : {}), ...extra,
  };
  if (extra.units !== undefined) meta.units = (before?.units ?? 0) + extra.units;   // everything this line has used, over all its takes
  fs.writeFileSync(path.join(plan.dir, `${row.key}.json`), `${JSON.stringify(meta, null, 1)}\n`);
  for (const r of rows) if (r.key === row.key) r.meta = meta;
  return meta;
}
function report() {
  const have = rows.filter((r) => r.meta);
  console.log(`\nvoice source: ${plan.provider}   ${have.length} of ${rows.length} line(s) have a voice (${have.reduce((a, r) => a + r.meta.seconds, 0).toFixed(1)}s of speech)`);
  for (const r of rows) console.log(`  ${r.id} ${r.sp.padEnd(3)} ${r.meta ? `${r.meta.seconds.toFixed(2).padStart(6)}s` : '     —'}  ${r.text.length > 60 ? `${r.text.slice(0, 59)}…` : r.text}`);
}

// One recording holding many lines in script order: find the pauses and decide which of them separate the lines.
// slices = true writes each line as its own file; false only records where in the recording each line is spoken.
function cutIntoLines(src, slices) {
  const want = rows.filter((r) => (!speaker || r.sp === speaker) && (!only.length || only.includes(r.id)));
  if (!want.length) die('no line of the script matches --speaker / --only.');
  const pinMap = new Map();
  for (const p of pins) {
    const m = p.match(/^(l\d+)=([\d.]+)$/), i = m ? want.findIndex((r) => r.id === m[1]) : -1;
    if (i < 0) die(`cannot read --pin ${p} (write it as l007=41.2, with a line that is in this recording)`);
    pinMap.set(i, Number(m[2]));
  }
  const takeHash = crypto.createHash('sha1').update(fs.readFileSync(src)).digest('hex');
  // What a recognizer heard in this very recording (tools/listen.mjs, optional): then the lines are found by their words.
  // Pins are the director's word against the machine's, so with pins the lines are placed from pauses and pins alone.
  const heardFile = path.join(ep, 'heard', `${path.basename(src)}.json`);
  let heard = fs.existsSync(heardFile) ? JSON.parse(fs.readFileSync(heardFile, 'utf8')) : null;
  if (heard && heard.sha1 !== takeHash) { console.log(`${path.relative(ROOT, heardFile)} was made from another version of this file, so it is not used. Listen again: node tools/listen.mjs ${epArg} <file>`); heard = null; }
  if (pinMap.size) heard = null;
  let wav, cuts;
  try {
    wav = readWav(src);
    const parts = findSpeech(wav);
    cuts = heard ? assignHeard(parts, want.map((r) => r.spoken), heard.words) : assign(parts, want.map((r) => [...r.spoken.replace(/\s/g, '')].length), pinMap);
  } catch (e) { die(`${path.basename(src)}: ${e.message}`); }
  const rates = [];
  console.log(`${slices ? 'cut' : 'placed the lines in'} ${path.basename(src)} (${(wav.frames / wav.rate).toFixed(1)}s), ${want.length} line(s), by ${heard ? 'the words heard in it' : 'its pauses'}:`);
  want.forEach((row, i) => {
    const [a, b] = cuts[i].map((x) => Math.round(x * 1000) / 1000), hash = `${takeHash}:${a.toFixed(2)}-${b.toFixed(2)}${heard ? ':heard' : ''}`;
    const marks = heard ? { marks: cuts.marks[i].map((m) => ({ at: m.at, t: Math.round(Math.max(0, Math.min(m.t, b) - a) * 1000) / 1000 })) } : {};
    rates.push({ row, rate: [...row.spoken.replace(/\s/g, '')].length / (b - a), a, b });
    if (row.meta?.sourceHash !== hash) {
      const to = slices ? path.join(plan.dir, freeName(row.key, '.wav')) : null;
      if (to) writeSlice(wav, a, b, to);
      record(row, to, { sourceHash: hash, sourceName: path.basename(src), range: [a, b], ...marks });
    }
    console.log(`  ${row.id} ${row.sp.padEnd(3)} ${a.toFixed(2).padStart(7)}–${b.toFixed(2).padEnd(7)} ${(b - a).toFixed(2).padStart(6)}s  ${row.text.length > 50 ? `${row.text.slice(0, 49)}…` : row.text}`);
  });
  // A line said much faster or slower than the rest usually means a cut landed on the wrong pause.
  const mid = rates.map((x) => x.rate).sort((x, y) => x - y)[Math.floor(rates.length / 2)];
  for (const x of rates.filter((y) => y.rate > mid * 1.45 || y.rate < mid * 0.6)) console.log(`ADVICE: ${x.row.id} takes ${(x.b - x.a).toFixed(1)}s for its text, ${x.rate > mid ? 'much less' : 'much more'} than the other lines would suggest. A cut next to it may be on the wrong pause.`);
  for (const i of cuts.missing ?? []) console.log(`ADVICE: ${want[i].id} was hardly heard in the recording ("${want[i].text.slice(0, 40)}"). Either it is not said there, or it is said differently from the script: check with the director.`);
  if (slices && cuts.joined?.length) console.log(`ADVICE: ${cuts.joined.map((i) => want[i].id).join(', ')}: no pause before ${cuts.joined.length === 1 ? 'this line' : 'these lines'} in the recording, so the cut is in the middle of running speech. Have the director listen to those places first.`);
  if (cuts.unclear) console.log('ADVICE: the pauses between lines in this recording are about as short as the pauses inside them, so many cuts are probably wrong. Ask for a recording with a clear pause (about a second) after every line; pins can repair a few cuts, not most of them.');
  if (!heard && !slices) console.log('ADVICE: these places come from the pauses alone. For ordinary talk most of them are wrong: people run sentences together.');
  if (!heard && !pinMap.size) console.log(`These places come from the pauses alone. With speech recognition (optional, docs/optional.md) they come from the words: node tools/listen.mjs ${epArg} <the same file>, then this command again.`);
  console.log('The places are a best guess. The director listens to a clip; if a caption changes before or after its words, ask at what second of the recording that line starts and run again with --pin <line>=<second>.');
}

// ── The film is the director's footage: its own sound is the voice, and each line is only located in it ──
if (plan.provider === 'footage') {
  const src = path.join(ep, 'media', parsed.vars.footage);
  if (!fs.existsSync(src)) die(`"@set footage ${parsed.vars.footage}": that file is not in ${path.join(epArg, 'media')}`);
  if (make || from) die('this episode follows footage ("@set footage"): its sound is already in the clip. Use --place to find where each line is spoken.');
  if (place) cutIntoLines(src, false);
  report();
  const todo = rows.filter((r) => !r.meta).length;
  console.log(todo ? `\n${todo} line(s) are not placed in the footage yet: node tools/voice.mjs ${epArg} --place\nThe script must hold what is said in the clip, in the same order, one line per sentence or phrase.` : '\nEvery line is placed. Build again: captions and scenes now follow the footage.');
  process.exit(0);
}
// ── Sound the director supplies: their own recording, or a file they made with any voice tool ──
if (plan.provider === 'supplied') {
  if (make) die('the voice source is "supplied": there is nothing to make. The director hands over the sound; bring it in with --take <file or folder>.');
  if (from && !fs.existsSync(path.resolve(from))) die(`no such file or folder: ${path.resolve(from)}`);
  if (from && fs.statSync(path.resolve(from)).isFile()) {
    cutIntoLines(path.resolve(from), true);
  } else if (from) {
    const dir = path.resolve(from);
    const unknown = [];
    for (const f of fs.readdirSync(dir).sort()) {
      const ext = path.extname(f).toLowerCase(), id = path.basename(f, path.extname(f)).toLowerCase();
      if (!AUDIO_EXT.includes(ext)) continue;
      const row = rows.find((r) => r.id === id);
      if (!row) { unknown.push(f); continue; }
      const src = path.join(dir, f);
      const hash = crypto.createHash('sha1').update(fs.readFileSync(src)).digest('hex');
      if (row.meta?.sourceHash === hash) continue;   // this very recording was brought in before
      const to = path.join(plan.dir, freeName(row.key, ext));
      fs.copyFileSync(src, to, fs.constants.COPYFILE_EXCL);
      try { record(row, to, { sourceHash: hash, sourceName: f }); } catch (e) { fs.rmSync(to); die(`${f}: ${e.message}`); }
      console.log(`took ${f} → ${rel(to)} (${row.meta.seconds}s)`);
    }
    if (unknown.length) console.log(`not used (the name is not a line of this script): ${unknown.join(', ')}`);
  }
  const todo = rows.filter((r) => !r.meta);
  const sheet = path.join(plan.dir, 'to-record.txt');
  fs.writeFileSync(sheet, todo.length
    ? `Lines that have no sound yet.\nEasiest: read them all in this order into ONE file, leaving a clear pause (about a second) after every line.\nOr save each line as its own file named after its number (l001.wav, l001.m4a, …), all in one folder.\n\n${todo.map((r) => `${r.id}  [${channel.speakers?.[r.sp]?.label ?? r.sp}]  ${r.spoken}`).join('\n')}\n`
    : 'Every line of this script has its sound.\n');
  report();
  console.log(todo.length ? `\n${todo.length} line(s) without sound, listed for the director in ${rel(sheet)}\nWhen they hand over the sound: node tools/voice.mjs ${epArg} --take <the file, or the folder of per-line files>` : '\nEvery line has its sound. Build again to time the film from it.');
  process.exit(0);
}
if (from) die(`--take is for the voice source "supplied"; this channel uses "${plan.provider}".`);

// ── A voice made by a program or a service ──
const adapter = await adapterOf(plan.provider);
const info = adapter.info ?? {};
const unitsOf = (text) => (adapter.units ? adapter.units(text) : [...text].length);
const wanted = rows.filter((r) => (again.includes(r.id) || (!r.meta && (!only.length || only.includes(r.id)))));
const jobs = [...new Map(wanted.map((r) => [r.key, r])).values()];   // the same sentence by the same speaker is made once
const amount = jobs.reduce((a, r) => a + unitsOf(r.spoken), 0);
const unit = info.unit ?? 'characters';
const usedSoFar = fs.readdirSync(plan.dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(plan.dir, f), 'utf8'))).filter((m) => m.provider === plan.provider).reduce((a, m) => a + (m.units ?? 0), 0);

report();
console.log(`\nto make: ${jobs.length} line(s), ${amount} ${unit}${info.paid ? ` — this source costs. Used on this episode so far: ${usedSoFar} ${unit}` : ' — this source is free'}`);
if (info.sends) console.log(`the text of these lines is sent to: ${info.sends}`);
if (!jobs.length) { console.log('Nothing to make. Build again if the film is not yet timed from the voice.'); process.exit(0); }
if (!make) { console.log(`Nothing was made. To make them: node tools/voice.mjs ${epArg} --make${info.paid ? ` --approved ${amount}` : ''}${info.paid ? '   (only after the director has agreed to that amount)' : ''}`); process.exit(0); }
if (info.paid && !(Number(approved) >= amount)) die(`this would use ${amount} ${unit}, and --approved is ${approved ?? 'not given'}. Tell the director the amount, get a yes, then pass --approved ${amount}.`);
try { process.loadEnvFile(path.join(ROOT, '.env')); } catch { /* no .env */ }
for (const name of info.env ?? []) if (!process.env[name]) die(`the voice source "${plan.provider}" needs ${name} in the .env file at the top of this folder (never show its value).`);

let made = 0, usedNow = 0;
try {
  await adapter.speak(jobs.map((r) => ({ id: r.id, sp: r.sp, text: r.spoken, voice: r.settings, out: path.join(plan.dir, path.parse(freeName(r.key, '')).name) })), { language: channel.language, channel }, (res) => {
    const row = jobs.find((r) => r.id === res.id);
    const units = res.units ?? unitsOf(row.spoken);
    record(row, res.file, { units, ...(res.marks ? { marks: res.marks } : {}) });
    made++; usedNow += units;
    console.log(`made ${row.id} → ${rel(res.file)} (${row.meta.seconds}s)`);
  });
} catch (e) { console.error(`stopped: ${e.message}`); }
console.log(`\n${made} of ${jobs.length} line(s) made${info.paid ? `, ${usedNow} ${unit} used` : ''}.`);
console.log(made === jobs.length ? `Next: node tools/build.mjs ${epArg}   (the film is then timed from the voice). The director listens; you cannot.` : 'Some lines were not made. Fix the cause above and run the same command again: finished lines are not made twice.');
process.exit(made === jobs.length ? 0 : 1);
