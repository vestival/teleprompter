import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scan } from '../src/parser/index.js';

test('scan(fixtures) deep-equals the golden file', () => {
  const golden = JSON.parse(readFileSync('test/fixtures/golden/videos.json', 'utf8'));
  const out = scan(['test/fixtures/scripts']);
  assert.deepEqual(out, golden);
  assert.deepEqual(out.duplicates, []);
  assert.equal(out.videos.length, 24);
});

test('CMP-01 comes from the demo script with at least 8 cues', () => {
  const v = scan(['test/fixtures/scripts']).videos.find((x) => x.id === 'CMP-01');
  assert.equal(v.title, 'SRA long-form demo');
  assert.ok(v.blocks.filter((b) => b.t === 'cue').length >= 8);
  assert.ok(v.blocks.some((b) => b.t === 'say'));
});
