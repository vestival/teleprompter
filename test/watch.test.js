import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startServer } from '../src/server.js';

let d, base, home, scripts;
before(async () => {
  home = mkdtempSync(join(tmpdir(), 'tp-watch-'));
  scripts = mkdtempSync(join(tmpdir(), 'tp-scripts-'));
  cpSync('test/fixtures/scripts', scripts, { recursive: true });
  d = await startServer({ port: 0, home, scriptDirs: [scripts] });
  base = `http://127.0.0.1:${d.port}`;
});
after(() => d.close());

const get = async (p) => (await fetch(base + p)).json();
const post = (p, body = {}) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());
async function until(fn, ms = 4000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn()) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
}
const ids = async () => (await get('/api/queue')).queue.map((v) => v.id);

test('the daemon reports it is watching and its own saves do not trigger a reload', async () => {
  assert.equal((await get('/api/status')).watching, true);
  await post('/api/take', { id: 'CMP-02' });
  await new Promise((r) => setTimeout(r, 900));
  assert.equal((await get('/api/status')).lastExternalStateReloadAt, null);
});

test('a script edited on disk shows up without restart and keeps done state', async () => {
  await post('/api/done', { id: 'CMP-02' });
  appendFileSync(join(scripts, 'sra-video-scripts-block2-v1-20260920.md'), '\n## ZZ-1. Added from outside\n\n> "hello from cowork"\n');
  assert.ok(await until(async () => (await ids()).includes('ZZ-1')), 'ZZ-1 appears');
  assert.ok(!(await ids()).includes('CMP-02'));
  assert.deepEqual((await get('/api/queue?include=done')).queue.map((v) => v.id), ['CMP-02']);
  assert.ok((await get('/api/status')).lastRescanAt);
});

test('a hand-edited state.json is picked up; garbage is ignored', async () => {
  const file = join(home, 'state.json');
  const state = JSON.parse(readFileSync(file, 'utf8'));
  state.order = ['SER-01'];
  writeFileSync(file, JSON.stringify(state));
  assert.ok(await until(async () => (await ids())[0] === 'SER-01'), 'order applied');
  assert.ok((await get('/api/status')).lastExternalStateReloadAt);

  writeFileSync(file, '{ not json');
  await new Promise((r) => setTimeout(r, 900));
  assert.equal((await fetch(`${base}/api/queue`)).status, 200);
  assert.equal((await ids())[0], 'SER-01');
  await post('/api/take', { id: 'CMP-03' }); // next save overwrites the garbage with valid state
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).version, 1);
});

test('rescans are deferred while a prompter is scrolling and applied on pause', async () => {
  await post('/api/playing', { playing: true });
  appendFileSync(join(scripts, 'sra-video-scripts-block2-v1-20260920.md'), '\n## ZZ-2. Edited mid-take\n\n> "later"\n');
  await new Promise((r) => setTimeout(r, 1000));
  assert.ok(!(await ids()).includes('ZZ-2'));
  await post('/api/playing', { playing: false });
  assert.ok(await until(async () => (await ids()).includes('ZZ-2')), 'ZZ-2 appears after pause');
});
