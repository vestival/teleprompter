#!/usr/bin/env node
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../src/config.js';
import { scan } from '../src/parser/index.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const TASKS = { start: 7, stop: 7, status: 7, 'mcp-config': 14 };

const commands = {
  check() {
    const { videos, duplicates, files } = scan(loadConfig().scriptDirs);
    videos.forEach((v, i) => {
      const says = v.blocks.filter((b) => b.t === 'say').length;
      console.log(`${i + 1}  ${v.id}  ${v.title}  ${says}  ${v.file}`);
    });
    console.log(`videos: ${videos.length}  files: ${files}  duplicates: ${duplicates.length}`);
    for (const d of duplicates) console.log(`  duplicate ${d.id}: ${d.files.join(', ')}`);
  },
  golden() {
    const out = scan([`${root}test/fixtures/scripts`]);
    writeFileSync(`${root}test/fixtures/golden/videos.json`, JSON.stringify(out, null, 2) + '\n');
    console.log(`golden: ${out.videos.length} videos`);
  },
};

const cmd = process.argv[2];
if (cmd in commands) commands[cmd]();
else if (cmd in TASKS) {
  console.error(`not implemented (T${TASKS[cmd]})`);
  process.exit(1);
} else {
  console.error(`usage: teleprompter <${[...Object.keys(commands), ...Object.keys(TASKS)].join('|')}>`);
  process.exit(2);
}
