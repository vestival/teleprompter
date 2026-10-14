#!/usr/bin/env node
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { loadConfig, home } from '../src/config.js';
import { ensureDaemon, isUp } from '../src/ensure-daemon.js';
import { scan } from '../src/parser/index.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const TASKS = { 'mcp-config': 14 };
const api = (port, path, init) => fetch(`http://127.0.0.1:${port}${path}`, init).then((r) => r.json());

const commands = {
  async start() {
    const { port } = loadConfig();
    const r = await ensureDaemon({ port, home: home() });
    console.log(r.started ? `started on http://127.0.0.1:${port}` : `already running on http://127.0.0.1:${port}`);
    if (process.argv.includes('--open')) execFile('open', [`http://127.0.0.1:${port}`], () => {});
  },
  async stop() {
    const { port } = loadConfig();
    if (!(await isUp(port))) return console.log('not running');
    await api(port, '/api/quit', { method: 'POST' });
    console.log('stopped');
  },
  async status() {
    const { port } = loadConfig();
    if (!(await isUp(port))) {
      console.log(`not running (port ${port})`);
      process.exitCode = 1;
      return;
    }
    const [h, s] = await Promise.all([api(port, '/api/health'), api(port, '/api/status')]);
    console.log(`running pid ${h.pid} on :${port} · queue ${s.queueLength} · done ${s.done} · skipped ${s.skipped} · ui ${s.uiClients} · current ${s.current?.id ?? '-'}`);
  },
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
if (cmd in commands) await commands[cmd]();
else if (cmd in TASKS) {
  console.error(`not implemented (T${TASKS[cmd]})`);
  process.exit(1);
} else {
  console.error(`usage: teleprompter <${[...Object.keys(commands), ...Object.keys(TASKS)].join('|')}>`);
  process.exit(2);
}
