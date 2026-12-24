#!/usr/bin/env node
// The review screen: the director watches a video, stops it, points at a spot and writes what should change.
//
//   node tools/review.mjs [episodes/<name>]                 open it (or switch the tab that is already open), and return
//   node tools/review.mjs episodes/<name> --notes [--all]   print the notes that are still open (--all: every note)
//   node tools/review.mjs episodes/<name> --answer <id> "what was done" [--ledger F-<number>] [--at <second of the film>] [--in <video file>]
//   node tools/review.mjs --stop
//   --as-is: open it even if it has no words in the director's language (review.bat, for the director, does this)
//
// It runs on this computer only (127.0.0.1) and sends nothing out. It keeps running in the background and stops by itself
// some hours after the last tab is closed. The words on the screen: tools/review-text/<language>.json,
// in the director's language (STATUS.md). What to do with notes: docs/review.md.
//
// Notes are kept in episodes/<name>/review/<video name>.json. Times in that file are seconds of that video; this tool
// prints and takes seconds of the film, as in episode.json, and does the arithmetic.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { ROOT, openBrowser, winPath } from './platform.mjs';
import { die } from './lib.mjs';

const EPISODES = path.join(ROOT, 'episodes'), HERE = path.join(ROOT, 'tools');
const APP = 'video-with-llm review', PORTS = Array.from({ length: 10 }, (_, i) => 4410 + i);
const CODE = Math.floor(Math.max(...['review.mjs', 'review.html'].map((f) => fs.statSync(path.join(HERE, f)).mtimeMs)) / 1000);   // a running screen from before an update is restarted
const WHERE = winPath(ROOT);   // the same folder has the same name whether it was started from Windows or from WSL

// ── files ──
const safeName = (s) => typeof s === 'string' && s.length > 0 && s.length < 200 && s === path.basename(s) && s !== '.' && s !== '..' && !/[\\/\0:]/.test(s);
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const videoPath = (ep, file) => {
  if (!safeName(ep) || !safeName(file) || !/\.mp4$/i.test(file)) return null;
  return ['renders', 'clips'].map((d) => path.join(EPISODES, ep, d, file)).find((p) => fs.existsSync(p)) ?? null;
};
const notesPath = (ep, file) => path.join(EPISODES, ep, 'review', file.replace(/\.mp4$/i, '.json'));

// ── the words on the screen ──
// The director's language is a code in STATUS.md ("ja", or "Japanese (ja)"). null: not noted, so the browser's language decides.
const WORDS = path.join(HERE, 'review-text');
function directorsLanguage() {
  let s = '';
  try { s = fs.readFileSync(path.join(ROOT, 'STATUS.md'), 'utf8').match(/^- Director's language:[ \t]*(.*)$/m)?.[1].trim() ?? ''; } catch { /* no STATUS.md yet */ }
  if (s.startsWith('(')) s = '';   // still the hint from the template
  return s ? { said: s, code: (s.match(/\(([a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*)\)/) ?? s.match(/^([a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*)(?![A-Za-z])/))?.[1] ?? null } : null;
}
const words = () => Object.fromEntries(fs.readdirSync(WORDS).filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), readJson(path.join(WORDS, f)) ?? {}]));
const pick = (all, code) => [code, code.split('-')[0]].find((c) => all[c]);
// The screen is not shown before it speaks the director's language: finding a page in a foreign language is a bad start.
function checkWords() {
  const who = directorsLanguage(), how = (code) => `Copy tools/review-text/en.json to tools/review-text/${code}.json and translate the values (keep the names, the words in {braces} and the [keys]). Then run this again.`;
  if (!who) return fs.existsSync(path.join(ROOT, 'STATUS.md')) ? 'the director\'s language is not in STATUS.md. Write it there as a code, for example "Japanese (ja)", then run this again.' : null;
  if (!who.code) return `STATUS.md says the director's language is "${who.said}". Add its code, for example "Japanese (ja)" or "Portuguese (pt-BR)", then run this again.`;
  const all = words(), code = pick(all, who.code);
  if (!code) return `the review screen has no words in the director's language yet (${who.said}). ${how(who.code)}`;
  const marks = (s) => (String(s).match(/\{\w+\}/g) ?? []).sort().join();
  const bad = Object.keys(all.en).filter((k) => typeof all[code][k] !== 'string' || !all[code][k].trim() || marks(all[code][k]) !== marks(all.en[k]));
  return bad.length ? `tools/review-text/${code}.json is not complete: ${bad.join(', ')}. Translate these from en.json, with the same words in {braces}, then run this again.` : null;
}

// Which part of the film a video shows: [from, to] in seconds, or null for the whole film. render.mjs writes it next to the
// video; for a video from elsewhere the span is read from its name (…-0020-0028-v1.mp4 is 0:20 to 0:28).
function spanOf(ep, file, doc) {
  const p = videoPath(ep, file), side = p && readJson(`${p}.json`);
  if (side && Number.isFinite(side.start)) return side.start === 0 && (side.end === null || (side.film && side.end >= side.film - 0.05)) ? null : [side.start, side.end ?? side.film];
  if (doc?.span !== undefined) return doc.span;
  const m = file.match(/-(\d{2,3})(\d{2})-(\d{2,3})(\d{2})(?:-v\d+)?\.mp4$/i);
  return m ? [m[1] * 60 + +m[2], m[3] * 60 + +m[4]] : null;
}

// Every video, newest first. A version is "older" when a newer one shows more than half of the same part of the film.
function videosOf(ep) {
  const all = ['renders', 'clips'].flatMap((d) => {
    const dir = path.join(EPISODES, ep, d);
    return fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /\.mp4$/i.test(f)).map((file) => ({ ep, file, made: fs.statSync(path.join(dir, file)).mtimeMs, span: spanOf(ep, file) })) : [];
  }).sort((a, b) => b.made - a.made);
  const shown = [];
  let covered = false;   // once a whole film has been met, everything before it is older
  for (const v of all) {
    v.old = covered || (v.span ? shown.some((o) => o.span && Math.min(v.span[1], o.span[1]) - Math.max(v.span[0], o.span[0]) > (v.span[1] - v.span[0]) / 2) : shown.length > 0);
    if (!v.old) shown.push(v);
    covered ||= !v.span;
    const notes = readJson(notesPath(ep, v.file))?.notes ?? [];
    v.count = notes.length; v.open = notes.filter((n) => !n.done).length;
  }
  return all;
}
const listVideos = () => (fs.existsSync(EPISODES) ? fs.readdirSync(EPISODES).sort().filter((ep) => fs.statSync(path.join(EPISODES, ep)).isDirectory()).flatMap(videosOf) : []);

// Notes on the other versions, moved onto this video. If the agent wrote where a note was fixed in this very video, that
// place is exact; otherwise it is worked out through the film's time, and may be off when the film changed length.
function history(ep, file) {
  const dir = path.join(EPISODES, ep, 'review'), mine = spanOf(ep, file) ?? [0, Infinity], own = path.basename(notesPath(ep, file));
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.json') && f !== own).map((f) => {
    const doc = readJson(path.join(dir, f));
    if (!doc?.notes?.length) return null;
    const start = (video) => spanOf(ep, video, video === doc.video ? doc : undefined)?.[0] ?? 0;
    const notes = doc.notes.map(({ fixed, t2, ...n }) => {
      const here = fixed?.find((x) => x.video === file);
      if (here) return { ...n, ...here, placed: true };
      const last = fixed?.at(-1), t = (last ? last.t + start(last.video) : n.t + start(doc.video)) - mine[0];
      return { ...n, t, ...(t2 !== undefined && !last ? { t2: t2 + start(doc.video) - mine[0] } : {}) };
    }).filter((n) => n.placed || (n.t >= -1 && n.t <= mine[1] - mine[0] + 1)).map((n) => ({ ...n, t: Math.max(0, n.t) })).sort((a, b) => a.t - b.t);
    return notes.length ? { video: doc.video, notes, key: Math.min(...doc.notes.map((n) => Date.parse(n.created) || Infinity)) } : null;
  }).filter(Boolean).sort((a, b) => b.key - a.key);
}

function writeDoc(ep, file, change) {
  const p = notesPath(ep, file), doc = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : { ep, video: file, span: spanOf(ep, file), notes: [] };
  doc.notes = change(doc.notes).sort((a, b) => a.t - b.t);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(`${p}.tmp`, `${JSON.stringify(doc, null, 2)}\n`);
  fs.renameSync(`${p}.tmp`, p);
  return doc;
}
const stamp = (ep, file) => { try { return fs.statSync(notesPath(ep, file)).mtimeMs; } catch { return 0; } };
const notesFor = (ep, file) => ({ notes: readJson(notesPath(ep, file))?.notes ?? [], span: spanOf(ep, file), history: history(ep, file), stamp: stamp(ep, file) });

// What the screen may set. The agent's answer ("reply", "fixed") is kept unless the director rewrites the note.
function takeNote(notes, raw) {
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined), now = new Date().toISOString();
  const id = String(raw.id ?? ''), old = notes.find((n) => n.id === id);
  if (raw.done !== undefined && raw.text === undefined) {
    if (!old) throw new Error('no such note');
    return notes.map((n) => (n === old ? { ...n, done: Boolean(raw.done) } : n));
  }
  const text = String(raw.text ?? '').trim().slice(0, 4000);
  if (!text || !(num(raw.t) >= 0)) throw new Error('a note needs a text and a time');
  const n = { id: old?.id ?? `n${Date.now().toString(36)}`, t: raw.t };
  if (num(raw.t2) > raw.t) n.t2 = raw.t2;
  if (num(raw.x) !== undefined && num(raw.y) !== undefined) { n.x = raw.x; n.y = raw.y; if (num(raw.w) && num(raw.h)) { n.w = raw.w; n.h = raw.h; } }
  Object.assign(n, { text, done: false, created: old?.created ?? now }, old ? { updated: now } : {});
  return old ? notes.map((x) => (x === old ? n : x)) : [...notes, n];
}

const clock = (t) => { const d = Math.round(Math.max(0, t) * 10); return `${Math.floor(d / 600)}:${String(Math.floor((d % 600) / 10)).padStart(2, '0')}.${d % 10}`; };

// ── the server (started by "open", below) ──
async function serve(port) {
  const tabs = new Map();   // tab → when it was last heard from. A tab in the background reports only about once a minute.
  const live = () => { for (const [k, t] of tabs) if (Date.now() - t > 150e3) tabs.delete(k); return tabs.size; };
  let show = { n: 0, ep: null }, lastUse = Date.now();
  const hosts = [`localhost:${port}`, `127.0.0.1:${port}`];
  const send = (res, code, body, type = 'application/json; charset=utf-8') => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
  const video = (req, res, p) => {
    const size = fs.statSync(p).size, m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
    const head = { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' };
    if (!m || (m[1] === '' && m[2] === '')) { res.writeHead(200, { ...head, 'Content-Length': size }); return pipe(fs.createReadStream(p), res); }
    const start = m[1] === '' ? Math.max(0, size - Number(m[2])) : Number(m[1]), end = m[1] !== '' && m[2] !== '' ? Math.min(Number(m[2]), size - 1) : size - 1;
    if (start > end || start >= size) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }); return res.end(); }
    res.writeHead(206, { ...head, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1 });
    return pipe(fs.createReadStream(p, { start, end }), res);
  };
  // The browser drops the connection each time the director jumps: close the file with it.
  const pipe = (file, res) => { res.on('close', () => file.destroy()); file.on('error', () => res.destroy()); file.pipe(res); };
  const body = (req) => new Promise((done, fail) => { let s = ''; req.on('data', (c) => { s += c; if (s.length > 1e6) { req.destroy(); fail(new Error('too long')); } }); req.on('end', () => { try { done(JSON.parse(s || '{}')); } catch { fail(new Error('not JSON')); } }); req.on('error', fail); });

  const server = http.createServer(async (req, res) => {
    try {
      // Only this computer's own browser: no other site may read or write here.
      if (!hosts.includes(req.headers.host)) return send(res, 403, { error: 'host' });
      if (req.headers.origin && !hosts.some((h) => req.headers.origin === `http://${h}`)) return send(res, 403, { error: 'origin' });
      const url = new URL(req.url, `http://${req.headers.host}`), q = (k) => url.searchParams.get(k) ?? '', at = `${req.method} ${url.pathname}`;
      lastUse = Date.now();
      if (at === 'GET /') return send(res, 200, fs.readFileSync(path.join(HERE, 'review.html')), 'text/html; charset=utf-8');
      if (at === 'GET /api/text') return send(res, 200, { director: directorsLanguage()?.code ?? null, words: words() });
      if (at === 'GET /api/status') return send(res, 200, { app: APP, root: WHERE, code: CODE, tabs: live() });
      if (at === 'GET /api/videos') return send(res, 200, listVideos());
      if (at === 'GET /api/ping') { tabs.set(q('id').slice(0, 40), Date.now()); return send(res, 200, { show, code: CODE, stamp: videoPath(q('ep'), q('file')) ? stamp(q('ep'), q('file')) : 0 }); }
      if (at === 'POST /api/bye') { tabs.delete(q('id').slice(0, 40)); return send(res, 200, {}); }
      if (at === 'POST /api/show') { show = { n: Date.now(), ep: safeName(q('ep')) ? q('ep') : null }; return send(res, 200, { tabs: live() }); }
      if (at === 'POST /api/stop') { send(res, 200, {}); return setTimeout(() => process.exit(0), 50); }
      const p = videoPath(q('ep'), q('file'));
      if (!p) return send(res, 404, { error: 'not found' });
      if (at === 'GET /video') return video(req, res, p);
      if (at === 'GET /api/notes') return send(res, 200, notesFor(q('ep'), q('file')));
      if (at === 'POST /api/note' || at === 'POST /api/delete') {
        if (!/^application\/json/.test(req.headers['content-type'] ?? '')) return send(res, 415, { error: 'type' });
        const raw = await body(req);
        writeDoc(q('ep'), q('file'), (notes) => (at === 'POST /api/delete' ? notes.filter((n) => n.id !== raw.id) : takeNote(notes, raw)));
        return send(res, 200, notesFor(q('ep'), q('file')));
      }
      return send(res, 404, { error: 'not found' });
    } catch (e) { return res.headersSent ? res.destroy() : send(res, 400, { error: String(e.message ?? e) }); }
  });
  server.on('error', () => process.exit(1));
  server.listen(port, '127.0.0.1');
  setInterval(() => { if (!live() && Date.now() - lastUse > 3 * 3600e3) process.exit(0); }, 60e3).unref();
}

// ── talking to a running one ──
const call = async (port, what, method = 'GET') => { try { const r = await fetch(`http://127.0.0.1:${port}${what}`, { method, signal: AbortSignal.timeout(1500) }); return await r.json(); } catch { return null; } };
// Free means it can be used. (On Windows a refused connection takes so long that waiting for the refusal says nothing.)
const isFree = (port) => new Promise((done) => { const s = http.createServer(); s.once('error', () => done(false)); s.listen(port, '127.0.0.1', () => s.close(() => done(true))); });
async function find() {
  const unused = await Promise.all(PORTS.map(isFree));
  const found = await Promise.all(PORTS.map((p, k) => (unused[k] ? null : call(p, '/api/status'))));
  const i = found.findIndex((s) => s?.app === APP && s.root === WHERE);
  return { port: i >= 0 ? PORTS[i] : null, status: found[i], free: PORTS.filter((_, k) => unused[k]) };
}
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });

async function open(ep, browser) {
  let { port, status, free } = await find(), had = 0;
  if (port && status.code !== CODE) { had = status.tabs; await call(port, '/api/stop', 'POST'); await wait(300); free = [port]; port = null; status = undefined; }   // the kit was updated
  if (!port) {
    if (!free.length) die(`no free port between ${PORTS[0]} and ${PORTS.at(-1)}.`);
    [port] = free;
    spawn(process.execPath, [path.join(HERE, 'review.mjs'), '--serve', String(port)], { cwd: ROOT, stdio: 'ignore', detached: true, windowsHide: true }).unref();
    for (let i = 0; i < 40 && status?.app !== APP; i++) { await wait(100); status = await call(port, '/api/status'); }
    if (status?.app !== APP) die('the review screen did not start. If your sandbox blocks local servers, ask the director to allow it for this command.');
    for (let i = 0; i < 25 && had && !status?.tabs; i++) { await wait(200); status = await call(port, '/api/status'); }   // the tab that was open finds the new one
  }
  const url = `http://localhost:${port}/${ep ? `?ep=${encodeURIComponent(ep)}` : ''}`;
  const { tabs } = await call(port, `/api/show?ep=${encodeURIComponent(ep ?? '')}`, 'POST');
  if (!tabs && browser) openBrowser(url);
  console.log(tabs ? `review screen: the open tab now shows the newest video   ${url}` : `review screen: ${url}${browser ? '   (opened in the browser; if nothing appeared, give the director this address)' : ''}`);
}

// ── the agent's side ──
function printNotes(ep, everything) {
  const dir = path.join(EPISODES, ep, 'review'), docs = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => readJson(path.join(dir, f)) ?? die(`${path.join(dir, f)} is not valid JSON. Repair it; do not delete it: it holds the director's words.`)) : [];
  const E = readJson(path.join(EPISODES, ep, 'episode.json')), built = E && fs.statSync(path.join(EPISODES, ep, 'episode.json')).mtimeMs;
  let open = 0;
  for (const doc of docs.sort((a, b) => (a.notes[0]?.created ?? '').localeCompare(b.notes[0]?.created ?? ''))) {
    const notes = doc.notes.filter((n) => everything || !n.done), span = spanOf(ep, doc.video, doc), start = span?.[0] ?? 0, p = videoPath(ep, doc.video);
    if (!notes.length) continue;
    const same = p && built && built < fs.statSync(p).mtimeMs;
    console.log(`\n${doc.video}${span ? `  (${clock(span[0])} to ${clock(span[1])} of the film)` : '  (whole film)'}${same ? '' : '\n  The page was built again after this video, so the lines named below may have moved.'}`);
    for (const n of notes) {
      if (!n.done) open++;
      const t = n.t + start, pc = (v) => `${Math.round(v * 100)}%`;
      const where = n.x === undefined ? 'whole picture' : n.w ? `box from ${pc(n.x)} left, ${pc(n.y)} top to ${pc(n.x + n.w)}, ${pc(n.y + n.h)}` : `spot ${pc(n.x)} left, ${pc(n.y)} top`;
      const s = E?.scenes.find((x) => t >= x.start && t < x.end), l = s?.lines.findLast((x) => x.start <= t + 0.1);
      console.log(`\n  ${n.id}  ${n.done ? 'answered' : 'OPEN'}  film ${t.toFixed(1)}s (${clock(t)}${n.t2 !== undefined ? ` to ${clock(n.t2 + start)}` : ''}), ${where}${s ? `\n      ${s.id} ${s.type}${l ? `, ${l.id}: ${l.text}` : ''}` : ''}`);
      console.log(n.text.split('\n').map((x) => `    > ${x}`).join('\n'));
      if (n.reply) console.log(`    answer: ${n.reply}`);
    }
  }
  console.log(`${docs.length ? '\n' : ''}${open} open note(s)${open ? '. What to do with them: docs/review.md' : ''}`);
}

// The ledger of the channel this episode belongs to. null: the starter channel (nobody's show), or no ledger to be found.
function ledgerOf(ep) {
  let ch;
  try { ch = fs.readFileSync(path.join(EPISODES, ep, 'script.md'), 'utf8').match(/^@channel\s+([\w-]+)/m)?.[1]; } catch { /* no script yet */ }
  const file = ch && ch !== 'starter' ? path.join(ROOT, 'channels', ch, 'FEEDBACK.md') : '';
  if (!file || !fs.existsSync(file)) return null;
  const text = fs.readFileSync(file, 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  return { name: `channels/${ch}/FEEDBACK.md`, ids: [...text.matchAll(/^##\s+(F-\d+)/gm)].map((m) => m[1]), changed: fs.statSync(file).mtimeMs };
}

// Said to the agent only, when a new version is shown: direction that was carried out but never written down.
function remind(ep) {
  const L = ledgerOf(ep), dir = path.join(EPISODES, ep, 'review');
  if (!L) return;
  const missing = (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter((f) => f.endsWith('.json')).flatMap((f) => readJson(path.join(dir, f))?.notes ?? []).filter((n) => n.done && n.ledger === null).map((n) => n.id);
  if (missing.length) return console.log(`NOTE: answered, but not in the ledger: ${missing.join(', ')}. Write the entries in ${L.name} (docs/learning.md; one entry may cover several notes), then for each: node tools/review.mjs episodes/${ep} --answer <id> --ledger F-<number>`);
  const before = videosOf(ep).find((v) => v.old);
  if (before && L.changed < before.made) console.log(`NOTE: this is a new version, and nothing was written in ${L.name} since the one before it. If the director asked for the change or approved something, in the chat too, write the entry before you finish your reply (docs/learning.md).`);
}

function answer(ep, id, reply, at, into, ledger) {
  const dir = path.join(EPISODES, ep, 'review');
  const doc = (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter((f) => f.endsWith('.json')).map((f) => readJson(path.join(dir, f))).find((d) => d?.notes?.some((n) => n.id === id));
  if (!doc) die(`no note ${id} in ${path.relative(ROOT, dir)}. List them: node tools/review.mjs episodes/${ep} --notes`);
  const note = doc.notes.find((n) => n.id === id);
  if (!reply && !note.reply) die('say what was done: --answer <id> "what was done"');
  const L = ledgerOf(ep);
  if (ledger !== undefined && L && !L.ids.includes(ledger)) die(`there is no entry "${ledger}" in ${L.name}. Write it first (docs/learning.md), then answer with its number, for example --ledger F-001.`);
  const entry = ledger ?? (note.done ? note.ledger : L ? null : undefined);   // null: answered, and still missing from the ledger
  let place = null;
  if (at !== undefined) {
    if (!(at >= 0)) die('--at takes a second of the film, as in episode.json');
    const from = videoPath(ep, doc.video), since = from ? fs.statSync(from).mtimeMs : 0;
    const holds = (v) => !v.span || (at >= v.span[0] - 0.05 && at <= v.span[1] + 0.05);
    const v = videosOf(ep).find((x) => (into ? x.file === into : x.made > since && x.file !== doc.video && holds(x)));
    if (!v) die(into ? `no video ${into} in this episode` : `no newer video shows second ${at} of the film. Render the corrected part first, or answer without --at.`);
    if (!holds(v)) die(`${v.file} shows ${v.span[0]}s to ${v.span[1]}s of the film, not ${at}s.`);
    place = { video: v.file, t: Math.max(0, Math.round((at - (v.span?.[0] ?? 0)) * 100) / 100) };
  }
  writeDoc(ep, doc.video, (notes) => notes.map((n) => (n.id !== id ? n : { ...n, done: true, reply: reply || n.reply, ledger: entry, ...(place ? { fixed: [...(n.fixed ?? []).filter((x) => x.video !== place.video), place] } : {}) })));
  console.log(`answered ${id}${place ? `; shown at ${clock(place.t)} of ${place.video}` : ''}${entry ? ` (${entry})` : ''}. Is it a rule for later videos too? docs/learning.md`);
  if (entry === null) console.log(`NOTE: this note is not in the ledger yet. Write the entry in ${L?.name ?? 'the channel\'s FEEDBACK.md'} (docs/learning.md), then: node tools/review.mjs episodes/${ep} --answer ${id} --ledger F-<number>`);
}

// ── command line ──
const args = process.argv.slice(2);
const flag = (k) => { const i = args.indexOf(k); return i >= 0 && Boolean(args.splice(i, 1)); };
const value = (k) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] ?? '' : undefined; };
if (args[0] === '--serve') await serve(Number(args[1]));
else if (flag('--stop')) { const { port } = await find(); if (port) await call(port, '/api/stop', 'POST'); console.log(port ? 'the review screen has stopped.' : 'the review screen was not running.'); } else {
  const at = value('--at'), into = value('--in'), id = value('--answer'), ledger = value('--ledger'), notes = flag('--notes'), all = flag('--all'), quiet = flag('--no-browser'), asIs = flag('--as-is');
  const epArg = args.shift(), ep = epArg && path.basename(path.resolve(epArg));
  if (args.some((a) => a.startsWith('--'))) die(`unknown option ${args.find((a) => a.startsWith('--'))}`);
  if (ep && !fs.existsSync(path.join(EPISODES, ep))) die(`no such episode: episodes/${ep}`);
  if ((notes || id !== undefined) && !ep) die('name the episode: node tools/review.mjs episodes/<name> --notes');
  if (id !== undefined) answer(ep, id, args.join(' ').trim(), at === undefined ? undefined : Number(at), into, ledger);
  else if (notes) printNotes(ep, all);
  else { const missing = asIs ? null : checkWords(); if (missing) die(missing); await open(ep, !quiet); if (ep && !asIs) remind(ep); }
}
