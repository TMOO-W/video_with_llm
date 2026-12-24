#!/usr/bin/env node
// Create a channel by copying the starter.
//
//   node tools/new-channel.mjs <name> [--from <existing channel>]
//
// <name> is lowercase letters, digits and dashes. Nothing is overwritten.
// --from copies another channel instead (used to try several looks side by side: mychannel-a, mychannel-b, …).
import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './platform.mjs';
import { die } from './lib.mjs';

const args = process.argv.slice(2);
const fi = args.indexOf('--from');
const from = fi >= 0 ? args.splice(fi, 2)[1] : 'starter';
const name = args[0];
if (!name || !/^[a-z][a-z0-9-]*$/.test(name)) die('usage: node tools/new-channel.mjs <name> [--from <channel>]   (name: lowercase letters, digits, dashes)');
const src = join(ROOT, 'channels', from), dst = join(ROOT, 'channels', name);
if (!existsSync(join(src, 'channel.json'))) die(`no such channel to copy from: ${from}`);
if (existsSync(dst)) die(`channels/${name} already exists. Nothing was changed.`);

cpSync(src, dst, { recursive: true });
const file = join(dst, 'channel.json');
const json = JSON.parse(readFileSync(file, 'utf8'));
if (from === 'starter') { delete json.note; json.title = name; }
writeFileSync(file, `${JSON.stringify(json, null, 2)}\n`);
console.log(`created channels/${name} (copied from ${from})`);
console.log(`use it in a script with:  @channel ${name}`);
if (from === 'starter') console.log(`next: fill in channels/${name}/channel.json (title, language, speakers) and channels/${name}/knowledge/channel.md`);
