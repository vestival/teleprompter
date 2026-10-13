import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import idHeadings from '../src/parser/id-headings.js';

const fx = (name) => `test/fixtures/scripts/${name}`;
const parse = (name) => idHeadings.parse(fx(name), readFileSync(fx(name), 'utf8')).filter((v) => v.blocks.some((b) => b.t === 'say'));

test('block1: 13 videos, first is CMP-02 at line 27', () => {
  const vids = parse('sra-video-scripts-block1-v2-20260929.md');
  assert.equal(vids.length, 13);
  assert.equal(vids[0].id, 'CMP-02');
  assert.equal(vids[0].line, 27);
  assert.deepEqual(vids[0].blocks[0], { t: 'cue', text: '0:00' });
  assert.equal(vids[0].blocks[1].t, 'say');
  assert.match(vids[0].blocks[1].text, /^Someone at an AWS event/);
  assert.ok(!vids[0].blocks[1].text.startsWith('"'));
});

test('block2: 4 videos', () => {
  assert.equal(parse('sra-video-scripts-block2-v1-20260920.md').length, 4);
});

test('ideas file: every entry is say-less', () => {
  assert.equal(parse('sra-video-ideas-v2-20260817.md').length, 0);
});

test('deeper headings inside a video become cues, same-level heading ends it', () => {
  const text = '### L1. Long\n\n#### Script\n\n> "hello"\n\n### Other heading\n\n> "not mine"\n';
  const [v] = idHeadings.parse('x.md', text);
  assert.deepEqual(v.blocks, [{ t: 'cue', text: 'Script' }, { t: 'say', text: 'hello' }]);
});
