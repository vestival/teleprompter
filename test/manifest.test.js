import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('extension manifest lists exactly the tools bin/mcp.js registers', () => {
  const manifest = JSON.parse(readFileSync('extension/manifest.json', 'utf8'));
  const registered = [...readFileSync('bin/mcp.js', 'utf8').matchAll(/^tool\('([a-z_]+)'/gm)].map((m) => m[1]).sort();
  assert.deepEqual(manifest.tools.map((t) => t.name).sort(), registered);
  assert.equal(registered.length, 12);
});

test('manifest entry point exists in the repo layout', () => {
  const m = JSON.parse(readFileSync('extension/manifest.json', 'utf8'));
  assert.equal(m.server.entry_point, 'bin/mcp.js');
  assert.ok(readFileSync(m.server.entry_point, 'utf8').length > 0);
});
