import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalize, parseCommand } from '../ui/commands.js';

const P = (t, o) => parseCommand(t, { ids: ['CMP-02', 'SER-11', 'L1'], queueLength: 24, ...o });
const is = (t, cmd, arg, o) => assert.deepEqual(P(t, o), { cmd, arg }, t);

test('normalize strips accents, case and punctuation', () => {
  assert.equal(normalize('¡Más  Rápido!'), 'mas rapido');
});

test('pause words work paused and while scrolling', () => {
  for (const w of ['para', 'pausa', 'alto', 'stop']) {
    is(w, 'pause', undefined);
    is(w, 'pause', undefined, { playing: true });
  }
});

test('speed commands work while scrolling', () => {
  is('más rápido', 'speed', 10, { playing: true });
  is('acelera', 'speed', 10, { playing: true });
  is('más lento', 'speed', -10, { playing: true });
  is('frena', 'speed', -10, { playing: true });
});

test('play words', () => {
  for (const w of ['empieza', 'dale', 'sigue', 'continúa', 'play']) is(w, 'play', undefined);
});

test('done, take, skip, undo, top', () => {
  for (const w of ['listo', 'grabado', 'hecho']) is(w, 'done', undefined);
  for (const w of ['otra toma', 'repite']) is(w, 'take', undefined);
  for (const w of ['salta', 'siguiente']) is(w, 'skip', undefined);
  for (const w of ['deshacer', 'deshaz']) is(w, 'undo', undefined);
  for (const w of ['arriba', 'principio', 'reinicia']) is(w, 'top', undefined);
});

test('font, mirror, list', () => {
  is('más grande', 'font', 8);
  is('agranda', 'font', 8);
  is('más pequeño', 'font', -8);
  is('reduce', 'font', -8);
  is('espejo', 'mirror', undefined);
  for (const w of ['lista', 'menú', 'volver']) is(w, 'list', undefined);
});

test('open by position: video N, numero N, word or digit', () => {
  is('vídeo 3', 'open', { number: 3 });
  is('video doce', 'open', { number: 12 });
  is('número cinco', 'open', { number: 5 });
  is('veinticuatro', 'open', { number: 24 });
  assert.equal(P('video 25'), null);
  assert.equal(P('video 0'), null);
  assert.equal(P('video 5', { queueLength: 3 }), null);
});

test('open by id: compact match', () => {
  is('cmp 02', 'open', { id: 'CMP-02' });
  is('ser 11', 'open', { id: 'SER-11' });
  is('el l1', 'open', { id: 'L1' });
});

test('unsafe commands are ignored while scrolling', () => {
  for (const w of ['listo', 'empieza', 'otra toma', 'salta', 'deshacer', 'arriba', 'más grande', 'espejo', 'lista', 'video 3', 'cmp 02']) {
    assert.equal(P(w, { playing: true }), null, w);
  }
});

test('unknown or empty input is null', () => {
  assert.equal(P('qué tal estás'), null);
  assert.equal(P(''), null);
  assert.equal(P('   '), null);
});

test('commands inside a sentence match on whole words only', () => {
  is('venga, ya está listo', 'done', undefined);
  assert.equal(P('paraguas'), null);
});
