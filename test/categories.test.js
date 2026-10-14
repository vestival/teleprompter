import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIES, categoryOf } from '../src/categories.js';

test('sra-, rancher-, suse- map to SUSE; aius- to AIUS; anything else to Other', () => {
  assert.equal(categoryOf('sra-video-scripts-block1-v2.md'), 'SUSE');
  assert.equal(categoryOf('rancher-blog-topics.md'), 'SUSE');
  assert.equal(categoryOf('suse-outro.md'), 'SUSE');
  assert.equal(categoryOf('aius-product-video.md'), 'AIUS');
  assert.equal(categoryOf('weekly-notes.md'), 'Other');
});

test('the prefix must be followed by the dash, and is case-insensitive', () => {
  assert.equal(categoryOf('SRA-Demo.md'), 'SUSE');
  assert.equal(categoryOf('Aius-1.md'), 'AIUS');
  assert.equal(categoryOf('sras-notes.md'), 'Other');
  assert.equal(categoryOf('aius.md'), 'Other');
  assert.equal(categoryOf('my-sra-notes.md'), 'Other'); // only a prefix counts
});

test('missing file names fall back to Other and the category list has no duplicates', () => {
  assert.equal(categoryOf(undefined), 'Other');
  assert.equal(categoryOf(null), 'Other');
  assert.equal(categoryOf(''), 'Other');
  assert.deepEqual(CATEGORIES, ['SUSE', 'AIUS', 'Other']);
});
