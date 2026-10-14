import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterVideos } from '../ui/filters.js';

const V = [
  { id: 'CMP-02', title: 'The question every EKS user asks me', category: 'SUSE' },
  { id: 'AI-1', title: 'Light demo on churn data', category: 'AIUS' },
  { id: 'X-1', title: 'Weekly update', category: 'Other' },
  { id: 'CMP-03', title: null, category: 'SUSE' },
];
const ids = (list) => list.map((v) => v.id);

test('no filter returns everything, in order', () => {
  assert.deepEqual(ids(filterVideos(V)), ['CMP-02', 'AI-1', 'X-1', 'CMP-03']);
  assert.deepEqual(ids(filterVideos(V, { category: '', query: '' })), ids(V));
});

test('category keeps only that category', () => {
  assert.deepEqual(ids(filterVideos(V, { category: 'SUSE' })), ['CMP-02', 'CMP-03']);
  assert.deepEqual(ids(filterVideos(V, { category: 'AIUS' })), ['AI-1']);
  assert.deepEqual(ids(filterVideos(V, { category: 'Other' })), ['X-1']);
  assert.deepEqual(filterVideos(V, { category: 'Nope' }), []);
});

test('query matches id or title, case-insensitive, and combines with category', () => {
  assert.deepEqual(ids(filterVideos(V, { query: 'cmp' })), ['CMP-02', 'CMP-03']);
  assert.deepEqual(ids(filterVideos(V, { query: 'CHURN' })), ['AI-1']);
  assert.deepEqual(ids(filterVideos(V, { query: 'cmp', category: 'AIUS' })), []);
  assert.deepEqual(ids(filterVideos(V, { query: '  weekly ' })), ['X-1']);
});
