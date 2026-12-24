// Voice source "system": the voice that comes with the computer. Free, works offline, sends nothing anywhere.
// It sounds like a machine. Its use is a placeholder: hear the film with sound and get real timing before paying for a voice.
//
//   Windows and WSL   the Windows desktop voices (System.Speech), driven through PowerShell
//   macOS             the `say` command
//   Linux             `espeak-ng`, if it is installed
//
// Speaker settings (channel.json → voice.speakers.<key>):
//   "name"   a voice name from `node tools/voice.mjs --voices <channel>`; without it, the first voice of the channel's language
//   "rate"   speed. Windows: -10 to 10 (0 is normal). macOS and Linux: words per minute.
import { spawnSync } from 'node:child_process';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WIN, MAC, WSL, winPath, probe } from '../platform.mjs';

export const info = { paid: false, unit: 'characters', env: [], sends: null };

const windows = WIN || (WSL && probe('powershell.exe', ['-NoProfile', '-Command', '1']) !== null);

// The script goes in through standard input as one ASCII line, and the job (which holds the text) through a UTF-8 file,
// so no text depends on the console's code page. The file's path travels as base64 for the same reason.
function powershell(script) {
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', '-'], { input: `${script}\n`, encoding: 'utf8', windowsHide: true });
  if (r.error || r.status !== 0) throw new Error(`PowerShell failed: ${(r.stderr || r.error?.message || '').trim().split(/\r?\n/)[0]}`);
  return r.stdout.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
}
const SPEECH = "$ErrorActionPreference = 'Stop'; Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; ";

export async function listVoices() {
  if (windows) {
    return powershell(`${SPEECH}$s.GetInstalledVoices() | Where-Object { $_.Enabled } | ForEach-Object { $_.VoiceInfo.Name + '|' + $_.VoiceInfo.Culture.Name }`)
      .map((l) => l.split('|')).map(([name, language]) => ({ name, language }));
  }
  if (MAC) {
    const r = spawnSync('say', ['-v', '?'], { encoding: 'utf8' });
    return (r.stdout ?? '').split('\n').map((l) => l.match(/^(.+?)\s+([a-z]{2}[_-][A-Z]{2})\s/)).filter(Boolean).map((m) => ({ name: m[1].trim(), language: m[2].replace('_', '-') }));
  }
  const r = spawnSync('espeak-ng', ['--voices'], { encoding: 'utf8' });
  if (r.error) throw new Error('this computer has no built-in voice the kit can use (on Linux, "espeak-ng" would be needed). Choose another voice source.');
  return r.stdout.split('\n').slice(1).map((l) => l.trim().split(/\s+/)).filter((c) => c.length > 3).map((c) => ({ name: c[1], language: c[1] }));
}

function pick(voices, job, language) {
  if (job.voice.name) {
    const v = voices.find((x) => x.name === job.voice.name);
    if (!v) throw new Error(`speaker ${job.sp}: no voice called "${job.voice.name}" on this computer (it has: ${voices.map((x) => x.name).join(', ') || 'none'})`);
    return v;
  }
  const lang = String(language ?? 'en').toLowerCase().slice(0, 2);
  const v = voices.find((x) => x.language.toLowerCase().startsWith(lang));
  if (!v) throw new Error(`this computer has no built-in voice for "${language}" (it has: ${voices.map((x) => `${x.name} [${x.language}]`).join(', ') || 'none'}). Install one in the system settings, or choose another voice source.`);
  return v;
}

// jobs: [{id, sp, text, voice: {name?, rate?}, out}]   out = full path without an extension
// done({id, file, marks?}) is called as each line is finished, so nothing made is lost if a later line fails.
// marks: [{at, t}] — the character of `text` where a word starts, and the second of the sound file at which it is said.
export async function speak(jobs, ctx, done) {
  const voices = await listVoices();
  const items = jobs.map((j) => ({ id: j.id, text: j.text, name: pick(voices, j, ctx.language).name, rate: Number(j.voice.rate ?? (windows ? 0 : 175)), out: `${j.out}.wav` }));
  if (windows) {
    const tmp = mkdtempSync(join(tmpdir(), 'voice-'));
    try {
      const jobFile = join(tmp, 'job.json');
      writeFileSync(jobFile, JSON.stringify({ items: items.map((i) => ({ ...i, out: winPath(i.out) })) }));
      const b64 = Buffer.from(winPath(jobFile), 'utf8').toString('base64');
      const lines = powershell(`${SPEECH}$job = [IO.File]::ReadAllText([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${b64}')), [Text.Encoding]::UTF8) | ConvertFrom-Json; `
        // The voice reports each word as it starts: its place in the text and its time in the sound. Printed as plain numbers.
        + "$marks = New-Object System.Collections.ArrayList; $s.add_SpeakProgress({ param($o, $e) [void]$marks.Add($e.CharacterPosition.ToString() + ' ' + [Math]::Round($e.AudioPosition.TotalMilliseconds).ToString()) }); "
        + "foreach ($it in $job.items) { $marks.Clear(); $s.SelectVoice($it.name); $s.Rate = [int]$it.rate; $s.SetOutputToWaveFile($it.out); $s.Speak($it.text); $s.SetOutputToNull(); $marks | ForEach-Object { Write-Output ('MARK ' + $it.id + ' ' + $_) }; Write-Output ('DONE ' + $it.id) }; $s.Dispose()");
      for (const i of items) {
        if (!lines.includes(`DONE ${i.id}`)) continue;
        const marks = [];
        for (const l of lines) {
          const m = l.match(/^MARK (\S+) (\d+) (\d+)$/);
          if (m && m[1] === i.id && !marks.some((x) => x.at === Number(m[2]))) marks.push({ at: Number(m[2]), t: Number(m[3]) / 1000 });
        }
        done({ id: i.id, file: i.out, ...(marks.length ? { marks } : {}) });
      }
    } finally { rmSync(tmp, { recursive: true, force: true }); }
    return;
  }
  for (const i of items) {
    const r = MAC
      ? spawnSync('say', ['-v', i.name, '-r', String(i.rate), '-o', i.out, '--data-format=LEI16@22050', i.text])
      : spawnSync('espeak-ng', ['-v', i.name, '-s', String(i.rate), '-w', i.out, i.text]);
    if (r.error || r.status !== 0) throw new Error(`the system voice failed on line ${i.id}: ${(r.stderr ?? r.error?.message ?? '').toString().trim().split('\n')[0]}`);
    done({ id: i.id, file: i.out });
  }
}
