import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { startServer } from '../src/server.js';

// A stand-in for Traefik + Authentik forward auth: valid Basic credentials pass through, anything else gets a login redirect.
const USER = 'svc-test';
const TOKEN = 's3cret';
let daemon, gate, gateUrl;
before(async () => {
  daemon = await startServer({ port: 0, home: mkdtempSync(join(tmpdir(), 'tp-rem-')), scriptDirs: ['test/fixtures/scripts'] });
  gate = http.createServer(async (req, res) => {
    const want = `Basic ${Buffer.from(`${USER}:${TOKEN}`).toString('base64')}`;
    if (req.headers.authorization !== want) { res.writeHead(302, { Location: '/outpost.goauthentik.io/start' }).end(); return; }
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const up = await fetch(`http://127.0.0.1:${daemon.port}${req.url}`, { method: req.method, headers: { 'Content-Type': 'application/json' }, body: ['GET', 'HEAD', 'DELETE'].includes(req.method) ? undefined : Buffer.concat(chunks) });
    res.writeHead(up.status, { 'Content-Type': 'application/json' }).end(await up.text());
  });
  await new Promise((r) => gate.listen(0, '127.0.0.1', r));
  gateUrl = `http://127.0.0.1:${gate.address().port}`;
});
after(() => { gate.close(); daemon.close(); });

async function shim(env) {
  const c = new Client({ name: 'remote-test', version: '0' });
  await c.connect(new StdioClientTransport({
    command: process.execPath, args: ['bin/mcp.js'],
    env: { ...process.env, TELEPROMPTER_HOME: mkdtempSync(join(tmpdir(), 'tp-remh-')), TELEPROMPTER_PORT: '1', ...env },
  }));
  return c;
}
const run = async (c, name, args = {}) => {
  const r = await c.callTool({ name, arguments: args });
  return { isError: !!r.isError, json: JSON.parse(r.content[0].text) };
};

test('remote mode: the shim talks to the remote URL with Basic auth and never starts a local daemon', async () => {
  const c = await shim({ TELEPROMPTER_URL: gateUrl, TELEPROMPTER_USER: USER, TELEPROMPTER_TOKEN: TOKEN });
  try {
    const r = await run(c, 'get_status');
    assert.equal(r.isError, false);
    assert.equal(r.json.queueLength, 24);
    assert.equal((await run(c, 'add_note', { id: 'CMP-02', text: 'via remote' })).json.video.notes.length, 1);
  } finally { await c.close(); }
});

test('remote mode: wrong credentials are reported as auth_required, not as a crash', async () => {
  const c = await shim({ TELEPROMPTER_URL: gateUrl, TELEPROMPTER_USER: USER, TELEPROMPTER_TOKEN: 'wrong' });
  try {
    const r = await run(c, 'get_status');
    assert.equal(r.isError, true);
    assert.equal(r.json.error, 'auth_required');
  } finally { await c.close(); }
});

test('remote mode: an unreachable server is reported as remote_unreachable', async () => {
  const c = await shim({ TELEPROMPTER_URL: 'http://127.0.0.1:9', TELEPROMPTER_USER: USER, TELEPROMPTER_TOKEN: TOKEN });
  try {
    const r = await run(c, 'get_status');
    assert.equal(r.isError, true);
    assert.equal(r.json.error, 'remote_unreachable');
  } finally { await c.close(); }
});
