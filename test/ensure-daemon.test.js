import { test } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { ensureDaemon, isUp } from '../src/ensure-daemon.js';

const freePort = () => new Promise((res) => {
  const s = net.createServer().listen(0, '127.0.0.1', () => {
    const { port } = s.address();
    s.close(() => res(port));
  });
});

test('ensureDaemon starts the daemon once, then reuses it; quit stops it', async () => {
  const home = mkdtempSync(join(tmpdir(), 'tp-ens-'));
  const port = await freePort();
  writeFileSync(join(home, 'config.json'), JSON.stringify({ scriptDirs: [resolve('test/fixtures/scripts')], port }));
  try {
    assert.equal((await ensureDaemon({ port, home })).started, true);
    assert.equal((await ensureDaemon({ port, home })).started, false);
    const q = await (await fetch(`http://127.0.0.1:${port}/api/queue`)).json();
    assert.equal(q.queue.length, 24);
  } finally {
    await fetch(`http://127.0.0.1:${port}/api/quit`, { method: 'POST' }).catch(() => {});
  }
  for (let i = 0; i < 20 && (await isUp(port)); i++) await new Promise((r) => setTimeout(r, 100));
  assert.equal(await isUp(port), false);
});
