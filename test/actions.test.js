import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStore } from '../src/store.js';
import * as act from '../src/actions.js';

function fresh(ids = ['A', 'B', 'C', 'D']) {
  const home = mkdtempSync(join(tmpdir(), 'tp-act-'));
  const store = createStore({ paths: { state: join(home, 'state.json'), stateTmp: join(home, 'state.json.tmp') } });
  store.load();
  store.reconcile({ videos: ids.map((id) => ({ id, title: id, file: 'a.md', line: 1, blocks: [{ t: 'say', text: id }] })), duplicates: [] });
  return store;
}
const ids = (store) => store.queue().map((v) => v.id);

test('mark_done sets doneAt, leaves queue and moves current to the next', () => {
  const s = fresh();
  const r = act.markDone(s, { note: 'good take' });
  assert.equal(r.video.status, 'done');
  assert.ok(s.state.videos.A.doneAt);
  assert.equal(r.video.notes[0].text, 'good take');
  assert.equal(r.next.id, 'B');
  assert.deepEqual(ids(s), ['B', 'C', 'D']);
});

test('mark_done on the last queued video wraps to the first, empty queue gives null', () => {
  const s = fresh(['A', 'B']);
  act.open(s, { id: 'B' });
  assert.equal(act.markDone(s).next.id, 'A');
  assert.equal(act.markDone(s).next, null);
});

test('mark_skipped leaves the queue, reopen returns it keeping takes and notes', () => {
  const s = fresh();
  act.addTake(s, { id: 'A' });
  act.addNote(s, { id: 'A', text: 'n' });
  act.markSkipped(s, { id: 'A' });
  assert.deepEqual(ids(s), ['B', 'C', 'D']);
  assert.ok(s.state.videos.A.skippedAt);
  const r = act.reopen(s, { id: 'A' });
  assert.equal(r.video.status, 'queued');
  assert.equal(r.video.takes, 1);
  assert.equal(r.video.notes.length, 1);
  assert.deepEqual(ids(s), ['A', 'B', 'C', 'D']);
});

test('set_priority puts ids first; unknown id throws and changes nothing', () => {
  const s = fresh();
  act.setPriority(s, { ids: ['C', 'B'] });
  assert.deepEqual(ids(s), ['C', 'B', 'A', 'D']);
  const before = JSON.stringify(s.state);
  assert.throws(() => act.setPriority(s, { ids: ['D', 'NOPE'] }), (e) => e.code === 'unknown_id' && e.detail.unknown[0] === 'NOPE');
  assert.equal(JSON.stringify(s.state), before);
});

test('undo of mark_done restores status and current', () => {
  const s = fresh();
  act.markDone(s);
  const r = act.undo(s);
  assert.equal(r.undone.action, 'mark_done');
  assert.equal(s.state.videos.A.status, 'queued');
  assert.equal(s.state.videos.A.doneAt, null);
  assert.equal(r.current.id, 'A');
});

test('undo of set_priority restores order; undo of add_take restores takes', () => {
  const s = fresh();
  act.setPriority(s, { ids: ['D'] });
  act.undo(s);
  assert.deepEqual(s.state.order, []);
  act.addTake(s, {});
  act.undo(s);
  assert.equal(s.state.videos.A.takes, 0);
  assert.equal(act.undo(s).undone, null);
});

test('undo stack caps at 20', () => {
  const s = fresh();
  for (let i = 0; i < 25; i++) act.addTake(s, { id: 'A' });
  assert.equal(s.state.undo.length, 20);
});

test('notes are trimmed and limited to 2000; empty rejected', () => {
  const s = fresh();
  assert.equal(act.addNote(s, { text: '  hi  ' }).video.notes[0].text, 'hi');
  assert.throws(() => act.addNote(s, { text: '   ' }), (e) => e.code === 'bad_request');
  assert.throws(() => act.addNote(s, { text: 'x'.repeat(2001) }), (e) => e.code === 'bad_request');
  assert.equal(act.addNote(s, { text: 'x'.repeat(2000) }).video.notes.length, 2);
});

test('open by id or queue number, next wraps, bad input is rejected', () => {
  const s = fresh();
  assert.equal(act.open(s, { number: 3 }).current.id, 'C');
  assert.equal(act.next(s).current.id, 'D');
  assert.equal(act.next(s).current.id, 'A');
  assert.throws(() => act.open(s, { id: 'A', number: 1 }), (e) => e.code === 'bad_request');
  assert.throws(() => act.open(s, { number: 9 }), (e) => e.code === 'unknown_id');
  assert.throws(() => act.markDone(s, { id: 'NOPE' }), (e) => e.code === 'unknown_id');
});

test('state is saved after every action', async () => {
  const { readFileSync } = await import('node:fs');
  const home = mkdtempSync(join(tmpdir(), 'tp-act-'));
  const paths = { state: join(home, 'state.json'), stateTmp: join(home, 'state.json.tmp') };
  const s = createStore({ paths });
  s.load();
  s.reconcile({ videos: [{ id: 'A', title: 'A', file: 'a.md', line: 1, blocks: [{ t: 'say', text: 'A' }] }], duplicates: [] });
  act.addTake(s, { id: 'A' });
  assert.equal(JSON.parse(readFileSync(paths.state, 'utf8')).videos.A.takes, 1);
});
