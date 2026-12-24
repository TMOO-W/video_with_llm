// Shared pieces: read a script, load a channel, estimate how long a line takes to say.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const die = (msg) => { console.error(msg); process.exit(1); };
export const r3 = (x) => Math.round(x * 1000) / 1000;
export const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
// Escape, then turn **word** into <em>word</em> (the one way to mark emphasis inside scene text).
export const rich = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<em>$1</em>');

// script.md grammar (docs/script.md):
//   # Title
//   @channel <name>            which channel folder to use
//   @set <key> <value>         a switch passed to the build and to the scenes (e.g. @set format portrait, @set footage talk.mp4)
//   ## <scene> {json}          start a scene; the json is the scene's parameters
//   A: text                    a line spoken by speaker A (also the caption)
//   A> text                    same, and this line reveals the scene's next step
//   (pause 1.5)                silence after the previous line, in seconds
//   <!-- ... -->               comment. <!-- ok: term, term (reason) --> silences a check for those terms
export function parseScript(file) {
  const waivers = [];
  // Blank out comments but keep the newlines, so reported line numbers stay right.
  const src = fs.readFileSync(file, 'utf8').replace(/<!--([\s\S]*?)-->/g, (all, inner) => {
    const m = inner.match(/^\s*ok:\s*([\s\S]+?)\s*$/);
    if (m) waivers.push(...m[1].replace(/\([\s\S]*$/, '').split(',').map((s) => s.trim()).filter(Boolean));
    return all.replace(/[^\n]/g, '');
  });
  const scenes = [];
  const vars = {};
  let title = '', channel = '', row = 0;
  for (const raw of src.split(/\r?\n/)) {
    row++;
    const line = raw.trim();
    if (!line) continue;
    let m;
    if ((m = line.match(/^##\s+([a-z][a-z0-9-]*)\s*(\{.*\})?\s*$/))) {
      let params = {};
      if (m[2]) {
        try { params = JSON.parse(m[2]); } catch (e) { throw new Error(`line ${row}: the scene parameters are not valid JSON (${e.message})`); }
      }
      scenes.push({ type: m[1], params, lines: [], row });
    } else if ((m = line.match(/^\(pause\s+([\d.]+)\)$/))) {
      const last = scenes.at(-1)?.lines.at(-1);
      if (!last) throw new Error(`line ${row}: (pause) needs a spoken line before it`);
      last.pauseAfter = Number(m[1]);
    } else if ((m = line.match(/^@channel\s+([\w-]+)$/))) {
      channel = m[1];
    } else if ((m = line.match(/^@set\s+([\w-]+)\s+(.+)$/))) {
      vars[m[1]] = m[2];
    } else if ((m = line.match(/^#\s+(.+)$/))) {
      title = m[1];
    } else if ((m = line.match(/^([A-Za-z][A-Za-z0-9_-]{0,15})([:>])\s*(.+)$/))) {
      if (!scenes.length) throw new Error(`line ${row}: start a scene with "## <scene>" before the first spoken line`);
      scenes.at(-1).lines.push({ sp: m[1], step: m[2] === '>', text: m[3], row });
    } else {
      throw new Error(`line ${row}: cannot read this line: ${line.slice(0, 60)}`);
    }
  }
  let n = 0;
  scenes.forEach((s, i) => {
    s.id = `s${String(i + 1).padStart(2, '0')}`;
    s.lines.forEach((l) => { l.id = `l${String(++n).padStart(3, '0')}`; });
  });
  return { title, channel, vars, scenes, waivers };
}

// A channel is a folder under channels/ holding everything that makes one show look and sound like itself.
export function loadChannel(root, name) {
  const base = path.join(root, 'channels');
  const all = fs.existsSync(base) ? fs.readdirSync(base).filter((d) => fs.existsSync(path.join(base, d, 'channel.json'))) : [];
  if (!name) throw new Error(`the script has no "@channel <name>" line (channels here: ${all.join(', ') || 'none'})`);
  if (!all.includes(name)) throw new Error(`no such channel: ${name} (channels here: ${all.join(', ') || 'none'})`);
  const dir = path.join(base, name);
  return { name, dir, ...JSON.parse(fs.readFileSync(path.join(dir, 'channel.json'), 'utf8')) };
}

// Languages written without spaces are counted in characters, the rest in words.
export const countsChars = (language = 'en') => /^(ja|zh|ko|th)/i.test(language);

// How much text a line holds, in the unit the channel counts in.
export function textAmount(text, unit) {
  const plain = text.replace(/\*\*/g, '');
  return unit === 'char' ? [...plain.replace(/\s/g, '')].length : plain.split(/\s+/).filter(Boolean).length;
}

// The speaking pace used to time a silent draft. channel.json may set "pace": {"unit": "char"|"word", "perSecond": n}.
// The fallbacks below are placeholders to get a first draft on screen, not researched values.
export function paceOf(channel) {
  const unit = channel.pace?.unit ?? (countsChars(channel.language) ? 'char' : 'word');
  return { unit, perSecond: channel.pace?.perSecond ?? (unit === 'char' ? 7 : 2.6) };
}

export function draftSeconds(text, pace) {
  return r3(Math.max(0.8, textAmount(text, pace.unit) / pace.perSecond));
}

// Pronunciations: channels/<name>/readings.json = [{"write": "LLM", "say": "el el em", "ref": "F-003"}].
// Only the text handed to the voice changes. Captions and the script keep the director's spelling.
export function loadReadings(channelDir) {
  const file = path.join(channelDir, 'readings.json');
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')).filter((r) => r.write && typeof r.say === 'string') : [];
}

export function spokenText(text, readings = []) {
  let s = text.replace(/\*\*/g, '');
  for (const r of readings) s = s.split(r.write).join(r.say);
  return s;
}

// Which sound file belongs to which line.
// A line's file is named after its speaker and a fingerprint of (voice source, that speaker's voice settings, the text to say).
// So an edited line simply has no file yet, an unchanged line is never made twice, and old files are never touched.
// voice/<key>.json records what was made; "file" in it names the take in use.
export function voicePlan(ep, parsed, channel) {
  // "@set footage <file>": the film is that clip, and the voice is the clip's own sound. Lines are not separate files then;
  // each line only records where in the clip it is spoken ("range").
  const footage = parsed.vars.footage;
  const provider = footage ? 'footage' : parsed.vars.voice ?? channel.voice?.provider ?? 'none';
  const dir = path.join(ep, 'voice');
  const lines = new Map();
  if (provider === 'none') return { provider, dir, lines };
  const readings = loadReadings(channel.dir);
  for (const s of parsed.scenes) for (const l of s.lines) {
    const spoken = spokenText(l.text, readings);
    const settings = footage ? { footage } : channel.voice?.speakers?.[l.sp] ?? {};
    const key = `${l.sp}-${crypto.createHash('sha1').update(JSON.stringify([provider, settings, spoken])).digest('hex').slice(0, 10)}`;
    let meta = null;
    const file = path.join(dir, `${key}.json`);
    if (fs.existsSync(file)) {
      meta = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (footage ? !meta.range : !meta.file || !fs.existsSync(path.join(dir, meta.file))) meta = null;
    }
    lines.set(l.id, { key, spoken, settings, meta });
  }
  return { provider, dir, lines };
}

export const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
