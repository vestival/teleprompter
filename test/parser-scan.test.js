import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scan } from '../src/parser/index.js';

test('duplicate id: greatest file name wins, both reported, say-less dropped', () => {
  const { videos, duplicates, files } = scan(['test/fixtures/dup']);
  assert.equal(files, 2);
  assert.deepEqual(videos.map((v) => [v.id, v.file]), [['X-1', 'b-second.md']]);
  assert.deepEqual(duplicates, [{ id: 'X-1', files: ['a-first.md', 'b-second.md'] }]);
});

test('_archive dirs are skipped', () => {
  assert.ok(!scan(['test/fixtures/dup']).videos.some((v) => v.id === 'X-9'));
});

test('a missing script folder scans as empty instead of throwing', () => {
  assert.deepEqual(scan(['test/fixtures/does-not-exist']), { videos: [], duplicates: [], files: 0 });
});
