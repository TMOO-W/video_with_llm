#!/usr/bin/env node
// Build one episode: script.md + the channel folder  →  index.html (the page that gets filmed) + episode.json (every time).
//
//   node tools/build.mjs episodes/<name>
//
// Times are stacked from the end of the previous line, so changing one line moves everything after it by itself.
// A line that has a voice file (tools/voice.mjs) lasts exactly as long as that file; a line without one is timed from its length.
// So the same command makes a silent draft, a half-voiced work in progress, and the finished film. It costs nothing to run.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './platform.mjs';
import { parseScript, loadChannel, voicePlan, paceOf, draftSeconds, die, r3, esc, rich, mmss } from './lib.mjs';
import { loadChecks, checkScript, checkTimed } from './checks.mjs';
import { audioSeconds } from './audio.mjs';

const epArg = process.argv[2];
if (!epArg || epArg.startsWith('-')) die('usage: node tools/build.mjs episodes/<name>');
const ep = path.resolve(epArg);
if (!fs.existsSync(path.join(ep, 'script.md'))) die(`no script.md in ${ep}`);

let parsed, channel;
try {
  parsed = parseScript(path.join(ep, 'script.md'));
  channel = loadChannel(ROOT, parsed.channel);
} catch (e) { die(`${path.join(epArg, 'script.md')}: ${e.message}`); }
const CD = channel.dir;
const catalog = JSON.parse(fs.readFileSync(path.join(CD, 'catalog.json'), 'utf8'));
const { scenes, frame = {} } = await import(pathToFileURL(path.join(CD, 'scenes.mjs')).href);
const sound = fs.existsSync(path.join(CD, 'sound.json')) ? JSON.parse(fs.readFileSync(path.join(CD, 'sound.json'), 'utf8')) : {};

const format = parsed.vars.format ?? channel.format ?? 'landscape';
if (!['landscape', 'portrait'].includes(format)) die(`unknown format "${format}" (use landscape or portrait)`);
const [W, H] = format === 'portrait' ? [1080, 1920] : [1920, 1080];
// Seconds: lead = before the first line of a scene, gapSame/gapTurn = between lines (same speaker / speaker changes),
// tail = after the last line of a scene, end = after the last scene, sceneIn/sceneOut = scene fade.
const T = { lead: 0.7, gapSame: 0.2, gapTurn: 0.35, tail: 0.5, end: 1.2, sceneIn: 0.35, sceneOut: 0.25, ...(channel.timing ?? {}) };
const pace = paceOf(channel);
const plan = voicePlan(ep, parsed, channel);
const checks = loadChecks(CD);

let noteCount = 0;
const note = (msg) => { noteCount++; console.warn(`NOTE: ${msg}`); };
for (const n of checkScript(parsed, checks, channel)) note(n);

// ── 1. Decide every time ──
if (!parsed.scenes.length) die(`${path.join(epArg, 'script.md')}: the script has no scenes (start one with "## <scene>")`);
for (const s of parsed.scenes) {
  s.entry = catalog.find((c) => c.id === s.type);
  if (!s.entry || !scenes[s.type]) die(`line ${s.row}: this channel has no scene called "${s.type}" (it has: ${catalog.map((c) => c.id).join(', ')})`);
  if (!s.lines.length) die(`line ${s.row}: scene "${s.type}" has no spoken lines`);
  for (const l of s.lines) if (!channel.speakers?.[l.sp]) die(`line ${l.row}: speaker "${l.sp}" is not in ${path.join('channels', channel.name, 'channel.json')} (it has: ${Object.keys(channel.speakers ?? {}).join(', ')})`);
}
// "@set footage <file>": the film is the director's clip from start to end, and everything else is laid over it.
const base = parsed.vars.footage ? path.join(ep, 'media', parsed.vars.footage) : null;
if (base && !fs.existsSync(base)) die(`"@set footage ${parsed.vars.footage}": that file is not in ${path.join(epArg, 'media')}`);
let baseLen = 0;
if (base) { try { baseLen = audioSeconds(base); } catch (e) { die(`${parsed.vars.footage}: ${e.message}`); } }
let t = 0, unplaced = 0;
if (base) {
  // A line sits where it is spoken in the clip (tools/voice.mjs --place). A line not placed yet is stacked after the one before it.
  let prev = 0;
  for (const s of parsed.scenes) for (const l of s.lines) {
    l.voice = plan.lines.get(l.id)?.meta ?? null;
    if (!l.voice) unplaced++;
    l.start = r3(l.voice ? Math.max(l.voice.range[0], prev) : prev + T.gapSame);
    l.end = r3(l.voice ? Math.max(l.voice.range[1], l.start + 0.1) : l.start + draftSeconds(l.text, pace));
    prev = l.end;
  }
  // A scene begins a little before its first line and lasts until the next scene begins.
  parsed.scenes.forEach((s, i) => {
    s.start = i ? r3(Math.max(parsed.scenes[i - 1].lines.at(-1).end, s.lines[0].start - (s.params.lead ?? T.lead))) : 0;
    if (i) parsed.scenes[i - 1].end = s.start;
    s.pauses = [];
    s.steps = s.lines.filter((l) => l.step).map((l) => l.start);
  });
  t = Math.max(baseLen, parsed.scenes.at(-1).lines.at(-1).end);
  if (t > baseLen + 0.5) note(`the lines run to ${t.toFixed(1)}s but ${parsed.vars.footage} is ${baseLen.toFixed(1)}s long${unplaced ? `: ${unplaced} line(s) are not placed in it yet (node tools/voice.mjs ${epArg} --place)` : ''}. The script must hold only what is said in the clip.`);
  parsed.scenes.at(-1).end = r3(t);
}
for (const s of base ? [] : parsed.scenes) {
  s.start = r3(t);
  let cur = t + (s.params.lead ?? T.lead);
  s.pauses = [];
  s.lines.forEach((l, i) => {
    l.start = r3(cur);
    l.voice = plan.lines.get(l.id)?.meta ?? null;
    l.end = r3(cur + (l.voice ? l.voice.seconds : draftSeconds(l.text, pace)));
    const next = s.lines[i + 1];
    if (l.pauseAfter) s.pauses.push({ at: l.end, dur: l.pauseAfter });
    cur = l.end + (l.pauseAfter ?? 0) + (next && next.sp === l.sp ? T.gapSame : T.gapTurn);
  });
  s.end = r3(s.lines.at(-1).end + (s.lines.at(-1).pauseAfter ?? 0) + T.tail + (s.params.tail ?? 0));
  s.steps = s.lines.filter((l) => l.step).map((l) => l.start);
  t = s.end;
}
const duration = r3(base ? t : t + T.end);
// The last scene stays up until the film ends, so the film never closes on an empty background.
parsed.scenes.at(-1).end = duration;

// How far into its line a word is said. Known only when the voice source reported marks ([{at, t}]: the character of the
// spoken text where a word starts, and its second in the sound file); otherwise 0, the start of the line.
function wordOffset(l, word) {
  const marks = l.voice?.marks;
  const at = marks ? l.voice.text.indexOf(word) : -1;
  if (at < 0) return 0;
  return marks.filter((m) => m.at <= at).at(-1)?.t ?? 0;
}

// ── 2. Let each scene draw itself and register its motion ──
const tweens = [];
const medias = [];   // the director's clips and pictures, drawn under the scenes
const cues = [];   // sound effects: a name and a time. Files and volumes are assigned in the channel's sound.json.
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
const tl = {
  to: (sel, vars, at) => tweens.push({ m: 'to', s: sel, v: vars, t: r3(at) }),
  fromTo: (sel, from, vars, at) => tweens.push({ m: 'fromTo', s: sel, f: from, v: vars, t: r3(at) }),
};
const sections = [];
for (const s of parsed.scenes) {
  const q = (sel) => sel.split(',').map((x) => `#${s.id} ${x.trim()}`).join(', ');
  // Rows that carry their own "cue" appear on a spoken word, so they do not need a ">" line.
  const need = typeof s.entry.steps === 'number' ? s.entry.steps : Array.isArray(s.params[s.entry.stepsFrom]) ? s.params[s.entry.stepsFrom].filter((r) => !(r && r.cue)).length : null;
  if (need !== null && need !== s.steps.length) note(`${s.id} ${s.type} (line ${s.row}) shows ${need} step(s), but the script marks ${s.steps.length} line(s) with ">"`);
  const swap = s.params.sfx ?? {};   // per scene: {"pop": false} mutes a sound, {"pop": "chime"} swaps it
  const c = {
    id: s.id, p: s.params, start: s.start, end: s.end, lines: s.lines, vars: parsed.vars, channel, format, q, tl, esc, rich,
    // When step k is revealed: the start of the k-th line marked with ">".
    step(k) {
      if (k <= s.steps.length) return s.steps[k - 1];
      return Math.min((s.steps.at(-1) ?? s.start + T.lead) + 1.5 * (k - s.steps.length), s.end - 1);
    },
    // When a word is said: the start of the first line containing it (at or after `after`).
    // Scenes anchor to words and steps, never to hard-coded seconds, so they survive script edits.
    cue(word, after = s.start) {
      const l = s.lines.find((x) => x.start >= after - 0.1 && x.text.includes(word));
      if (l) return r3(l.start + wordOffset(l, word));
      note(`${s.id} ${s.type}: cue "${word}" is not in any line of this scene after ${after.toFixed(1)}s (shown at a fallback time)`);
      return Math.min(after + 1.5, s.end - 0.5);
    },
    pause(k) { return s.pauses[k - 1] ?? null; },
    show(sel, at, o = {}) {
      const from = clean({ opacity: 0, y: o.y ?? 24, x: o.x, scale: o.scale });
      const to = clean({ opacity: 1, y: 0, x: o.x === undefined ? undefined : 0, scale: o.scale === undefined ? undefined : 1, duration: o.dur ?? 0.4, ease: o.ease ?? 'power3.out', stagger: o.stagger });
      tweens.push({ m: 'fromTo', s: q(sel), f: from, v: to, t: r3(at) });
    },
    hide(sel, at, o = {}) {
      tweens.push({ m: 'fromTo', s: q(sel), f: { opacity: 1 }, v: { opacity: 0, duration: o.dur ?? 0.3, ease: 'power2.in', immediateRender: false }, t: r3(at) });
    },
    // Draw an SVG line (give the path pathLength="1" and stroke-dasharray="1").
    draw(sel, at, dur = 0.6) {
      tweens.push({ m: 'fromTo', s: q(sel), f: { strokeDashoffset: 1 }, v: { strokeDashoffset: 0, duration: dur, ease: 'power2.inOut', autoRound: false }, t: r3(at) });   // without autoRound: false GSAP rounds to 0 or 1 and the line jumps
    },
    count(sel, from, to, decimals, at, dur = 0.8) { tweens.push({ m: 'count', s: q(sel), from, to, dec: decimals, dur, t: r3(at) }); },
    // Show a clip or a picture from the episode's media/ folder, full frame, under this scene.
    //   from: second of the clip to start at   sound: 0 to 1, how much of the clip's own sound to keep (0 = none)
    //   fit: "cover" fills the frame and crops, "contain" shows all of it   start / end: default to the whole scene
    media(file, o = {}) {
      const src = path.join(ep, 'media', String(file));
      if (!file || !fs.existsSync(src)) { note(`${s.id} ${s.type} (line ${s.row}): ${file ? `"${file}" is not in ${path.join(epArg, 'media')}` : 'no media file was named'}`); return; }
      const a = r3(o.start ?? s.start), b = r3(o.end ?? s.end), from = Number(o.from ?? 0), id = `m-${s.id}-${medias.length + 1}`;
      const fit = `style="object-fit: ${o.fit === 'contain' ? 'contain' : 'cover'}"`;
      if (/\.(png|jpe?g|webp|gif|avif)$/i.test(file)) { medias.push(`<img id="${id}" class="clip footage" src="media/${esc(file)}" data-start="${a}" data-duration="${r3(b - a)}" data-track-index="0" ${fit} alt="" />`); return; }
      let len = null;
      try { len = audioSeconds(src); } catch { /* a container this kit cannot measure: the length is not checked */ }
      if (len !== null && len - from < b - a - 0.1) note(`${s.id} ${s.type} (line ${s.row}): "${file}" has ${Math.max(0, len - from).toFixed(1)}s left from second ${from}, but the scene lasts ${(b - a).toFixed(1)}s, so the picture stops early. Start the clip earlier ("from"), use a longer clip, or shorten what is said here.`);
      medias.push(`<video id="${id}" class="clip footage" src="media/${esc(file)}" data-start="${a}" data-duration="${r3(b - a)}" data-media-start="${from}" data-track-index="0" ${o.sound > 0 ? `data-has-audio="true" data-volume="${Number(o.sound)}"` : 'muted'} playsinline ${fit}></video>`);
    },
    sfx(name, at, vol) { const use = name in swap ? swap[name] : name; if (use !== false) cues.push({ name: use, t: r3(at), scene: s.id, vol }); },
  };
  const inner = scenes[s.type](c);
  tl.fromTo(`#${s.id}`, { opacity: 0 }, { opacity: 1, duration: T.sceneIn, ease: 'power2.out' }, s.start);
  if (s !== parsed.scenes.at(-1)) tl.fromTo(`#${s.id}`, { opacity: 1 }, { opacity: 0, duration: T.sceneOut, ease: 'power2.in', immediateRender: false }, r3(s.end - T.sceneOut));
  sections.push(`<section id="${s.id}" class="clip scene scene-${s.type}" data-start="${s.start}" data-duration="${r3(s.end - s.start)}" data-track-index="1">\n${inner}\n</section>`);
}

// ── 3. Captions, and what the frame does when the speaker changes ──
const spoken = parsed.scenes.flatMap((s) => s.lines);
const fctx = { channel, vars: parsed.vars, format, W, H, duration, tl, esc, rich, speaking: [...new Set(spoken.map((l) => l.sp))] };
const caps = [];
let prev = null;
for (const s of parsed.scenes) {
  s.lines.forEach((l, i) => {
    const next = s.lines[i + 1];
    const from = r3(Math.max(0, l.start - 0.06));
    const after = spoken[spoken.indexOf(l) + 1];   // maybe in the next scene: two captions must never be up together
    const until = next && !l.pauseAfter ? r3(next.start - 0.06) : r3(Math.min(l.end + 0.25, after ? after.start - 0.06 : Infinity));
    l.cap = s.params.captions !== false ? [from, until] : null;
    if (l.cap) {
      const body = frame.caption ? frame.caption(l, fctx) : rich(l.text);
      caps.push(`<p id="c-${l.id}" class="clip cap cap-${l.sp}" data-start="${from}" data-duration="${r3(until - from)}" data-track-index="2">${body}</p>`);
    }
    if (l.sp !== prev) { frame.turn?.(fctx, { sp: l.sp, prev, at: l.start }); prev = l.sp; }
  });
}

// ── 4. Sound: the voice, sound effects (a cue with no file yet is listed, not played), music ──
const assets = path.join(ep, 'assets');
const auds = [];
const voiced = parsed.scenes.flatMap((s) => s.lines).filter((l) => l.voice);
if (base) medias.unshift(`<video id="m-base" class="clip footage" src="media/${esc(parsed.vars.footage)}" data-start="0" data-duration="${Math.min(baseLen, duration)}" data-track-index="0" data-has-audio="true" data-volume="${channel.voice?.volume ?? 1}" playsinline></video>`);
const lineCount = parsed.scenes.reduce((a, s) => a + s.lines.length, 0);
for (const l of voiced) if (l.voice.file) auds.push(`<audio id="a-${l.id}" src="voice/${l.voice.file}" data-start="${l.start}" data-duration="${l.voice.seconds}" data-track-index="3" data-volume="${channel.voice?.volume ?? 1}"></audio>`);
const missing = new Set();
let skipped = 0;
cues.sort((a, b) => a.t - b.t);
cues.forEach((cue, i) => {
  const d = sound.sfx?.[cue.name];
  const src = d?.file && path.join(CD, 'sfx', d.file);
  if (!src || !fs.existsSync(src)) { missing.add(cue.name); skipped++; return; }
  fs.mkdirSync(path.join(assets, 'sfx'), { recursive: true });
  fs.copyFileSync(src, path.join(assets, 'sfx', d.file));
  const len = Math.min(d.seconds ?? audioSeconds(src), r3(duration - cue.t));   // "seconds" in sound.json cuts a long file short
  auds.push(`<audio id="a-s${String(i + 1).padStart(3, '0')}" src="assets/sfx/${d.file}" data-start="${cue.t}" data-duration="${len}" data-track-index="${6 + (i % 6)}" data-volume="${+((d.volume ?? 0.5) * (cue.vol ?? 1)).toFixed(2)}"></audio>`);
});

// Music is laid under the whole film and starts again if it is shorter.
let music = 'none';
const bgm = sound.bgm?.file && parsed.vars.music !== 'off' ? path.join(CD, 'bgm', sound.bgm.file) : null;
if (bgm && !fs.existsSync(bgm)) music = `sound.json names ${sound.bgm.file}, but it is not in channels/${channel.name}/bgm/`;
else if (bgm) {
  fs.mkdirSync(path.join(assets, 'bgm'), { recursive: true });
  fs.copyFileSync(bgm, path.join(assets, 'bgm', sound.bgm.file));
  const len = audioSeconds(bgm);
  const fade = Math.min(sound.bgm.fadeOut ?? 2, duration / 2);   // the music fades out at the end of the film
  for (let at = 0, n = 1; at < duration - 0.1; at = r3(at + len), n++) auds.push(`<audio id="a-m${n}" src="assets/bgm/${sound.bgm.file}" data-start="${at}" data-duration="${Math.min(len, r3(duration - at))}" data-track-index="5" data-volume="${sound.bgm.volume ?? 0.1}"${at + len >= duration - 0.1 ? ` data-fade-out="${r3(Math.min(fade, duration - at))}"` : ''}></audio>`);
  music = `${sound.bgm.file} at volume ${sound.bgm.volume ?? 0.1}`;
}
for (const n of checkTimed(parsed, checks, channel, cues)) note(n);

// ── 5. Write the page ──
tweens.sort((a, b) => a.t - b.t);
fs.mkdirSync(assets, { recursive: true });
fs.copyFileSync(path.join(ROOT, 'node_modules', 'gsap', 'dist', 'gsap.min.js'), path.join(assets, 'gsap.min.js'));
for (const f of ['tokens.css', 'scenes.css']) fs.copyFileSync(path.join(CD, f), path.join(assets, f));
for (const dir of ['fonts', 'images']) {
  if (!fs.existsSync(path.join(CD, dir))) continue;
  fs.mkdirSync(path.join(assets, dir), { recursive: true });
  for (const f of fs.readdirSync(path.join(CD, dir))) {
    const from = path.join(CD, dir, f), to = path.join(assets, dir, f);
    if (fs.statSync(from).isFile() && !(fs.existsSync(to) && fs.statSync(to).size === fs.statSync(from).size)) fs.copyFileSync(from, to);
  }
}

const page = `<!doctype html>
<html lang="${esc(channel.language ?? 'en')}">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=${W}, height=${H}" />
<title>${esc(parsed.title)}</title>
<!-- Made by tools/build.mjs. Do not edit: change script.md or the channel folder and build again. -->
<link rel="stylesheet" href="assets/tokens.css" />
<link rel="stylesheet" href="assets/scenes.css" />
<script src="assets/gsap.min.js"></script>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${duration}" data-width="${W}" data-height="${H}" data-fps="30" data-format="${format}"${base ? ' data-footage="base"' : ''}>
${frame.under?.(fctx) ?? ''}
${medias.join('\n')}
${sections.join('\n')}
${frame.over?.(fctx) ?? ''}
${caps.join('\n')}
${auds.join('\n')}
</div>
<script>
window.__EP = ${JSON.stringify({ duration, tweens })};
(function () {
  var D = window.__EP, tl = gsap.timeline({ paused: true });
  D.tweens.forEach(function (w) {
    if (w.m === 'fromTo') tl.fromTo(w.s, w.f, w.v, w.t);
    else if (w.m === 'to') tl.to(w.s, w.v, w.t);
    else if (w.m === 'count') {
      var el = document.querySelector(w.s), o = { x: w.from };
      tl.to(o, { x: w.to, duration: w.dur, ease: 'power2.out', onUpdate: function () { el.textContent = o.x.toFixed(w.dec); } }, w.t);
    }
  });
  tl.to({}, { duration: 0.05 }, D.duration - 0.05);
  window.__timelines = window.__timelines || {};
  window.__timelines.main = tl;
})();
</script>
</body>
</html>
`;
fs.writeFileSync(path.join(ep, 'index.html'), page);
fs.writeFileSync(path.join(ep, 'episode.json'), JSON.stringify({
  title: parsed.title, channel: channel.name, language: channel.language ?? 'en', format, duration,
  timedBy: voiced.length === lineCount ? (base ? 'footage' : 'voice') : voiced.length ? 'mixed' : 'draft', voice: plan.provider, ...(base ? { footage: parsed.vars.footage } : {}), timing: T, sfx: cues,
  scenes: parsed.scenes.map((s) => ({ id: s.id, type: s.type, start: s.start, end: s.end, steps: s.steps, ...(s.params.chapter ? { chapter: s.params.chapter } : {}),
    lines: s.lines.map((l) => ({ id: l.id, sp: l.sp, start: l.start, end: l.end, text: l.text, caption: l.cap, voice: l.voice?.file ?? null })) })),
}, null, 1));

console.log(`${parsed.title || path.basename(ep)}: ${mmss(duration)} (${duration}s), ${parsed.scenes.length} scenes, ${caps.length} captions, ${tweens.length} moves`);
if (medias.length) console.log(`footage: ${base ? `the film follows ${parsed.vars.footage} (${baseLen}s)${medias.length > 1 ? `, plus ${medias.length - 1} clip(s) or picture(s) in scenes` : ''}` : `${medias.length} clip(s) or picture(s) in scenes`}`);
console.log(base ? `voice: the footage's own sound — ${voiced.length} of ${lineCount} line(s) are placed where they are spoken${unplaced ? `; the rest are guessed (node tools/voice.mjs ${epArg} --place)` : ''}`
  : plan.provider === 'none' ? 'voice: none — every line is timed from its length (silent draft)'
  : `voice: ${plan.provider} — ${voiced.length} of ${lineCount} line(s) have a voice${voiced.length < lineCount ? `; the rest are timed from their length (node tools/voice.mjs ${epArg})` : ', the film is timed from it'}`);
console.log(`sound effects: ${cues.length} cue(s), ${cues.length - skipped} with a file${missing.size ? `; no file yet for: ${[...missing].join(', ')}` : ''}   music: ${music}`);
for (const s of parsed.scenes) console.log(`  ${s.id} ${mmss(s.start)}-${mmss(s.end)} ${s.type}`);
if (noteCount) console.log(`${noteCount} NOTE(s) above. Fix them before showing anything; a deliberate exception goes in the script as <!-- ok: term (reason) -->.`);
