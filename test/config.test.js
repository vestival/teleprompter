import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig, paths } from '../src/config.js';

function withEnv(env, fn) {
  const old = {};
  for (const k of Object.keys(env)) { old[k] = process.env[k]; if (env[k] === undefined) delete process.env[k]; else process.env[k] = env[k]; }
  try { return fn(); } finally { for (const k of Object.keys(old)) { if (old[k] === undefined) delete process.env[k]; else process.env[k] = old[k]; } }
}

test('loadConfig creates config.json with defaults', () => {
  const home = mkdtempSync(join(tmpdir(), 'tp-'));
  withEnv({ TELEPROMPTER_HOME: home, TELEPROMPTER_PORT: undefined }, () => {
    const cfg = loadConfig();
    assert.equal(cfg.port, 8765);
    assert.deepEqual(cfg.scriptDirs, ['/Users/vestival/Documents/Claude2/projects/SRA/content/video']);
    assert.ok(existsSync(paths().config));
    assert.equal(JSON.parse(readFileSync(paths().config, 'utf8')).port, 8765);
  });
});

test('TELEPROMPTER_PORT overrides port', () => {
  const home = mkdtempSync(join(tmpdir(), 'tp-'));
  withEnv({ TELEPROMPTER_HOME: home, TELEPROMPTER_PORT: '9999' }, () => {
    assert.equal(loadConfig().port, 9999);
  });
});
