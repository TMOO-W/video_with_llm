// Everything that differs between Windows, macOS, Linux and WSL lives here.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve, dirname, join, basename, delimiter } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const WIN = process.platform === 'win32';
export const MAC = process.platform === 'darwin';
export const WSL = (() => { try { return /microsoft/i.test(readFileSync('/proc/version', 'utf8')); } catch { return false; } })();
// A path as Windows programs want it (only differs under WSL, where Windows programs can be started from Linux).
export const winPath = (p) => (WSL ? spawnSync('wslpath', ['-w', p], { encoding: 'utf8' }).stdout.trim() : p);
export const HF_BIN = join(ROOT, 'node_modules', 'hyperframes', 'bin', 'hyperframes.mjs');

// On Windows a program installed by winget is not found by an app or terminal that was already open: it still has the old
// PATH. Look where winget puts FFmpeg, so that nobody has to restart the app in the middle of setting up.
if (WIN && !(process.env.PATH ?? '').split(delimiter).some((d) => d && existsSync(join(d, 'ffmpeg.exe')))) {
  const inside = (dir, start) => { try { return readdirSync(dir).filter((n) => n.startsWith(start)).map((n) => join(dir, n)); } catch { return []; } };
  const roots = [[process.env.LOCALAPPDATA, 'Microsoft', 'WinGet'], [process.env.ProgramFiles, 'WinGet']].filter(([a]) => a).map((parts) => join(...parts));
  const places = roots.flatMap((r) => [join(r, 'Links'), ...inside(join(r, 'Packages'), 'Gyan.FFmpeg').flatMap((d) => inside(d, 'ffmpeg-')).map((d) => join(d, 'bin'))]);
  const found = places.find((d) => existsSync(join(d, 'ffmpeg.exe')) && existsSync(join(d, 'ffprobe.exe')));
  if (found) process.env.PATH = `${found}${delimiter}${process.env.PATH ?? ''}`;
}

// Run the hyperframes version installed in this repo, with usage reporting switched off.
// It is started with node directly: `npx` can fetch a different version, and node_modules/.bin does not start as-is on Windows.
export function hyperframes(args, { cwd, stdio = 'inherit', env = {} } = {}) {
  if (!existsSync(HF_BIN)) { console.error(`hyperframes is not installed. Run "npm ci" in ${ROOT}`); process.exit(1); }
  return spawnSync(process.execPath, [HF_BIN, ...args], { cwd, stdio, env: { ...process.env, HYPERFRAMES_NO_TELEMETRY: '1', ...env } });
}

// Open a page in the director's own browser. Under WSL that is the Windows one.
export function openBrowser(url) {
  const [cmd, args] = WSL ? ['cmd.exe', ['/c', 'start', '', url]] : WIN ? ['cmd', ['/c', 'start', '', url]] : MAC ? ['open', [url]] : ['xdg-open', [url]];
  spawn(cmd, args, { stdio: 'ignore', detached: true, windowsHide: true }).on('error', () => {}).unref();
}

// Is a command available? Returns its first line of output, or null.
export function probe(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', windowsHide: true });
  if (r.error || r.status !== 0) return null;
  return (r.stdout || r.stderr || '').split(/\r?\n/)[0].trim();
}

// FFmpeg for work on sound: the one on this computer, or the one inside the renderer's Docker image (which exists once
// the first Docker render has built it). Returns null when neither is there.
//   run(args, dir, writes)   dir is the one folder the files are in; writes = true if a file is written there
//   at(file)                 how to name a file of that folder in args
export function soundTool() {
  if (probe('ffmpeg', ['-version'])) return { run: (args) => spawnSync('ffmpeg', ['-hide_banner', '-nostats', ...args], { encoding: 'utf8', windowsHide: true }), at: (p) => p };
  const image = `hyperframes-renderer:${JSON.parse(readFileSync(join(ROOT, 'node_modules', 'hyperframes', 'package.json'), 'utf8')).version}`;
  if (probe('docker', ['image', 'inspect', '--format', '{{.Id}}', image]) === null) return null;
  return {
    run: (args, dir, writes) => spawnSync('docker', ['run', '--rm', '--entrypoint', 'ffmpeg', '-v', `${dir}:/w${writes ? '' : ':ro'}`, image, '-hide_banner', '-nostats', ...args], { encoding: 'utf8' }),
    at: (p) => `/w/${basename(p)}`,
  };
}

// Two ways to turn frames into a video file:
//   local  — FFmpeg (and ffprobe) installed on this computer
//   docker — a container that brings its own FFmpeg (heavier to install; the picture is identical on every computer)
export function renderWays() {
  return {
    local: Boolean(probe('ffmpeg', ['-version']) && probe('ffprobe', ['-version'])),
    docker: Boolean(probe('docker', ['version', '--format', '{{.Server.Version}}'])),
  };
}
