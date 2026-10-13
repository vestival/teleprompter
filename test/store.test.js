import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStore } from '../src/store.js';
import { scan } from '../src/parser/index.js';

const mk = () => {
  const home = mkdtempSync(join(tmpdir(), 'tp-store-'));
  const paths = { state: join(home, 'state.json'), stateTmp: join(home, 'state.json.tmp') };
  return { home, paths, store: createStore({ paths }) };
};
const vid = (id, file = 'a.md') => ({ id, title: `T ${id}`, file, line: 1, blocks: [{ t: 'say', text: id }] });
const sc = (ids, file) => ({ videos: ids.map((i) => vid(i, file)), duplicates: [], files: 1 });

test('reconcile twice with a renamed file keeps done', () => {
  const { store } = mk();
  store.load();
  store.reconcile(sc(['A', 'B'], 'old.md'));
  store.state.videos.A.status = 'done';
  store.reconcile(sc(['A', 'B'], 'new-v2.md'));
  assert.equal(store.summary('A').status, 'done');
  assert.equal(store.summary('A').file, 'new-v2.md');
  assert.deepEqual(store.queue().map((v) => v.id), ['B']);
});

test('removed id is kept and reported missing; reappearing clears it', () => {
  const { store } = mk();
  store.load();
  store.reconcile(sc(['A', 'B']));
  const r = store.reconcile(sc(['A']));
  assert.deepEqual(r.missing, ['B']);
  assert.ok(store.state.videos.B);
  assert.equal(store.summary('B').missing, true);
  assert.deepEqual(store.status().missing, ['B']);
  assert.deepEqual(store.reconcile(sc(['A', 'B'])).missing, []);
});

test('corrupt state.json is moved to .broken-<ts> and store starts empty', () => {
  const { home, paths, store } = mk();
  writeFileSync(paths.state, '{ not json');
  const { warnings } = store.load();
  assert.equal(warnings.length, 1);
  assert.ok(readdirSync(home).some((f) => f.startsWith('state.json.broken-')));
  assert.ok(!existsSync(paths.state));
  assert.deepEqual(store.state.videos, {});
});

test('save is atomic: no tmp left, file is valid JSON and reloads', () => {
  const { paths, store } = mk();
  store.load();
  store.reconcile(sc(['A']));
  store.save();
  assert.ok(!existsSync(paths.stateTmp));
  assert.equal(JSON.parse(readFileSync(paths.state, 'utf8')).version, 1);
  const again = createStore({ paths });
  again.load();
  assert.ok(again.state.videos.A);
});

test('queue honours order, unranked follow in scan order', () => {
  const { store } = mk();
  store.load();
  store.reconcile(sc(['A', 'B', 'C']));
  store.state.order = ['B'];
  assert.deepEqual(store.queue().map((v) => v.id), ['B', 'A', 'C']);
  assert.deepEqual(store.queue().map((v) => v.position), [1, 2, 3]);
});

test('current is explicit when valid, else first queued', () => {
  const { store } = mk();
  store.load();
  store.reconcile(sc(['A', 'B']));
  assert.equal(store.current().id, 'A');
  store.state.current = 'B';
  assert.equal(store.current().id, 'B');
  store.state.current = 'GONE';
  assert.equal(store.current().id, 'A');
});

test('status counts and real fixture queue has 24 videos', () => {
  const { store } = mk();
  store.load();
  store.reconcile(scan(['test/fixtures/scripts']));
  store.state.videos['CMP-02'].status = 'done';
  store.state.videos['CMP-03'].status = 'skipped';
  const s = store.status({ scriptDirs: ['x'], uiClients: 1 });
  assert.deepEqual([s.queueLength, s.done, s.skipped, s.uiClients], [22, 1, 1, 1]);
  assert.ok(store.video('CMP-01').blocks.length > 0);
});
