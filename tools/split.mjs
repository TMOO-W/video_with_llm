// Cut one long narration into the lines of the script.
// The director reads (or generates) the whole script in one go and hands over a single sound file.
// This finds the pauses in it and decides which pauses separate one script line from the next.
//
// How the pauses are chosen: every line should take about as long as its share of the text, and a break between lines is
// usually a longer pause than a comma. All ways of putting the lines onto the pauses are scored on those two things and
// the best one wins. It is a good guess, not a transcript: the director listens, and a wrong cut is moved with a pin.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { soundTool } from './platform.mjs';

// Read a sound file as raw samples. WAV is read directly; anything else is first turned into WAV by FFmpeg.
export function readWav(file) {
  let buf = fs.readFileSync(file);
  if (buf.toString('latin1', 0, 4) !== 'RIFF') {
    const tool = soundTool();
    if (!tool) throw new Error(`${path.basename(file)} is not a WAV file, and turning it into one needs FFmpeg (node tools/doctor.mjs). Ask for a WAV, or install FFmpeg.`);
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'take-'));
    try {
      const src = path.join(tmp, `in${path.extname(file)}`), dst = path.join(tmp, 'out.wav');
      fs.copyFileSync(file, src);
      const r = tool.run(['-i', tool.at(src), '-vn', '-c:a', 'pcm_s16le', tool.at(dst)], tmp, true);
      if (r.error || r.status !== 0 || !fs.existsSync(dst)) throw new Error(`could not read ${path.basename(file)} as sound`);
      buf = fs.readFileSync(dst);
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  }
  let p = 12, fmt = null, data = null;
  while (p + 8 <= buf.length && !data) {
    const id = buf.toString('latin1', p, p + 4), size = buf.readUInt32LE(p + 4);
    if (id === 'fmt ') {
      let tag = buf.readUInt16LE(p + 8);
      if (tag === 0xfffe) tag = buf.readUInt16LE(p + 32);   // "extensible": the real format is further in
      fmt = { tag, channels: buf.readUInt16LE(p + 10), rate: buf.readUInt32LE(p + 12), align: buf.readUInt16LE(p + 20), bits: buf.readUInt16LE(p + 22), head: buf.subarray(p, p + 8 + size) };
    }
    if (id === 'data') data = buf.subarray(p + 8, size === 0 || size === 0xffffffff || p + 8 + size > buf.length ? buf.length : p + 8 + size);
    p += 8 + size + (size % 2);
  }
  if (!fmt || !data || ![1, 3].includes(fmt.tag)) throw new Error(`${path.basename(file)} is a kind of WAV this kit cannot read (it reads plain PCM and float).`);
  return { ...fmt, data, frames: Math.floor(data.length / fmt.align) };
}

// Loudness of every window of about 10 ms, in dB (all channels mixed). `tick` is the exact length of one window in seconds.
function envelope(w) {
  const step = Math.round(w.rate / 100), bytes = w.bits / 8, out = [];
  out.tick = step / w.rate;
  const sample = w.tag === 3 ? (o) => (bytes === 8 ? w.data.readDoubleLE(o) : w.data.readFloatLE(o))
    : bytes === 1 ? (o) => (w.data[o] - 128) / 128 : bytes === 2 ? (o) => w.data.readInt16LE(o) / 32768
      : bytes === 3 ? (o) => w.data.readIntLE(o, 3) / 8388608 : (o) => w.data.readInt32LE(o) / 2147483648;
  for (let f = 0; f + step <= w.frames; f += step) {
    let sum = 0;
    for (let i = 0; i < step; i += 2) for (let c = 0; c < w.channels; c++) { const v = sample((f + i) * w.align + c * bytes); sum += v * v; }
    out.push(10 * Math.log10(Math.max(sum / (Math.ceil(step / 2) * w.channels), 1e-10)));
  }
  return out;
}

// Stretches of speech, separated by pauses of at least `minPause` seconds. Times in seconds.
export function findSpeech(w, minPause = 0.18) {
  const env = envelope(w);
  if (!env.length) throw new Error('the recording is empty.');
  const sorted = [...env].sort((a, b) => a - b);
  const floor = sorted[Math.floor(sorted.length * 0.1)], loud = sorted[Math.floor(sorted.length * 0.9)];
  const gate = Math.max(floor + 8, loud - 30);   // quieter than this counts as a pause
  const parts = [], tick = env.tick;
  let start = -1, quiet = 0;
  env.forEach((db, i) => {
    if (db > gate) { if (start < 0) start = i; quiet = 0; } else if (start >= 0 && ++quiet >= minPause / tick) { parts.push([start * tick, (i - quiet + 1) * tick]); start = -1; quiet = 0; }
  });
  if (start >= 0) parts.push([start * tick, (env.length - quiet) * tick]);
  const kept = parts.filter(([a, b]) => b - a >= 0.05);   // drop clicks
  kept.env = env;
  return kept;
}

// Put `weights.length` lines onto the stretches of speech. weights: how much text each line holds.
// pins: Map(lineIndex → second in the recording where that line starts). Returns [[from, to], …] in seconds, one per line,
// each with a little of the pause around it (soft first and last sounds are quieter than the gate and would be clipped).
export function assign(parts, weights, pins = new Map()) {
  const N = weights.length, K = parts.length;
  if (K < N) throw new Error(`the recording has ${K} stretch(es) of speech separated by pauses, but there are ${N} lines to find. Leave a clear pause after every line (about a second), or record fewer lines per file.`);
  const span = parts.reduce((a, [s, e]) => a + (e - s), 0), total = weights.reduce((a, b) => a + b, 0);
  const want = weights.map((x) => (span * x) / total);
  const voiced = [0];   // voiced[k] = seconds of speech in parts[0..k)
  for (const [s, e] of parts) voiced.push(voiced.at(-1) + (e - s));
  const pause = (k) => parts[k][0] - parts[k - 1][1];   // the pause before stretch k
  const pinned = new Map([...pins].map(([line, at]) => [line, parts.reduce((best, p, k) => (Math.abs(p[0] - at) < Math.abs(parts[best][0] - at) ? k : best), 0)]));
  // best[i][k]: lowest cost when line i starts at stretch k. Line 0 starts at stretch 0.
  const INF = Infinity;
  const best = Array.from({ length: N }, () => new Float64Array(K).fill(INF));
  const back = Array.from({ length: N }, () => new Int32Array(K).fill(-1));
  best[0][0] = 0;
  for (let i = 1; i < N; i++) for (let k = i; k <= K - (N - i); k++) {
    if (pinned.has(i) && pinned.get(i) !== k) continue;
    const gain = Math.min(pause(k), 1.5);   // a longer pause is a likelier line break
    for (let j = i - 1; j < k; j++) {
      if (best[i - 1][j] === INF) continue;
      const d = voiced[k] - voiced[j] - want[i - 1];
      const cost = best[i - 1][j] + (d * d) / want[i - 1] - gain;
      if (cost < best[i][k]) { best[i][k] = cost; back[i][k] = j; }
    }
  }
  let k = -1, low = INF;
  for (let j = N - 1; j < K; j++) {
    if (best[N - 1][j] === INF) continue;
    const d = voiced[K] - voiced[j] - want[N - 1], cost = best[N - 1][j] + (d * d) / want[N - 1];
    if (cost < low) { low = cost; k = j; }
  }
  if (k < 0) throw new Error('the pins cannot all be met: check the seconds given with --pin.');
  const starts = new Array(N);
  for (let i = N - 1; i >= 0; i--) { starts[i] = k; k = back[i][k]; }
  // Can the line breaks be told from the pauses inside lines at all? If the pauses chosen as breaks are not clearly longer
  // than the ones left inside lines, the result rests on text length alone and deserves doubt.
  const chosen = starts.slice(1).map(pause).sort((a, b) => a - b), inner = [];
  for (let j = 1; j < K; j++) if (!starts.includes(j)) inner.push(pause(j));
  inner.sort((a, b) => a - b);
  const cuts = edges(parts, starts);
  cuts.unclear = chosen.length > 0 && inner.length > 0 && chosen[Math.floor(chosen.length / 2)] < 1.4 * inner[Math.floor(inner.length * 0.75)];
  return cuts;
}

// Find the lines by what a recognizer heard (tools/listen.mjs), instead of guessing from length.
// The recognizer mishears words, so its text is lined up with the script character by character and only the times are used.
// A line starts after a pause when there is one near its first word; people also run two sentences together, and then the line
// starts in the middle of the speech, at the quietest instant there. words: [{text, from}]. Returns [[from, to], …], plus:
//   .marks    for each line, [{at, t}]: a character of the line and the second of the recording where it is said
//   .missing  lines of which too little was heard to trust their place
//   .joined   lines that start without a pause before them
export function assignHeard(parts, lines, words) {
  const keep = /[\p{L}\p{N}]/u, fold = (ch) => ch.normalize('NFKC').toLowerCase();
  const said = [], want = [];
  for (const w of words) for (const ch of w.text) if (keep.test(ch)) said.push([fold(ch), w.from]);
  lines.forEach((text, line) => { let at = 0; for (const ch of text) { if (keep.test(ch)) want.push([fold(ch), line, at]); at += ch.length; } });
  const n = want.length, m = said.length, W = m + 1, N = lines.length;
  if (!m) throw new Error('nothing was heard in this recording.');
  if (n * m > 4e8) throw new Error('this recording is too long to line up in one piece: hand it over in parts of about 20 minutes.');
  // Longest common run of characters, in order.
  const len = new Uint16Array((n + 1) * W);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) len[i * W + j] = want[i][0] === said[j][0] ? len[(i + 1) * W + j + 1] + 1 : Math.max(len[(i + 1) * W + j], len[i * W + j + 1]);
  const hits = lines.map(() => []), total = lines.map(() => 0);   // hits: [place in the line, place in what was heard, at, t]
  for (const w of want) w.push(total[w[1]]++);
  for (let i = 0, j = 0; i < n && j < m;) {
    if (want[i][0] === said[j][0] && len[i * W + j] === len[(i + 1) * W + j + 1] + 1) { hits[want[i][1]].push([want[i][3], j, want[i][2], said[j][1]]); i++; j++; } else if (len[(i + 1) * W + j] >= len[i * W + j + 1]) i++; else j++;
  }
  // One character that happens to match far from the rest of its line says nothing about where the line is.
  const stray = (a, b) => Math.abs(a[0] - b[0]) !== 1 && Math.abs(a[3] - b[3]) > 0.6 + 0.25 * Math.abs(a[0] - b[0]);
  for (const h of hits) {
    while (h.length > 2 && stray(h[0], h[1])) h.shift();
    while (h.length > 2 && stray(h.at(-1), h.at(-2))) h.pop();
  }
  const marks = hits.map((h) => h.map(([, , at, t]) => ({ at, t })));
  const missing = lines.map((_, i) => i).filter((i) => total[i] && hits[i].length < Math.max(1, total[i] * 0.4));

  // Where each line should begin and end, from its first and last heard character and the characters missed around them.
  const paces = hits.filter((h) => h.length > 3 && h.at(-1)[3] > h[0][3]).map((h) => (h.at(-1)[3] - h[0][3]) / (h.at(-1)[0] - h[0][0])).sort((a, b) => a - b);
  const pace = Math.min(0.3, Math.max(0.05, paces[Math.floor(paces.length / 2)] ?? 0.13));
  const at = hits.map((h, i) => (h.length ? { first: h[0][3], begin: h[0][3] - h[0][0] * pace, last: h.at(-1)[3], end: h.at(-1)[3] + (total[i] - h.at(-1)[0]) * pace } : null));
  for (let i = 0; i < N; i++) {
    if (at[i]) continue;   // a line nobody heard: share out the time between its neighbours
    let q = i; while (q < N && !at[q]) q++;
    const from = i ? at[i - 1].end : parts[0][0], to = q < N ? Math.max(from, at[q].begin) : parts.at(-1)[1], all = total.slice(i, q).reduce((x, y) => x + y + 1, 0);
    let t = from;
    for (let k = i; k < q; k++) { const d = (to - from) * (total[k] + 1) / all; at[k] = { first: t, begin: t, last: t + d, end: t + d }; t += d; }
  }
  const env = parts.env, gapBefore = (k) => (k ? parts[k][0] - parts[k - 1][1] : 1);
  const starts = [], joined = [];
  for (let i = 0; i < N; i++) {
    const after = i ? at[i - 1].last : -Infinity, begin = Math.max(at[i].begin, i ? Math.min(at[i].first, after + pace) : 0);
    // Heard times run 0.1 to 0.5 s late, so a pause just before the estimate is the likely one.
    let best = i ? 0.4 : Infinity, pick = -1;
    parts.forEach(([s], k) => {
      if (starts.length && s < starts.at(-1).t + 0.15) return;
      const d = s - (begin - 0.15), cost = Math.abs(d) - 0.5 * Math.min(gapBefore(k), 1) + (s < after - 0.1 ? 0.8 : 0) + (s > at[i].first + 0.15 ? 0.8 : 0);
      if (cost < best) { best = cost; pick = k; }
    });
    if (pick >= 0) { starts.push({ t: parts[pick][0], k: pick }); continue; }
    const lo = Math.max(after - 0.1, begin - 0.45, starts.at(-1).t + 0.15), hi = Math.max(lo, begin - 0.05);
    let t = hi;
    if (env) { let low = Infinity; for (let f = Math.round(lo / env.tick); f <= hi / env.tick; f++) { const v = Math.max(env[f - 1] ?? 0, env[f] ?? 0, env[f + 1] ?? 0); if (v < low) { low = v; t = f * env.tick; } } }
    starts.push({ t }); joined.push(i);
  }
  const cuts = starts.map((s, i) => {
    const next = starts[i + 1], from = s.k === undefined ? s.t : s.t - Math.min(0.15, gapBefore(s.k) / 2, s.t);
    if (next && next.k === undefined) return [from, next.t];
    let last = next ? next.k - 1 : parts.length - 1;
    if (!next) while (last > 0 && parts[last][0] > Math.max(at[i].end, s.t) + 1) last--;   // speech after the last line is not part of it
    return [from, parts[last][1] + Math.min(0.15, last < parts.length - 1 ? gapBefore(last + 1) / 2 : 0.15)];
  });
  return Object.assign(cuts, { unclear: false, marks, missing, joined });
}

// From "line i starts at stretch starts[i]" to seconds, each line with a little of the pause around it.
function edges(parts, starts) {
  const K = parts.length;
  return starts.map((s, i) => {
    const last = (starts[i + 1] ?? K) - 1;
    const before = s ? parts[s][0] - parts[s - 1][1] : parts[0][0], after = last < K - 1 ? parts[last + 1][0] - parts[last][1] : 0.15;
    return [parts[s][0] - Math.min(0.15, before / 2), parts[last][1] + Math.min(0.15, after / 2)];
  });
}

// Write seconds [from, to] of a recording as its own WAV.
export function writeSlice(w, from, to, file) {
  const a = Math.max(0, Math.floor(from * w.rate)), b = Math.min(w.frames, Math.ceil(to * w.rate));
  const body = w.data.subarray(a * w.align, b * w.align);
  const head = Buffer.alloc(12 + w.head.length + 8);
  head.write('RIFF', 0, 'latin1'); head.writeUInt32LE(4 + w.head.length + 8 + body.length, 4); head.write('WAVE', 8, 'latin1');
  w.head.copy(head, 12);
  head.write('data', 12 + w.head.length, 'latin1'); head.writeUInt32LE(body.length, 16 + w.head.length);
  fs.writeFileSync(file, Buffer.concat([head, body]), { flag: 'wx' });
}
