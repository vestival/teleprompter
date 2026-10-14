import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseIds } from '../src/import-priority.js';

test('csv: header skipped, quotes stripped, commas inside quotes kept out of the id, dedupe in order', () => {
  const csv = 'ID,Title,Status\r\n"SER-01","Price, on screen",ready\nCMP-02,x,y\n\nSER-01,dup,z\n';
  assert.deepEqual(parseIds(csv, 'csv'), ['SER-01', 'CMP-02']);
});

test('csv without a header keeps the first row', () => {
  assert.deepEqual(parseIds('L1\nS2\n', 'csv'), ['L1', 'S2']);
});

test('json: strings and {id} objects, other entries dropped', () => {
  assert.deepEqual(parseIds('["A-1", {"id":"B-2"}, 7, {"x":1}]', 'json'), ['A-1', 'B-2']);
});

test('bad input throws bad_request', () => {
  assert.throws(() => parseIds('{', 'json'), (e) => e.code === 'bad_request');
  assert.throws(() => parseIds('{"a":1}', 'json'), (e) => e.code === 'bad_request');
  assert.throws(() => parseIds('x', 'xml'), (e) => e.code === 'bad_request');
});
