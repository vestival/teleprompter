#!/usr/bin/env node
import { chmodSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { loadConfig, home, paths } from '../src/config.js';
import { ensureDaemon, isUp } from '../src/ensure-daemon.js';
import * as autostart from '../src/autostart.js';
import { scan } from '../src/parser/index.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const api = (port, path, init) => fetch(`http://127.0.0.1:${port}${path}`, init).then((r) => r.json());
const basic = (r) => ({ Authorization: `Basic ${Buffer.from(`${r.user}:${r.token}`).toString('base64')}` });
const remoteApi = (r, path) => fetch(`${r.url.replace(/\/$/, '')}${path}`, { headers: basic(r), redirect: 'manual', signal: AbortSignal.timeout(15000) });

const commands = {
  // Prints the claude_desktop_config.json block (spec 8) with the real node and repo paths.
  'mcp-config'() {
    console.log(JSON.stringify({
      mcpServers: {
        teleprompter: {
          command: autostart.stableNode(),
          args: [`${root}bin/mcp.js`],
          env: { TELEPROMPTER_HOME: home() },
        },
      },
    }, null, 2));
  },
  async start() {
    const { port, remote } = loadConfig();
    if (remote) {
      console.log(`remote mode: ${remote.url} (no local daemon)`);
      if (process.argv.includes('--open')) execFile('open', [remote.url], () => {});
      return;
    }
    const r = await ensureDaemon({ port, home: home() });
    console.log(r.started ? `started on http://127.0.0.1:${port}` : `already running on http://127.0.0.1:${port}`);
    if (process.argv.includes('--open')) execFile('open', [`http://127.0.0.1:${port}`], () => {});
  },
  // remote [set <url> <user> | unset | status]: point the MCP shim and CLI at a deployed daemon (token from $TELEPROMPTER_TOKEN)
  async remote() {
    const sub = process.argv[3] ?? 'status';
    const file = paths(home()).config;
    const write = (cfg) => { writeFileSync(file, JSON.stringify(cfg, null, 2) + '\n'); chmodSync(file, 0o600); };
    loadConfig();
    const cfg = JSON.parse(readFileSync(file, 'utf8'));
    if (sub === 'set') {
      const [url, user] = [process.argv[4], process.argv[5]];
      if (!url || !user || !process.env.TELEPROMPTER_TOKEN) return (console.error('usage: TELEPROMPTER_TOKEN=... teleprompter remote set <url> <user>'), (process.exitCode = 2));
      write({ ...cfg, remote: { url, user, token: process.env.TELEPROMPTER_TOKEN } });
      console.log(`remote set to ${url} as ${user} (token saved in ${file}, mode 600)`);
    } else if (sub === 'unset') {
      delete cfg.remote;
      write(cfg);
      console.log('remote removed: back to the local daemon');
    }
    const { remote } = loadConfig();
    if (!remote) return console.log('remote: not configured (local mode)');
    try {
      const res = await remoteApi(remote, '/api/status');
      if (res.status >= 300) return (console.log(`remote ${remote.url}: HTTP ${res.status} (credentials rejected?)`), (process.exitCode = 1));
      const s = await res.json();
      console.log(`remote ${remote.url} ok · queue ${s.queueLength} · done ${s.done} · skipped ${s.skipped} · ui ${s.uiClients} · current ${s.current?.id ?? '-'}`);
    } catch (err) {
      console.log(`remote ${remote.url} unreachable: ${err.message}`);
      process.exitCode = 1;
    }
  },
  // autostart on|off|status: LaunchAgent that starts the daemon at login
  async autostart() {
    const sub = process.argv[3] ?? 'status';
    const { port } = loadConfig();
    if (sub === 'on') {
      if (await isUp(port)) await commands.stop(); // hand the port to launchd so the managed daemon is the one running
      await new Promise((r) => setTimeout(r, 300));
      autostart.enable();
      for (let i = 0; i < 25 && !(await isUp(port)); i++) await new Promise((r) => setTimeout(r, 200));
      console.log(`autostart on (${autostart.plistPath()}); daemon ${(await isUp(port)) ? 'running' : 'NOT running, see daemon.log'}`);
    } else if (sub === 'off') {
      autostart.disable();
      console.log('autostart off (the running daemon, if any, keeps running; use stop)');
    } else {
      console.log(`autostart: plist ${autostart.isInstalled() ? 'installed' : 'absent'}, launchd job ${autostart.isLoaded() ? 'loaded' : 'not loaded'}`);
    }
  },
  async stop() {
    const { port, remote } = loadConfig();
    if (remote) return console.log(`remote mode: nothing to stop locally (${remote.url})`);
    if (!(await isUp(port))) return console.log('not running');
    await api(port, '/api/quit', { method: 'POST' });
    console.log('stopped');
  },
  async status() {
    const { port, remote } = loadConfig();
    if (remote) return commands.remote();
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
else {
  console.error(`usage: teleprompter <${Object.keys(commands).join('|')}>`);
  process.exit(2);
}
