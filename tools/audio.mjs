// How long is a sound file? Needed to place voice lines and music exactly.
// Reads WAV, MP3 and M4A/MP4 by itself, so a computer that renders through Docker needs nothing extra.
// Any other format (ogg, flac, aiff, …) is measured with ffprobe when FFmpeg is installed.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

export const AUDIO_EXT = ['.wav', '.mp3', '.m4a', '.mp4', '.aac', '.ogg', '.opus', '.flac', '.aiff', '.aif'];

export function audioSeconds(file) {
  const buf = fs.readFileSync(file);
  const ext = path.extname(file).toLowerCase();
  let s = null;
  try {
    if (buf.toString('latin1', 0, 4) === 'RIFF') s = wav(buf);
    else if (buf.toString('latin1', 4, 8) === 'ftyp') s = mp4(buf);
    else if (ext === '.mp3' || buf.toString('latin1', 0, 3) === 'ID3') s = mp3(buf);
  } catch { s = null; }
  if (!(s > 0)) s = ffprobe(file);
  if (!(s > 0)) throw new Error(`cannot measure ${path.basename(file)}. Use wav, mp3 or m4a, or install FFmpeg (node tools/doctor.mjs)`);
  return Math.round(s * 1000) / 1000;
}

function wav(b) {
  let p = 12, byteRate = 0;
  while (p + 8 <= b.length) {
    const id = b.toString('latin1', p, p + 4), size = b.readUInt32LE(p + 4);
    if (id === 'fmt ') byteRate = b.readUInt32LE(p + 16);
    // A recorder that streams may leave the size as 0 or all ones: then the sound runs to the end of the file.
    if (id === 'data') return byteRate ? (size === 0 || size === 0xffffffff || p + 8 + size > b.length ? b.length - p - 8 : size) / byteRate : null;
    p += 8 + size + (size % 2);
  }
  return null;
}

function mp4(b) {
  const find = (from, to, want) => {
    let p = from;
    while (p + 8 <= to) {
      let size = b.readUInt32BE(p), head = 8;
      if (size === 1) { size = Number(b.readBigUInt64BE(p + 8)); head = 16; }
      if (size === 0) size = to - p;
      if (size < head) return null;
      if (b.toString('latin1', p + 4, p + 8) === want) return [p + head, p + size];
      p += size;
    }
    return null;
  };
  const moov = find(0, b.length, 'moov');
  const mvhd = moov && find(moov[0], moov[1], 'mvhd');
  if (!mvhd) return null;
  const p = mvhd[0];
  return b[p] === 1 ? Number(b.readBigUInt64BE(p + 24)) / b.readUInt32BE(p + 20) : b.readUInt32BE(p + 16) / b.readUInt32BE(p + 12);
}

const KBPS = { 1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], 2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160] };
const RATE = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };

// Walk every MPEG audio frame (layer III) and add up the samples. Right for constant and variable bit rates alike.
function mp3(b) {
  let p = 0;
  if (b.toString('latin1', 0, 3) === 'ID3') p = 10 + ((b[6] & 127) << 21 | (b[7] & 127) << 14 | (b[8] & 127) << 7 | (b[9] & 127));
  let samples = 0, rate = 0, frames = 0;
  while (p + 4 <= b.length) {
    const h = b.readUInt32BE(p);
    const ver = (h >>> 19) & 3, layer = (h >>> 17) & 3, br = (h >>> 12) & 15, sr = (h >>> 10) & 3, pad = (h >>> 9) & 1;
    if ((h >>> 21) !== 0x7ff || ver === 1 || layer !== 1 || br === 0 || br === 15 || sr === 3) {
      if (frames) break;   // past the last frame (a tag at the end)
      p++; continue;       // still looking for the first frame
    }
    const v1 = ver === 3;
    const hz = RATE[ver][sr], kbps = KBPS[v1 ? 1 : 2][br];
    const len = Math.floor(((v1 ? 144 : 72) * kbps * 1000) / hz) + pad;
    // The first frame of many files holds only a table of contents ("Xing"/"Info"), not sound.
    const toc = !frames && /Xing|Info/.test(b.toString('latin1', p + 4, p + 44));
    if (!toc) samples += v1 ? 1152 : 576;
    rate = hz; frames++;
    p += len;
  }
  return frames > 1 ? samples / rate : null;
}

function ffprobe(file) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file], { encoding: 'utf8', windowsHide: true });
  return r.error || r.status !== 0 ? null : Number(r.stdout.trim());
}
